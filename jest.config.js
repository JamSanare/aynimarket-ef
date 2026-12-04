'use strict';
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests/unit', '<rootDir>/tests/integration'],
  setupFiles: ['<rootDir>/tests/setup-env.js'],
  collectCoverageFrom: ['src/**/*.js', '!src/server.js'],
  coverageDirectory: 'coverage',
  // Evidencia: reporte HTML con cada caso, su resultado y su duración (reports/jest.html).
  reporters: [
    'default',
    ['jest-html-reporter', { pageTitle: 'AyniMarket – Pruebas unitarias e integración', outputPath: 'reports/jest.html', includeFailureMsg: true, dateFormat: 'yyyy-mm-dd HH:MM:ss' }],
    // En CI (Jenkins o GitHub Actions) se agrega JUnit para la tendencia de aprobadas/fallidas por ejecución.
    ...(process.env.CI ? [['jest-junit', { outputDirectory: 'reports', outputName: 'jest-junit.xml' }]] : []),
  ],
  coverageReporters: ['text', 'lcov', 'html', 'json-summary'],
  // RNF-04 / Objetivo específico 1: cobertura mínima del 75 %.
  coverageThreshold: {
    global: { lines: 75, branches: 75, functions: 75, statements: 75 },
  },
};
