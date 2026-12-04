'use strict';
/**
 * Prueba de estrés sin k6 (Rúbrica T3, criterio 1 — pruebas no funcionales; RNF-02).
 * Reproduce el perfil de perf/k6-estres.js (50 → 100 → 200 → 0 usuarios virtuales,
 * pausa de 0.5 s entre peticiones) y agrega un pico de 400 usuarios sin pausa para
 * buscar el punto de quiebre. Al final mide la recuperación con 10 usuarios.
 *
 * Levanta su propio servidor (scripts/e2e-server.js, SQLite temporal, RATE_LIMIT=off).
 * Uso:       npm run test:estres:node
 * Resultado: reports/estres-resumen.json
 *
 * Umbrales (los mismos de perf/k6-estres.js): errores < 5 % y P95 < 5000 ms por etapa
 * de estrés; en recuperación, errores = 0 y P95 ≤ 2500 ms (RNF-02).
 * Limitación: el generador corre en la misma máquina que el servidor, así que ambos
 * compiten por la CPU; los tiempos son una cota superior de los del servidor solo.
 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const agente = new http.Agent({ keepAlive: true, maxSockets: Infinity });

function peticionHttp(url, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { agent: agente }, (res) => {
      res.on('data', () => {});
      res.on('end', () => resolve({ status: res.statusCode, ok: res.statusCode >= 200 && res.statusCode < 300 }));
      res.on('error', reject);
    });
    req.setTimeout(timeoutMs, () => {
      const err = new Error('Timeout');
      err.name = 'TimeoutError';
      req.destroy(err);
    });
    req.on('error', reject);
  });
}

const PUERTO = Number(process.env.ESTRES_PORT || 3600);
const BASE = `http://localhost:${PUERTO}`;
const RUTAS = ['/api/productos', '/api/productos?q=torito', '/api/productos?region=Cusco', '/api/productos/3'];

// Etapas: duración (s), usuarios al inicio y al final (rampa lineal), pausa entre peticiones (ms).
const ETAPAS = [
  { nombre: 'Carga normal (referencia)', s: 30, desde: 0, hasta: 50, pausa: 500 },
  { nombre: 'Carga alta', s: 60, desde: 50, hasta: 100, pausa: 500 },
  { nombre: 'Estrés (4x nominal)', s: 60, desde: 100, hasta: 200, pausa: 500 },
  { nombre: 'Pico sin pausa (quiebre)', s: 30, desde: 400, hasta: 400, pausa: 0 },
  { nombre: 'Recuperación', s: 30, desde: 10, hasta: 10, pausa: 500 },
];

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperar(url) {
  for (let i = 0; i < 60; i += 1) {
    try { if ((await peticionHttp(`${url}/api/salud`, 2000)).ok) return; } catch { /* arrancando */ }
    await dormir(500);
  }
  throw new Error('El servidor de pruebas no arrancó');
}

function percentil(orden, q) {
  if (!orden.length) return null;
  return Number(orden[Math.min(orden.length - 1, Math.floor(q * orden.length))].toFixed(1));
}

