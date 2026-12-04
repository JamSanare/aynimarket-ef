'use strict';
/**
 * Suite de pruebas GRANDES (Fase C): CP-VOL-01, 02, 03, 06, 07, 08 y 09.
 * Cada prueba usa su propia BD SQLite temporal en os.tmpdir() (nunca toca la BD demo)
 * y la elimina al terminar.
 * Uso: ulimit -n 10240 && npm run test:volumen
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn, execSync, execFileSync } = require('child_process');
const { DatabaseSync } = require('node:sqlite');
const knex = require('knex');
const bcrypt = require('bcryptjs');

const RAIZ = path.join(__dirname, '..');
const OUT_DIR = path.join(RAIZ, 'evidencias-capturas', '04-carga-estres-sobrecarga');
const REP_DIR = path.join(RAIZ, 'reports');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(REP_DIR, { recursive: true });

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]);
const REGIONES = [
  'Amazonas', 'Áncash', 'Apurímac', 'Arequipa', 'Ayacucho', 'Cajamarca', 'Cusco',
  'Huancavelica', 'Huánuco', 'Ica', 'Junín', 'La Libertad', 'Lambayeque', 'Lima', 'Piura', 'Puno',
];
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

function ulimitN() {
  try { return execSync('ulimit -n', { shell: '/bin/bash', encoding: 'utf8' }).trim(); } catch { return 'desconocido'; }
}

function entornoBase(tamanoDatos) {
  return {
    fecha: new Date().toISOString(),
    maquina: `${os.cpus()[0]?.model || os.arch()} / ${os.type()} ${os.release()} (${os.cpus().length} núcleos, ${(os.totalmem() / 1024 ** 3).toFixed(1)} GB RAM)`,
    node: process.version,
    ulimit_n: ulimitN(),
    tamano_datos: tamanoDatos,
  };
}

function percentil(valores, q) {
  if (!valores.length) return null;
  const s = [...valores].sort((a, b) => a - b);
  return Number(s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(2));
}

async function prepararCopiaBD(nombre) {
  const dbFile = path.join(os.tmpdir(), `aynimarket-${nombre}-${Date.now()}.sqlite`);
  const uploadsDir = path.join(os.tmpdir(), `aynimarket-${nombre}-up-${Date.now()}`);
  fs.rmSync(dbFile, { force: true });
  fs.mkdirSync(uploadsDir, { recursive: true });
  const knexConfig = require(path.join(RAIZ, 'knexfile'));
  const cfg = { ...knexConfig, connection: { filename: dbFile } };
  const k = knex(cfg);
  await k.migrate.latest();
  await k.seed.run();
  await k.destroy();
  return { dbFile, uploadsDir };
}

async function iniciarServidor(port, dbFile, uploadsDir, telemetryFile) {
  const env = {
    ...process.env,
    PORT: String(port),
    SQLITE_FILE: dbFile,
    UPLOADS_DIR: uploadsDir,
    RATE_LIMIT: 'off',
    NO_PROXY: 'localhost,127.0.0.1,::1',
    no_proxy: 'localhost,127.0.0.1,::1',
  };
  if (telemetryFile) {
    env.TELEMETRY_FILE = telemetryFile;
    env.TELEMETRY_MS = '2000';
  }
  const proc = spawn(process.execPath, [path.join(__dirname, 'volumen-server-wrapper.js')], {
    env, stdio: ['ignore', 'ignore', 'pipe'],
  });
  let stderr = '';
  proc.stderr.on('data', (d) => { stderr += d.toString(); });
  let exited = null;
  proc.on('exit', (code, signal) => { exited = { code, signal }; });

  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 60; i += 1) {
    try {
      const r = await fetch(`${base}/api/salud`);
      if (r.ok) return { proc, base, getStderr: () => stderr, getExited: () => exited };
    } catch { /* arrancando */ }
    await dormir(250);
  }
  proc.kill();
  throw new Error(`Servidor no arrancó en puerto ${port}: ${stderr}`);
}

async function loginApi(base, email, password) {
  const r = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const b = await r.json();
  if (!b.token) throw new Error(`Login fallido ${email}: ${JSON.stringify(b)}`);
  return b.token;
}

function guardarPrueba(id, nombre, res) {
  const logFile = path.join(OUT_DIR, `04-${id.toLowerCase()}-${nombre}-2026-12-04.log`);
  const jsonFile = path.join(OUT_DIR, `${id.toLowerCase()}-${nombre}-2026-12-04.json`);
  const env = res.entorno;
  const lines = [
    '================================================================',
    `PRUEBA:        ${id} — ${res.titulo}`,
    `FECHA:         ${env.fecha}`,
    `MAQUINA:       ${env.maquina}`,
    `NODE:          ${env.node}`,
    `ULIMIT -n:     ${env.ulimit_n}`,
    `DATOS:         ${env.tamano_datos}`,
    `RESULTADO:     ${res.estado}`,
    '================================================================',
    '',
    ...res.lineasLog,
    '',
    `DEFECTOS DETECTADOS: ${res.defectos.length ? res.defectos.join(' | ') : 'Ninguno'}`,
  ];
  fs.writeFileSync(logFile, `${lines.join('\n')}\n`);
  fs.writeFileSync(jsonFile, JSON.stringify(res, null, 2));
  console.log(`[${res.estado}] ${id} (${res.titulo}) → ${path.relative(RAIZ, logFile)}`);
  return { logFile, jsonFile };
}

