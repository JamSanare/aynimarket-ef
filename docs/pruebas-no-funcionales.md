# Pruebas No Funcionales (ISO/IEC 25010) (OE5)

**Proyecto:** AyniMarket – Marketplace Solidario  
**Estándar:** ISO/IEC 25010 (Modelo de Calidad de Producto de Software)  
**Objetivo Específico 5:** Evaluar y validar las características no funcionales del sistema: Eficiencia de Desempeño, Usabilidad/Accesibilidad, Seguridad, Fiabilidad y Mantenibilidad.

---

## 1. Eficiencia de Desempeño y Carga (RNF-02)

### 1.1 Objetivos de Nivel de Servicio (SLO)
- **Percentil 95 (P95) del tiempo de respuesta:** $\le 2.5\ \text{segundos}$ ($2500\ \text{ms}$) bajo carga concurrente.
- **Tasa de error HTTP (`http_req_failed`):** $< 1.0\ \%$.
- **Capacidad de concurrencia:** Mínimo 50 usuarios virtuales (VU) simultáneos navegando el catálogo y ejecutando compras.

### 1.2 Implementación con k6 (`perf/k6-carga.js`)
Configuración de escenarios con dos tipos de carga combinada:
- **Escenario `catalogo`:** Rampa de 0 a 50 VU en 30 s, sostenida durante 1 minuto realizando búsquedas aleatorias (`q=torito`, `region=Cusco`, filtros de precio y paginación).
- **Escenario `compras`:** 5 VU concurrentes autenticados ejecutando el ciclo de carrito y checkout de forma continua.

```javascript
// Umbrales formales en perf/k6-carga.js
thresholds: {
  http_req_duration: ['p(95)<2500'],
  'http_req_duration{grupo:catalogo}': ['p(95)<2500'],
  tiempo_checkout: ['p(95)<2500'],
  http_req_failed: ['rate<0.01'],
  checks: ['rate>0.99'],
}
```

### 1.3 Resultados Obtenidos
- **P50 (Mediana) global:** $1.77\ \text{ms}$ (grupo catálogo: $1.67\ \text{ms}$)
- **P95 global:** $21.0\ \text{ms}$; catálogo $15.5\ \text{ms}$; checkout $29.3\ \text{ms}$ (holgadamente inferior al límite de $2500\ \text{ms}$)
- **P99:** no incluido en `reports/k6-resumen.json` (k6 exporta P90 y P95 por defecto); la prueba de estrés (sección 1.5) sí lo mide
- **Tasa de error:** $0.00\ \%$
- **Throughput:** $60.7$ peticiones por segundo ($2\,858$ peticiones en la ejecución registrada, `reports/k6-resumen.json`).
- **Evidencia alternativa:** [`scripts/medir-rendimiento.js`](../scripts/medir-rendimiento.js) (medidor nativo sin dependencias de k6) y plan JMeter en [`perf/jmeter-catalogo.jmx`](../perf/jmeter-catalogo.jmx).

---

### 1.4 Cómo leer los umbrales en `reports/k6-resumen.json`

El archivo marca cada umbral como `false` (por ejemplo `"p(95)<2500": false`). **No significa que el umbral falló.** El formato `--summary-export` de k6 guarda en cada umbral su estado `LastFailed` ("¿falló?"), así que `false` quiere decir que **no falló**. Lo confirman los valores medidos: P95 de 21.0 ms frente a 2500 ms y 0 % de errores. La misma inversión afecta a `http_req_failed`: `"passes": 0` cuenta las peticiones que fallaron (0) y `"fails": 2858` las que no fallaron.

| Umbral | Valor medido | En el archivo | Lectura |
|---|---|---|---|
| `http_req_duration` p(95) < 2500 | 21.0 ms | `false` | Cumple |
| `http_req_duration{grupo:catalogo}` p(95) < 2500 | 15.5 ms | `false` | Cumple |
| `tiempo_checkout` p(95) < 2500 | 29.3 ms | `false` | Cumple |
| `http_req_failed` rate < 0.01 | 0 / 2858 | `false` | Cumple |
| `checks` rate > 0.99 | 4108 / 4108 | `false` | Cumple |

