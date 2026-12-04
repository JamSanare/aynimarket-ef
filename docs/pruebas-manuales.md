# Pruebas manuales (CP-MAN-01 a CP-MAN-05)

**Proyecto:** AyniMarket – Marketplace Solidario
**Estándar:** ISO/IEC/IEEE 29119-3 (especificación y registro de pruebas)
**Estado:** guiones listos; **pendientes de ejecución por el equipo.** Los resultados obtenidos se registran aquí y en la matriz de casos después de ejecutar cada guion. No se completan por adelantado.

## Por qué hacen falta pruebas manuales

Las 229 pruebas automatizadas verifican reglas, API e interfaz, pero dejan tres huecos que una herramienta no cubre:

1. **Lectores de pantalla.** axe y Lighthouse revisan el código, no la experiencia con voz. El propio reporte de Lighthouse (`reports/lighthouse/catalogo.html`) lista 10 comprobaciones que pide verificar manualmente, entre ellas el orden de tabulación, el foco y las regiones dinámicas.
2. **Exploración.** Los casos automatizados confirman lo que ya se sabe. La prueba exploratoria busca lo que nadie anticipó.
3. **Dispositivos reales.** Playwright emula un Pixel 7, pero no un teléfono físico con el zoom del sistema activado.

## Cómo ejecutar

1. Levantar la aplicación con datos de demostración: `npm run db:reset` y luego `npm start`. Queda disponible en http://localhost:3000.
2. Usar las cuentas de demostración del `README.md`.
3. Ejecutar cada guion paso a paso y llenar su **hoja de registro** (sección final).
4. Guardar las evidencias en `reports/evidencias/manual/` con el nombre `CP-MAN-0X-<paso>.png`. Para NVDA, también se guarda el texto del **Visor de voz** (menú de NVDA → Herramientas → Visor de voz).
5. Por cada desvío:
   - registrar un defecto nuevo en `tests/casos/defectos.js` con su severidad;
   - en la matriz, cambiar el estado del caso a **Fallido**;
   - cuando el defecto se corrija, volver a ejecutar el guion.
6. Si todo coincide con el resultado esperado:
   - en la matriz, escribir el resultado obtenido;
   - cambiar el estado a **Aprobado**;
   - anotar en la columna "Revisor / responsable" quién ejecutó el caso.

---

## CP-MAN-01 · Catálogo con lector de pantalla (NVDA)

| Campo | Contenido |
|---|---|
| Requisito | HU-04, RNF-01. WCAG 2.1: 2.1.1 Teclado, 2.4.1 Evitar bloques, 2.4.3 Orden del foco, 4.1.2 Nombre, función y valor, 4.1.3 Mensajes de estado |
| Tipo y técnica | Manual, accesibilidad; prueba basada en la experiencia con tecnología de asistencia |
| Escenarios | Positivo (búsqueda con resultados) y negativo (búsqueda sin resultados) |
| Precondiciones | Windows con NVDA 2024 o posterior y Chrome. Aplicación en http://localhost:3000 con datos demo. **No usar el ratón** |
| Datos | Búsqueda "torito"; filtro Región = Puno; búsqueda "zzz" (sin resultados) |

**Pasos:**
1. Con NVDA activo, abrir http://localhost:3000 y pulsar **Tab** una vez.
2. Activar ese primer enlace con **Enter**.
3. Recorrer los encabezados de la página con la tecla **H** de NVDA.
4. Llegar al campo de búsqueda, escribir "torito" y aplicar.
5. Recorrer las tarjetas de producto con **Tab**.
6. Elegir Región = Puno en el filtro.
7. Buscar "zzz".

**Resultado esperado:**
- **Paso 1:** NVDA anuncia "Saltar al contenido".
- **Paso 2:** el foco pasa al contenido principal y NVDA lee el título de la página.
- **Paso 3:** los encabezados siguen una jerarquía lógica (h1 → h2) sin saltos.
- **Pasos 4 y 6:** NVDA anuncia la cantidad de resultados sin que haya que buscarla.
- **Paso 5:** cada tarjeta anuncia nombre, precio, región y, si aplica, la escala mayorista. Ningún elemento se anuncia como "botón" o "enlace" sin nombre.
- **Paso 7:** NVDA anuncia que no hay resultados.

