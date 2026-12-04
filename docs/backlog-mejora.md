# Backlog de mejora priorizado

**Proyecto:** AyniMarket – Marketplace Solidario
**Fecha de corte:** 03/12/2026
**Base de evidencia:**
- Ejecuciones del 13/11/2026: Jest 188/188, Playwright 31/31, Cucumber 10/10, Lighthouse, estrés, `npm audit`.
- Corrida de Stryker del 23/10/2026: 920 mutantes, puntaje 86.9 %.

Cada ítem nace de un hallazgo medido en un archivo del proyecto. Ninguno sale de una opinión. Para cada uno se indica la evidencia, la causa, la mejora y un criterio de aceptación verificable.

---

## 1. Método de priorización

| Escala | 1 | 3 | 5 |
|---|---|---|---|
| **Impacto** (riesgo para el usuario o para la evaluación si no se corrige) | Cosmético o interno | Afecta una característica de calidad de ISO 25010 o una métrica reportada | Afecta seguridad, dinero del productor o un criterio de la rúbrica |
| **Esfuerzo** | Menos de 2 horas, una persona | Medio día | Más de un día o depende de infraestructura externa |

- **Puntaje = Impacto ÷ Esfuerzo.**
- **Prioridad:**
  - **P1** si el impacto es 5, o si el impacto es ≥ 3 y el puntaje ≥ 2 (se atiende antes de la evaluación final).
  - **P2** si el puntaje es ≥ 1.
  - **P3** si el puntaje es menor que 1.
- La tabla se ordena por prioridad y, dentro de cada prioridad, por puntaje de mayor a menor.
- **Severidad**, con la misma escala de `tests/casos/defectos.js`:
  - **Alta:** puede causar pérdida de dinero, de datos o de seguridad.
  - **Media:** falla una regla de negocio sin pérdida directa.
  - **Baja:** el resto.

---

## 2. Backlog

| ID | Hallazgo (evidencia) | ISO 25010 | Sev. | Imp. | Esf. | Puntaje | Prioridad |
|---|---|---|---|---|---|---|---|
| B-01 | La validación de la firma de imágenes no está protegida por pruebas: sobreviven 4 mutantes en `src/middleware/upload.js` (L20–21), entre ellos `every → some` | Seguridad | Alta | 5 | 1 | 5.0 | P1 |
| B-04 | La regla "basta una línea mayorista" no se prueba con un carrito mixto: sobrevive `some → every` en `pricing.js` L68 (regla de DEF-07) | Adecuación funcional | Media | 4 | 1 | 4.0 | P1 |
| B-05 | El límite "cantidad igual al stock" no se prueba en el carrito: sobreviven `<= → <` y otro mutante en `cartService.js` L69 | Adecuación funcional | Media | 4 | 1 | 4.0 | P1 |
| B-06 | La edición parcial de un producto puede perder la escala mayorista sin que una prueba lo note: sobreviven 6 mutantes en `productService.js` L57–58 | Adecuación funcional | Media | 4 | 1 | 4.0 | P1 |
| B-07 | Los umbrales de k6 se contradicen entre ejecuciones: la captura del T2 cruzó `http_req_failed` (2.37 %) y `checks` (98.33 %), y `k6-resumen.json` cumple | Eficiencia | Media | 3 | 1 | 3.0 | P1 |
| B-10 | La auditoría del descuento de stock en el checkout no se verifica: sobrevive `+ → -` en `orderService.js` L58 (`valorAnterior`) | Seguridad (trazabilidad) | Media | 3 | 1 | 3.0 | P1 |
| B-02 | El pipeline CI/CD (`ci.yml`, `Jenkinsfile`) no tiene una ejecución registrada; CP-SEG-02 (ZAP) y la construcción Docker quedan pendientes | Mantenibilidad | Alta | 5 | 2 | 2.5 | P1 |
| B-03 | El checkout con un producto desactivado no tiene prueba: sobreviven 3 mutantes en `orderService.js` L32 | Fiabilidad | Alta | 5 | 2 | 2.5 | P1 |
| B-08 | La accesibilidad no se validó con un lector de pantalla; axe y Lighthouse cubren solo una parte de WCAG (CP-MAN-01 y CP-MAN-02 pendientes) | Usabilidad | Media | 4 | 2 | 2.0 | P1 |
| B-14 | El frontend duplica la regla de la sugerencia mayorista en lugar de usar `sugerenciaMayorista` de la API | Mantenibilidad | Baja | 2 | 1 | 2.0 | P2 |
| B-09 | La deuda técnica no tiene evidencia: SonarQube está configurado (`sonar-project.properties`) pero nunca se ejecutó | Mantenibilidad | Baja | 3 | 2 | 1.5 | P2 |
| B-11 | El conflicto por edición concurrente del estado de una orden no se prueba: sobrevive `orderService.js` L179 | Fiabilidad | Media | 3 | 2 | 1.5 | P2 |
| B-12 | La base de producción (SQL Server) no se probó; todas las ejecuciones usan SQLite | Portabilidad | Media | 4 | 3 | 1.3 | P2 |
| B-13 | Ramas sin cubrir en la infraestructura: `sqliteNativo.js` 35.7 % (5/14), `config.js` 47.2 % (17/36) | Mantenibilidad | Baja | 2 | 2 | 1.0 | P2 |
| B-15 | No hay pantalla para editar el perfil del artesano, aunque la API (`PUT /api/productor/perfil`, CP-SF-06) existe y está probada | Adecuación funcional | Baja | 2 | 2 | 1.0 | P2 |
| B-16 | Límite de capacidad: el P50 sube de 17.8 a 349.6 ms entre 287 y 1 139 req/s (`estres-resumen.json`) | Eficiencia | Baja | 2 | 3 | 0.7 | P3 |
| B-17 | Cuatro advertencias de complejidad en `scripts/generar-reporte.js` (`eslint.json`) | Mantenibilidad | Baja | 1 | 2 | 0.5 | P3 |

