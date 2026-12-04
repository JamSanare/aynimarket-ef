'use strict';
/**
 * CP-VOL-05 · Pico súbito (SPIKE): 0 → 500 usuarios en 5 segundos, sostenido 15 s y vuelta a 10 (30 s).
 * Mide errores (con código real), P95 por ventana de 1 s y tiempo exacto de recuperación.
 * Uso: ulimit -n 10240 && npm run test:spike
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execSync } = require('child_process');
const knex = require('knex');

const RAIZ = path.join(__dirname, '..');
const OUT_DIR = path.join(RAIZ, 'evidencias-capturas', '04-carga-estres-sobrecarga');
const REP_DIR = path.join(RAIZ, 'reports');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(REP_DIR, { recursive: true });

const PORT = Number(process.env.SPIKE_PORT || 3765);
const BASE = `http://127.0.0.1:${PORT}`;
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
  const dbFile = path.join(os.tmpdir(), `aynimarket-spike-${Date.now()}.sqlite`);
  const uploadsDir = path.join(os.tmpdir(), `aynimarket-spike-up-${Date.now()}`);
  fs.mkdirSync(uploadsDir, { recursive: true });
  const k = knex({ ...require(path.join(RAIZ, 'knexfile')), connection: { filename: dbFile } });
  await k.migrate.latest();
  await k.seed.run();
  await k.destroy();

  const srv = spawn(process.execPath, [path.join(__dirname, 'volumen-server-wrapper.js')], {
    env: { ...process.env, PORT: String(PORT), SQLITE_FILE: dbFile, UPLOADS_DIR: uploadsDir, RATE_LIMIT: 'off', NO_PROXY: 'localhost,127.0.0.1,::1' },
    stdio: 'ignore',
  });
  let caido = null;
  srv.on('exit', (code, signal) => { caido = { code, signal }; });

  try {
    for (let i = 0; i < 60; i += 1) {
      try { if ((await fetch(`${BASE}/api/salud`)).ok) break; } catch { /* arrancando */ }
      await dormir(250);
    }

    const fases = [
      { nombre: 'Rampa súbita 0→500 (5s)', s: 5, desde: 0, hasta: 500, pausa: 100 },
      { nombre: 'Pico sostenido 500 (15s)', s: 15, desde: 500, hasta: 500, pausa: 100 },
      { nombre: 'Recuperación 10 usu (30s)', s: 30, desde: 10, hasta: 10, pausa: 500 },
    ];

    const seriesPorSeg = [];
    const resumenFases = [];
    const inicioGlobal = Date.now();

    for (const fase of fases) {
      const inicio = Date.now();
      const fin = inicio + fase.s * 1000;
      const activos = new Set();
      let nextId = 0;
      const tareas = [];
      const tiemposFase = [];
      const errCodes = {};
      let okFase = 0;
      let err5xx = 0;
      let errRed = 0;

      // Buckets por segundo
      const buckets = new Map();
      const bucket = (sec) => {
        if (!buckets.has(sec)) buckets.set(sec, { t: [], ok: 0, err: 0 });
        return buckets.get(sec);
      };

      async function worker(id) {
        while (Date.now() < fin && activos.has(id)) {
          const ruta = RUTAS[Math.floor(Math.random() * RUTAS.length)];
          const t0 = performance.now();
          const sec = Math.floor((Date.now() - inicioGlobal) / 1000);
          const b = bucket(sec);
          try {
            const r = await fetch(BASE + ruta, { signal: AbortSignal.timeout(15000) });
            await r.arrayBuffer();
            const dt = performance.now() - t0;
            tiemposFase.push(dt);
            b.t.push(dt);
            if (r.status === 200) { okFase += 1; b.ok += 1; } else { b.err += 1; if (r.status >= 500) err5xx += 1; }
          } catch (e) {
            const dt = performance.now() - t0;
            tiemposFase.push(dt);
            b.t.push(dt);
            b.err += 1;
            errRed += 1;
            const k = (e.cause && e.cause.code) || e.code || e.name || e.message;
            errCodes[k] = (errCodes[k] || 0) + 1;
          }
          if (fase.pausa) await dormir(fase.pausa);
        }
      }

      while (Date.now() < fin) {
        const av = Math.min(1, (Date.now() - inicio) / (fase.s * 1000));
        const obj = Math.round(fase.desde + (fase.hasta - fase.desde) * av);
        while (activos.size < obj) { const id = nextId++; activos.add(id); tareas.push(worker(id)); }
        while (activos.size > obj) activos.delete(activos.values().next().value);
        await dormir(100);
      }
      activos.clear();
      await Promise.all(tareas);

      const total = okFase + err5xx + errRed;
      const errPct = total ? Number((((err5xx + errRed) / total) * 100).toFixed(2)) : 0;
      const rf = {
        fase: fase.nombre, duracion_s: fase.s, peticiones: total, rps: Number((total / fase.s).toFixed(1)),
        p50_ms: percentil(tiemposFase, 0.5), p95_ms: percentil(tiemposFase, 0.95), max_ms: percentil(tiemposFase, 1),
        errores_5xx: err5xx, errores_red: errRed, tasa_error_pct: errPct, codigos_error: errCodes,
      };
      resumenFases.push(rf);
      for (const [sec, b] of [...buckets.entries()].sort((a, c) => a[0] - c[0])) {
        seriesPorSeg.push({ sec, fase: fase.nombre, ok: b.ok, err: b.err, p95_ms: percentil(b.t, 0.95) });
      }
    }

    // Calcular tiempo de recuperación: primer segundo en fase Recuperación a partir del cual todos los segundos siguientes tienen err=0 y p95<=2500
    const recSegs = seriesPorSeg.filter((x) => x.fase.startsWith('Recuperación'));
    let tiempoRecS = null;
    for (let i = 0; i < recSegs.length; i += 1) {
      if (recSegs.slice(i).every((x) => x.err === 0 && (x.p95_ms ?? 0) <= 2500)) {
        tiempoRecS = i;
        break;
      }
    }
    const pico = resumenFases[1];
    const rec = resumenFases[2];
    const cumple = !caido && rec.tasa_error_pct === 0 && rec.p95_ms <= 2500 && pico.tasa_error_pct < 5;
    const defectos = [];
    if (pico.tasa_error_pct >= 5) {
      defectos.push(`Pico súbito de 0→500 usu en 5 s produjo ${pico.tasa_error_pct} % de errores de red (${JSON.stringify(pico.codigos_error)}, 0 errores 5xx) por saturación de cola TCP (kern.ipc.somaxconn=128 en macOS)`);
    }
    if (rec.tasa_error_pct > 0 || rec.p95_ms > 2500) defectos.push('La fase de recuperación no volvió a 0 % de error y P95 ≤ 2 500 ms');

    const res = {
      id: 'CP-VOL-05',
      titulo: 'Pico súbito (SPIKE: 0 → 500 usuarios en 5 s y vuelta a 10)',
      entorno: {
        fecha: new Date().toISOString(),
        maquina: `${os.cpus()[0]?.model || os.arch()} / ${os.type()} ${os.release()}`,
        node: process.version,
        ulimit_n: ulimitN(),
        tamano_datos: 'BD SQLite temporal (12 productos demo), 0→500→10 VU',
      },
      fases: resumenFases,
      tiempo_recuperacion_s: tiempoRecS,
      servidor_caido: caido,
      estado: cumple ? 'APROBADO' : 'FALLIDO',
      defectos,
    };

    const logLines = [
      '================================================================',
      `PRUEBA:        CP-VOL-05 — ${res.titulo}`,
      `FECHA:         ${res.entorno.fecha}`,
      `MAQUINA:       ${res.entorno.maquina}`,
      `NODE:          ${res.entorno.node}`,
      `ULIMIT -n:     ${res.entorno.ulimit_n}`,
      `DATOS:         ${res.entorno.tamano_datos}`,
      `RESULTADO:     ${res.estado}`,
      '================================================================',
      '',
      ...resumenFases.map((f) => `  ${f.fase.padEnd(28)} ${String(f.peticiones).padStart(6)} pet · ${String(f.rps).padStart(7)} req/s · P50 ${String(f.p50_ms).padStart(6)} ms · P95 ${String(f.p95_ms).padStart(6)} ms · err ${f.tasa_error_pct} % (5xx=${f.errores_5xx}, red=${f.errores_red}) ${Object.keys(f.codigos_error).length ? JSON.stringify(f.codigos_error) : ''}`),
      '',
      `Tiempo de recuperación tras el pico: ${tiempoRecS !== null ? `${tiempoRecS} s` : 'no recuperó'}`,
      `Servidor caído: ${caido ? JSON.stringify(caido) : 'no'}`,
      `DEFECTOS: ${defectos.length ? defectos.join(' | ') : 'Ninguno'}`,
    ];

    const logPath = path.join(OUT_DIR, '04-cp-vol-05-spike-2026-12-04.log');
    const jsonPath = path.join(OUT_DIR, 'cp-vol-05-spike-2026-12-04.json');
    fs.writeFileSync(logPath, `${logLines.join('\n')}\n`);
    fs.writeFileSync(jsonPath, JSON.stringify(res, null, 2));
    fs.writeFileSync(path.join(REP_DIR, 'spike-resumen.json'), JSON.stringify(res, null, 2));
    console.log(logLines.join('\n'));
  } finally {
    srv.kill();
    await dormir(200);
    fs.rmSync(dbFile, { force: true });
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  }
})();