/* ======================== 1. CP-VOL-01: VOLUMEN DE DATOS ======================== */
async function pruebaVolumenDatos() {
  const { dbFile, uploadsDir } = await prepararCopiaBD('vol01');
  const tSeed0 = performance.now();
  const sdb = new DatabaseSync(dbFile);
  sdb.exec('PRAGMA synchronous = OFF; PRAGMA journal_mode = WAL;');
  const hash = bcrypt.hashSync('Volumen123', 4);
  const rolProd = sdb.prepare("SELECT idRol FROM roles WHERE nombreRol='PRODUCTOR'").get().idRol;
  const rolComp = sdb.prepare("SELECT idRol FROM roles WHERE nombreRol='COMPRADOR'").get().idRol;
  const cats = sdb.prepare('SELECT idCategoria FROM categorias').all().map((c) => c.idCategoria);

  sdb.exec('BEGIN');
  const insUsr = sdb.prepare('INSERT INTO usuarios (idRol, nombres, email, passwordHash, activo) VALUES (?, ?, ?, ?, 1)');
  const insProd = sdb.prepare('INSERT INTO productores (idUsuario, nombreEmprendimiento, region) VALUES (?, ?, ?)');
  const insComp = sdb.prepare('INSERT INTO compradores (idUsuario, direccionEntrega, ciudad) VALUES (?, ?, ?)');
  const prodIds = [];
  for (let i = 1; i <= 500; i += 1) {
    const idU = Number(insUsr.run(rolProd, `Productor Vol ${i}`, `prod-vol-${i}@test.pe`, hash).lastInsertRowid);
    const idP = Number(insProd.run(idU, `Taller Andino ${i}`, REGIONES[i % REGIONES.length]).lastInsertRowid);
    prodIds.push(idP);
  }
  for (let i = 1; i <= 4500; i += 1) {
    const idU = Number(insUsr.run(rolComp, `Comprador Vol ${i}`, `comp-vol-${i}@test.pe`, hash).lastInsertRowid);
    insComp.run(idU, `Av. Volumen ${i}`, 'Trujillo');
  }
  const insItem = sdb.prepare(
    'INSERT INTO productos (idProductor, idCategoria, nombre, descripcion, precioMinorista, precioMayorista, cantidadMinimaMayorista, stockActual, textoAlternativo, activo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
  );
  for (let i = 1; i <= 10000; i += 1) {
    const pMin = Number((15 + (i % 180) + 0.5).toFixed(2));
    const pMay = Number((pMin * 0.78).toFixed(2));
    const palabra = i % 20 === 0 ? 'artesania ancestral' : 'tejido tradicional';
    insItem.run(
      prodIds[i % prodIds.length], cats[i % cats.length],
      `Producto Vol ${String(i).padStart(5, '0')} ${i % 10 === 0 ? 'Torito' : 'Cerámica'}`,
      `Descripción detallada de ${palabra} lote ${i} elaborado a mano.`,
      pMin, pMay, 10, 500, `Imagen descriptiva del producto volumen ${i}`,
    );
  }
  sdb.exec('COMMIT');
  const seedMs = Math.round(performance.now() - tSeed0);

  const explainCat = sdb.prepare(`
    EXPLAIN QUERY PLAN
    SELECT p.idProducto, p.nombre FROM productos p
    JOIN productores pr ON pr.idProductor = p.idProductor
    JOIN usuarios u ON u.idUsuario = pr.idUsuario
    JOIN categorias c ON c.idCategoria = p.idCategoria
    WHERE p.activo = 1 AND u.activo = 1 AND c.activo = 1
    ORDER BY p.nombre, p.idProducto LIMIT 12 OFFSET 9984
  `).all();
  const explainSearch = sdb.prepare(`
    EXPLAIN QUERY PLAN
    SELECT p.idProducto, p.nombre FROM productos p
    JOIN productores pr ON pr.idProductor = p.idProductor
    JOIN usuarios u ON u.idUsuario = pr.idUsuario
    JOIN categorias c ON c.idCategoria = p.idCategoria
    WHERE p.activo = 1 AND u.activo = 1 AND c.activo = 1
      AND (LOWER(p.nombre) LIKE '%artesania%' OR LOWER(p.descripcion) LIKE '%artesania%')
    ORDER BY p.nombre, p.idProducto LIMIT 12 OFFSET 0
  `).all();
  const explainRegion = sdb.prepare(`
    EXPLAIN QUERY PLAN
    SELECT p.idProducto, p.nombre FROM productos p
    JOIN productores pr ON pr.idProductor = p.idProductor
    JOIN usuarios u ON u.idUsuario = pr.idUsuario
    JOIN categorias c ON c.idCategoria = p.idCategoria
    WHERE p.activo = 1 AND u.activo = 1 AND c.activo = 1
      AND pr.region = 'Cusco' AND p.precioMinorista >= 30 AND p.precioMinorista <= 120
    ORDER BY p.nombre, p.idProducto LIMIT 12 OFFSET 0
  `).all();
  const dbSizeMB = Number((fs.statSync(dbFile).size / 1048576).toFixed(2));
  sdb.close();

  const srv = await iniciarServidor(3751, dbFile, uploadsDir);
  try {
    const consultas = [
      { nombre: 'Primera página (pag=1)', ruta: '/api/productos?pagina=1&tamanoPagina=12' },
      { nombre: 'Página intermedia (pag=417)', ruta: '/api/productos?pagina=417&tamanoPagina=12' },
      { nombre: 'Última página (pag=834)', ruta: '/api/productos?pagina=834&tamanoPagina=12' },
      { nombre: 'Filtro región + rango precio', ruta: '/api/productos?region=Cusco&precioMin=30&precioMax=120' },
      { nombre: 'Búsqueda de texto (q=artesania)', ruta: '/api/productos?q=artesania' },
    ];
    const metricas = [];
    const lineasLog = [`Siembra completada en ${seedMs} ms · Tamaño BD SQLite: ${dbSizeMB} MB`];
    for (const c of consultas) {
      const tiempos = [];
      let errores = 0;
      let totalRecibido = 0;
      for (let i = 0; i < 30; i += 1) {
        const t0 = performance.now();
        const r = await fetch(`${srv.base}${c.ruta}`);
        const body = await r.json();
        tiempos.push(performance.now() - t0);
        if (r.status !== 200) errores += 1;
        totalRecibido = body.paginacion?.total ?? 0;
      }
      const m = {
        consulta: c.nombre, ruta: c.ruta, total: totalRecibido,
        p50_ms: percentil(tiempos, 0.5), p95_ms: percentil(tiempos, 0.95), max_ms: percentil(tiempos, 1),
        errores, cumple_2500ms: percentil(tiempos, 0.95) <= 2500 && errores === 0,
      };
      metricas.push(m);
      lineasLog.push(`  ${c.nombre.padEnd(34)} total=${String(totalRecibido).padStart(5)} · P50=${m.p50_ms} ms · P95=${m.p95_ms} ms · max=${m.max_ms} ms · err=${errores}`);
    }
    lineasLog.push('', 'EXPLAIN QUERY PLAN (catálogo paginado OFFSET 9984):');
    for (const r of explainCat) lineasLog.push(`  ${r.detail}`);
    lineasLog.push('EXPLAIN QUERY PLAN (búsqueda texto LIKE):');
    for (const r of explainSearch) lineasLog.push(`  ${r.detail}`);
    lineasLog.push('EXPLAIN QUERY PLAN (filtro región + precio):');
    for (const r of explainRegion) lineasLog.push(`  ${r.detail}`);

    const todoCumple = metricas.every((m) => m.cumple_2500ms);
    const tieneFullScan = [...explainCat, ...explainSearch, ...explainRegion].some((r) => /SCAN p|TEMP B-TREE/.test(r.detail));
    const defectos = [];
    if (!todoCumple) defectos.push('Latencia P95 superó 2 500 ms o hubo errores en catálogo con 10 000 productos');

    return guardarPrueba('CP-VOL-01', 'volumen-datos', {
      id: 'CP-VOL-01', titulo: 'Volumen de datos (10 000 productos, 5 000 usuarios)',
      entorno: entornoBase(`10 012 productos, 5 010 usuarios, BD ${dbSizeMB} MB`),
      seedMs, dbSizeMB, metricas, tieneFullScan,
      explain: { catalogoPaginado: explainCat, busquedaTexto: explainSearch, filtroRegionPrecio: explainRegion },
      estado: todoCumple ? 'APROBADO' : 'FALLIDO', defectos, lineasLog,
    });
  } finally {
    srv.proc.kill();
    await dormir(200);
    fs.rmSync(dbFile, { force: true });
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  }
}

