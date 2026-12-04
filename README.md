# AyniMarket – Marketplace Solidario para Productores y Artesanos Rurales

Proyecto del curso **Calidad y Pruebas de Software** (UPN). Plataforma web que conecta directamente a artesanos y productores rurales con compradores, con precios mayoristas automáticos, comisión solidaria del 5 %/8 %, control atómico de inventario, auditoría inmutable y accesibilidad WCAG 2.1 AA.

**Stack:** Node.js 22.13+ · Express 5 · Knex · SQL Server (producción) / SQLite integrado de Node (desarrollo y pruebas) · JavaScript nativo + HTML5 semántico · Jest · Supertest · Cucumber · Playwright + axe-core · k6 / JMeter · OWASP ZAP · SonarQube · GitHub Actions.

---

## 1. Puesta en marcha (5 minutos)

```bash
npm install
npm start
```

Abra **http://localhost:3000**. En el primer arranque se crea la base SQLite en `data/` y se cargan los datos demo.

> Requiere Node.js 22.13 o superior (incluido Node 24). Para SQLite se usa el módulo `node:sqlite` que ya trae Node, así que `npm install` no compila nada ni necesita Visual Studio.

| Rol | Correo | Contraseña |
|---|---|---|
| Comprador | `comprador@aynimarket.pe` | `Comprador123` |
| Artesano (Puno, Torito de Pucará) | `artesano@aynimarket.pe` | `Artesano123` |
| Artesano (Ayacucho, Retablo) | `retablos@aynimarket.pe` | `Artesano123` |
| Administrador (auditoría) | `admin@aynimarket.pe` | `Admin1234` |

Para reiniciar los datos: `npm run db:reset`.

### Con SQL Server

**Opción A – migraciones de Knex (recomendada):**

```bash
cp .env.example .env        # ponga DB_CLIENT=mssql y sus credenciales
# cree la base vacía BD_AyniMarket en SQL Server
npm run db:reset            # crea tablas, triggers y datos demo
npm start
```

**Opción B – scripts T-SQL** (para el informe o para un DBA), en orden:

```
sql/sqlserver/01_esquema.sql
sql/sqlserver/02_triggers_y_procedimientos.sql
sql/sqlserver/03_datos_prueba.sql
```

La opción B agrega además un trigger que audita cambios hechos directamente en la BD, el procedimiento `sp_descontar_stock` y la vista `vw_liquidaciones_productor`.

---

## 2. Pruebas

| Comando | Qué ejecuta | Requisito |
|---|---|---|
| `npm test` | Unitarias + integración (Jest + Supertest) | RF-01…07, RNF-03, RNF-06 |
| `npm run test:coverage` | Lo anterior con cobertura; falla si baja de 75 % | RNF-04 |
| `npm run test:bdd` | Escenarios Gherkin en español (Cucumber) | HU-01, HU-02, HU-03 |
| `npm run test:e2e` | Flujos E2E y auditoría axe (Playwright) | HU-04, RNF-01 |
| `k6 run perf/k6-carga.js` | 50 VU, P95 ≤ 2.5 s | RNF-02 |
| `node scripts/medir-rendimiento.js` | Medición rápida sin instalar k6 | RNF-02 |
| `npm run test:estres:node` | Estrés 50 → 200 usuarios + pico 400 sin pausa + recuperación (`reports/estres-resumen.json`) | RNF-02 |
| `npm run test:seguridad` | `npm audit` de dependencias de producción (falla con severidad alta) | RNF-03 |
| `npm run test:sobrecarga` | Sobrecarga hasta el punto de quiebre: lectura hasta 1 600 usuarios y escritura hasta 300 (`reports/sobrecarga-resumen.json`). Se espera que falle: mide el límite | RNF-02, RNF-05 |
| `npm run test:robustez` | Entradas inválidas y concurrencia; incluye 3 `test.failing` que documentan defectos abiertos (DEF-11 a 13) | RNF-03, RNF-05 |
| `npm run test:mutacion` | Pruebas de mutación con Stryker (umbral 70 %) | RNF-04 |
| `node scripts/tdd-fase.js <red\|green\|refactor> "<texto>"` | Registra una fase TDD en `reports/tdd/` | OE3 |

