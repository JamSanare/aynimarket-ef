# Herramientas de Automatización de Pruebas (OE7)

**Proyecto:** AyniMarket – Marketplace Solidario  
**Objetivo Específico 7:** Implementar, configurar y documentar el ecosistema de herramientas de automatización de pruebas y su orquestación mediante pipelines de Integración Continua (CI/CD).

---

## 1. Ecosistema de Automatización

AyniMarket integra herramientas líderes de la industria para cubrir todas las dimensiones de la pirámide de automatización:

```
                  ┌───────────────────────┐
                  │      PLAYWRIGHT       │  UI E2E & Accesibilidad
                  │      + AXE-CORE       │  (Desktop & Mobile)
                  └───────────┬───────────┘
                              │
                  ┌───────────▼───────────┐
                  │      CUCUMBER.JS      │  Pruebas de Aceptación
                  │      (BDD Gherkin)    │  (Lenguaje Natural)
                  └───────────┬───────────┘
                              │
                  ┌───────────▼───────────┐
                  │   JEST + SUPERTEST    │  Pruebas de Integración
                  │   + SQLITE EN MEMORIA │  (API REST & Transacciones)
                  └───────────┬───────────┘
                              │
                  ┌───────────▼───────────┐
                  │      JEST (TDD)       │  Pruebas Unitarias
                  │   (Dominio Aislado)   │  (Reglas Puras)
                  └───────────────────────┘
```

---

## 2. Fichas Técnicas de Herramientas Implementadas

### 2.1 Jest v30.5.2 & Supertest v7.3.1
- **Rol:** Ejecutor principal de pruebas unitarias y de integración de API.
- **Configuración:** [`jest.config.js`](../jest.config.js).
- **Características Clave:**
  - Setup automático con SQLite en memoria vía [`tests/setup-env.js`](../tests/setup-env.js).
  - Umbral estricto del 75 % en todas las métricas de cobertura.
  - Generación de reportes LCOV, JSON y HTML interactivo (`reports/jest.html`).

### 2.2 Cucumber.js v13.3.0
- **Rol:** Automatización de pruebas de aceptación basadas en comportamiento (BDD).
- **Configuración:** [`cucumber.js`](../cucumber.js).
- **Características Clave:**
  - Soporte de Gherkin en español (`# language: es`).
  - Reportes en formato HTML (`reports/cucumber.html`) y JSON para consolidación.

### 2.3 Playwright v1.64.1 & @axe-core/playwright v4.14.0
- **Rol:** Automatización de navegadores web y auditoría de accesibilidad WCAG 2.1 AA.
- **Configuración:** [`playwright.config.js`](../playwright.config.js).
- **Características Clave:**
  - Arquitectura Page Object Model (POM).
  - Capturas de pantalla automáticas por paso (`reports/playwright/`).
  - Auditoría de accesibilidad integrada en las pruebas con reporte de 0 violaciones.

### 2.4 k6 de Grafana
- **Rol:** Pruebas de carga, concurrencia y validación de percentiles de rendimiento (SLO).
- **Script:** [`perf/k6-carga.js`](../perf/k6-carga.js).
- **Características Clave:**
  - Escenarios simultáneos de catálogo (rampa a 50 VU) y compras continuas (5 VU).
  - Exportación de resultados a `reports/k6-resumen.json`.

---

## 3. Orquestación CI/CD en GitHub Actions

El pipeline automatizado está definido en [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) y se dispara en cada `push` o `pull_request` a `main` y `develop`:

```mermaid
graph LR
    Push([Push / PR]) --> Job1[1. Pruebas: Lint, Jest, BDD, Mutación, SonarQube]
    Job1 --> Job2[2. E2E: Playwright, axe-core, Lighthouse]
    Job1 --> Job3[3. Rendimiento: k6 load testing]
    Job1 --> Job4[4. Seguridad: npm audit + OWASP ZAP]
    Job1 --> Job6[5. Estrés: 50→200 usuarios + pico 400]
    Job1 --> Job7[6. Docker: build + prueba de humo]
    Job2 & Job3 & Job4 & Job6 & Job7 --> Job5[7. Registro Consolidado IEEE 829]
```

### Detalle de los 7 Trabajos del Pipeline:
1. **`pruebas`:**
   - Análisis estático con ESLint (`--format json --output-file reports/eslint.json`).
   - Pruebas unitarias y de integración con Jest (`npm run test:coverage -- --ci`).
   - Escenarios BDD de Cucumber (`npm run test:bdd`).
   - Pruebas de mutación con Stryker (`npm run test:mutacion` con umbral 70 %).
   - Escaneo SonarQube con reporte de cobertura LCOV.
2. **`e2e` (depende de `pruebas`):**
   - Instalación de navegadores Chromium y Firefox.
   - Ejecución de pruebas E2E de Playwright y auditorías WCAG de axe-core.
   - Ejecución de auditorías Lighthouse (`npm run test:lighthouse`).