### 1.5 Prueba de estrés (CP-EST-01, ejecutada el 13/11/2026)

- **Script:** `scripts/estres.js` (`npm run test:estres:node`). Sigue el mismo perfil que `perf/k6-estres.js` y agrega un pico de 400 usuarios sin pausa para buscar el punto de quiebre. Se usó Node porque k6 no está instalado en la máquina del equipo; en el pipeline corre el job `estres`.
- **Entorno:** Windows 11, Intel i9-10900KF (20 hilos), 32 GB, Node 24.20, SQLite temporal. El generador y el servidor corrieron en la misma máquina, así que los tiempos son una cota superior.
- **Evidencia:** `reports/estres-resumen.json`.

| Etapa | Usuarios | Peticiones | req/s | P50 | P95 | P99 | Errores |
|---|---|---|---|---|---|---|---|
| Carga normal | 0→50 | 1 465 | 48.8 | 11.9 ms | 24.2 ms | 31.5 ms | 0 % |
| Carga alta | 50→100 | 8 693 | 144.9 | 14.5 ms | 32.7 ms | 44.6 ms | 0 % |
| Estrés (4× nominal) | 100→200 | 17 225 | 287.1 | 17.8 ms | 59.0 ms | 90.5 ms | 0 % |
| Pico sin pausa | 400 | 34 165 | 1 138.8 | 349.6 ms | 425.8 ms | 471.8 ms | 0.07 % (24 de red, 0 de 5xx) |
| Recuperación | 10 | 580 | 19.3 | 13.2 ms | 25.5 ms | 28.4 ms | 0 % |

**Resultado: APROBADO.** Se cumplieron los cinco umbrales: errores < 5 % y P95 < 5 s en cada etapa de estrés, ninguna respuesta 5xx, y en recuperación 0 % de errores con P95 ≤ 2.5 s.

**Interpretación.**
- Hasta 200 usuarios con pausa, el sistema escala casi linealmente: el throughput se multiplica por 6 y el P95 pasa de 24 a 59 ms.
- El quiebre aparece en el pico sin pausa. El P50 salta de 18 a 350 ms, es decir, las peticiones hacen cola. Node atiende en un solo hilo y SQLite accede de forma síncrona, así que el límite práctico está entre 290 y 1 140 req/s.
- Incluso en ese punto el servidor no devolvió errores 5xx. Los 24 fallos fueron cortes de conexión del cliente: se observaron más de 800 sockets en TIME_WAIT, lo que apunta al generador local y no al servidor.
- Al bajar la carga, el sistema volvió a los tiempos de referencia (P95 25.5 ms), sin degradación residual.

**Mejoras propuestas:**
- Ejecutar el generador en otra máquina para separar el límite del cliente del límite del servidor.
- Repetir la prueba con SQL Server, que admite escrituras concurrentes.
- Evaluar un clúster de Node (`node:cluster`) si la demanda proyectada supera las 300 req/s sostenidas.

### 1.6 Sobrecarga hasta el punto de quiebre (CP-SOB-01 y CP-SOB-02, 03/12/2026)

La prueba de estrés de la sección 1.5 confirma una degradación controlada hasta 400 usuarios. Esta prueba tiene otro objetivo: **subir la carga hasta que el sistema deje de cumplir** RNF-02 y RNF-05 (P95 ≤ 2 500 ms y fallos < 1 % en cada etapa). Por eso se espera que falle; el resultado útil es el punto de quiebre.

- **Script:** `scripts/sobrecarga.js` (`npm run test:sobrecarga`). Levanta su propio servidor con SQLite temporal.
- **Fallos que cuenta:** respuestas 5xx, conexiones cortadas o rechazadas y tiempos de espera mayores a 30 s. Un 409 de stock es una respuesta de negocio válida y no se cuenta.
- **Evidencia:** `reports/sobrecarga-resumen.json` (ejecución 2) y `reports/sobrecarga-ejecucion-1.json`.
- **Entorno:** el mismo de la sección 1.5, con el generador en la misma máquina.

