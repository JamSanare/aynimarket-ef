# Especificación y Diseño Formal de Casos de Prueba (OE2)

**Proyecto:** AyniMarket – Marketplace Solidario  
**Estándar:** ISO/IEC/IEEE 29119-3:2021 / IEEE 829-2008  
**Objetivo Específico 2:** Diseñar la matriz y especificación formal de casos de prueba aplicando técnicas de diseño de caja negra, caja blanca y basadas en la experiencia.

---

## 1. Técnicas de Diseño de Pruebas Aplicadas

Para garantizar una cobertura exhaustiva sin redundancia innecesaria, el equipo de QA aplicó cinco técnicas formales de diseño:

```
┌────────────────────────────────────────────────────────────────────────┐
│                   TÉCNICAS DE DISEÑO DE PRUEBAS                        │
├────────────────────────────┬───────────────────────────────────────────┤
│ 1. Partición de            │ Divide entradas en clases válidas         │
│    Equivalencia (EP)       │ e inválidas para reducir casos.           │
├────────────────────────────┼───────────────────────────────────────────┤
│ 2. Análisis de Valores     │ Evalúa los bordes de decisión             │
│    Límite (BVA)            │ (límite exacto, inmediatamente anterior/  │
│                            │ posterior).                               │
├────────────────────────────┼───────────────────────────────────────────┤
│ 3. Tablas de Decisión      │ Modela combinaciones de reglas lógicas     │
│                            │ de negocio complejas (precios/comisión).  │
├────────────────────────────┼───────────────────────────────────────────┤
│ 4. Transición de Estados   │ Valida la máquina de estados finita de    │
│                            │ las órdenes y bloquea transiciones ilegales│
├────────────────────────────┼───────────────────────────────────────────┤
│ 5. Adivinanza de Errores   │ Diseña pruebas para condiciones de carrera│
│    y Concurrencia          │ (Race Conditions), Rollback y fallos web. │
└────────────────────────────┴───────────────────────────────────────────┘
```

---

## 2. Partición de Equivalencia (EP) y Valores Límite (BVA)

### 2.1 Cantidad de Producto en Carrito (`calcularLinea`)
- **Dominio:** Números enteros $\ge 1$.
- **Límite Mayorista (Torito de Pucará):** `cantidadMinimaMayorista = 12`.

| Clase | Tipo | Rango / Valor | Resultado Esperado | Caso de Prueba |
|---|---|---|---|---|
| **CE-01** | Inválida | $\le 0$ ($0, -1, -5$) | Rechazo con `ValidationError` (400) | `CP-UNI-02` |
| **CE-02** | Inválida | No enteros ($1.5, 2.7$) | Rechazo con `ValidationError` (400) | `CP-UNI-02` |
| **CE-03** | Inválida | Tipos no numéricos (`"NaN"`, `null`) | Rechazo con `ValidationError` (400) | `CP-UNI-02` |
| **CE-04** | Válida (Minorista) | $1 \le \text{cantidad} \le 11$ | Precio minorista (S/ 45.00) | `CP-UNI-01` |
| **CE-05** | Válida (Mayorista) | $\text{cantidad} \ge 12$ | Precio mayorista (S/ 32.00) | `CP-UNI-01` |

#### Análisis de Valores Límite (BVA - 3 Puntos):
- **Borde Inferior de Escala (12 unidades):**
  - $11$ unidades (Límite inferior inmediato): Minorista $\rightarrow 11 \times 45.00 = \text{S/ } 495.00$.
  - $12$ unidades (**Límite exacto**): Mayorista $\rightarrow 12 \times 32.00 = \text{S/ } 384.00$.
  - $13$ unidades (Límite superior inmediato): Mayorista $\rightarrow 13 \times 32.00 = \text{S/ } 416.00$.

---

### 2.2 Umbral de Subtotal de Orden Mayorista (`RF-07`)
La regla de negocio estipula que la orden es mayorista si alguna línea tiene precio mayorista **o si el subtotal supera S/ 300.00** ($> 300$).

