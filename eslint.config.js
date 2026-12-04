'use strict';
// Análisis estático (RNF-04 Mantenibilidad). Se ejecuta con `npm run lint` y en el pipeline CI.
const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  { ignores: ['node_modules/**', 'coverage/**', 'reports/**', 'test-results/**', 'data/**', 'uploads/**', '.stryker-tmp/**', 'perf/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'commonjs', globals: { ...globals.node } },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
      eqeqeq: ['error', 'smart'],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      complexity: ['warn', 15],
      'max-depth': ['warn', 4],
    },
  },
  {
    files: ['public/js/**/*.js'],
    languageOptions: { sourceType: 'module', globals: { ...globals.browser } },
    rules: {
      // Prohíbe insertar HTML desde datos (XSS): toda la UI usa textContent.
      'no-restricted-properties': ['error',
        { property: 'innerHTML', message: 'Use textContent o h() para evitar XSS.' },
        { property: 'outerHTML', message: 'Use textContent o h() para evitar XSS.' }],
      'no-restricted-syntax': ['error', { selector: "CallExpression[callee.property.name='insertAdjacentHTML']", message: 'Prohibido por XSS.' }],
    },
  },
  {
    files: ['tests/**/*.js'],
    languageOptions: { globals: { ...globals.jest, ...globals.node } },
  },
];
