'use strict';
/**
 * Prueba de sobrecarga hasta el punto de quiebre (CP-SOB-01 y CP-SOB-02).
 *
 * A diferencia de scripts/estres.js (que verifica una degradación controlada hasta 400 usuarios),
 * esta prueba sube la carga hasta encontrar dónde el sistema DEJA de cumplir RNF-02/RNF-05.
 * Su objetivo es encontrar el límite, por eso se espera que alguna etapa falle.
 *
 *  - Escenario A (lectura): catálogo sin pausa con 400, 800 y 1600 usuarios simultáneos.
 *  - Escenario B (escritura): compradores que agregan al carrito y confirman la compra a la vez,
 *    con 25, 50, 100, 200 y 300 usuarios simultáneos. SQLite serializa las escrituras en una sola conexión.
 *  Las etapas se pueden cambiar con SOBRECARGA_LECTURA y SOBRECARGA_ESCRITURA (listas separadas por comas).
 *
 * Umbral de cada etapa (RNF-02 y RNF-05): P95 ≤ 2500 ms y fallos < 1 %.
 * Se cuentan como fallo las respuestas 5xx, los cortes de conexión y los tiempos de espera (> 30 s).
 * Un 409 de stock insuficiente es una respuesta de negocio válida y no se cuenta como fallo.
 *
 * Levanta su propio servidor (scripts/e2e-server.js, SQLite temporal, RATE_LIMIT=off).
 * Uso: node scripts/sobrecarga.js      Resultado: reports/sobrecarga-resumen.json
 * Limitación: el generador corre en la misma máquina que el servidor.
 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const agente = new http.Agent({ keepAlive: true, maxSockets: Infinity });

function httpFetch(url, opts = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const body = opts.body;
    const headers = { ...(opts.headers || {}) };
    if (body !== undefined && !headers['Content-Length']) {
      headers['Content-Length'] = Buffer.byteLength(body);
    }
    const req = http.request({
      hostname: u.hostname,
      port: u.port,
      path: `${u.pathname}${u.search}`,
      method: opts.method || 'GET',
      headers,
      agent: agente,
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        resolve({
          status: res.statusCode,
          ok: res.statusCode >= 200 && res.statusCode < 300,
          arrayBuffer: async () => buf,
          text: async () => buf.toString('utf8'),
          json: async () => JSON.parse(buf.toString('utf8')),
        });
      });
      res.on('error', reject);
    });
    req.setTimeout(30000, () => {
      const err = new Error('Timeout');
      err.name = 'TimeoutError';
      req.destroy(err);
    });
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

const PUERTO = Number(process.env.SOBRECARGA_PORT || 3650);
const BASE = `http://localhost:${PUERTO}`;
const DURACION_S = Number(process.env.SOBRECARGA_DURACION || 20);
const lista = (v, def) => (v ? v.split(',').map(Number) : def);
const LECTURA = lista(process.env.SOBRECARGA_LECTURA, [400, 800, 1600]);
const ESCRITURA = lista(process.env.SOBRECARGA_ESCRITURA, [25, 50, 100, 200, 300]);
const UMBRAL = { p95: 2500, fallos: 1 };

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const json = (method, body, token) => ({
  method,
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: body === undefined ? undefined : JSON.stringify(body),
});

async function esperar() {
  for (let i = 0; i < 60; i += 1) {
    try { if ((await httpFetch(`${BASE}/api/salud`)).ok) return; } catch { /* arrancando */ }
    await dormir(500);
  }
  throw new Error('El servidor de pruebas no arrancó');
}

function medir() {
  const tiempos = []; const estados = {}; const tipos = { http5xx: 0, red: 0, timeout: 0 };
  return {
    tiempos, estados, tipos,
    async peticion(url, opts) {
      const t0 = performance.now();
      try {
        const r = await httpFetch(BASE + url, opts);
        await r.arrayBuffer();
        estados[r.status] = (estados[r.status] || 0) + 1;
        if (r.status >= 500) tipos.http5xx += 1;
        return r.status;
      } catch (e) {
        if (e.name === 'TimeoutError') tipos.timeout += 1; else tipos.red += 1;
        return 0;
      } finally {
        tiempos.push(performance.now() - t0);
      }
    },
  };
}

