'use strict';
/**
 * Ejecuta la prueba de carga k6 (RNF-02) contra un servidor de pruebas propio.
 * Uso: npm run test:carga            (≈ 1 min 45 s)
 *      npm run test:carga -- --rapido (≈ 45 s, para la demostración)
 * Resultado: reports/k6-resumen.json
 */
const path = require('path');
const fs = require('fs');
const { spawn, spawnSync } = require('child_process');

const PUERTO = Number(process.env.K6_PORT || 3500);
const BASE = `http://localhost:${PUERTO}`;
const rapido = process.argv.includes('--rapido');
const k6 = process.env.K6_PATH || 'k6';

if (spawnSync(k6, ['version'], { shell: process.platform === 'win32' }).status !== 0) {
  console.log('k6 no está instalado. En Windows: winget install k6 --source winget (luego reabra la terminal).');
  console.log('Alternativa sin instalar nada: node scripts/medir-rendimiento.js');
  process.exit(2);
}

async function esperar(url) {
  for (let i = 0; i < 60; i += 1) {
    try { if ((await fetch(`${url}/api/salud`)).ok) return; } catch { /* arrancando */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('El servidor de pruebas no arrancó');
}

(async () => {
  const servidor = spawn(process.execPath, [path.join(__dirname, 'e2e-server.js')], {
    env: { ...process.env, PORT: String(PUERTO), RATE_LIMIT: 'off' }, stdio: 'ignore',
  });
  try {
    await esperar(BASE);
    fs.mkdirSync(path.join(__dirname, '..', 'reports'), { recursive: true });
    const args = ['run', '--summary-export', path.join('reports', 'k6-resumen.json'), '-e', `BASE_URL=${BASE}`];
    if (rapido) args.push('-e', 'RAPIDO=1');
    args.push(path.join('perf', 'k6-carga.js'));
    const r = spawnSync(k6, args, { stdio: 'inherit', cwd: path.join(__dirname, '..'), shell: process.platform === 'win32' });
    process.exitCode = r.status;
  } finally {
    servidor.kill();
  }
})();