**Efecto esperado en las métricas:**
- Si se cierran B-01 y B-03 a B-06 y B-10, se eliminan 17 mutantes de lógica.
- El puntaje de mutación pasaría de 86.9 % (792/911) a un máximo de 88.8 % (809/911).
- Ninguna de esas pruebas exige cambiar código de producción, salvo que la nueva prueba revele un defecto.

---

## 3. Detalle de los ítems P1

### B-01 · Validación de la firma binaria de imágenes (seguridad)
- **Evidencia:** en `reports/mutacion/mutation.json`, `src/middleware/upload.js` L21 tiene vivos los mutantes `f.bytes.every(...) → f.bytes.some(...)` y `>= → >`. En L20 sobrevive `!Buffer.isBuffer(buffer) → false`.
- **Causa:** las pruebas de `tests/unit/upload.test.js` usan archivos completamente válidos o completamente inválidos. Ninguna usa un archivo que coincida **solo en parte** con la firma PNG o JPG.
- **Riesgo:** si alguien cambiara `every` por `some`, un archivo que empiece con un solo byte correcto (por ejemplo `0x89` seguido de código) pasaría como imagen. Es la regla OWASP A08 que el proyecto declara cumplir.
- **Mejora:** agregar tres casos de valor límite:
  1. un buffer con solo el primer byte de la firma PNG;
  2. un buffer de exactamente 8 bytes con la firma PNG completa;
  3. un valor que no sea `Buffer`.
- **Criterio de aceptación:** los 4 mutantes de `upload.js` quedan como `Killed` en una nueva corrida de Stryker.

### B-02 · Ejecución registrada del pipeline
- **Evidencia:**
  - No existe ningún registro de ejecución de `.github/workflows/ci.yml` ni del `Jenkinsfile`.
  - CP-SEG-02 es el único caso pendiente de la matriz.
  - `docs/docker.md` declara que la imagen no se ha construido.
- **Causa:** el entregable se preparó en un equipo sin Docker y sin repositorio remoto.
- **Riesgo:** la rúbrica del examen final exige un *pipeline CI/CD funcional*. Un pipeline configurado sin ejecución queda en "Logrado" como máximo.
- **Mejora:** subir el proyecto a un repositorio de GitHub y ejecutar `ci.yml` una vez, o levantar Jenkins con Docker y ejecutar el `Jenkinsfile`. Luego guardar los artefactos (`resultados-*`, `zap-reporte`) en `reports/ci/`.
- **Criterio de aceptación:** una ejecución con los 7 trabajos en verde, más su URL o una captura en el informe. CP-SEG-02 pasa a "Aprobado" con el reporte de ZAP como evidencia.

