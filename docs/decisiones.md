# Decisiones de diseño

Inconsistencias encontradas en la especificación formal y cómo se resolvieron en el código.

## 1. Umbral de S/ 300: «superar» (>) y no «mayor o igual» (≥)

RF-07 dice que la orden es mayorista cuando el subtotal **supera** S/ 300.00; la sección 17.1 dice **≥ S/ 300**. Se tomó el requisito formal (RF-07) porque tiene prioridad sobre la estrategia de pruebas. Los casos de valores límite lo fijan: S/ 300.00 → minorista (8 %), S/ 300.01 → mayorista (5 %). Si el equipo decide lo contrario, se cambia un solo operador en `src/domain/pricing.js` y las pruebas BVA muestran el efecto.

## 2. Precio por línea vs. clasificación de la orden

- El **precio unitario** de cada línea depende solo de su cantidad frente a `cantidadMinimaMayorista` del producto (HU-01).
- La **clasificación de la orden** (comisión y envío) es mayorista si alguna línea tiene precio mayorista **o** si el subtotal supera S/ 300 (RF-07).

Así, 11 Toritos cuestan S/ 45 c/u (S/ 495) y la orden igual paga 5 % de comisión por superar S/ 300.

## 3. Envío y comisión

La comisión se calcula sobre el subtotal de productos; el envío no comisiona y se suma al total que paga el cliente. Envío plano: S/ 10 minorista y S/ 20 mayorista, valores tomados de los escenarios de HU-02. Se agregó `montoEnvio` a `ordenes_compra` (no estaba en el diagrama).

## 4. Una orden por artesano

Si el carrito mezcla productos de varios artesanos, el checkout genera una orden por cada uno, dentro de la misma transacción. Cada artesano confirma y despacha lo suyo (RF-06) y recibe su propia liquidación.

## 5. Campos agregados al modelo de datos

| Tabla | Campo | Motivo |
|---|---|---|
| productos | `cantidadMinimaMayorista` | RF-07 la exige y no estaba en el diagrama |
| productos | `textoAlternativo`, `descripcion`, `imagenUrl` | HU-04 y RF-05 |
| ordenes_compra | `codigoOrden`, `idProductor`, `tipoOrden`, `subtotal`, `porcentajeComision`, `montoEnvio`, datos de entrega | RF-04, RF-07 |
| detalle_orden | `nombreProductoHistorico`, `tipoPrecio`, `subtotalLinea` | Congelar lo vendido |
| auditoria_productos | tabla completa | RNF-06 y sección 13 |

## 6. Nombre del sistema

El diagrama de paquetes usaba «KallpaMarket». El código usa **AyniMarket** en todo el proyecto.

## 7. Motor de base de datos

Producción: **SQL Server** (`DB_CLIENT=mssql`). Desarrollo y pruebas automatizadas: **SQLite** en memoria, para que la suite corra en segundos y en cualquier PC sin instalar SQL Server. Knex genera el SQL de cada motor a partir del mismo código; la lógica crítica (descuento atómico de stock, CHECK de stock no negativo, inmutabilidad de la auditoría) existe en ambos.

## 8. Frontend sin framework

La especificación sugiere React. Se usó JavaScript nativo con módulos ES para no requerir un paso de compilación y mantener una CSP estricta (`script-src 'self'`). La arquitectura (vistas, cliente API, utilidades DOM) permite migrar a React vista por vista si el curso lo exige.