Antes de la primera ejecución E2E: `npx playwright install chromium`. Para Lighthouse en Windows: `CHROME_PATH` con la ruta de Google Chrome instalado.

**Resultados de esta versión (13/11/2026):** 188 pruebas Jest, 10 escenarios BDD (79 pasos), 31 pruebas E2E (escritorio y móvil), 229/229 en verde. Cobertura 98.42 % de líneas y 80.06 % de ramas. 0 violaciones WCAG en axe; Lighthouse 100. Carga: P95 21 ms con 50 VU. Estrés: 0 % errores hasta 200 usuarios. Producción: 0 vulnerabilidades (`npm audit`). Detalle en [`docs/metricas-calidad.md`](docs/metricas-calidad.md).

La matriz completa requisito → prueba está en [`docs/trazabilidad.md`](docs/trazabilidad.md).

### Pruebas manuales, CI/CD y mejora continua

| Documento o archivo | Contenido |
|---|---|
| [`docs/pruebas-manuales.md`](docs/pruebas-manuales.md) | Guiones de CP-MAN-01 a 05: NVDA, sesión exploratoria, teléfono real y flujo del artesano. Pendientes de ejecución por el equipo |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | Pipeline en GitHub Actions (7 trabajos) |
| [`Jenkinsfile`](Jenkinsfile) | El mismo pipeline en Jenkins, con publicación JUnit; requisitos en [`docs/herramientas-automatizacion.md`](docs/herramientas-automatizacion.md) §4 |
| [`docs/backlog-mejora.md`](docs/backlog-mejora.md) | 17 mejoras priorizadas por impacto y esfuerzo, cada una con evidencia y criterio de aceptación |

### Evidencias para la rúbrica (criterios 4 y 5)

| Comando | Genera |
|---|---|
| `npm run demo` | Ejecuta todo en orden (lint, Jest, BDD, E2E, k6, Lighthouse) y arma el registro |
| `npm run reporte` | `reports/registro-de-pruebas.html`: 36 casos formales con precondiciones, pasos, datos, esperado, obtenido, evidencia, defectos y revisión humana |
| `npm run test:coverage` | `coverage/index.html` y `reports/jest.html` (cada caso con su resultado) |
| `npm run test:e2e` | `reports/playwright/` con capturas por paso como evidencia |
| `npm run test:carga` | `reports/k6-resumen.json` (requiere k6 instalado) |
| `npm run test:lighthouse` | `reports/lighthouse/` (puntaje de accesibilidad) |
| `npm run test:mutacion` | `reports/mutacion/index.html` (Stryker; tarda ~30 min) |

El zip ya incluye la carpeta `reports/` con los resultados de la última ejecución.

---

## 3. Estructura

```
src/
  domain/           Reglas de negocio puras (TDD): pricing.js, orderStatus.js, money.js
  services/         Casos de uso: auth, catálogo, carrito, órdenes, productos, auditoría
  middleware/       JWT, roles, validación, errores, carga de imágenes
  routes.js         API REST
  validation.js     Esquemas zod (partición de equivalencia)
public/             Frontend accesible (HTML5 semántico, CSS, módulos ES)
db/migrations/      Esquema (SQL Server y SQLite)
db/seeds/           Datos de prueba
sql/sqlserver/      Scripts T-SQL: esquema, triggers, procedimientos, datos
tests/unit/         Pruebas unitarias del dominio
tests/integration/  Pruebas de API contra BD real en memoria
tests/bdd/          Features Gherkin + step definitions
tests/e2e/          Playwright con Page Object Model + axe
perf/               k6 y JMeter
security/           Reglas de OWASP ZAP
.github/workflows/  Pipeline CI/CD
docs/               Trazabilidad y decisiones de diseño
```

Arquitectura en capas: **Presentación** (`public/`, `routes.js`) → **Lógica de negocio** (`services/`, `domain/`) → **Acceso a datos** (Knex) → **SQL Server**.