/* ======================== 2. CP-VOL-02: CARRITO Y ORDEN GRANDES ======================== */
async function pruebaCarritoGrande() {
  const { dbFile, uploadsDir } = await prepararCopiaBD('vol02');
  const sdb = new DatabaseSync(dbFile);
  const idProd1 = sdb.prepare('SELECT idProductor FROM productores LIMIT 1').get().idProductor;
  const idCat1 = sdb.prepare('SELECT idCategoria FROM categorias LIMIT 1').get().idCategoria;
  sdb.exec('BEGIN');
  const ins = sdb.prepare(
    'INSERT INTO productos (idProductor, idCategoria, nombre, descripcion, precioMinorista, precioMayorista, cantidadMinimaMayorista, stockActual, textoAlternativo, activo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
  );
  const ids = [];
  for (let i = 1; i <= 200; i += 1) {
    const id = Number(ins.run(idProd1, idCat1, `Linea Carrito ${i}`, `Producto de prueba volumen línea ${i}`, 12.5, 10.0, 10, 500000, `Foto producto línea ${i}`).lastInsertRowid);
    ids.push(id);
  }
  sdb.exec('COMMIT');
  sdb.close();

  const srv = await iniciarServidor(3752, dbFile, uploadsDir);
  try {
    const tk = await loginApi(srv.base, 'comprador@aynimarket.pe', 'Comprador123');
    const authH = { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` };
    const lineasLog = [];
    const defectos = [];

    // Parte A: 200 líneas distintas × 2 u. cada una = 400 u. × S/ 12.50 = S/ 5 000.00 (MAYORISTA > S/ 300, com 5 % = S/ 250, liq = S/ 4 750, envío = S/ 20, total = S/ 5 020)
    const tAdd0 = performance.now();
    let addErrors = 0;
    for (const idP of ids) {
      const r = await fetch(`${srv.base}/api/carrito/items`, { method: 'POST', headers: authH, body: JSON.stringify({ idProducto: idP, cantidad: 2 }) });
      if (r.status !== 201) addErrors += 1;
    }
    const addMs = Number((performance.now() - tAdd0).toFixed(1));

    const tGet0 = performance.now();
    const rCart = await fetch(`${srv.base}/api/carrito`, { headers: authH });
    const cart = await rCart.json();
    const getMs = Number((performance.now() - tGet0).toFixed(1));

    const tChk0 = performance.now();
    const rChk = await fetch(`${srv.base}/api/ordenes/checkout`, {
      method: 'POST', headers: authH,
      body: JSON.stringify({ direccionEntrega: 'Av. Volumen 200', ciudad: 'Trujillo', telefono: '949246591' }),
    });
    const chk = await rChk.json();
    const chkMs = Number((performance.now() - tChk0).toFixed(1));
    const ordenA = chk.ordenes?.[0];
    const exactA = ordenA && ordenA.subtotal === 5000 && ordenA.montoComisionPlataforma === 250
      && ordenA.montoLiquidacionProductor === 4750 && ordenA.montoEnvio === 20 && ordenA.montoTotal === 5020;

    lineasLog.push(`Parte A (200 líneas distintas): add=${addMs} ms (err=${addErrors}), GET /carrito=${getMs} ms (${cart.items?.length} líneas), checkout=${chkMs} ms (HTTP ${rChk.status})`);
    lineasLog.push(`  Orden A: subtotal=${ordenA?.subtotal}, comision=${ordenA?.montoComisionPlataforma}, liq=${ordenA?.montoLiquidacionProductor}, envio=${ordenA?.montoEnvio}, total=${ordenA?.montoTotal}, exacto=${exactA}`);

    // Parte B1: cantidad 99 999 directa en POST /api/carrito/items
    const rDirect = await fetch(`${srv.base}/api/carrito/items`, {
      method: 'POST', headers: authH, body: JSON.stringify({ idProducto: ids[0], cantidad: 99999 }),
    });
    const bDirect = await rDirect.json();
    lineasLog.push(`Parte B1 (cantidad 99 999 directa): HTTP ${rDirect.status} → ${JSON.stringify(bDirect).slice(0, 180)}`);

    // Parte B2: cantidad 99 999 acumulada (9 × 10 000 + 9 999) + checkout
    const acumStatuses = [];
    for (let k = 0; k < 9; k += 1) {
      const r = await fetch(`${srv.base}/api/carrito/items`, { method: 'POST', headers: authH, body: JSON.stringify({ idProducto: ids[0], cantidad: 10000 }) });
      acumStatuses.push(r.status);
    }
    const rLast = await fetch(`${srv.base}/api/carrito/items`, { method: 'POST', headers: authH, body: JSON.stringify({ idProducto: ids[0], cantidad: 9999 }) });
    acumStatuses.push(rLast.status);
    const bAcum = await rLast.json();
    const cantEnCarrito = bAcum.items?.[0]?.cantidad;
    lineasLog.push(`Parte B2 (99 999 acumulada vía 10 POST de ≤10 000): statuses=${[...new Set(acumStatuses)]}, cantidadEnCarrito=${cantEnCarrito}`);

    const tChkB = performance.now();
    const rChkB = await fetch(`${srv.base}/api/ordenes/checkout`, {
      method: 'POST', headers: authH,
      body: JSON.stringify({ direccionEntrega: 'Av. Cantidad 99999', ciudad: 'Trujillo', telefono: '949246591' }),
    });
    const chkB = await rChkB.json();
    const chkBMs = Number((performance.now() - tChkB).toFixed(1));
    const ordenB = chkB.ordenes?.[0];
    // 99 999 × S/ 10.00 (mayorista) = 999 990.00; com 5 % = 49 999.50; liq = 949 990.50; envio = 20; total = 1 000 010.00
    const exactB = ordenB && ordenB.subtotal === 999990 && ordenB.montoComisionPlataforma === 49999.5
      && ordenB.montoLiquidacionProductor === 949990.5 && ordenB.montoTotal === 1000010;
    lineasLog.push(`  Checkout 99 999 u.: HTTP ${rChkB.status} (${chkBMs} ms) → subtotal=${ordenB?.subtotal}, comision=${ordenB?.montoComisionPlataforma}, liq=${ordenB?.montoLiquidacionProductor}, total=${ordenB?.montoTotal}, exacto=${exactB}`);

    if (cantEnCarrito === 99999 && rDirect.status === 400) {
      defectos.push('Inconsistencia de límite de cantidad en carrito: POST rechaza cantidad=99999 (>10 000) con 400, pero cartService.agregar() permite acumular 99 999 unidades mediante llamadas sucesivas sin validar el máximo de 10 000');
    }
    if (!exactA || !exactB) defectos.push('Error en cálculo exacto de totales o comisiones en orden grande');

    return guardarPrueba('CP-VOL-02', 'carrito-orden-grande', {
      id: 'CP-VOL-02', titulo: 'Carrito y orden grandes (200 líneas y cantidad 99 999)',
      entorno: entornoBase('200 líneas distintas + cantidad 99 999 (stock 500 000)'),
      parteA: { addMs, getMs, chkMs, httpStatus: rChk.status, orden: ordenA, exacto: exactA },
      parteB: { directStatus: rDirect.status, acumCantidad: cantEnCarrito, chkStatus: rChkB.status, chkMs: chkBMs, orden: ordenB, exacto: exactB },
      estado: defectos.length ? 'FALLIDO' : 'APROBADO', defectos, lineasLog,
    });
  } finally {
    srv.proc.kill();
    await dormir(200);
    fs.rmSync(dbFile, { force: true });
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  }
}

/* ======================== 3. CP-VOL-03: SOBREVENTA 200 COMPRADORES ======================== */
async function pruebaSobreventa200() {
  const { dbFile, uploadsDir } = await prepararCopiaBD('vol03');
  const sdb = new DatabaseSync(dbFile);
  const hash = bcrypt.hashSync('Concurrencia1', 4);
  const rolComp = sdb.prepare("SELECT idRol FROM roles WHERE nombreRol='COMPRADOR'").get().idRol;
  const retablo = sdb.prepare("SELECT idProducto, stockActual FROM productos WHERE nombre='Retablo Ayacuchano'").get();
  sdb.exec('BEGIN');
  const insU = sdb.prepare('INSERT INTO usuarios (idRol, nombres, email, passwordHash, activo) VALUES (?, ?, ?, ?, 1)');
  const insC = sdb.prepare('INSERT INTO compradores (idUsuario, direccionEntrega, ciudad) VALUES (?, ?, ?)');
  for (let i = 1; i <= 200; i += 1) {
    const idU = Number(insU.run(rolComp, `Comp Conc ${i}`, `conc-${i}@test.pe`, hash).lastInsertRowid);
    insC.run(idU, `Calle Conc ${i}`, 'Trujillo');
  }
  sdb.exec('COMMIT');
  sdb.close();

  const srv = await iniciarServidor(3753, dbFile, uploadsDir);
  try {
    const tokens = [];
    for (let i = 1; i <= 200; i += 1) {
      tokens.push(await loginApi(srv.base, `conc-${i}@test.pe`, 'Concurrencia1'));
    }
    // Cada uno de los 200 compradores agrega 1 Retablo Ayacuchano (stock inicial = 5)
    for (const tk of tokens) {
      const r = await fetch(`${srv.base}/api/carrito/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` },
        body: JSON.stringify({ idProducto: retablo.idProducto, cantidad: 1 }),
      });
      if (r.status !== 201) throw new Error(`Error agregando al carrito: ${r.status}`);
    }

    const t0 = performance.now();
    const estados = {};
    const errRed = {};
    await Promise.all(tokens.map(async (tk) => {
      try {
        const r = await fetch(`${srv.base}/api/ordenes/checkout`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` },
          body: JSON.stringify({ direccionEntrega: 'Jr. Pizarro 100', ciudad: 'Trujillo', telefono: '949246591' }),
        });
        await r.arrayBuffer();
        estados[r.status] = (estados[r.status] || 0) + 1;
      } catch (e) {
        const k = (e.cause && e.cause.code) || e.code || e.message;
        errRed[k] = (errRed[k] || 0) + 1;
      }
    }));
    const durMs = Number((performance.now() - t0).toFixed(1));

    const checkDb = new DatabaseSync(dbFile);
    const stockFinal = checkDb.prepare('SELECT stockActual FROM productos WHERE idProducto=?').get(retablo.idProducto).stockActual;
    const totalOrdenes = checkDb.prepare('SELECT COUNT(*) as n FROM ordenes_compra').get().n;
    const totalUnidades = checkDb.prepare('SELECT COALESCE(SUM(cantidad), 0) as s FROM detalle_orden WHERE idProducto=?').get(retablo.idProducto).s;
    const huerfanasOrden = checkDb.prepare('SELECT COUNT(*) as n FROM ordenes_compra o LEFT JOIN detalle_orden d ON d.idOrden = o.idOrden WHERE d.idDetalle IS NULL').get().n;
    const huerfanosDetalle = checkDb.prepare('SELECT COUNT(*) as n FROM detalle_orden d LEFT JOIN ordenes_compra o ON o.idOrden = d.idOrden WHERE o.idOrden IS NULL').get().n;
    checkDb.close();

    const defectos = [];
    if (stockFinal < 0) defectos.push(`Stock negativo detectado: ${stockFinal}`);
    if (totalOrdenes > 5 || totalUnidades > 5) defectos.push(`Sobreventa detectada: órdenes=${totalOrdenes}, unidades=${totalUnidades}`);
    if (huerfanasOrden > 0 || huerfanosDetalle > 0) defectos.push(`Órdenes huérfanas: ordenesSinDetalle=${huerfanasOrden}, detallesSinOrden=${huerfanosDetalle}`);
    if ((estados[500] || 0) > 0) defectos.push(`Hubo ${estados[500]} respuestas HTTP 500 durante el checkout concurrente`);

    const ok = defectos.length === 0 && stockFinal === 0 && totalOrdenes === 5 && totalUnidades === 5;
    const lineasLog = [
      `200 compradores concurrentes sobre Retablo Ayacuchano (stock inicial=5) ejecutados en ${durMs} ms`,
      `Estados HTTP: ${JSON.stringify(estados)} · Errores red: ${JSON.stringify(errRed)}`,
      `Verificación BD: stockFinal=${stockFinal}, totalOrdenes=${totalOrdenes}, totalUnidadesVendidas=${totalUnidades}`,
      `Integridad referencial: ordenesSinDetalle=${huerfanasOrden}, detallesSinOrden=${huerfanosDetalle}`,
      `Stderr servidor: ${srv.getStderr().trim().slice(0, 300) || '(vacío)'}`,
    ];

    return guardarPrueba('CP-VOL-03', 'sobreventa-200-concurrentes', {
      id: 'CP-VOL-03', titulo: 'Sobreventa con alta concurrencia (200 compradores / stock 5)',
      entorno: entornoBase('200 compradores simultáneos, 1 producto con stock 5'),
      durMs, estados, errRed, stockFinal, totalOrdenes, totalUnidades, huerfanasOrden, huerfanosDetalle,
      estado: ok ? 'APROBADO' : 'FALLIDO', defectos, lineasLog,
    });
  } finally {
    srv.proc.kill();
    await dormir(200);
    fs.rmSync(dbFile, { force: true });
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  }
}