**Escenario A: lectura del catálogo sin pausa (CP-SOB-01)**

| Usuarios | Ejecución 1: P95 / fallos | Ejecución 2: P95 / fallos | Cumple |
|---|---|---|---|
| 400 | 420.6 ms / 0 % | 431.5 ms / 0 % | Sí |
| 800 | 1 121.8 ms / **5.88 %** | 1 192.6 ms / **4.95 %** | **No** |
| 1 600 | 2 324.1 ms / 0 % | 2 028.3 ms / 0 % | Sí |

**Resultado: FALLIDO, con quiebre en 800 usuarios (DEF-14).**
- Los fallos son conexiones cortadas, no errores 5xx: el servidor no llega a aceptar a tiempo la ráfaga de conexiones nuevas.
- El patrón (falla a 800 y cumple a 1 600) se repitió en las dos ejecuciones. No es lineal, y con el generador en la misma máquina no se puede aislar si el límite está en el servidor o en la pila TCP local. Por eso el defecto pide repetir la prueba con un generador externo.

**Escenario B: carrito + checkout simultáneos (CP-SOB-02)**

| Usuarios | req/s | P95 | Fallos | Cumple |
|---|---|---|---|---|
| 25 | 110.8 | 270.5 ms | 0 % | Sí |
| 50 | 116.5 | 928.2 ms | 0 % | Sí |
| 100 | 119.1 | 1 489.5 ms | 0.04 % (1 error 500) | Sí |
| 200 | 131.2 | 2 302.2 ms | 0.04 % (1 error 500) | Sí, al límite |
| 300 | 321.4 | **3 130 ms** | **58.39 %** (3 751 conexiones rechazadas, 2 errores 500) | **No** |

**Resultado: FALLIDO, con quiebre en 300 usuarios (DEF-15).**
- El throughput de escritura se mantiene entre 110 y 130 req/s sin importar los usuarios, porque SQLite escribe con una sola conexión. Las peticiones hacen cola y el P95 crece casi en proporción.
- Con 300 usuarios las conexiones nuevas se rechazan. Las req/s suben a 321 solo porque las peticiones rechazadas terminan rápido.
- **El servidor no se cayó.** El proceso siguió vivo y volvió a responder al bajar la carga.

**Hallazgo adicional (DEF-13).** Los errores 500 aislados con 50, 100 y 200 usuarios vienen del mismo `INSERT` en `ordenes_compra`. La causa es una colisión del código de orden, que solo tiene 3 bytes aleatorios por día:
- Con unas 1 150 órdenes en un día, la probabilidad de colisión es de cerca de 4 %.
- La prueba CP-CON-01 la reproduce de forma determinística forzando el mismo código.
- El carrito se conserva tras el error, así que el comprador puede reintentar.

### 1.7 Robustez ante entradas inválidas (CP-NEG-01 a 05, 03/12/2026)

Prueba exploratoria en dos rondas (29 y 10 entradas) de valores límite y abuso: cuerpos gigantes, cadenas de 10 000 caracteres, enteros de 2^53, tokens alterados y path traversal. Los casos más representativos se automatizaron en `tests/integration/robustez.test.js` (`npm run test:robustez`).

| Caso | Entrada | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| CP-NEG-01 | Cuerpo JSON de 200 KB (límite 100 KB) | 413 | **500** ERROR_INTERNO | Fallido (DEF-11) |
| CP-NEG-02 | `charset=latin9` | 415 | **500** ERROR_INTERNO | Fallido (DEF-12) |
| CP-NEG-03 | Checkout con el carrito vacío | 400 | 400 "El carrito está vacío" | Aprobado |
| CP-NEG-04 | Búsqueda de 10 000 caracteres; página de 1 000 000 | 400 | 400 con el campo señalado | Aprobado |
| CP-NEG-05 | Precio 10.555, precio 1e20 y stock 1e15 | 400 | 400 con el límite señalado | Aprobado |
| CP-CON-01 | Dos órdenes con el mismo código aleatorio | 201 y 201 | 201 y **500** | Fallido (DEF-13) |