### B-03 · Checkout con un producto desactivado
- **Evidencia:** en `orderService.js` L32 sobreviven el bloque `{}`, `some → every` y `false`. El bloque que rechaza un producto desactivado puede borrarse sin que falle ninguna prueba.
- **Causa:** `checkout.test.js` desactiva productos en el catálogo, pero nunca **después** de que el comprador los agregó al carrito.
- **Riesgo:** se podría vender un producto que el artesano retiró, por ejemplo por falta de existencias reales.
- **Mejora:** una prueba de integración en tres pasos:
  1. el comprador agrega el producto al carrito;
  2. el artesano lo desactiva;
  3. el checkout responde 409 y no crea la orden.
- **Criterio de aceptación:** los 3 mutantes de L32 quedan `Killed`, y hay un caso nuevo en la matriz con su evidencia.

### B-04 · Regla mayorista con carrito mixto
- **Evidencia:** en `pricing.js` L68 sobrevive `lineasInternas.some(...) → every(...)`.
- **Causa:** CP-UNI-04, el caso que se creó para DEF-07, usa **una sola** línea. Con una sola línea, `some` y `every` dan el mismo resultado.
- **Riesgo:** la regla de DEF-07 podría volver a romperse sin que ninguna prueba lo detecte.
- **Mejora:** un caso con una línea mayorista y otra minorista cuyo subtotal no supere S/ 300. Debe dar una orden MAYORISTA con 5 % de comisión.
- **Criterio de aceptación:** el mutante de L68 queda `Killed`.

### B-05 · Cantidad igual al stock en el carrito
- **Evidencia:** en `cartService.js` L69 sobreviven `cantidad <= stockActual → cantidad < stockActual` y `→ false`.
- **Causa:** el análisis de valores límite de CP-RF03-01 prueba "stock + 1" (rechazo), pero no "cantidad = stock" (aceptación exacta).
- **Mejora:** agregar al carrito exactamente las 5 unidades del Retablo y verificar `disponible: true` y `puedeConfirmar: true`.
- **Criterio de aceptación:** los 2 mutantes de L69 quedan `Killed`.

### B-06 · Edición parcial de un producto
- **Evidencia:** en `productService.js` L57–58 sobreviven 6 mutantes de `precioMayorista` y `cantidadMinimaMayorista`, todos del tipo `!== undefined`.
- **Causa:** las pruebas de edición siempre envían el producto completo.
- **Riesgo:** si un artesano edita solo el stock, podría perder sin aviso su escala mayorista y cobrar precio minorista.
- **Mejora:** editar solo `stockActual` y verificar que `precioMayorista` y `cantidadMinimaMayorista` no cambian.
- **Criterio de aceptación:** los 6 mutantes quedan `Killed`.

### B-07 · Volver a ejecutar k6
- **Evidencia:** la captura de k6 del T2 muestra los umbrales `checks` y `http_req_failed` cruzados. `reports/k6-resumen.json` muestra 0 % de fallos.
- **Mejora:** instalar k6 (`winget install k6 --source winget`) y ejecutar `npm run test:carga` dos veces.
- **Criterio de aceptación:** dos ejecuciones consecutivas con todos los umbrales cumplidos. Si alguna falla, se registra como defecto y se analiza su causa.

### B-08 · Validación manual con lector de pantalla
- **Evidencia:** CP-MAN-01 y CP-MAN-02 están pendientes (ver `docs/pruebas-manuales.md`). Lighthouse lista 10 comprobaciones de accesibilidad que pide verificar manualmente.
- **Mejora:** ejecutar los guiones con NVDA en Windows y registrar los resultados y las capturas.
- **Criterio de aceptación:** CP-MAN-01 y CP-MAN-02 con resultado y evidencia. Cada barrera encontrada se registra como defecto con su severidad.

