'use strict';
/**
 * Demostración técnica completa y reproducible: ejecuta toda la estrategia de pruebas
 * en orden y genera el registro consolidado reports/registro-de-pruebas.html.
 *
 * Uso:  npm run demo                 (todo, con k6 en modo rápido si está instalado)
 *       npm run demo -- --sin-mutacion  (omite Stryker para una demo más corta)
 *       npm run demo -- --abrir         (abre el registro al terminar)
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const args = process.argv.slice(2);
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';

const PASOS = [
  { nombre: 'Análisis estático (ESLint)', cmd: npx, args: ['eslint', '.', '--format', 'json', '--output-file', 'reports/eslint.json'], extra: [npx, ['eslint', '.']] },
  { nombre: 'Unitarias + integración + cobertura (Jest)', cmd: npx, args: ['jest', '--coverage', '--json', '--outputFile=reports/jest-resultados.json'] },
  { nombre: 'Aceptación BDD (Cucumber)', cmd: npx, args: ['cucumber-js'] },
  { nombre: 'E2E + accesibilidad (Playwright + axe)', cmd: npx, args: ['playwright', 'test'] },
  { nombre: 'Pruebas de mutación (Stryker)', cmd: npx, args: ['stryker', 'run'], omitir: args.includes('--sin-mutacion') },
  { nombre: 'Accesibilidad (Lighthouse)', cmd: process.execPath, args: ['scripts/lighthouse.js'], opcional: true },
  { nombre: 'Carga con 50 usuarios (k6)', cmd: process.execPath, args: ['scripts/carga.js', '--rapido'], opcional: true },
];

fs.mkdirSync(path.join(RAIZ, 'reports'), { recursive: true });
const resultados = [];
const inicio = Date.now();

for (const paso of PASOS) {
  if (paso.omitir) { resultados.push({ nombre: paso.nombre, estado: 'OMITIDO', s: 0 }); continue; }
  console.log(`\n━━━ ${paso.nombre} ${'━'.repeat(Math.max(3, 60 - paso.nombre.length))}`);
  const t0 = Date.now();
  const r = spawnSync(paso.cmd, paso.args, { cwd: RAIZ, stdio: 'inherit', shell: process.platform === 'win32' });
  if (paso.extra && r.status === 0) spawnSync(paso.extra[0], paso.extra[1], { cwd: RAIZ, stdio: 'inherit', shell: process.platform === 'win32' });
  let estado = r.status === 0 ? 'APROBADO' : 'FALLÓ';
  if (r.status === 2 && paso.opcional) estado = 'NO DISPONIBLE';
  resultados.push({ nombre: paso.nombre, estado, s: (Date.now() - t0) / 1000 });
}

console.log('\n━━━ Registro consolidado ━━━');
spawnSync(process.execPath, ['scripts/generar-reporte.js'], { cwd: RAIZ, stdio: 'inherit' });

console.log('\nResumen de la demostración');
for (const r of resultados) console.log(`  ${r.estado.padEnd(14)} ${r.nombre}${r.s ? ` (${r.s.toFixed(0)} s)` : ''}`);
console.log(`  Tiempo total: ${((Date.now() - inicio) / 60000).toFixed(1)} min`);
const reporte = path.join(RAIZ, 'reports', 'registro-de-pruebas.html');
console.log(`\nAbra el registro: ${reporte}`);

if (args.includes('--abrir')) {
  const abrir = { win32: ['cmd', ['/c', 'start', '', reporte]], darwin: ['open', [reporte]] }[process.platform] || ['xdg-open', [reporte]];
  spawnSync(abrir[0], abrir[1], { stdio: 'ignore' });
}
process.exitCode = resultados.some((r) => r.estado === 'FALLÓ') ? 1 : 0;