function resumir(etapa, usuarios, m) {
  const orden = [...m.tiempos].sort((a, b) => a - b);
  const q = (x) => (orden.length ? Number(orden[Math.min(orden.length - 1, Math.floor(x * orden.length))].toFixed(1)) : null);
  const total = orden.length;
  const fallos = m.tipos.http5xx + m.tipos.red + m.tipos.timeout;
  const tasa = total ? Number(((fallos / total) * 100).toFixed(2)) : 0;
  const r = {
    etapa, usuarios, duracion_s: DURACION_S, peticiones: total,
    rps: Number((total / DURACION_S).toFixed(1)),
    p50_ms: q(0.5), p95_ms: q(0.95), p99_ms: q(0.99), max_ms: orden.length ? Number(orden[orden.length - 1].toFixed(1)) : null,
    fallos, tasa_fallos_pct: tasa, detalle_fallos: m.tipos, estados_http: m.estados,
  };
  r.cumple = r.p95_ms !== null && r.p95_ms <= UMBRAL.p95 && tasa < UMBRAL.fallos;
  console.log(`  ${etapa.padEnd(22)} ${String(usuarios).padStart(5)} usu · ${String(total).padStart(6)} pet · ${String(r.rps).padStart(7)} req/s · P95 ${String(r.p95_ms).padStart(8)} ms · fallos ${tasa} % (5xx ${m.tipos.http5xx}, red ${m.tipos.red}, timeout ${m.tipos.timeout}) → ${r.cumple ? 'CUMPLE' : 'FALLA'}`);
  return r;
}

async function etapaLectura(usuarios) {
  const m = medir(); const fin = Date.now() + DURACION_S * 1000;
  const rutas = ['/api/productos', '/api/productos?q=torito', '/api/productos?region=Cusco', '/api/productos/3'];
  await Promise.all(Array.from({ length: usuarios }, async () => {
    while (Date.now() < fin) await m.peticion(rutas[Math.floor(Math.random() * rutas.length)], {});
  }));
  return resumir('Lectura sin pausa', usuarios, m);
}

async function etapaEscritura(usuarios, tokens, idsProductos) {
  const m = medir(); const fin = Date.now() + DURACION_S * 1000;
  const datosEntrega = { direccionEntrega: 'Av. Sobrecarga 123', ciudad: 'Trujillo', telefono: '949246591' };
  await Promise.all(tokens.slice(0, usuarios).map(async (tk) => {
    while (Date.now() < fin) {
      const idProducto = idsProductos[Math.floor(Math.random() * idsProductos.length)];
      await m.peticion('/api/carrito/items', json('POST', { idProducto, cantidad: 1 }, tk));
      await m.peticion('/api/ordenes/checkout', json('POST', datosEntrega, tk));
    }
  }));
  return resumir('Carrito + checkout', usuarios, m);
}

async function preparar() {
  const maxUsuarios = Math.max(...ESCRITURA);
  const tokens = [];
  for (let i = 0; i < maxUsuarios; i += 1) {
    const r = await httpFetch(`${BASE}/api/auth/registro`, json('POST', {
      rol: 'COMPRADOR', nombres: `Sobrecarga ${i}`, email: `sobrecarga-${i}@carga.pe`, password: 'Carga12345',
    }));
    const b = await r.json();
    if (!b.token) throw new Error(`No se pudo registrar el comprador ${i}: ${JSON.stringify(b)}`);
    tokens.push(b.token);
  }
  // El artesano sube el stock al máximo permitido para medir capacidad y no agotamiento.
  const login = await (await httpFetch(`${BASE}/api/auth/login`, json('POST', { email: 'artesano@aynimarket.pe', password: 'Artesano123' }))).json();
  const propios = await (await httpFetch(`${BASE}/api/productor/productos`, json('GET', undefined, login.token))).json();
  const lista = Array.isArray(propios) ? propios : propios.productos;
  // mapearProducto anida la categoría: { categoria: { idCategoria, nombre, tipo } }.
  const idDe = (p) => p.idCategoria || (p.categoria && p.categoria.idCategoria);
  const ids = [];
  for (const p of lista.filter((x) => x.activo !== false).slice(0, 3)) {
    const cuerpo = {
      nombre: p.nombre, descripcion: p.descripcion, precioMinorista: p.precioMinorista,
      precioMayorista: p.precioMayorista, cantidadMinimaMayorista: p.cantidadMinimaMayorista,
      stockActual: 1000000, idCategoria: idDe(p), textoAlternativo: p.textoAlternativo,
    };
    const r = await httpFetch(`${BASE}/api/productor/productos/${p.idProducto}`, json('PUT', cuerpo, login.token));
    if (r.ok) ids.push(p.idProducto);
    else console.error(`No se pudo subir el stock de ${p.idProducto}: ${r.status} ${(await r.text()).slice(0, 300)}`);
  }
  if (!ids.length) throw new Error(`No se pudo preparar el stock de los productos (campos recibidos: ${Object.keys(lista[0] || {}).join(', ')})`);
  return { tokens, ids };
}

