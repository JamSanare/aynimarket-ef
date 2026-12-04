# Catálogo Formal de Historias de Usuario y Criterios de Aceptación (OE1)

**Proyecto:** AyniMarket – Marketplace Solidario  
**Estándar:** IEEE 29148 / Metodología Ágil (Scrum - Formato Connextra)  
**Objetivo Específico 1:** Definir y formalizar las historias de usuario con criterios de aceptación en lenguaje Gherkin (Given-When-Then) y trazabilidad bidireccional hacia los requerimientos de software.

---

## 1. Definición de Hecho (DoD) y Criterios Globales

### 1.1 Definición de Preparado (Definition of Ready - DoR)
Una Historia de Usuario se considera lista para el sprint cuando:
- Cumple con el acrónimo **INVEST** (Independiente, Negociable, Valiosa, Estimable, Pequeña, Testeable).
- Contiene al menos dos criterios de aceptación en sintaxis Gherkin (escenario positivo y escenario de excepción/borde).
- Especifica las reglas de negocio y restricciones no funcionales aplicables.

### 1.2 Definición de Terminado (Definition of Done - DoD)
Una Historia de Usuario se da por terminada cuando:
- El código de producción pasa el análisis estático (ESLint 0 errores).
- Cuenta con pruebas unitarias y de integración que superan el 75 % de cobertura en Jest.
- Los escenarios BDD de Cucumber están automatizados y en estado verde (`passed`).
- No introduce regresiones en la suite E2E de Playwright.
- Cumple con accesibilidad WCAG 2.1 AA (0 violaciones críticas o serias en axe-core).

---

## 2. Historias de Usuario Detalladas

### HU-01: Escala Automática de Precios Mayoristas
- **ID:** `HU-01`
- **Requerimiento Relacionado:** `RF-07`, `RF-03`
- **Prioridad:** Alta (Must Have)
- **Estimación:** 5 Puntos de Historia
- **Enunciado:**
  > **Como** comprador comercial o minorista,  
  > **Quiero** que el sistema aplique automáticamente el precio mayorista cuando agregue una cantidad igual o superior a la escala mínima de un producto,  
  > **Para** obtener el beneficio económico por compra en volumen sin requerir cotizaciones manuales.

#### Criterios de Aceptación (Gherkin):
```gherkin
Escenario: 01 - Aplicación exitosa de precio mayorista por alcanzar cantidad mínima
  Dado que el producto "Torito de Pucará" tiene precio minorista de S/ 45.00
  Y precio mayorista de S/ 32.00 a partir de 12 unidades
  Y el stock actual es de 50 unidades
  Cuando el comprador agrega 12 unidades al carrito
  Entonces el precio unitario de la línea se fija en S/ 32.00
  Y el subtotal de la línea se calcula exactamente en S/ 384.00
  Y la línea se etiqueta como "MAYORISTA"

Escenario: 02 - Mantenimiento de tarifa minorista por cantidad inferior al umbral
  Dado el producto "Torito de Pucará" con escala mayorista desde 12 unidades
  Cuando el comprador agrega 11 unidades al carrito
  Entonces el precio unitario se mantiene en S/ 45.00
  Y el subtotal de la línea es de S/ 495.00
  Y la línea se etiqueta como "MINORISTA"

Escenario: 03 - Rechazo de cantidad menor a 1 unidad
  Cuando el comprador intenta agregar 0 unidades al carrito
  Entonces el sistema responde con código HTTP 400 y mensaje de validación
```

---

### HU-02: Checkout con Comisión Escalonada Solidaria
- **ID:** `HU-02`
- **Requerimiento Relacionado:** `RF-04`, `RF-07`
- **Prioridad:** Alta (Must Have)
- **Estimación:** 8 Puntos de Historia
- **Enunciado:**
  > **Como** administrador de la plataforma y artesano productor,  
  > **Queremos** que el checkout calcule una comisión del 5 % para pedidos mayoristas (o que superen S/ 300.00 de subtotal) y del 8 % para minoristas,  
  > **Para** garantizar la sostenibilidad financiera de la plataforma y maximizar la liquidación neta al artesano bajo comercio justo.

#### Criterios de Aceptación (Gherkin):
```gherkin
Escenario: 01 - Liquidación en pedido mayorista
  Dado un carrito con productos de un artesano por un subtotal de S/ 400.00
  Y la orden califica como "MAYORISTA"
  Cuando el comprador confirma el checkout con datos de entrega válidos
  Entonces la comisión de plataforma se fija en S/ 20.00 (5 %)
  Y la liquidación neta para el artesano es de S/ 380.00
  Y el costo de envío es de S/ 20.00
  Y el monto total cobrado al comprador es de S/ 420.00
  Y el estado inicial de la orden es "Pendiente"

Escenario: 02 - Liquidación en pedido minorista
  Dado un carrito con productos por un subtotal de S/ 100.00
  Y ninguna línea tiene precio mayorista ni el subtotal supera S/ 300.00
  Cuando el comprador confirma el checkout
  Entonces la comisión de plataforma se fija en S/ 8.00 (8 %)
  Y la liquidación neta para el artesano es de S/ 92.00
  Y el costo de envío es de S/ 10.00
  Y el monto total cobrado al comprador es de S/ 110.00
```

---

### HU-03: Control Estricto de Inventario y Prevención de Sobreventas
- **ID:** `HU-03`
- **Requerimiento Relacionado:** `RF-03`, `RF-04`
- **Prioridad:** Crítica (Must Have)
- **Estimación:** 8 Puntos de Historia
- **Enunciado:**
  > **Como** comprador y vendedor,  
  > **Queremos** que el sistema descuente el stock de forma atómica durante la confirmación del pedido y aborte con rollback completo si no hay existencias,  
  > **Para** evitar ventas sin respaldo físico, órdenes a medias y stock negativo.