async function ejecutarEtapa(etapa) {
  const tiempos = [];
  const estados = {};
  let errores = 0;
  let errores5xx = 0;
  let erroresRed = 0;
  let maxUsuarios = 0;
  const inicio = Date.now();
  const fin = inicio + etapa.s * 1000;
  const activos = new Set();
  let siguienteId = 0;

  async function usuario(id) {
    while (Date.now() < fin && activos.has(id)) {
      const ruta = RUTAS[Math.floor(Math.random() * RUTAS.length)];
      const t0 = performance.now();
      try {
        const r = await peticionHttp(BASE + ruta, 30000);
        estados[r.status] = (estados[r.status] || 0) + 1;
        if (r.status !== 200) errores += 1;
        if (r.status >= 500) errores5xx += 1;
      } catch {
        errores += 1;
        erroresRed += 1;
      }
      tiempos.push(performance.now() - t0);
      if (etapa.pausa) await dormir(etapa.pausa);
    }
  }

  const tareas = [];
  // Controlador de rampa: ajusta el número de usuarios activos cada 250 ms.
  while (Date.now() < fin) {
    const avance = (Date.now() - inicio) / (etapa.s * 1000);
    const objetivo = Math.round(etapa.desde + (etapa.hasta - etapa.desde) * avance);
    while (activos.size < objetivo) {
      const id = siguienteId++;
      activos.add(id);
      tareas.push(usuario(id));
    }
    while (activos.size > objetivo) activos.delete(activos.values().next().value);
    maxUsuarios = Math.max(maxUsuarios, activos.size);
    await dormir(250);
  }
  activos.clear();
  await Promise.all(tareas);

  const orden = [...tiempos].sort((a, b) => a - b);
  const total = tiempos.length;
  return {
    etapa: etapa.nombre,
    duracion_s: etapa.s,
    usuarios: etapa.desde === etapa.hasta ? `${etapa.hasta}` : `${etapa.desde}→${etapa.hasta}`,
    usuarios_max: maxUsuarios,
    pausa_ms: etapa.pausa,
    peticiones: total,
    rps: Number((total / etapa.s).toFixed(1)),
    p50_ms: percentil(orden, 0.5),
    p95_ms: percentil(orden, 0.95),
    p99_ms: percentil(orden, 0.99),
    max_ms: orden.length ? Number(orden[orden.length - 1].toFixed(1)) : null,
    tasa_error_pct: total ? Number(((errores / total) * 100).toFixed(2)) : 0,
    errores_5xx: errores5xx,
    errores_red: erroresRed,
    estados_http: estados,
  };
}

(async () => {
  const servidor = spawn(process.execPath, [path.join(__dirname, 'e2e-server.js')], {
    env: { ...process.env, PORT: String(PUERTO), RATE_LIMIT: 'off' }, stdio: 'ignore',
  });
  try {
    await esperar(BASE);
    const resultados = [];
    for (const etapa of ETAPAS) {
      process.stdout.write(`▶ ${etapa.nombre} (${etapa.s}s)… `);
      const r = await ejecutarEtapa(etapa);
      resultados.push(r);
      console.log(`${r.peticiones} pet · ${r.rps} req/s · P95 ${r.p95_ms} ms · error ${r.tasa_error_pct} %`);
    }

    const estres = resultados.slice(0, 4);
    const recuperacion = resultados[4];
    const umbrales = {
      'estrés: errores < 5 % en cada etapa': estres.every((r) => r.tasa_error_pct < 5),
      'estrés: P95 < 5000 ms en cada etapa': estres.every((r) => r.p95_ms !== null && r.p95_ms < 5000),
      'estrés: sin errores 5xx': estres.every((r) => r.errores_5xx === 0),
      'recuperación: 0 % de errores': recuperacion.tasa_error_pct === 0,
      'recuperación: P95 ≤ 2500 ms (RNF-02)': recuperacion.p95_ms !== null && recuperacion.p95_ms <= 2500,
    };
    const resumen = {
      prueba: 'Estrés del catálogo (CP-EST-01)',
      herramienta: 'Node.js fetch (scripts/estres.js), perfil equivalente a perf/k6-estres.js',
      fecha: new Date().toISOString(),
      entorno: {
        node: process.version,
        so: `${os.type()} ${os.release()}`,
        cpu: os.cpus()[0]?.model,
        nucleos: os.cpus().length,
        memoria_gb: Number((os.totalmem() / 1024 ** 3).toFixed(1)),
        base_datos: 'SQLite temporal (scripts/e2e-server.js)',
        nota: 'Generador y servidor en la misma máquina',
      },
      etapas: resultados,
      umbrales,
      resultado: Object.values(umbrales).every(Boolean) ? 'APROBADO' : 'NO APROBADO',
    };
    fs.mkdirSync(path.join(__dirname, '..', 'reports'), { recursive: true });
    fs.writeFileSync(path.join(__dirname, '..', 'reports', 'estres-resumen.json'), JSON.stringify(resumen, null, 2));
    console.log('\nUmbrales:');
    for (const [k, v] of Object.entries(umbrales)) console.log(`  ${v ? '✔' : '✘'} ${k}`);
    console.log(`Resultado: ${resumen.resultado} → reports/estres-resumen.json`);
    process.exitCode = resumen.resultado === 'APROBADO' ? 0 : 1;
  } finally {
    agente.destroy();
    servidor.kill();
  }
})();