(async () => {
  const servidor = spawn(process.execPath, [path.join(__dirname, 'e2e-server.js')], {
    env: { ...process.env, PORT: String(PUERTO), RATE_LIMIT: 'off' }, stdio: ['ignore', 'ignore', 'pipe'],
  });
  let erroresServidor = '';
  servidor.stderr.on('data', (d) => { erroresServidor += d.toString(); });
  let caido = null;
  servidor.on('exit', (code, signal) => { caido = { code, signal }; });
  try {
    await esperar();
    const { tokens, ids } = await preparar();
    console.log(`Preparado: ${tokens.length} compradores, productos ${ids.join(', ')} con stock 1 000 000`);
    console.log('Escenario A: lectura del catálogo');
    const lectura = [];
    for (const u of LECTURA) { lectura.push(await etapaLectura(u)); await dormir(3000); }
    console.log('Escenario B: escritura concurrente (carrito + checkout)');
    const escritura = [];
    for (const u of ESCRITURA) { escritura.push(await etapaEscritura(u, tokens, ids)); await dormir(3000); }

    const primerQuiebre = (xs) => (xs.find((x) => !x.cumple) || null);
    const qL = primerQuiebre(lectura); const qE = primerQuiebre(escritura);
    const mensajes = [...new Set((erroresServidor.match(/^\w*Error[^\n]*/gm) || []).map((s) => s.slice(0, 160)))].slice(0, 10);
    const resumen = {
      prueba: 'Sobrecarga hasta el punto de quiebre (CP-SOB-01 lectura, CP-SOB-02 escritura)',
      fecha: new Date().toISOString(),
      umbral: { p95_ms: UMBRAL.p95, fallos_pct_menor_que: UMBRAL.fallos },
      entorno: {
        node: process.version, so: `${os.type()} ${os.release()}`, cpu: os.cpus()[0]?.model, nucleos: os.cpus().length,
        memoria_gb: Number((os.totalmem() / 1024 ** 3).toFixed(1)), base_datos: 'SQLite temporal, una conexión',
        nota: 'Generador y servidor en la misma máquina',
      },
      lectura, escritura,
      quiebre_lectura: qL ? `${qL.usuarios} usuarios` : `no se alcanzó con ${LECTURA[LECTURA.length - 1]} usuarios`,
      quiebre_escritura: qE ? `${qE.usuarios} usuarios` : `no se alcanzó con ${ESCRITURA[ESCRITURA.length - 1]} usuarios`,
      servidor_caido: caido,
      errores_servidor: mensajes,
    };
    resumen.resultado_CP_SOB_01 = qL ? 'FALLIDO' : 'APROBADO';
    resumen.resultado_CP_SOB_02 = qE ? 'FALLIDO' : 'APROBADO';
    fs.mkdirSync(path.join(__dirname, '..', 'reports'), { recursive: true });
    fs.writeFileSync(path.join(__dirname, '..', 'reports', 'sobrecarga-resumen.json'), JSON.stringify(resumen, null, 2));
    console.log(`\nCP-SOB-01 (lectura): ${resumen.resultado_CP_SOB_01} · quiebre: ${resumen.quiebre_lectura}`);
    console.log(`CP-SOB-02 (escritura): ${resumen.resultado_CP_SOB_02} · quiebre: ${resumen.quiebre_escritura}`);
    console.log(`Servidor caído: ${caido ? JSON.stringify(caido) : 'no'} · errores registrados: ${mensajes.length}`);
    console.log('→ reports/sobrecarga-resumen.json');
  } finally {
    agente.destroy();
    servidor.kill();
  }
})();