/* ======================== 6. CP-VOL-06: COLISIÓN CÓDIGO DE ORDEN (20 000 ÓRDENES) ======================== */
async function pruebaColision20000() {
  const { dbFile, uploadsDir } = await prepararCopiaBD('vol06');
  // Subimos stock de Torito de Pucará a 100 000 y ejecutamos 20 000 checkouts reales contra el servicio/BD
  const sdb = new DatabaseSync(dbFile);
  sdb.prepare("UPDATE productos SET stockActual = 100000 WHERE nombre = 'Torito de Pucará'").run();
  const toritoId = sdb.prepare("SELECT idProducto FROM productos WHERE nombre = 'Torito de Pucará'").get().idProducto;
  const comprador = sdb.prepare("SELECT u.idUsuario, c.idComprador FROM usuarios u JOIN compradores c ON c.idUsuario=u.idUsuario WHERE u.email='comprador@aynimarket.pe'").get();
  sdb.close();

  // Usamos un subproceso aislado con Node 22 que importa orderService y cartService sobre dbFile (sin tocar src/)
  const workerScript = `
    process.env.DB_CLIENT = 'sqlite';
    process.env.SQLITE_FILE = ${JSON.stringify(dbFile)};
    process.env.NODE_ENV = 'test';
    const db = require('./src/db');
    const orderService = require('./src/services/orderService');
    const usuario = ${JSON.stringify({ idUsuario: comprador.idUsuario, idComprador: comprador.idComprador })};
    const entrega = { direccionEntrega: 'Av. Colision 123', ciudad: 'Trujillo', telefono: '949246591' };
    (async () => {
      let creadas = 0;
      let colisiones = 0;
      let otrosErrores = 0;
      const t0 = performance.now();
      for (let i = 0; i < 20000; i += 1) {
        await db('carrito_items').insert({ idComprador: usuario.idComprador, idProducto: ${toritoId}, cantidad: 1 });
        try {
          await orderService.checkout(usuario, entrega);
          creadas += 1;
        } catch (err) {
          if (/UNIQUE constraint failed: ordenes_compra\\.codigoOrden/i.test(err.message)) {
            colisiones += 1;
            await db('carrito_items').where({ idComprador: usuario.idComprador }).del();
          } else {
            otrosErrores += 1;
            await db('carrito_items').where({ idComprador: usuario.idComprador }).del();
          }
        }
      }
      const durMs = Math.round(performance.now() - t0);
      await db.destroy();
      console.log(JSON.stringify({ intentos: 20000, creadas, colisiones, otrosErrores, durMs }));
    })();
  `;
  const raw = execFileSync(process.execPath, ['-e', workerScript], {
    cwd: RAIZ, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024,
  }).trim();
  const stats = JSON.parse(raw.split('\n').pop());
  const N = 16777216; // 2^24 (3 bytes)
  const esperado20k = Number(((20000 * 19999) / (2 * N)).toFixed(2));
  const probAlMenosUna20k = Number(((1 - Math.exp(-esperado20k)) * 100).toFixed(4));
  const prob1150 = Number(((1 - Math.exp(-(1150 * 1149) / (2 * N))) * 100).toFixed(2));

  fs.rmSync(dbFile, { force: true });
  fs.rmSync(uploadsDir, { recursive: true, force: true });

  const defectos = stats.colisiones > 0
    ? [`DEF-13 confirmado a escala: ${stats.colisiones} colisiones reales de codigoOrden en 20 000 órdenes (${stats.creadas} creadas, ${stats.colisiones} fallos UNIQUE/500)`]
    : [];
  const lineasLog = [
    `Intentos de checkout: ${stats.intentos} en ${(stats.durMs / 1000).toFixed(2)} s`,
    `Órdenes creadas: ${stats.creadas} · Colisiones reales de codigoOrden (UNIQUE): ${stats.colisiones} · Otros errores: ${stats.otrosErrores}`,
    `Comparación teórica (3 bytes = 2^24 = 16 777 216 combinaciones/día):`,
    `  - Esperado en 20 000 órdenes: ${esperado20k} colisiones (P(≥1 colisión) = ${probAlMenosUna20k} %)`,
    `  - Referencia del informe (1 150 órdenes/día): P(≥1 colisión) = ${prob1150} % (~4 %)`,
    `  - Observado: ${stats.colisiones} colisiones → plenamente coherente con la paradoja del cumpleaños para 3 bytes aleatorios.`,
  ];

  return guardarPrueba('CP-VOL-06', 'colision-20000-ordenes', {
    id: 'CP-VOL-06', titulo: 'Colisión de código de orden a escala (20 000 órdenes)',
    entorno: entornoBase('20 000 intentos de checkout en el mismo día (espacio 2^24)'),
    ...stats, esperado20k, probAlMenosUna20k, prob1150,
    estado: stats.colisiones > 0 ? 'FALLIDO' : 'APROBADO', defectos, lineasLog,
  });
}

