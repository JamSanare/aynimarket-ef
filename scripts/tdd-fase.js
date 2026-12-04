'use strict';
/**
 * Registra una fase del ciclo TDD (CP-TDD-01) como evidencia verificable.
 * Uso: node scripts/tdd-fase.js <red|green|refactor> "<descripción>" [patrón de pruebas]
 * Guarda en reports/tdd/<n>-<fase>.json: fecha, resultado de Jest, y la huella SHA-256
 * del archivo de pruebas y de la implementación en ese momento (sustituye al historial
 * de commits cuando el entregable no incluye .git).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { stripVTControlCharacters } = require('util');

const [fase, descripcion, patron = 'tests/unit/sugerencia-mayorista.test.js'] = process.argv.slice(2);
const raiz = path.join(__dirname, '..');
const dir = path.join(raiz, 'reports', 'tdd');
fs.mkdirSync(dir, { recursive: true });

const huella = (rel) => {
  const f = path.join(raiz, rel);
  return fs.existsSync(f) ? crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 16) : null;
};
const salida = path.join(dir, `.jest-${fase}.json`);
const r = spawnSync(process.execPath, ['node_modules/jest/bin/jest.js', ...patron.split(' '), '--json', `--outputFile=${salida}`, '--silent'], { cwd: raiz, encoding: 'utf8' });
const jest = JSON.parse(fs.readFileSync(salida, 'utf8'));
fs.rmSync(salida);

const n = fs.readdirSync(dir).filter((f) => /^\d+-/.test(f)).length + 1;
const registro = {
  caso: 'CP-TDD-01',
  fase: fase.toUpperCase(),
  descripcion,
  fecha: new Date().toISOString(),
  comando: `jest ${patron}`,
  resultado: { suites: jest.numTotalTestSuites, pruebas: jest.numTotalTests, aprobadas: jest.numPassedTests, fallidas: jest.numFailedTests, suitesConError: jest.numRuntimeErrorTestSuites },
  pruebas: jest.testResults.flatMap((s) => s.assertionResults.map((a) => ({ prueba: a.fullName, estado: a.status })))
    .filter((p) => patron.includes('sugerencia') || p.estado !== 'passed'),
  errores: jest.testResults.map((s) => s.message).filter(Boolean).map((m) => stripVTControlCharacters(m).split('\n').slice(0, 6).join('\n')),
  huellas: {
    'tests/unit/sugerencia-mayorista.test.js': huella('tests/unit/sugerencia-mayorista.test.js'),
    'src/domain/pricing.js': huella('src/domain/pricing.js'),
    'src/services/cartService.js': huella('src/services/cartService.js'),
  },
};
const archivo = path.join(dir, `${String(n).padStart(2, '0')}-${fase}.json`);
fs.writeFileSync(archivo, JSON.stringify(registro, null, 2));
console.log(`${registro.fase}: ${registro.resultado.aprobadas}/${registro.resultado.pruebas} aprobadas, ${registro.resultado.fallidas} fallidas, suites con error ${registro.resultado.suitesConError} → ${path.relative(raiz, archivo)}`);
process.exitCode = r.status === null ? 1 : 0;