### B-10 · Auditoría del descuento de stock
- **Evidencia:** en `orderService.js` L58 sobrevive `valorAnterior: stockActual + cantidad → stockActual - cantidad`.
- **Causa:** CP-RNF06-01 verifica la auditoría al **editar** un producto, pero no al **vender**.
- **Mejora:** después de un checkout, consultar `auditoria_productos` y verificar que el valor anterior y el nuevo del stock coinciden con la venta.
- **Criterio de aceptación:** el mutante de L58 queda `Killed`.

---

## 4. Riesgos aceptados (no se corrigen)

| Hallazgo | Razón para aceptarlo |
|---|---|
| 38 mutantes `StringLiteral` vivos (textos de mensajes de error) | Cambian el texto, no el comportamiento. Las pruebas verifican el código del error (`STOCK_INSUFICIENTE`, `TRANSICION_INVALIDA`), que es el contrato de la API |
| 33 vulnerabilidades en dependencias de desarrollo (`npm-audit.json`) | No llegan a producción, porque la imagen Docker instala con `--omit=dev`. Corregirlas exige bajar versiones mayores de Jest y Stryker |
| Sin pasarela de pago | Decisión de alcance: el pago es contra entrega |

---

## 5. Plan de atención

| Sprint | Ítems | Resultado esperado |
|---|---|---|
| Antes de la evaluación final | B-01, B-03, B-04, B-05, B-06, B-10 | 17 mutantes de lógica eliminados; puntaje de mutación de hasta 88.8 % |
| Antes de la evaluación final | B-02, B-07, B-08 | Pipeline funcional con evidencia, CP-SEG-02 cerrado, k6 confirmado y pruebas manuales ejecutadas |
| Siguiente iteración | B-09, B-11, B-12, B-13, B-14, B-15 | Deuda técnica medida, producción validada con SQL Server y frontend alineado con la API |
| Mejora continua | B-16, B-17 | Capacidad y mantenibilidad del script de reportes |

Después de cada ítem cerrado se vuelven a ejecutar `npm run test:coverage`, `npm run test:mutacion` y `npm run reporte`, y se actualizan la matriz y `docs/metricas-calidad.md`.

---

## 6. Defectos abiertos encontrados con pruebas de robustez y sobrecarga (03/12/2026)

Estos ítems vienen de casos que **fallaron** al ejecutarse (ver `docs/pruebas-no-funcionales.md` §1.6 y §1.7). Cada uno tiene su defecto en `tests/casos/defectos.js` y su prueba de regresión ya escrita.

| ID | Defecto | Sev. | Imp. | Esf. | Puntaje | Prioridad | Mejora y criterio de aceptación |
|---|---|---|---|---|---|---|---|
| B-18 | DEF-13: colisión del código de orden → 500 | Media | 4 | 1 | 4.0 | P1 | Código con 6 bytes aleatorios y reintento ante la violación de unicidad. **Acepta:** CP-CON-01 pasa de `test.failing` a `test` y en verde |
| B-19 | DEF-11: cuerpo > 100 KB → 500 | Baja | 3 | 1 | 3.0 | P1 | Traducir `entity.too.large` a 413 en `manejarErrores`. **Acepta:** CP-NEG-01 en verde como `test` |
| B-20 | DEF-12: charset no soportado → 500 | Baja | 3 | 1 | 3.0 | P1 | Traducir `charset.unsupported` y `encoding.unsupported` a 415. **Acepta:** CP-NEG-02 en verde como `test` |
| B-21 | DEF-15: quiebre de escritura a 300 compradores | Media | 4 | 3 | 1.3 | P2 | Probar con SQL Server (B-12) y una cola de checkout. **Acepta:** CP-SOB-02 cumple con 300 usuarios |
| B-22 | DEF-14: quiebre de lectura a 800 usuarios | Media | 3 | 3 | 1.0 | P2 | Repetir con un generador externo (B-16) para aislar la causa; luego ajustar el backlog de conexiones o usar `node:cluster`. **Acepta:** CP-SOB-01 cumple con 800 usuarios en 2 ejecuciones |

B-18 a B-20 se corrigen en menos de una hora cada uno, y sus pruebas ya existen: basta con cambiar `test.failing` por `test` cuando el código esté corregido.
