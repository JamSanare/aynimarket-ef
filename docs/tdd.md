# Evidencia de TDD (OE3) – CP-TDD-01

**Regla desarrollada:** sugerencia de compra mayorista (HU-01, RF-07). Responde cuántas unidades le faltan a una línea minorista para alcanzar el precio mayorista y cuánto ahorraría el comprador al llegar a esa cantidad.

**Por qué esta regla:** existía solo en el frontend (`public/js/vistas/carrito.js`, "Agrega N más para pagar S/ X c/u"), sin pruebas y sin pasar por el motor de precios. Llevarla al dominio con TDD la vuelve verificable.

**Cómo se registró:** el entregable no incluye el historial de Git, así que cada fase se ejecutó con `node scripts/tdd-fase.js` y se guardó en `reports/tdd/`. Cada registro incluye:
- la fecha;
- el resultado de Jest;
- la huella SHA-256 del archivo de pruebas y de la implementación en ese momento.

Las huellas prueban el orden de los cambios. El archivo de pruebas mantiene la misma huella (`3e9c208b…`) en las tres fases, y la implementación cambia en cada una: `3adfa697…` sin la función, `7f6e3836…` en GREEN y `2d645320…` en REFACTOR.

## Ciclo

| Fase | Fecha (UTC) | Qué se hizo | Resultado | Evidencia |
|---|---|---|---|---|
| RED | 2026-11-13 18:45:22 | Se escribieron 7 pruebas en `tests/unit/sugerencia-mayorista.test.js`: 2 positivas, 2 de límite, 2 negativas y 1 de exactitud monetaria. `sugerirMayorista` todavía no existía. | 0/7 aprobadas | `reports/tdd/01-red.json` |
| GREEN | 2026-11-13 18:45:32 | Implementación mínima en `src/domain/pricing.js`, con aritmética directa de coma flotante. | 7/7 aprobadas | `reports/tdd/02-green.json` |
| REFACTOR | 2026-11-13 18:46:03 | Se calcula en céntimos (`aCentimos`/`aSoles`, la regla del proyecto para dinero), se reutiliza `tieneEscalaMayorista` y se expone `sugerenciaMayorista` en `GET /api/carrito` (`cartService.js`), con una prueba de integración nueva en `cart.test.js`. | 188/188 (suite unitaria e integración completa) | `reports/tdd/03-refactor.json`, `reports/evidencias/CP-TDD-01.json` |

## Casos de la prueba

| Escenario | Entrada | Esperado |
|---|---|---|
| Positivo | Torito (S/45 / S/32 desde 12), 11 u. | Faltan 1; ahorro 12 × (45 − 32) = S/ 156.00 |
| Positivo | Torito, 1 u. | Faltan 11 |
| Límite | Torito, 12 u. (exacto) | `null`: ya es mayorista |
| Límite | Torito, 13 u. | `null` |
| Negativo | Producto sin escala mayorista | `null` |
| Negativo | Cantidad 0, −1, 1.5, '3', null | `ValidationError` |
| Exactitud | S/8.33 / S/7.50 desde 3, 2 u. | Ahorro S/ 2.49 exacto |

## Lectura crítica

- En GREEN, la versión con coma flotante pasó las 7 pruebas. Eso no prueba que sea correcta: 3 × (8.33 − 7.50) dio 2.49 por coincidencia de redondeo. El refactor a céntimos alinea la función con `money.js` y elimina ese riesgo para cualquier precio.
- El resto del motor de precios (`pricing.test.js`) declara en su cabecera que se desarrolló con TDD, pero de eso no queda registro de fases. CP-TDD-01 es el ciclo con evidencia completa.
- **Pendiente:** que el frontend consuma `sugerenciaMayorista` de la API en lugar de recalcularla en `carrito.js`.