**Cómo se automatizan los fallos.** Los tres casos fallidos usan `test.failing` de Jest:
- La prueba afirma el comportamiento correcto (413, 415 y 201).
- Hoy falla, y Jest la cuenta como "pasada" mientras el defecto exista. Así la suite sigue en verde (194/194) sin ocultar el defecto.
- Cuando alguien lo corrija, Jest marcará la prueba como inesperada y habrá que cambiarla a `test(...)`.

**Lectura:**
- Las validaciones de negocio (zod) son sólidas: ninguna de las 39 entradas dejó datos inválidos en la base.
- La cantidad `"3"` enviada como texto se acepta convertida a número; es una conversión controlada, no un rechazo.
- Las fallas están en la capa HTTP: errores de `body-parser` que el manejador central no traduce y que terminan como 500 genéricos.

---

## 2. Usabilidad y Accesibilidad Universal (RNF-01 / WCAG 2.1 AA)

AyniMarket garantiza el derecho a la accesibilidad digital establecido en la **Ley General de la Persona con Discapacidad (Ley N.° 29973)**.

### 2.1 Auditoría Automatizada con axe-core en Playwright
En [`tests/e2e/accesibilidad.spec.js`](../tests/e2e/accesibilidad.spec.js):
- Se analizan las 7 vistas principales: Catálogo público, Catálogo filtrado sin resultados, Ingreso con mensajes de error, Registro de usuario, Carrito de compras, Formulario de Checkout y Panel del Artesano.
- Reglas auditadas: `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`.
- **Resultado:** **0 violaciones WCAG** críticas o serias en Desktop Chrome y Mobile Pixel 7.

