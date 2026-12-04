# Matriz de trazabilidad (IEEE 29148 → IEEE 829)

Relaciona cada requisito e historia de usuario con su implementación y los casos de prueba que lo verifican. Se puede importar a Testomat.io o TestLink como suites con el mismo código.

## Requerimientos funcionales

| Req. | Descripción | Implementación | Casos de prueba |
|---|---|---|---|
| RF-01 | Registro y autenticación con contraseñas seguras y rol | `src/services/authService.js`, `src/middleware/index.js` | `tests/integration/auth.test.js` (hash bcrypt, contraseñas débiles, correo duplicado, login genérico, JWT manipulado, 401/403 por rol) |
| RF-02 | Catálogo con filtros por región, categoría y precio | `src/services/catalogService.js`, `public/js/vistas/catalogo.js` | `tests/integration/catalog.test.js`; E2E «filtro por región» en `tests/e2e/compra-mayorista.spec.js` |
| RF-03 | Carrito validando stock real | `src/services/cartService.js` | `tests/integration/cart.test.js` (exceso de stock, acumulación, BVA de cantidad); E2E «no permite agregar más unidades que el stock» |
| RF-04 | Checkout con orden única en estado «Pendiente» | `src/services/orderService.js#checkout` | `tests/integration/checkout.test.js`; E2E «comprar 12 Toritos»; BDD HU-02 |
| RF-05 | Publicación de productos con imagen JPG/PNG ≤ 2 MB | `src/services/productService.js`, `src/middleware/upload.js` | `tests/integration/producer.test.js` (PNG, JPG, archivo disfrazado, > 2 MB, escalas inválidas); `tests/unit/upload.test.js` |
| RF-06 | Consulta y cambio de estado de órdenes | `src/domain/orderStatus.js`, `orderService#cambiarEstado` | `tests/unit/orderStatus.test.js`; `producer.test.js` (transiciones, IDOR); E2E «el artesano avanza su estado» |
| RF-07 | Precios escalonados, comisión 5 %/8 % y precio congelado | `src/domain/pricing.js` | `tests/unit/pricing.test.js` (BVA 0/1/11/12/13 y 299.99/300/300.01); `checkout.test.js` «precio histórico congelado»; BDD HU-01, HU-02 |

## Requerimientos no funcionales (ISO/IEC 25010)

| Req. | Atributo | Verificación | Resultado en esta versión |
|---|---|---|---|
| RNF-01 | Accesibilidad WCAG 2.1 AA | `tests/e2e/accesibilidad.spec.js` (axe en 7 pantallas, escritorio y móvil, teclado, foco, errores asociados) | 0 violaciones axe |
| RNF-02 | P95 ≤ 2.5 s con 50 VU | `perf/k6-carga.js`, `perf/jmeter-catalogo.jmx`, `scripts/medir-rendimiento.js` | P95 ≈ 76 ms, 0 % errores (SQLite local) |
| RNF-03 | OWASP Top 10: SQLi, XSS | Consultas parametrizadas (Knex), CSP estricta, `textContent` en el frontend; `catalog.test.js` «seguridad»; ZAP en CI | Sin hallazgos en pruebas automatizadas |
| RNF-04 | Cobertura ≥ 75 %, deuda técnica rating A | `jest --coverage` con umbral en `jest.config.js`; `sonar-project.properties` | ≈ 99 % líneas, ≈ 84 % ramas |
| RNF-05 | < 1 % fallos en checkout en regresión | Suite completa en `.github/workflows/ci.yml`; umbral `http_req_failed < 1 %` en k6 | 0 fallos |
| RNF-06 | Auditoría inmutable de precio/stock | `src/services/auditService.js`; triggers en la migración y en `sql/sqlserver/02_*.sql` | `producer.test.js` «RNF-06» (registro, inmutabilidad por trigger, acceso solo admin) |

## Historias de usuario (Gherkin)

| HU | Archivo `.feature` | Automatización |
|---|---|---|
| HU-01 | `tests/bdd/features/HU-01_escala_precios_mayoristas.feature` | Cucumber (API) + Jest + Playwright |
| HU-02 | `tests/bdd/features/HU-02_checkout_comision_escalonada.feature` | Cucumber (API) + Jest |
| HU-03 | `tests/bdd/features/HU-03_control_inventario.feature` | Cucumber (API) + Jest (concurrencia real con `Promise.all`) |
| HU-04 | `tests/bdd/features/HU-04_accesibilidad_catalogo.feature` | Playwright + axe-core (`@e2e`) |

## Métricas de calidad (sección 17.6)

| Métrica | Fórmula | Meta | Cómo obtenerla |
|---|---|---|---|
| Cobertura de código | líneas ejecutadas / líneas totales × 100 | ≥ 75 % | `npm run test:coverage` → `coverage/index.html` |
| Densidad de defectos críticos | defectos bloqueantes / KLOC | ≤ 1.0 | Registro de defectos en Testomat.io; KLOC de `src/` |
| Tasa de aprobación | casos exitosos / ejecutados × 100 | ≥ 95 % | Reportes de Jest, Cucumber y Playwright en `reports/` |
| Tiempo de respuesta | P95 en k6/JMeter | ≤ 2.5 s | `k6 run perf/k6-carga.js` |
| Score de accesibilidad | Lighthouse | ≥ 90 | Chrome DevTools → Lighthouse → Accesibilidad |
| Deuda técnica | días de remediación SonarQube | < 5 días (A) | Job SonarQube del pipeline |
