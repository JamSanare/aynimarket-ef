'use strict';
// Pruebas E2E y de accesibilidad (Objetivo específico 3, sección 17.3).
const { defineConfig, devices } = require('@playwright/test');

const PUERTO = Number(process.env.E2E_PORT || 3100);
const chromeLocal = process.env.CHROME_PATH ? { launchOptions: { executablePath: process.env.CHROME_PATH } } : {};

module.exports = defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,       // comparten una misma BD de pruebas
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'reports/playwright' }],
    ['json', { outputFile: 'reports/playwright-resultados.json' }],
    // En CI se agrega JUnit para la tendencia de aprobadas/fallidas en Jenkins.
    ...(process.env.CI ? [['junit', { outputFile: 'reports/playwright-junit.xml' }]] : []),
  ],
  outputDir: 'test-results',
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    locale: 'es-PE',
    trace: 'retain-on-failure',
    screenshot: 'on',            // evidencia: captura al final de cada caso
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], ...chromeLocal } },
    { name: 'movil', use: { ...devices['Pixel 7'], ...chromeLocal }, testMatch: /accesibilidad/ },
    ...(process.env.CI ? [{ name: 'firefox', use: { ...devices['Desktop Firefox'] } }] : []),
  ],
  webServer: {
    command: 'node scripts/e2e-server.js',
    url: `http://localhost:${PUERTO}/api/salud`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { PORT: String(PUERTO), RATE_LIMIT: 'off' },
  },
});