### 2.2 Navegación por Teclado y Tecnologías de Asistencia
- **Salto al contenido principal:** Enlace oculto `<a href="#contenido" class="salto-contenido">` que se hace visible al recibir el foco inicial por teclado.
- **Gestión de Foco:** La función `enfocar()` en [`public/js/app.js`](../public/js/app.js#L92) transfiere el foco al encabezado `<h1>` de la nueva página al cambiar de hash, permitiendo a los lectores de pantalla anunciar la nueva vista.
- **Formularios Accesibles:** Los mensajes de error del servidor están enlazados a sus inputs mediante `aria-describedby` y el contenedor general tiene `role="alert"`.

### 2.3 Auditoría con Google Lighthouse
- **Comando:** `npm run test:lighthouse` ([`scripts/lighthouse.js`](../scripts/lighthouse.js))
- **Puntuación de Accesibilidad Obtenida:**
  - Catálogo: **100 / 100**
  - Ingreso: **100 / 100**
  - Registro: **100 / 100**

---

## 3. Seguridad (RNF-03 / OWASP Top 10)

| Control de Seguridad | Implementación en AyniMarket | Caso de Prueba / Evidencia |
|---|---|---|
| **A01: Broken Access Control** | Autenticación JWT HS256, roles (`COMPRADOR`, `PRODUCTOR`, `ADMIN`) y prevención de IDOR en base de datos. | `CP-RF01-02`, `CP-RNF03-02` |
| **A02: Cryptographic Failures** | Hashing con bcryptjs (cost factor 10), secretos obligatorios en producción. | `CP-RF01-01` |
| **A03: Injection & XSS** | Knex parametrizado, escape de LIKE en `dbUtils.patronLike`, CSP estricta en Helmet, creación de DOM sin `innerHTML`. | `CP-RNF03-01` |
| **A05: Security Misconfiguration** | Cabeceras Helmet (`nosniff`, `frame-ancestors: 'none'`), eliminación de `X-Powered-By`, escaneo dinámico con OWASP ZAP. | Job `seguridad` en `.github/workflows/ci.yml` |
| **A07: Identification & Auth** | Rate limit de 20 intentos/15 min en `/api/auth/*`, mitigación de timing attacks con hash bcrypt ficticio. | `CP-RF01-01` |
| **A08: Software & Data Integrity** | Detección binaria de imágenes por *magic bytes* (JPG/PNG), bitácora inmutable por triggers. | `CP-UNI-07`, `CP-RNF06-02` |
| **A06: Vulnerable & Outdated Components** | `npm audit` en el pipeline; las dependencias de producción bloquean el merge si hay severidad alta. | `CP-SEG-03`, DEF-09 |

### 3.1 Resultado de la auditoría de dependencias (`npm audit`, 13/11/2026)

| Alcance | Antes | Después | Evidencia |
|---|---|---|---|
| Producción (`--omit=dev`, 169 paquetes) | 8 altas | **0** | `reports/npm-audit-produccion.json` |
| Todo el árbol (1082 paquetes) | 37 (12 altas, 22 moderadas, 3 bajas) | 33 (8 altas, 24 moderadas, 1 baja) | `reports/npm-audit.json` |

- **Hallazgo (DEF-09):** las 8 vulnerabilidades altas de producción venían de `@azure/msal-node` (vía `mssql`), `follow-redirects` y `basic-ftp`. `basic-ftp` entraba por `chromedriver`, que estaba declarado como dependencia de producción aunque ningún archivo de `src/` lo usa.
- **Corrección:** `chromedriver` y `selenium-webdriver` pasaron a `devDependencies`, y `npm audit fix` sin `--force` actualizó las versiones transitivas. La suite completa (180 pruebas Jest) siguió en verde.
- **Riesgo aceptado:** las 33 vulnerabilidades restantes están solo en herramientas de prueba (Jest, Lighthouse, Stryker, ESLint, chromedriver). Corregirlas exige `--force`, que baja versiones mayores (por ejemplo, Jest 30 a 25) y rompe la suite. No llegan a producción: la imagen Docker instala con `npm ci --omit=dev`.

### 3.2 Escaneo dinámico (OWASP ZAP)

El job `seguridad` del pipeline ejecuta `zaproxy/action-baseline` contra la aplicación levantada, con las reglas de `security/zap-reglas.tsv`. **Todavía no hay un reporte de ZAP**: necesita Docker o GitHub Actions, y el equipo no ha registrado una ejecución del pipeline. Cuando corra, el reporte se publica como artefacto `zap-reporte`.

---

## 4. Fiabilidad y Concurrencia (RNF-05)

- **Control Atómico de Inventario:** El descuento de stock se realiza con una única sentencia condicional atómica a nivel de base de datos:
  ```sql
  UPDATE productos 
     SET stockActual = stockActual - @cantidad 
   WHERE idProducto = @idProducto AND stockActual >= @cantidad;
  ```
- **Prueba de Concurrencia Extrema (`CP-HU03-01`):** Verificada con `Promise.all` en [`checkout.test.js`](../tests/integration/checkout.test.js#L118-L142). Se garantiza que ante dos compras simultáneas que superan las existencias físicas, solo una obtiene éxito y la otra sufre un Rollback total sin inconsistencias ni stock negativo.

---

## 5. Mantenibilidad y Auditabilidad (RNF-06)

- **Bitácora Inmutable (`auditoria_productos`):** Cada variación de precio o stock queda asentada con el usuario, fecha y valores anterior y nuevo.
- **Protección a Nivel de Motor:**
  - En SQL Server: Trigger `INSTEAD OF UPDATE, DELETE` que lanza excepción `THROW 51000`.
  - En SQLite: Triggers `BEFORE UPDATE` y `BEFORE DELETE` con `RAISE(ABORT)`.
- **Validación Automatizada (`CP-RNF06-02`):** Las pruebas intentan ejecutar `UPDATE` y `DELETE` directos en la tabla y comprueban que el motor de base de datos aborte la transacción.