#### Criterios de Aceptación (Gherkin):
```gherkin
Escenario: 01 - Concurrencia real sobre el último stock disponible
  Dado que el producto "Retablo Ayacuchano" cuenta con 5 unidades en stock
  Y el Comprador A y el Comprador B tienen 4 unidades cada uno en sus carritos
  Cuando ambos envían la petición de checkout simultáneamente
  Entonces exactamente una orden debe registrarse con éxito (HTTP 201)
  Y la otra orden debe ser rechazada con HTTP 409 y mensaje "Uno o más productos no cuentan con stock suficiente"
  Y el stock final en la base de datos debe ser de 1 unidad
  Y no debe existir stock negativo ni inconsistencias
```

---

### HU-04: Accesibilidad Universal en el Catálogo de Productos
- **ID:** `HU-04`
- **Requerimiento Relacionado:** `RF-02`, `RNF-01`
- **Prioridad:** Alta (Must Have)
- **Estimación:** 5 Puntos de Historia
- **Enunciado:**
  > **Como** persona con discapacidad visual, motriz o adulto mayor,  
  > **Quiero** navegar por el catálogo, filtrar productos y comprar usando solo el teclado y lectores de pantalla,  
  > **Para** acceder a los productos de los artesanos de forma independiente y sin barreras digitales (cumplimiento Ley N.° 29973).

#### Criterios de Aceptación (Gherkin):
```gherkin
Escenario: 01 - Navegación integral por teclado
  Dado que el usuario accede a la plataforma sin usar el ratón
  Cuando presiona la tecla Tab
  Entonces el primer elemento enfocado debe ser el enlace accesible "Saltar al contenido"
  Y cada tarjeta de producto debe exponer su nombre, precio y región con etiquetas aria-label
  Y al navegar entre vistas, el foco debe dirigirse automáticamente al encabezado h1

Escenario: 02 - Auditoría automatizada con axe-core
  Cuando se analiza el DOM de las 7 vistas principales con las reglas WCAG 2.1 AA
  Entonces la herramienta debe reportar 0 violaciones críticas o serias
```

---

### HU-05: Autenticación Segura y Roles de Usuario
- **ID:** `HU-05`
- **Requerimiento Relacionado:** `RF-01`, `RNF-03`
- **Prioridad:** Alta (Must Have)
- **Estimación:** 5 Puntos de Historia
- **Enunciado:**
  > **Como** usuario nuevo (comprador o artesano),  
  > **Quiero** crear una cuenta con contraseña robusta e iniciar sesión de forma segura,  
  > **Para** acceder a las funcionalidades exclusivas de mi perfil con protección de mis datos personales.

#### Criterios de Aceptación (Gherkin):
```gherkin
Escenario: 01 - Registro exitoso con hash criptográfico
  Cuando un comprador envía datos de registro con contraseña que incluye mayúscula, minúscula y número (mínimo 8 caracteres)
  Entonces el sistema responde con HTTP 201 y un JWT firmado
  Y la contraseña se almacena exclusivamente como hash bcrypt en la base de datos

Escenario: 02 - Protección contra fuerza bruta
  Cuando un cliente realiza más de 20 intentos fallidos de autenticación en menos de 15 minutos
  Entonces el endpoint bloquea las solicitudes respondiendo con código HTTP 429
```

---

### HU-06: Publicación y Gestión de Catálogo por el Artesano
- **ID:** `HU-06`
- **Requerimiento Relacionado:** `RF-05`, `RNF-06`
- **Prioridad:** Media (Should Have)
- **Estimación:** 5 Puntos de Historia
- **Enunciado:**
  > **Como** artesano productor,  
  > **Quiero** publicar mis creaciones adjuntando fotografías, descripciones, precios minorista/mayorista y stock,  
  > **Para** exhibir mis artesanías a clientes de todo el país.

#### Criterios de Aceptación (Gherkin):
```gherkin
Escenario: 01 - Carga de fotografía validada por contenido binario
  Cuando el productor sube una imagen de producto en formato JPG o PNG de hasta 2 MB
  Entonces el sistema valida la firma binaria (magic bytes), almacena el archivo y responde con HTTP 201
  Y si el archivo contiene código malicioso camuflado (como SVG o PHP con extensión cambiada), se rechaza con HTTP 400

Escenario: 02 - Registro inmutable de auditoría
  Cuando el artesano actualiza el precio o el stock de su producto
  Entonces el sistema registra una fila en la bitácora auditoria_productos con usuario, motivo y fecha
```

---

### HU-07: Gestión del Ciclo de Vida del Pedido
- **ID:** `HU-07`
- **Requerimiento Relacionado:** `RF-06`
- **Prioridad:** Alta (Must Have)
- **Estimación:** 5 Puntos de Historia
- **Enunciado:**
  > **Como** artesano productor,  
  > **Quiero** ver las órdenes que corresponden a mis productos y avanzar su estado de preparación y despacho,  
  > **Para** coordinar la entrega y mantener informado al comprador.

#### Criterios de Aceptación (Gherkin):
```gherkin
Escenario: 01 - Transición secuencial válida
  Dado un pedido en estado "Pendiente"
  Cuando el productor lo marca como "Confirmado"
  Entonces el estado de la orden cambia a "Confirmado" y los siguientes estados permitidos son ["En Preparación"]

Escenario: 02 - Bloqueo de saltos de estado inválidos
  Dado un pedido en estado "Pendiente"
  Cuando el productor intenta marcarlo directamente como "Despachado"
  Entonces la API rechaza la operación con código HTTP 409 y código de error "TRANSICION_INVALIDA"
```