3. **`rendimiento` (depende de `pruebas`):**
   - Instalación de k6 con `grafana/setup-k6-action@v1`.
   - Ejecución del test de carga con 50 VU y validación de umbrales SLO.
4. **`seguridad` (depende de `pruebas`):**
   - Auditoría de dependencias: el árbol completo se guarda en `reports/npm-audit.json`. Las dependencias de producción (`npm audit --omit=dev --audit-level=high`) bloquean el pipeline si tienen una vulnerabilidad alta.
   - Levantamiento de servidor de pruebas e inspección dinámica con `zaproxy/action-baseline@v0.14.0` (artefacto `zap-reporte`).
5. **`estres` (depende de `pruebas`):**
   - `npm run test:estres:node`: rampa a 200 usuarios, pico de 400 sin pausa y recuperación, con umbrales que fallan el job (`reports/estres-resumen.json`).
6. **`docker` (depende de `pruebas`):**
   - `docker build` de la imagen (Node 22 Alpine, `npm ci --omit=dev`), arranque del contenedor y prueba de humo sobre `/api/salud` y `/api/productos`.
7. **`registro` (consolidación final, depende de todos):**
   - Descarga de artefactos de todos los trabajos anteriores.
   - Ejecución de `node scripts/generar-reporte.js` para generar el reporte unificado IEEE 829 (`reports/registro-de-pruebas.html`).

---

## 4. Pipeline equivalente en Jenkins (`Jenkinsfile`)

El proyecto incluye además un `Jenkinsfile` declarativo con las mismas etapas y los mismos criterios de bloqueo que `ci.yml`. Con cualquiera de los dos se cumple el criterio "pipeline CI/CD mediante Jenkins o GitHub Actions".

| Etapa en Jenkins | Equivalente en `ci.yml` | Comando | Bloquea si |
|---|---|---|---|
| Preparar | `npm ci` de cada job | `npm ci` | Las dependencias no se instalan |
| Análisis estático | `pruebas` | `npx eslint .` | ESLint reporta errores |
| Unitarias e integración | `pruebas` | `npm run test:coverage -- --ci` | Falla una prueba o la cobertura baja de 75 % |
| Aceptación | `pruebas` | `npm run test:bdd` | Falla un escenario Gherkin |
| Mutación | `pruebas` | `npm run test:mutacion` | El puntaje baja de 70 % |
| SonarQube (opcional) | `pruebas` | `sonar-scanner` | El quality gate falla |
| E2E y accesibilidad (en paralelo) | `e2e` | `npm run test:e2e` y `npm run test:lighthouse` | Falla una prueba o la accesibilidad baja de 90 |
| Carga (en paralelo) | `rendimiento` | k6 en contenedor `grafana/k6:0.49.0` | P95 > 2.5 s o errores ≥ 1 % |
| Estrés (en paralelo) | `estres` | `npm run test:estres:node` | Algún umbral de estrés no se cumple |
| Seguridad (en paralelo) | `seguridad` | `npm audit` y ZAP en contenedor `ghcr.io/zaproxy/zaproxy:stable` | Vulnerabilidad alta en producción o regla FAIL de ZAP |
| Imagen Docker (en paralelo) | `docker` | `docker build` + prueba de humo | La imagen no construye o no responde |
| Registro consolidado | `registro` | `npm run reporte` | — |

**Diferencias de diseño respecto de GitHub Actions:**
- **Un solo agente.** Las cinco pruebas de sistema corren en paralelo en el mismo agente, cada una con su propio puerto (E2E 3100, Lighthouse 3400, k6 3500, estrés 3600, ZAP 3700, Docker 3800). Así comparten el `npm ci` y no necesitan subir y bajar artefactos entre trabajos.
- **k6 y ZAP en contenedores**, no como acciones del marketplace. El agente solo necesita Docker.
- **Tendencia de resultados.** Con `CI=true`, Jest y Playwright también escriben `reports/jest-junit.xml` y `reports/playwright-junit.xml`. Jenkins los publica con el plugin JUnit y muestra, para cada ejecución, cuántas pruebas pasaron y cuántas fallaron.
- **Evidencias.** Al final de cada ejecución se archivan `reports/`, `coverage/` y `test-results/` como artefactos del build.

**Requisitos del servidor Jenkins:**
- Un agente Linux con la etiqueta `docker` y Docker instalado.
- Los plugins Pipeline, NodeJS (con una instalación llamada `node22`), JUnit, Timestamper y Workspace Cleanup.
- Para SonarQube, el plugin SonarQube Scanner con un servidor llamado `sonarqube` y la variable `SONAR_ACTIVO=true` en el job.

**Estado:** configurado, sin ejecución registrada (ítem B-02 de `docs/backlog-mejora.md`).
- Con `CI=true` se verificó localmente que Jest genera `jest-junit.xml` con los 188 casos y que Playwright carga su configuración.
- Falta una ejecución en un servidor Jenkins (o en GitHub Actions) para demostrar el pipeline funcionando de punta a punta.
