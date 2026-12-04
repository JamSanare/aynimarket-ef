# Herramientas de Calidad del Software (OE8)

**Proyecto:** AyniMarket – Marketplace Solidario  
**Objetivo Específico 8:** Documentar e implementar las herramientas de aseguramiento y control de la calidad: análisis estático (SAST), calidad de código, seguridad dinámica (DAST), pruebas de mutación y generación del informe formal de pruebas (IEEE 829).

---

## 1. Herramientas de Análisis Estático y Calidad de Código

### 1.1 ESLint v10 (Flat Config)
- **Configuración:** [`eslint.config.js`](../eslint.config.js).
- **Reglas Críticas Implementadas:**
  - `no-unused-vars`: Detección de variables muertas o no utilizadas.
  - `no-undef`: Prevención de variables globales no declaradas.
  - `strict`: Modo estricto obligatorio (`'use strict'`) en todos los archivos Node.js.
  - Regla de seguridad frontend: Prohibición estricta del uso de `innerHTML` para prevenir vulnerabilidades de XSS DOM-based.
- **Ejecución:** `npm run lint` (0 errores en backend y frontend).

### 1.2 SonarQube Scanner
- **Configuración:** [`sonar-project.properties`](../sonar-project.properties).
- **Parámetros del Quality Gate:**
  - `sonar.projectKey=aynimarket`
  - `sonar.sources=src,public/js`
  - `sonar.tests=tests`
  - `sonar.javascript.lcov.reportPaths=coverage/lcov.info`
  - `sonar.qualitygate.wait=true` (bloquea el pipeline de CI si no se cumple el Quality Gate).
- **Criterio de Calidad RNF-04:** Deuda técnica catalogada como **Rating A** (esfuerzo de remediación menor a 5 días) y cobertura de pruebas superior al 75 %.

---

## 2. Pruebas de Mutación con Stryker Mutator

Las pruebas de mutación evalúan la efectividad real de la suite de pruebas introduciendo fallas intencionales (*mutantes*) en el código fuente.

### 2.1 Configuración ([`stryker.config.json`](../stryker.config.json))
- **Módulos Mutados:** `src/domain/**/*.js`, `src/services/**/*.js`, `src/middleware/**/*.js`.
- **Operadores de Mutación Aplicados:**
  - *Arithmetic Operator:* Cambia `+` por `-`, `*` por `/`.
  - *Equality Operator:* Cambia `===` por `!==`, `>` por `>=`.
  - *Logical Operator:* Cambia `&&` por `||`.
  - *Block Mutation:* Vacía bloques de funciones.
- **Umbrales:**
  - `high: 80`, `low: 70`, `break: 70` (el pipeline de CI falla si el puntaje baja de 70 %).
- **Reportes:** `reports/mutacion/index.html` y `reports/mutacion/mutation.json`.

---

## 3. Seguridad Dinámica con OWASP ZAP

- **Implementación:** Integrado en el pipeline de GitHub Actions mediante `zaproxy/action-baseline@v0.14.0`.
- **Reglas Personalizadas:** [`security/zap-reglas.tsv`](../security/zap-reglas.tsv).
- **Validaciones:**
  - Ausencia de cabeceras de depuración o servidor (`X-Powered-By`).
  - Correcta implementación de Content Security Policy (CSP).
  - Presencia de `X-Content-Type-Options: nosniff` en imágenes servidas desde `/uploads`.
  - Protección contra Clickjacking (`frame-ancestors: 'none'`).

---

## 4. Generador del Informe Consolidado de Pruebas (IEEE 829)

El archivo [`scripts/generar-reporte.js`](../scripts/generar-reporte.js) unifica los resultados de todas las herramientas de automatización y calidad en un único artefacto formal:

```
┌────────────────────────────────────────────────────────────────────────┐
│                   FUENTES DE RESULTADOS DE PRUEBAS                     │
├────────────────────┬───────────────────────────────────────────────────┤
│ Jest               │ reports/jest-resultados.json (151 unit/integ)     │
│ Cucumber           │ reports/cucumber.json (10 escenarios BDD)         │
│ Playwright         │ reports/playwright-resultados.json (30 E2E / POM) │
│ Stryker            │ reports/mutacion/mutation.json (Puntaje > 70 %)   │
│ k6                 │ reports/k6-resumen.json (P95 < 2500 ms)           │
│ Lighthouse         │ reports/lighthouse/resumen.json (Accesibilidad 100│
│ ESLint             │ reports/eslint.json (0 errores SAST)              │
│ Revisión Humana    │ tests/casos/revision-humana.js (36/36 firmas)     │
└────────────────────┴───────────────────────────────────────────────────┘
                                     │
                                     ▼  node scripts/generar-reporte.js
┌────────────────────────────────────────────────────────────────────────┐
│             REPORTE FORMAL IEEE 829: reports/registro-de-pruebas.html  │
│  - 36 Casos formales aprobados (100 %)                                 │
│  - 212 Verificaciones automatizadas en verde                          │
│  - 36 Revisiones humanas por pares con observaciones y firmas          │
│  - Evidencia completa: payloads JSON, capturas de pantalla, métricas   │
└────────────────────────────────────────────────────────────────────────┘
```