| Valor Límite Evaluado | Condición | Tipo de Orden | Comisión | Caso de Prueba |
|---|---|---|---|---|
| **S/ 299.99** | Subtotal no supera 300 | `MINORISTA` | $8\ \%$ | `CP-UNI-03` |
| **S/ 300.00** | Subtotal igual a 300 (no lo supera) | `MINORISTA` | $8\ \%$ | `CP-UNI-03` |
| **S/ 300.01** | Subtotal **supera** S/ 300.00 | `MAYORISTA` | $5\ \%$ | `CP-UNI-03` |

---

## 3. Tablas de Decisión: Reglas de Precios, Comisión y Envío

| Regla de Negocio | R1 | R2 | R3 | R4 |
|---|:---:|:---:|:---:|:---:|
| **Condición 1:** ¿Alguna línea tiene precio mayorista? | Sí | No | Sí | No |
| **Condición 2:** ¿Subtotal de productos supera S/ 300.00? | No | Sí | Sí | No |
| **Acción 1:** Clasificación de la orden | **MAYORISTA** | **MAYORISTA** | **MAYORISTA** | **MINORISTA** |
| **Acción 2:** % Comisión de plataforma | $5\ \%$ | $5\ \%$ | $5\ \%$ | $8\ \%$ |
| **Acción 3:** Monto de envío fijo | S/ 20.00 | S/ 20.00 | S/ 20.00 | S/ 10.00 |
| **Caso Asociado:** | `CP-UNI-04` | `CP-UNI-03` | `CP-HU02-01` | `CP-HU02-02` |

> *Nota de QA:* La Regla 1 (R1) fue introducida y descubierta mediante pruebas de mutación con **Stryker** (defecto `DEF-07` documentado en [`tests/casos/defectos.js`](../tests/casos/defectos.js#L50-L56)), garantizando que una sola línea mayorista convierta la orden completa en mayorista aun con subtotal menor a S/ 300 (ejemplo: 40 kiwichas a S/ 6.00 = S/ 240.00).

---

## 4. Matriz de Transición de Estados (`orderStatus.js`)

Estados posibles: $E_1=\text{Pendiente}$, $E_2=\text{Confirmado}$, $E_3=\text{En Preparación}$, $E_4=\text{Despachado}$.

| Estado Origen \ Destino | Pendiente | Confirmado | En Preparación | Despachado |
|---|:---:|:---:|:---:|:---:|
| **Pendiente** | ❌ 409 | ✅ **Válido** (`CP-RF06-01`) | ❌ 409 (Salto) | ❌ 409 (Salto) |
| **Confirmado** | ❌ 409 (Retroceso) | ❌ 409 | ✅ **Válido** (`CP-RF06-01`) | ❌ 409 (Salto) |
| **En Preparación** | ❌ 409 (Retroceso) | ❌ 409 (Retroceso) | ❌ 409 | ✅ **Válido** (`CP-RF06-01`) |
| **Despachado** (Terminal) | ❌ 409 | ❌ 409 | ❌ 409 | ❌ 409 |

---

## 5. Resumen del Catálogo de 36 Casos Formales

Los 36 casos están implementados en [`tests/casos/catalogo.js`](../tests/casos/catalogo.js) y enlazados con sus revisiones por pares en [`tests/casos/revision-humana.js`](../tests/casos/revision-humana.js):

| Grupo / Nivel | Rango de IDs | Casos Totales | Técnicas Principales |
|---|---|:---:|---|
| **Unitarias (TDD)** | `CP-UNI-01` … `CP-UNI-07` | **7** | Valores Límite, Partición Equivalencia, FSM, Firmas Binarias |
| **Integración (API)** | `CP-RF01-01` … `CP-RNF03-02` | **17** | Casos de Uso, BVA, Concurrencia, OWASP Injection, IDOR |
| **Aceptación (BDD)** | `CP-ACE-01` … `CP-ACE-03` | **3** | BDD / Gherkin con Cucumber |
| **Sistema (E2E UI)** | `CP-E2E-01` … `CP-E2E-03` | **3** | Page Object Model en Playwright, Flujo Crítico de Compra |
| **No Funcionales** | `CP-NF-01` … `CP-NF-06` | **6** | axe-core (WCAG), k6 (P95), Stryker (MSI), ESLint, Lighthouse |
| **Total General** | — | **36** | **100 % automatizados y con revisión humana conforme** |
