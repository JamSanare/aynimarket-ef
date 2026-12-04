# Estrategia de Pruebas Unitarias, de Integración y TDD (OE3)

**Proyecto:** AyniMarket – Marketplace Solidario  
**Objetivo Específico 3:** Implementar y documentar la estrategia de pruebas unitarias y de integración bajo el enfoque de Desarrollo Guiado por Pruebas (Test-Driven Development - TDD) y cobertura de código.

---

## 1. Enfoque TDD (Test-Driven Development)

El núcleo de negocio de AyniMarket en [`src/domain/`](../src/domain) fue construido siguiendo el ciclo estricto de **Red-Green-Refactor**:

```
           ┌──────────────────────────────────────────┐
           │  1. RED: Escribir prueba unitaria antes  │
           │     del código y verificar que falle     │
           └────────────────────┬─────────────────────┘
                                │
                                ▼
           ┌──────────────────────────────────────────┐
           │  2. GREEN: Escribir el código mínimo     │
           │     necesario para hacer pasar el test   │
           └────────────────────┬─────────────────────┘
                                │
                                ▼
           ┌──────────────────────────────────────────┐
           │  3. REFACTOR: Limpiar el diseño,         │
           │     eliminar duplicación y optimizar     │
           └────────────────────┬─────────────────────┘
                                │ (repite ciclo)
                                └──────►
```

### 1.1 Casos de Aplicación TDD en el Dominio
- **`src/domain/money.js`:** Se definieron primero las pruebas de redondeo simétrico (*half-up*), manejo de números negativos e invariantes de céntimos en [`tests/unit/money.test.js`](../tests/unit/money.test.js). Luego se implementaron `aCentimos()`, `aSoles()` y `porcentaje()`.
- **`src/domain/orderStatus.js`:** Se modelaron las pruebas de las 10 combinaciones de transición de estados en [`tests/unit/orderStatus.test.js`](../tests/unit/orderStatus.test.js). La implementación garantizó que solo 3 transiciones sean válidas y las otras 7 lancen `ConflictError`.
- **`src/domain/pricing.js`:** Pruebas exhaustivas de cálculo de subtotal, comisiones escalonadas (5 % vs 8 %) y cargos de envío fijos (S/ 20 vs S/ 10) en [`tests/unit/pricing.test.js`](../tests/unit/pricing.test.js).

---

## 2. Estrategia de Pruebas de Integración (Base de Datos Real en Memoria)

### 2.1 Decisión Arquitectónica: Base de Datos Real vs. Mocks
En lugar de aislar los servicios con mocks de Knex o bases de datos simuladas, la suite de integración de AyniMarket utiliza **SQLite en memoria (`node:sqlite` con connection `:memory:`)**.

| Aspecto Evaluado | Pruebas con Mocks Tradicionales | Pruebas con SQLite en Memoria (AyniMarket) |
|---|---|---|
| **Velocidad de Ejecución** | Rápida (< 1 s) | **Ultra rápida** (~ 2 s para 151 pruebas) |
| **Validación de SQL Generado** | ❌ No prueba el SQL real | ✅ Ejecuta el SQL emitido por Knex |
| **Restricciones Relacionales** | ❌ No valida claves foráneas ni UNIQUEs | ✅ Ejecuta `PRAGMA foreign_keys = ON` y UNIQUEs |
| **Restricciones CHECK** | ❌ No detecta violaciones de motor | ✅ Valida `CHECK (stockActual >= 0)` real |
| **Transaccionalidad ACID** | ❌ Simulación superficial | ✅ Valida `trx.rollback()` y bloqueos de fila |
| **Triggers de Base de Datos** | ❌ Inexistentes en mocks | ✅ Ejecuta los triggers de auditoría inmutable |

### 2.2 Aislamiento de Estado Entre Pruebas
Para garantizar pruebas herméticas y reproducibles:
- Cada suite ejecuta `beforeEach(prepararBD)` en [`tests/integration/helpers.js`](../tests/integration/helpers.js).
- `prepararBD()` corre las migraciones desde cero sobre una instancia en memoria y siembra datos iniciales controlados.
- Ninguna prueba deja estado residual que afecte a las subsecuentes.

---

## 3. Cobertura de Código y Umbrales de Calidad

Configuración en [`jest.config.js`](../jest.config.js):
```javascript
coverageThreshold: {
  global: { lines: 75, branches: 75, functions: 75, statements: 75 },
}
```

### Resultados Obtenidos en la Última Ejecución:
- **Líneas ejecutadas:** **~99.1 %** (supera con holgura el umbral mínimo del 75 %).
- **Ramas condicionales (branches):** **~84.3 %**.
- **Funciones:** **~98.5 %**.
- **Sentencias (statements):** **~99.0 %**.
- **Total de Pruebas Automatizadas:** 151 pruebas Jest (100 % en verde).
- **Reportes Generados:**
  - `coverage/lcov-report/index.html` (Navegación visual interactiva línea por línea).
  - `reports/jest.html` (Detalle por caso, resultado y milisegundos de ejecución).