---

## 4. Reglas de negocio

- **Precio por línea (HU-01):** si la cantidad ≥ cantidad mínima mayorista del producto, se cobra el precio mayorista.
- **Tipo de orden (RF-07):** mayorista si alguna línea tiene precio mayorista o el subtotal supera S/ 300.00.
- **Comisión (HU-02):** 5 % mayorista, 8 % minorista, sobre el subtotal de productos. El artesano recibe el resto.
- **Envío:** S/ 10 minorista, S/ 20 mayorista. Se genera una orden por artesano.
- **Inventario (HU-03):** descuento atómico con `UPDATE … WHERE stockActual >= cantidad`. Si una línea falla, toda la compra hace ROLLBACK. Un CHECK impide stock negativo incluso fuera de la API.
- **Precio congelado (RF-07):** el detalle de la orden guarda el precio del momento de la compra.
- **Estados (RF-06):** Pendiente → Confirmado → En Preparación → Despachado, sin saltos ni retrocesos.
- **Auditoría (RNF-06):** todo cambio de precio o stock queda en `auditoria_productos`; un trigger impide modificarla o borrarla.

Cómo se resolvieron las inconsistencias de la especificación: [`docs/decisiones.md`](docs/decisiones.md).

---

## 5. API REST

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| POST | `/api/auth/registro` | — | Registro de comprador o productor |
| POST | `/api/auth/login` | — | Inicio de sesión (JWT) |
| GET | `/api/auth/perfil` | Cualquiera | Datos del usuario |
| GET | `/api/productos` | — | Catálogo (`q`, `region`, `idCategoria`, `precioMin`, `precioMax`, `pagina`, `tamanoPagina`) |
| GET | `/api/productos/:id` | — | Detalle |
| GET | `/api/categorias`, `/api/regiones`, `/api/reglas` | — | Datos para filtros |
| GET | `/api/carrito` | Comprador | Carrito con precios y comisiones calculados |
| POST | `/api/carrito/items` | Comprador | Agregar `{ idProducto, cantidad }` |
| PUT / DELETE | `/api/carrito/items/:idProducto` | Comprador | Cambiar cantidad / quitar |
| POST | `/api/ordenes/checkout` | Comprador | Confirmar `{ direccionEntrega, ciudad, telefono }` |
| GET | `/api/ordenes`, `/api/ordenes/:codigo` | Comprador | Mis pedidos |
| GET / POST | `/api/productor/productos` | Productor | Mis productos / publicar (multipart con `imagen`) |
| PUT | `/api/productor/productos/:id` | Productor | Editar |
| GET | `/api/productor/ordenes` | Productor | Pedidos recibidos (`?estado=`) |
| PATCH | `/api/productor/ordenes/:id/estado` | Productor | Avanzar estado `{ estado }` |
| GET | `/api/productor/resumen` | Productor | Ventas y liquidaciones |
| GET | `/api/admin/auditoria` | Admin | Bitácora (`?idProducto=`) |

Los errores siempre devuelven `{ "error": { "codigo", "mensaje", "detalles?" } }` sin trazas internas.

---

## 6. Seguridad (OWASP Top 10)

| Riesgo | Control |
|---|---|
| A01 Control de acceso | Roles por ruta; filtros por dueño en cada consulta (IDOR devuelve 404) |
| A02 Fallos criptográficos | bcrypt para contraseñas; JWT HS256 con secreto obligatorio en producción |
| A03 Inyección / XSS | Consultas parametrizadas, comodines LIKE escapados, `textContent` en el frontend, CSP `script-src 'self'` |
| A04 Diseño inseguro | Precios y comisiones calculados solo en el servidor; el cliente no puede enviarlos |
| A05 Configuración | helmet, sin `X-Powered-By`, errores genéricos, límite de 100 KB en JSON |
| A07 Autenticación | Política de contraseñas, mensaje genérico, rate limit de 20 intentos/15 min |
| A08 Integridad | Imágenes validadas por bytes mágicos, no por extensión; auditoría inmutable |