**Evidencia:** `reports/evidencias/manual/CP-MAN-01-*.png` y el texto del Visor de voz.

## CP-MAN-02 · Compra completa con lector de pantalla

| Campo | Contenido |
|---|---|
| Requisito | HU-04 + HU-01 + HU-02. WCAG 2.1: 3.3.1 Identificación de errores, 3.3.3 Sugerencia ante errores, 4.1.3 Mensajes de estado |
| Tipo y técnica | Manual, accesibilidad; caso de uso de punta a punta |
| Escenarios | Positivo (compra mayorista) y negativo (formulario con un campo vacío) |
| Precondiciones | NVDA y Chrome. Sesión cerrada. Carrito de comprador@aynimarket.pe vacío. **No usar el ratón** |
| Datos | 12 unidades del Torito de Pucará; dirección "Av. Prueba 123", ciudad "Trujillo"; teléfono vacío en el primer intento y 949246591 en el segundo |

**Pasos:**
1. Ingresar con comprador@aynimarket.pe usando solo el teclado.
2. Abrir el Torito de Pucará, fijar la cantidad en 12 y agregarlo al carrito.
3. Ir al carrito y escuchar el resumen.
4. Iniciar el checkout, dejar el teléfono vacío y confirmar.
5. Completar el teléfono y confirmar de nuevo.

**Resultado esperado:**
- **Paso 2:** NVDA anuncia que el producto se agregó, con precio mayorista de S/ 32.00.
- **Paso 3:** se escuchan el subtotal de S/ 384.00, el envío y el total, en orden.
- **Paso 4:** NVDA anuncia el error, el foco o el mensaje queda asociado al campo teléfono y no se crea ninguna orden.
- **Paso 5:** NVDA anuncia la confirmación con el código de la orden.

**Evidencia:** capturas de los pasos 2, 4 y 5, y el texto del Visor de voz.

## CP-MAN-03 · Sesión exploratoria del carrito y el checkout

| Campo | Contenido |
|---|---|
| Requisito | RF-03, RF-04, HU-02, HU-03 |
| Tipo y técnica | Manual, exploratoria basada en sesiones (SBTM), 45 minutos |
| Escenarios | Valores límite y negativos |
| Carta de la sesión | *Explorar el carrito y el checkout con cantidades límite, interrupciones y dos pestañas abiertas, para descubrir inconsistencias de montos o de stock.* |
| Precondiciones | Sesión de comprador. Retablo Ayacuchano con stock 5 (`npm run db:reset`). Dos pestañas del navegador abiertas |
| Datos | Cantidades 0, 1, 5, 6 y 12. Un subtotal cercano a S/ 300 (por ejemplo, combinar productos hasta S/ 299.99 y S/ 300.01) |

**Heurísticas a aplicar:**
- Valores límite en las cantidades y en el umbral de S/ 300.
- Interrupción: recargar la página a mitad del checkout y usar **Atrás**.
- Concurrencia: comprar el mismo producto desde las dos pestañas.
- Cambio de estado: que el artesano edite el precio mientras el comprador tiene el producto en el carrito.

**Resultado esperado:**
- Los montos cumplen siempre la regla: comisión de 5 % u 8 % sobre el subtotal y envío de S/ 20 o S/ 10.
- El stock nunca queda negativo.
- Cada rechazo muestra un mensaje que explica qué hacer.
- Cada hallazgo queda registrado con sus pasos para reproducirlo.

**Evidencia:** hoja de sesión con notas, preguntas y defectos (formato al final), más las capturas de cada hallazgo.

## CP-MAN-04 · Validación visual en un teléfono real

