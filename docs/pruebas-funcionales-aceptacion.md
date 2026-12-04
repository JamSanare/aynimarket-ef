# Pruebas Funcionales y de Aceptación (OE4)

**Proyecto:** AyniMarket – Marketplace Solidario  
**Objetivo Específico 4:** Implementar y documentar las pruebas funcionales de extremo a extremo (E2E) y de aceptación basadas en comportamiento (Behavior-Driven Development - BDD).

---

## 1. Pruebas de Aceptación con BDD (Cucumber.js + Gherkin)

AyniMarket utiliza **Cucumber.js** con archivos de características (`.feature`) redactados en español nativo (`# language: es`), permitiendo que stakeholders no técnicos, docentes y evaluadores comprendan exactamente qué valida cada escenario.

### 1.1 Estructura de las Pruebas BDD
- **Directorio de Características:** [`tests/bdd/features/`](../tests/bdd/features)
  - `HU-01_escala_precios_mayoristas.feature`: 7 escenarios (incluye `Esquema del escenario` con tabla de datos BVA).
  - `HU-02_checkout_comision_escalonada.feature`: 2 escenarios (comisión 5 % y 8 %).
  - `HU-03_control_inventario.feature`: 1 escenario de concurrencia física.
  - `HU-04_accesibilidad_catalogo.feature`: 1 escenario de validación universal.
- **Definición de Pasos (*Step Definitions*):** [`tests/bdd/steps/pasos.js`](../tests/bdd/steps/pasos.js)
  - Los pasos no son mocks; se conectan a la API real vía `supertest` contra una base de datos SQLite en memoria que se reinicia limpiamente antes de cada escenario (`Before(prepararBD)`).

### 1.2 Ejecución y Evidencia
- **Comando:** `npm run test:bdd`
- **Resultados:** 10 escenarios (79 pasos Gherkin), 100 % aprobados.
- **Reporte:** `reports/cucumber.html` y `reports/cucumber.json`.

---

## 2. Pruebas Funcionales E2E con Playwright

Las pruebas de extremo a extremo automatizan la interacción en un navegador web real (Chromium y Firefox) simulando el comportamiento del usuario comprador y del artesano productor.

### 2.1 Patrón de Diseño: Page Object Model (POM)
Para evitar la fragilidad de los selectores HTML y facilitar el mantenimiento, los componentes y acciones de la interfaz están encapsulados en [`tests/e2e/pages/index.js`](../tests/e2e/pages/index.js):

```javascript
// Ejemplo de abstracción POM en AyniMarket
class PaginaCatalogo {
  constructor(page) { this.page = page; }
  async abrir() { await this.page.goto('/#/'); }
  async filtrarPorRegion(region) { ... }
  async agregarAlCarrito(nombreProducto, cantidad) { ... }
}
```

### 2.2 Flujos Críticos Automatizados
En [`tests/e2e/compra-mayorista.spec.js`](../tests/e2e/compra-mayorista.spec.js):
1. **Flujo de Compra Mayorista Completo (`CP-E2E-01`):**
   - El comprador inicia sesión.
   - Busca el producto "Torito de Pucará" en el catálogo.
   - Agrega 12 unidades al carrito.
   - Verifica que la UI muestre la etiqueta `"Precio Mayorista Aplicado"` y el precio S/ 32.00 c/u.
   - Diligencia el formulario de checkout accesible con dirección y teléfono.
   - Confirma la compra y valida el código generado `AYN-AAAAMMDD-XXXXXX`, el estado `Pendiente` y que el contador del carrito se reinicie a cero.
2. **Validación de Bloqueo por Exceso de Stock (`CP-E2E-02`):**
   - Intenta comprar más unidades que las disponibles en inventario físico.
   - Valida que se despliegue una alerta visible y anunciada para lectores de pantalla (`role="alert"`).
3. **Flujo del Productor (`CP-E2E-03`):**
   - El artesano ingresa a su panel privado, consulta la orden recién recibida y pulsa `"Marcar como Confirmado"`, verificando el cambio de estado en tiempo real.

### 2.3 Matriz Multi-Navegador y Responsividad
Configurada en [`playwright.config.js`](../playwright.config.js):
- **Desktop Chromium** (1280 × 720 px).
- **Desktop Firefox** (1280 × 720 px).
- **Mobile Emulation Pixel 7** (393 × 851 px con emulación táctil).
- **Total:** 30 ejecuciones E2E (18 en escritorio y 12 en móvil), con capturas de pantalla automáticas por cada paso como evidencia en `reports/playwright/`.
