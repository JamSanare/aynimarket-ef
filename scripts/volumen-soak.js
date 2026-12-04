'use strict';
/**
 * CP-VOL-04 · Carga sostenida (SOAK): 100 usuarios virtuales durante 30 minutos
 * con lectura de catálogo y compras reales.
 * Registra cada 30 s: latencia P95, errores, process.memoryUsage() del servidor y tamaño de BD.
 * Uso: ulimit -n 10240 && npm run test:soak
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execSync } = require('child_process');
const { DatabaseSync } = require('node:sqlite');
const knex = require('knex');
const bcrypt = require('bcryptjs');

const RAIZ = path.join(__dirname, '..');
const OUT_DIR = path.join(RAIZ, 'evidencias-capturas', '04-carga-estres-sobrecarga');
const REP_DIR = path.join(RAIZ, 'reports');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(REP_DIR, { recursive: true });

const PORT = Number(process.env.SOAK_PORT || 3764);
const BASE = `http://127.0.0.1:${PORT}`;
const MINUTOS = Number(process.env.SOAK_MINUTOS || 30);
const TOTAL_MS = MINUTOS * 60 * 1000;
const INTERVALO_MS = 30 * 1000;
const LECTORES = 90;
const COMPRADORES = 10; // 90 lectura + 10 compra = 100 usuarios virtuales simultáneos
const RUTAS = ['/api/productos', '/api/productos?q=torito', '/api/productos?region=Cusco', '/api/productos/3'];
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

function ulimitN() {
  try { return execSync('ulimit -n', { shell: '/bin/bash', encoding: 'utf8' }).trim(); } catch { return 'desconocido'; }
}
function percentil(vals, q) {
  if (!vals.length) return null;
  const s = [...vals].sort((a, b) => a - b);
  return Number(s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(1));
}

(async () => {
  const dbFile = path.join(os.tmpdir(), `aynimarket-soak-${Date.now()}.sqlite`);
  const uploadsDir = path.join(os.tmpdir(), `aynimarket-soak-up-${Date.now()}`);
  const telFile = path.join(os.tmpdir(), `aynimarket-soak-tel-${Date.now()}.jsonl`);
  fs.mkdirSync(uploadsDir, { recursive: true });

  const k = knex({ ...require(path.join(RAIZ, 'knexfile')), connection: { filename: dbFile } });
  await k.migrate.latest();
  await k.seed.run();
  await k.destroy();

  const sdb = new DatabaseSync(dbFile);
  sdb.prepare('UPDATE productos SET stockActual = 1000000').run();
  const prodIds = sdb.prepare('SELECT idProducto FROM productos LIMIT 4').all().map((r) => r.idProducto);
  const hash = bcrypt.hashSync('Soak12345', 4);
  const rolComp = sdb.prepare("SELECT idRol FROM roles WHERE nombreRol='COMPRADOR'").get().idRol;
  sdb.exec('BEGIN');
  const insU = sdb.prepare('INSERT INTO usuarios (idRol, nombres, email, passwordHash, activo) VALUES (?, ?, ?, ?, 1)');
  const insC = sdb.prepare('INSERT INTO compradores (idUsuario, direccionEntrega, ciudad) VALUES (?, ?, ?)');
  for (let i = 1; i <= COMPRADORES; i += 1) {
    const idU = Number(insU.run(rolComp, `Comprador Soak ${i}`, `soak-${i}@test.pe`, hash).lastInsertRowid);
    insC.run(idU, `Av. Soak ${i}`, 'Trujillo');
  }
  sdb.exec('COMMIT');
  sdb.close();

  const srv = spawn(process.execPath, [path.join(__dirname, 'volumen-server-wrapper.js')], {
    env: {
      ...process.env, PORT: String(PORT), SQLITE_FILE: dbFile, UPLOADS_DIR: uploadsDir,
      TELEMETRY_FILE: telFile, TELEMETRY_MS: String(INTERVALO_MS),
      RATE_LIMIT: 'off', NO_PROXY: 'localhost,127.0.0.1,::1',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let stderrSrv = '';
  srv.stderr.on('data', (d) => { if (stderrSrv.length < 4000) stderrSrv += d.toString(); });
  let caido = null;
  srv.on('exit', (code, signal) => { caido = { code, signal }; });

  try {
    for (let i = 0; i < 60; i += 1) {
      try { if ((await fetch(`${BASE}/api/salud`)).ok) break; } catch { /* arrancando */ }
      await dormir(250);
    }

    const tokens = [];
    for (let i = 1; i <= COMPRADORES; i += 1) {
      const r = await fetch(`${BASE}/api/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: `soak-${i}@test.pe`, password: 'Soak12345' }),
      });
      tokens.push((await r.json()).token);
    }

    const inicio = Date.now();
    const fin = inicio + TOTAL_MS;
    let winTiempos = [];
    let winOk = 0;
    let win5xx = 0;
    let winRed = 0;
    let winCheckouts = 0;
    let totalPet = 0;
    let total5xx = 0;
    let totalRed = 0;
    let totalCheckouts = 0;
    const muestras = [];
    const logLines = [
      '================================================================',
      `PRUEBA:        CP-VOL-04 — Carga sostenida (SOAK: 100 VU × ${MINUTOS} min)`,
      `FECHA:         ${new Date().toISOString()}`,
      `MAQUINA:       ${os.cpus()[0]?.model || os.arch()} / ${os.type()} ${os.release()}`,
      `NODE:          ${process.version}`,
      `ULIMIT -n:     ${ulimitN()}`,
      `DATOS:         BD SQLite temporal (${LECTORES} lectores + ${COMPRADORES} compradores, stock 1 000 000)`,
      '================================================================',
      '',
      'Min   | Pet/30s | P95(ms) | 5xx | Red | RSS(MB) | Heap(MB) | BD(MB)  | Checkouts',
      '------|---------|---------|-----|-----|---------|----------|---------|----------',
    ];
    console.log(logLines.join('\n'));

    const registrarMuestra = () => {
      const elapsedMin = ((Date.now() - inicio) / 60000).toFixed(1);
      const p95 = percentil(winTiempos, 0.95) ?? 0;
      const petWin = winOk + win5xx + winRed;
      let mem = { rssMB: 0, heapUsedMB: 0, dbSizeMB: 0 };
      try {
        const lines = fs.readFileSync(telFile, 'utf8').trim().split('\n').filter(Boolean);
        if (lines.length) mem = JSON.parse(lines[lines.length - 1]);
      } catch { /* sin muestra aún */ }
      try { mem.dbSizeMB = Number((fs.statSync(dbFile).size / 1048576).toFixed(2)); } catch { /* noop */ }
      const m = {
        min: Number(elapsedMin), pet30s: petWin, p95_ms: p95, err5xx: win5xx, errRed: winRed,
        rssMB: mem.rssMB, heapUsedMB: mem.heapUsedMB, dbSizeMB: mem.dbSizeMB, checkouts30s: winCheckouts,
      };
      muestras.push(m);
      const row = `${String(elapsedMin).padStart(5)} | ${String(petWin).padStart(7)} | ${String(p95).padStart(7)} | ${String(win5xx).padStart(3)} | ${String(winRed).padStart(3)} | ${String(mem.rssMB).padStart(7)} | ${String(mem.heapUsedMB).padStart(8)} | ${String(mem.dbSizeMB).padStart(7)} | ${String(winCheckouts).padStart(9)}`;
      logLines.push(row);
      console.log(row);
      winTiempos = []; winOk = 0; win5xx = 0; winRed = 0; winCheckouts = 0;
    };

    const sampler = setInterval(registrarMuestra, INTERVALO_MS);

    const lector = async () => {
      while (Date.now() < fin) {
        const ruta = RUTAS[Math.floor(Math.random() * RUTAS.length)];
        const t0 = performance.now();
        try {
          const r = await fetch(BASE + ruta, { signal: AbortSignal.timeout(15000) });
          await r.arrayBuffer();
          winTiempos.push(performance.now() - t0);
          totalPet += 1;
          if (r.status === 200) winOk += 1; else if (r.status >= 500) { win5xx += 1; total5xx += 1; }
        } catch {
          winTiempos.push(performance.now() - t0);
          totalPet += 1; winRed += 1; totalRed += 1;
        }
        await dormir(500 + Math.random() * 400);
      }
    };

    const comprador = async (tk) => {
      const hdr = { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` };
      const entrega = JSON.stringify({ direccionEntrega: 'Av. Soak 456', ciudad: 'Trujillo', telefono: '949246591' });
      while (Date.now() < fin) {
        const idProducto = prodIds[Math.floor(Math.random() * prodIds.length)];
        const t0 = performance.now();
        try {
          const r1 = await fetch(`${BASE}/api/carrito/items`, { method: 'POST', headers: hdr, body: JSON.stringify({ idProducto, cantidad: 1 }), signal: AbortSignal.timeout(15000) });
          await r1.arrayBuffer();
          const r2 = await fetch(`${BASE}/api/ordenes/checkout`, { method: 'POST', headers: hdr, body: entrega, signal: AbortSignal.timeout(15000) });
          await r2.arrayBuffer();
          winTiempos.push(performance.now() - t0);
          totalPet += 2;
          if (r1.status === 201 && r2.status === 201) { winOk += 2; winCheckouts += 1; totalCheckouts += 1; }
          else {
            if (r1.status >= 500) { win5xx += 1; total5xx += 1; } else if (r1.status < 400) winOk += 1;
            if (r2.status >= 500) { win5xx += 1; total5xx += 1; } else if (r2.status < 400) winOk += 1;
          }
        } catch {
          winTiempos.push(performance.now() - t0);
          totalPet += 1; winRed += 1; totalRed += 1;
        }
        await dormir(1000 + Math.random() * 500);
      }
    };

    await Promise.all([
      ...Array.from({ length: LECTORES }, lector),
      ...tokens.map(comprador),
    ]);
    clearInterval(sampler);
    registrarMuestra();

    const primeras = muestras.slice(0, Math.min(10, muestras.length));
    const ultimas = muestras.slice(-Math.min(10, muestras.length));
    const prom = (arr, k) => Number((arr.reduce((a, x) => a + x[k], 0) / Math.max(1, arr.length)).toFixed(2));
    const p95Inicio = prom(primeras, 'p95_ms');
    const p95Fin = prom(ultimas, 'p95_ms');
    const heapInicio = prom(primeras, 'heapUsedMB');
    const heapFin = prom(ultimas, 'heapUsedMB');
    const rssInicio = prom(primeras, 'rssMB');
    const rssFin = prom(ultimas, 'rssMB');
    const dbFin = muestras[muestras.length - 1]?.dbSizeMB ?? 0;
    const tasaErr = totalPet ? Number((((total5xx + totalRed) / totalPet) * 100).toFixed(4)) : 0;

    const fugaMemoria = rssFin > rssInicio * 2.0 && (rssFin - rssInicio) > 150;
    const degradacionLat = p95Fin > 2500 || (p95Inicio > 0 && p95Fin > p95Inicio * 3 && p95Fin > 100);
    const defectos = [];
    if (caido) defectos.push(`El servidor se cayó durante el soak: ${JSON.stringify(caido)}`);
    if (total5xx > 0) defectos.push(`Se registraron ${total5xx} respuestas HTTP 500 en ${totalCheckouts} compras durante los ${MINUTOS} min (colisiones de codigoOrden DEF-13 u otro error 5xx)`);
    if (fugaMemoria) defectos.push(`Posible fuga de memoria: RSS pasó de ${rssInicio} MB a ${rssFin} MB`);
    if (degradacionLat) defectos.push(`Degradación de latencia: P95 pasó de ${p95Inicio} ms a ${p95Fin} ms`);
    if (tasaErr >= 1) defectos.push(`Tasa de error global ${tasaErr} % ≥ 1 %`);

    const resumen = {
      id: 'CP-VOL-04',
      titulo: `Carga sostenida (SOAK: 100 VU × ${MINUTOS} min)`,
      entorno: {
        fecha: new Date().toISOString(),
        maquina: `${os.cpus()[0]?.model || os.arch()} / ${os.type()} ${os.release()}`,
        node: process.version, ulimit_n: ulimitN(),
        tamano_datos: `100 VU (${LECTORES} lectores + ${COMPRADORES} compradores) × ${MINUTOS} min, BD final ${dbFin} MB`,
      },
      totales: { peticiones: totalPet, checkoutsExitosos: totalCheckouts, err5xx: total5xx, errRed: totalRed, tasaErrPct: tasaErr },
      tendencia: { p95Inicio, p95Fin, heapInicio, heapFin, rssInicio, rssFin, dbFin },
      fugaMemoria, degradacionLat, servidorCaido: caido,
      muestras,
      estado: defectos.length ? 'FALLIDO' : 'APROBADO',
      defectos,
    };

    logLines.push(
      '',
      `RESUMEN SOAK (${MINUTOS} min):`,
      `  Peticiones totales: ${totalPet} · Checkouts exitosos: ${totalCheckouts} · 5xx: ${total5xx} · Red: ${totalRed} · Tasa error: ${tasaErr} %`,
      `  Tendencia P95: inicio ${p95Inicio} ms → fin ${p95Fin} ms (degradación=${degradacionLat})`,
      `  Tendencia Memoria: RSS ${rssInicio} → ${rssFin} MB · Heap ${heapInicio} → ${heapFin} MB (fuga=${fugaMemoria}) · BD final: ${dbFin} MB`,
      `  Servidor caído: ${caido ? JSON.stringify(caido) : 'no'}`,
      `RESULTADO: ${resumen.estado}`,
      `DEFECTOS: ${defectos.length ? defectos.join(' | ') : 'Ninguno'}`,
    );

    const logPath = path.join(OUT_DIR, '04-cp-vol-04-soak-30min-2026-12-04.log');
    const jsonPath = path.join(OUT_DIR, 'cp-vol-04-soak-30min-2026-12-04.json');
    fs.writeFileSync(logPath, `${logLines.join('\n')}\n`);
    fs.writeFileSync(jsonPath, JSON.stringify(resumen, null, 2));
    fs.writeFileSync(path.join(REP_DIR, 'soak-resumen.json'), JSON.stringify(resumen, null, 2));
    console.log(`\nSOAK completado (${resumen.estado}) → ${path.relative(RAIZ, logPath)}`);
  } finally {
    srv.kill();
    await dormir(200);
    fs.rmSync(dbFile, { force: true });
    fs.rmSync(uploadsDir, { recursive: true, force: true });
    fs.rmSync(telFile, { force: true });
  }
})();