| Campo | Contenido |
|---|---|
| Requisito | RNF-01. WCAG 2.1: 1.4.4 Cambio de tamaño del texto, 1.4.10 Reajuste del contenido, 2.5.5 Tamaño del objetivo (AAA, como referencia) |
| Tipo y técnica | Manual, usabilidad en un dispositivo físico |
| Escenarios | Positivo (tamaño normal) y valor límite (texto al 200 %) |
| Precondiciones | Un teléfono Android o iOS en la misma red Wi-Fi que el PC. La aplicación abierta en `http://<IP-del-PC>:3000`; la IP se obtiene con `ipconfig`. Si la página no carga, hay que permitir Node.js en el firewall de Windows (redes privadas) |
| Datos | Tamaño de texto del sistema al 100 % y al 200 % |

**Pasos:**
1. Recorrer el catálogo, el detalle de un producto, el carrito y el checkout en vertical.
2. Repetir en horizontal.
3. Ingresar como artesano y recorrer su panel.
4. Subir el tamaño de texto del sistema al 200 % y repetir los pasos 1 y 3.

**Resultado esperado:**
- No hay desplazamiento horizontal ni textos cortados o superpuestos.
- Los botones se pueden pulsar con el dedo sin tocar el de al lado.
- Al 200 % el contenido se reacomoda y sigue siendo operable.

**Evidencia:** capturas de cada pantalla en vertical, horizontal y al 200 %, indicando el modelo del teléfono y la versión del sistema.

## CP-MAN-05 · Flujo del artesano y verificación de la auditoría

| Campo | Contenido |
|---|---|
| Requisito | RF-05, RF-06, RNF-06 |
| Tipo y técnica | Manual, funcional; caso de uso con verificación cruzada entre roles |
| Escenarios | Positivo (publicar y avanzar estados) y negativo (imagen falsa, salto de estado) |
| Precondiciones | Sesiones de artesano@aynimarket.pe y admin@aynimarket.pe, más una sesión de comprador para generar un pedido |
| Datos | Una imagen PNG real de menos de 2 MB; un archivo `.svg` renombrado a `.png`; cambio de precio de S/ 45.00 a S/ 48.00 |

**Pasos:**
1. Como artesano, publicar un producto con el PNG real.
2. Intentar publicar otro producto con el SVG renombrado.
3. Editar el precio del producto de S/ 45.00 a S/ 48.00.
4. Como comprador, hacer un pedido de ese producto.
5. Como artesano, avanzar el pedido por todos sus estados y buscar una forma de saltar alguno.
6. Como administrador, abrir la auditoría.

**Resultado esperado:**
- **Paso 1:** el producto se publica y la imagen se ve en el catálogo.
- **Paso 2:** se rechaza con el mensaje "Formato de imagen no permitido. Use JPG o PNG.".
- **Paso 5:** el pedido solo avanza en orden (Pendiente → Confirmado → En Preparación → Despachado) y la interfaz no ofrece saltos.
- **Paso 6:** la auditoría muestra el cambio de precio y el descuento de stock, con usuario, fecha, valor anterior y valor nuevo.

**Evidencia:** capturas de los pasos 1, 2, 5 y 6.

---

## Hoja de registro (copiar una por caso)

```
Caso: CP-MAN-0_        Ejecutado por: __________________   Fecha: ____/____/2026
Entorno: Windows __ / Chrome __ / NVDA __ / Teléfono __ (sistema __)
Versión de la aplicación: zip aynimarket_T3 del ____/____/2026

| Paso | Resultado obtenido | ¿Coincide con lo esperado? (Sí/No) | Evidencia (archivo) |
|------|--------------------|------------------------------------|---------------------|
| 1    |                    |                                    |                     |
| ...  |                    |                                    |                     |

Defectos encontrados (ID en defectos.js y severidad): ________________________
Resultado del caso: Aprobado / Fallido          Duración: ____ min
```

Para CP-MAN-03, además: **Notas** (qué se probó), **Preguntas** (dudas sobre el comportamiento esperado) y **Defectos** (con pasos para reproducirlos), siguiendo el formato de *Session-Based Test Management*.