/* ======================== 7. CP-VOL-07: ARCHIVOS GRANDES ======================== */
async function pruebaArchivosGrandes() {
  const { dbFile, uploadsDir } = await prepararCopiaBD('vol07');
  const telFile = path.join(os.tmpdir(), `tel-vol07-${Date.now()}.jsonl`);
  const srv = await iniciarServidor(3757, dbFile, uploadsDir, telFile);
  try {
    const tk = await loginApi(srv.base, 'artesano@aynimarket.pe', 'Artesano123');
    const makePng = (bytes) => {
      const b = Buffer.alloc(bytes);
      PNG_HEADER.copy(b, 0);
      return b;
    };
    const subir = async (nombreProd, bytes) => {
      const fd = new FormData();
      fd.append('nombre', nombreProd);
      fd.append('descripcion', 'Producto de prueba de archivo grande con firma PNG válida.');
      fd.append('idCategoria', '1');
      fd.append('precioMinorista', '50');
      fd.append('stockActual', '10');
      fd.append('textoAlternativo', 'Fotografía de prueba de tamaño de imagen');
      fd.append('imagen', new Blob([makePng(bytes)], { type: 'image/png' }), 'img.png');
      const t0 = performance.now();
      try {
        const r = await fetch(`${srv.base}/api/productor/productos`, {
          method: 'POST', headers: { Authorization: `Bearer ${tk}` }, body: fd,
        });
        const txt = await r.text();
        return { status: r.status, ms: Number((performance.now() - t0).toFixed(1)), body: txt.slice(0, 180) };
      } catch (e) {
        return { status: 0, ms: Number((performance.now() - t0).toFixed(1)), error: (e.cause && e.cause.code) || e.message };
      }
    };

    const MB = 1024 * 1024;
    const r2m = await subir('Imagen 2MB exactos', 2 * MB);
    const r2m1 = await subir('Imagen 2MB + 1B', 2 * MB + 1);
    const r10m = await subir('Imagen 10MB', 10 * MB);
    const r50m = await subir('Imagen 50MB', 50 * MB);

    const tConc0 = performance.now();
    const conc = await Promise.all(Array.from({ length: 20 }, (_, i) => subir(`Conc 2MB #${i + 1}`, 2 * MB)));
    const concMs = Number((performance.now() - tConc0).toFixed(1));
    const concEstados = {};
    for (const c of conc) concEstados[c.status] = (concEstados[c.status] || 0) + 1;

    await dormir(2200);
    const saludPost = (await fetch(`${srv.base}/api/salud`)).status;
    let memPico = null;
    if (fs.existsSync(telFile)) {
      const rows = fs.readFileSync(telFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
      memPico = rows.reduce((best, r) => (!best || r.rssMB > best.rssMB ? r : best), null);
    }

    const defectos = [];
    if (r2m.status !== 201) defectos.push(`Imagen exacta de 2 MB no dio 201 (dio ${r2m.status})`);
    for (const [etq, r] of [['2 MB + 1 B', r2m1], ['10 MB', r10m], ['50 MB', r50m]]) {
      if (![400, 413].includes(r.status)) defectos.push(`Imagen ${etq} respondió ${r.status} en lugar de 400/413`);
    }
    if ((concEstados[201] || 0) !== 20) defectos.push(`20 subidas simultáneas de 2 MB: estados ${JSON.stringify(concEstados)}`);
    if (saludPost !== 200 || srv.getExited()) defectos.push('El servidor cayó tras las subidas grandes');

    const lineasLog = [
      `2 MB exactos (2 097 152 B): HTTP ${r2m.status} (${r2m.ms} ms)`,
      `2 MB + 1 byte (2 097 153 B): HTTP ${r2m1.status} (${r2m1.ms} ms) → ${r2m1.body || r2m1.error}`,
      `10 MB (10 485 760 B):        HTTP ${r10m.status} (${r10m.ms} ms) → ${r10m.body || r10m.error}`,
      `50 MB (52 428 800 B):        HTTP ${r50m.status} (${r50m.ms} ms) → ${r50m.body || r50m.error}`,
      `20 subidas simultáneas de 2 MB: estados=${JSON.stringify(concEstados)} en ${concMs} ms`,
      `Salud post-prueba: HTTP ${saludPost} · Servidor caído: ${srv.getExited() ? 'SÍ' : 'no'}`,
      `Pico de memoria servidor: ${memPico ? `RSS ${memPico.rssMB} MB, HeapUsed ${memPico.heapUsedMB} MB` : 'n/d'}`,
    ];

    return guardarPrueba('CP-VOL-07', 'archivos-grandes', {
      id: 'CP-VOL-07', titulo: 'Archivos grandes (2 MB, 2 MB+1B, 10 MB, 50 MB y 20×2 MB concurrentes)',
      entorno: entornoBase('Imágenes PNG 2 MB, 2 MB+1B, 10 MB, 50 MB + 20 subidas concurrentes de 2 MB'),
      casos: { exact2MB: r2m, over1B: r2m1, tenMB: r10m, fiftyMB: r50m, conc20x2MB: { estados: concEstados, durMs: concMs } },
      saludPost, memPico,
      estado: defectos.length ? 'FALLIDO' : 'APROBADO', defectos, lineasLog,
    });
  } finally {
    srv.proc.kill();
    fs.rmSync(telFile, { force: true });
    await dormir(200);
    fs.rmSync(dbFile, { force: true });
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  }
}

/* ======================== 8. CP-VOL-08: ENTRADAS GRANDES Y 10 000 REGISTROS ======================== */
async function pruebaEntradasGrandes() {
  const { dbFile, uploadsDir } = await prepararCopiaBD('vol08');
  const srv = await iniciarServidor(3758, dbFile, uploadsDir);
  try {
    const lineasLog = [];
    const defectos = [];

    // 8a. Búsqueda de 1 MB en querystring (raw http request para capturar 431/400/cierre real)
    const rQuery1MB = await new Promise((resolve) => {
      const req = http.request({ hostname: '127.0.0.1', port: 3758, path: `/api/productos?q=${'a'.repeat(1024 * 1024)}`, method: 'GET' }, (res) => {
        res.resume();
        resolve({ status: res.statusCode, msg: res.statusMessage });
      });
      req.on('error', (e) => resolve({ status: 0, error: e.code || e.message }));
      req.end();
    });
    lineasLog.push(`8a. Búsqueda de 1 MB (GET /api/productos?q=1MB): ${JSON.stringify(rQuery1MB)}`);

    // 8b. JSON con 100 000 elementos
    const arr100k = JSON.stringify({ email: 'a@a.pe', password: 'x', extra: Array.from({ length: 100000 }, (_, i) => i) });
    const rJson100k = await fetch(`${srv.base}/api/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: arr100k,
    });
    const bJson100k = await rJson100k.text();
    lineasLog.push(`8b. JSON con 100 000 elementos (${(arr100k.length / 1024).toFixed(1)} KB): HTTP ${rJson100k.status} → ${bJson100k.slice(0, 160)}`);
    if (rJson100k.status >= 500) defectos.push(`JSON de 100 000 elementos respondió HTTP ${rJson100k.status} en lugar de 413 (reproduce DEF-11)`);

    // 8c. Cadenas Unicode/emoji de 50 000 caracteres
    // Nota: 50 000 emojis/Unicode ocupan ~150 KB UTF-8 (> 100 KB límite JSON) → probamos 50 000 chars BMP (ñáéíóú = ~100 KB) y 50 000 emojis (~200 KB)
    const uni50k = '🎉🚀ñáéíóú'.repeat(5000); // 40 000 code points / ~50 000 UTF-16 code units, ~120 KB UTF-8
    const rUniReg = await fetch(`${srv.base}/api/auth/registro`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rol: 'COMPRADOR', nombres: uni50k, email: 'uni@test.pe', password: 'Password1' }),
    });
    const bUniReg = await rUniReg.text();
    const uni20k = '🎉ñ'.repeat(10000); // ~60 KB UTF-8 (pasa el límite de 100 KB para probar Zod max(120))
    const rUniZod = await fetch(`${srv.base}/api/auth/registro`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rol: 'COMPRADOR', nombres: uni20k, email: 'uni2@test.pe', password: 'Password1' }),
    });
    const bUniZod = await rUniZod.text();
    lineasLog.push(`8c. Unicode/emoji 50 000 chars (${Buffer.byteLength(uni50k)} B UTF-8): HTTP ${rUniReg.status} → ${bUniReg.slice(0, 150)}`);
    lineasLog.push(`8c-bis. Unicode/emoji 20 000 chars (${Buffer.byteLength(uni20k)} B UTF-8, <100 KB): HTTP ${rUniZod.status} → ${bUniZod.slice(0, 150)}`);
    if (rUniReg.status >= 500) defectos.push(`Cadena Unicode/emoji de 50 000 chars respondió HTTP ${rUniReg.status} (DEF-11: excede 100 KB UTF-8 y responde 500 en lugar de 413)`);
    if (rUniZod.status >= 500) defectos.push(`Cadena Unicode/emoji <100 KB respondió HTTP ${rUniZod.status}`);

    // 8d. 10 000 registros simultáneos con el mismo correo (oleadas concurrentes de 200 × 50 = 10 000 para no bloquear memoria local)
    const estadosReg = {};
    const errRedReg = {};
    const tReg0 = performance.now();
    const bodyDup = JSON.stringify({ rol: 'COMPRADOR', nombres: 'Duplicado Masivo', email: 'masivo-igual@test.pe', password: 'Password1' });
    for (let ola = 0; ola < 50; ola += 1) {
      await Promise.all(Array.from({ length: 200 }, async () => {
        try {
          const r = await fetch(`${srv.base}/api/auth/registro`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: bodyDup,
          });
          await r.arrayBuffer();
          estadosReg[r.status] = (estadosReg[r.status] || 0) + 1;
        } catch (e) {
          const k = (e.cause && e.cause.code) || e.code || e.message;
          errRedReg[k] = (errRedReg[k] || 0) + 1;
        }
      }));
    }
    const regMs = Number((performance.now() - tReg0).toFixed(1));
    const checkDb = new DatabaseSync(dbFile);
    const cuentasCreadas = checkDb.prepare("SELECT COUNT(*) as n FROM usuarios WHERE email='masivo-igual@test.pe'").get().n;
    checkDb.close();
    const saludPost = (await fetch(`${srv.base}/api/salud`)).status;

    lineasLog.push(`8d. 10 000 registros simultáneos con mismo correo (50 oleadas × 200): ${regMs} ms`);
    lineasLog.push(`    Estados HTTP: ${JSON.stringify(estadosReg)} · Errores red: ${JSON.stringify(errRedReg)} · Cuentas creadas en BD: ${cuentasCreadas} · Salud post: ${saludPost}`);
    if ((estadosReg[500] || 0) > 0) {
      defectos.push(`Condición de carrera TOCTOU en registro concurrente: ${estadosReg[500]} peticiones respondieron HTTP 500 (UNIQUE constraint failed: usuarios.email) en lugar de 409 EMAIL_DUPLICADO`);
    }

    return guardarPrueba('CP-VOL-08', 'entradas-grandes', {
      id: 'CP-VOL-08', titulo: 'Entradas grandes (1 MB query, 100k JSON, 50k Unicode/emoji, 10 000 registros mismo correo)',
      entorno: entornoBase('1 MB query, 100 000 elementos JSON, 50 000 chars Unicode/emoji, 10 000 registros concurrentes'),
      query1MB: rQuery1MB, json100k: { status: rJson100k.status }, unicode50k: { status: rUniReg.status }, unicode20k: { status: rUniZod.status },
      registro10k: { durMs: regMs, estados: estadosReg, errRed: errRedReg, cuentasCreadas, saludPost },
      estado: defectos.length ? 'FALLIDO' : 'APROBADO', defectos, lineasLog,
    });
  } finally {
    srv.proc.kill();
    await dormir(200);
    fs.rmSync(dbFile, { force: true });
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  }
}

/* ======================== 9. CP-VOL-09: CRECIMIENTO DE AUDITORÍA (50 000 REGISTROS) ======================== */
async function pruebaAuditoria50000() {
  const { dbFile, uploadsDir } = await prepararCopiaBD('vol09');
  const sdb = new DatabaseSync(dbFile);
  sdb.exec('PRAGMA synchronous = OFF; PRAGMA journal_mode = WAL;');
  const prodIds = sdb.prepare('SELECT idProducto FROM productos').all().map((r) => r.idProducto);
  const usrIds = sdb.prepare('SELECT idUsuario FROM usuarios').all().map((r) => r.idUsuario);
  const tSeed0 = performance.now();
  sdb.exec('BEGIN');
  const ins = sdb.prepare('INSERT INTO auditoria_productos (idProducto, idUsuario, campo, valorAnterior, valorNuevo, motivo) VALUES (?, ?, ?, ?, ?, ?)');
  for (let i = 1; i <= 50000; i += 1) {
    ins.run(prodIds[i % prodIds.length], usrIds[i % usrIds.length], i % 2 === 0 ? 'stockActual' : 'precioMinorista', String(100 + (i % 50)), String(99 + (i % 50)), `Evento volumen ${i}`);
  }
  sdb.exec('COMMIT');
  const seedMs = Math.round(performance.now() - tSeed0);
  const dbSizeMB = Number((fs.statSync(dbFile).size / 1048576).toFixed(2));

  // Medición de consulta por usuario + EXPLAIN QUERY PLAN (no hay índice en idUsuario ni endpoint de filtro por usuario)
  const targetUser = usrIds[0];
  const tiemposUsr = [];
  for (let i = 0; i < 30; i += 1) {
    const t0 = performance.now();
    sdb.prepare('SELECT a.idAuditoria, p.nombre, u.nombres, a.campo, a.valorAnterior, a.valorNuevo FROM auditoria_productos a JOIN productos p ON p.idProducto=a.idProducto JOIN usuarios u ON u.idUsuario=a.idUsuario WHERE a.idUsuario=? ORDER BY a.idAuditoria DESC LIMIT 200').all(targetUser);
    tiemposUsr.push(performance.now() - t0);
  }
  const explainUsr = sdb.prepare('EXPLAIN QUERY PLAN SELECT a.idAuditoria FROM auditoria_productos a WHERE a.idUsuario=? ORDER BY a.idAuditoria DESC LIMIT 200').all(targetUser);
  const explainGen = sdb.prepare('EXPLAIN QUERY PLAN SELECT a.idAuditoria FROM auditoria_productos a ORDER BY a.idAuditoria DESC LIMIT 200').all();
  sdb.close();

  const srv = await iniciarServidor(3759, dbFile, uploadsDir);
  try {
    const tkAdmin = await loginApi(srv.base, 'admin@aynimarket.pe', 'Admin1234');
    const hdr = { Authorization: `Bearer ${tkAdmin}` };
    const medirApi = async (ruta) => {
      const ts = [];
      let filas = 0;
      let err = 0;
      for (let i = 0; i < 30; i += 1) {
        const t0 = performance.now();
        const r = await fetch(`${srv.base}${ruta}`, { headers: hdr });
        const b = await r.json();
        ts.push(performance.now() - t0);
        if (r.status !== 200) err += 1;
        else filas = b.length;
      }
      return { ruta, filas, p50_ms: percentil(ts, 0.5), p95_ms: percentil(ts, 0.95), max_ms: percentil(ts, 1), errores: err };
    };
    const mGen = await medirApi('/api/admin/auditoria');
    const mProd = await medirApi(`/api/admin/auditoria?idProducto=${prodIds[0]}`);
    // Probar también si la API ignora idUsuario como filtro (consulta por usuario)
    const rApiUsr = await fetch(`${srv.base}/api/admin/auditoria?idUsuario=${targetUser}`, { headers: hdr });
    const bApiUsr = await rApiUsr.json();
    const usuariosDistintos = new Set(bApiUsr.map((x) => x.email)).size;

    const mUsrSql = { p50_ms: percentil(tiemposUsr, 0.5), p95_ms: percentil(tiemposUsr, 0.95), max_ms: percentil(tiemposUsr, 1) };
    const defectos = [];
    if (usuariosDistintos > 1) {
      defectos.push(`GET /api/admin/auditoria ignora el filtro por usuario (?idUsuario=${targetUser} devolvió ${usuariosDistintos} usuarios distintos) y la tabla auditoria_productos no tiene índice en idUsuario ni paginación más allá de 200 filas`);
    }
    if (mGen.p95_ms > 2500 || mProd.p95_ms > 2500 || mUsrSql.p95_ms > 2500) {
      defectos.push('Latencia P95 de auditoría superó 2 500 ms');
    }

    const lineasLog = [
      `Siembra de 50 000 registros en auditoria_productos: ${seedMs} ms · Tamaño BD: ${dbSizeMB} MB`,
      `GET /api/admin/auditoria (general, límite fijo 200):   filas=${mGen.filas} · P50=${mGen.p50_ms} ms · P95=${mGen.p95_ms} ms · max=${mGen.max_ms} ms`,
      `GET /api/admin/auditoria?idProducto=${prodIds[0]}:               filas=${mProd.filas} · P50=${mProd.p50_ms} ms · P95=${mProd.p95_ms} ms · max=${mProd.max_ms} ms`,
      `Consulta SQL por idUsuario=${targetUser} (LIMIT 200):        P50=${mUsrSql.p50_ms} ms · P95=${mUsrSql.p95_ms} ms · max=${mUsrSql.max_ms} ms`,
      `GET /api/admin/auditoria?idUsuario=${targetUser}:             HTTP ${rApiUsr.status}, filas=${bApiUsr.length}, usuariosDistintos=${usuariosDistintos} (filtro ignorado por la API)`,
      `EXPLAIN general: ${explainGen.map((x) => x.detail).join(' | ')}`,
      `EXPLAIN por idUsuario: ${explainUsr.map((x) => x.detail).join(' | ')}`,
    ];

    return guardarPrueba('CP-VOL-09', 'crecimiento-auditoria', {
      id: 'CP-VOL-09', titulo: 'Crecimiento de auditoría (50 000 registros)',
      entorno: entornoBase(`50 000 registros en auditoria_productos, BD ${dbSizeMB} MB`),
      seedMs, dbSizeMB, mGen, mProd, mUsrSql, usuariosDistintosConFiltroApi: usuariosDistintos,
      explain: { general: explainGen, porUsuario: explainUsr },
      estado: defectos.length ? 'FALLIDO' : 'APROBADO', defectos, lineasLog,
    });
  } finally {
    srv.proc.kill();
    await dormir(200);
    fs.rmSync(dbFile, { force: true });
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  }
}

(async () => {
  console.log(`=== Suite de pruebas GRANDES (Node ${process.version}, ulimit -n ${ulimitN()}) ===`);
  const resultados = [];
  resultados.push(await pruebaVolumenDatos());
  resultados.push(await pruebaCarritoGrande());
  resultados.push(await pruebaSobreventa200());
  resultados.push(await pruebaColision20000());
  resultados.push(await pruebaArchivosGrandes());
  resultados.push(await pruebaEntradasGrandes());
  resultados.push(await pruebaAuditoria50000());
  fs.writeFileSync(path.join(REP_DIR, 'volumen-resumen.json'), JSON.stringify({ fecha: new Date().toISOString(), pruebas: resultados }, null, 2));
  console.log('\nSuite volumen completada → reports/volumen-resumen.json');
})();
