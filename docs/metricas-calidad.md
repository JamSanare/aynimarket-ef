# Métricas de Calidad del Software (ISO/IEC 25010) (OE6)

**Proyecto:** AyniMarket – Marketplace Solidario  
**Estándar:** ISO/IEC 25010 / ISO/IEC 25023 (Medición de Calidad del Producto de Software)  
**Objetivo Específico 6:** Definir, monitorear y documentar las métricas de calidad de software cuantitativas, sus fórmulas de cálculo, umbrales y resultados auditados.

---

## 1. Cuadro de Mando Integral de Calidad (Quality Dashboard)

| Métrica | Característica ISO 25010 | Fórmula de Cálculo | Umbral / Meta | Valor Medido | Estado |
|---|---|---|:---:|:---:|:---:|
| **Cobertura de Líneas** | Mantenibilidad | $\frac{\text{Líneas ejecutadas}}{\text{Líneas totales}} \times 100$ | $\ge 75\ \%$ | **$98.42\ \%$** (501/509; Jest, `coverage/coverage-summary.json`, 13/11/2026) | ✅ Superada |
| **Cobertura de Ramas** | Mantenibilidad | $\frac{\text{Ramas evaluadas}}{\text{Ramas totales}} \times 100$ | $\ge 75\ \%$ | **$80.06\ \%$** (265/331; Jest, `coverage/coverage-summary.json`) | ✅ Superada |
| **Tasa de Aprobación de Tests** | Fiabilidad | $\frac{\text{Tests aprobados}}{\text{Tests ejecutados}} \times 100$ | $\ge 95\ \%$ | **$100.0\ \%$** ($229/229$ = 188 Jest + 31 Playwright + 10 escenarios Cucumber, 13/11/2026). La primera re-ejecución de Jest dio 179/180 (99.4 %) por DEF-10 | ✅ Cumplida |
| **Vulnerabilidades en dependencias de producción** | Seguridad | Conteo de `npm audit --omit=dev` por severidad | $0$ altas o críticas | **$0$** (antes 8 altas; DEF-09; `reports/npm-audit-produccion.json`) | ✅ Cumplida |
| **Tasa de error bajo estrés** | Fiabilidad | Peticiones fallidas / total por etapa | $< 5\ \%$ y $0$ errores 5xx | **$0\ \%$** hasta 200 usuarios; **$0.07\ \%$** en el pico de 400 sin pausa; 0 errores 5xx (`reports/estres-resumen.json`) | ✅ Cumplida |
| **Tasa de Aprobación de Casos (matriz)** | Fiabilidad | $\frac{\text{Casos aprobados}}{\text{Casos ejecutados}} \times 100$ | $\ge 95\ \%$ | **$91.1\ \%$** (51 de 56 ejecutados; 5 fallidos con defecto abierto, 6 pendientes; matriz del 03/12/2026) | ❌ No cumple |
| **Densidad de Defectos Críticos** | Fiabilidad | $\frac{\text{Defectos críticos abiertos}}{\text{KLOC de } src/}$ | $\le 1.0\ \text{def/KLOC}$ | **$0.0\ \text{def/KLOC}$** (0 de severidad alta abiertos; hay 5 abiertos de severidad media o baja) | ✅ Cumplida |
| **Punto de quiebre bajo sobrecarga** | Eficiencia / Fiabilidad | Primera etapa con P95 > 2 500 ms o fallos ≥ 1 % | Conocerlo y que supere la demanda prevista | **800** usuarios en lectura sin pausa; **300** compradores en escritura simultánea (`reports/sobrecarga-resumen.json`) | ⚠️ Medido (DEF-14, DEF-15) |
| **Tiempo de Respuesta (P95)** | Eficiencia de Desempeño | Percentil 95 de duración de solicitudes en k6 | $\le 2500\ \text{ms}$ | **$21.0\ \text{ms}$** global; catálogo $15.5\ \text{ms}$; checkout $29.3\ \text{ms}$ (`reports/k6-resumen.json`) | ✅ Superada |
| **Tasa de Error Bajo Carga** | Fiabilidad | $\frac{\text{Peticiones fallidas}}{\text{Total de peticiones}} \times 100$ | $< 1.0\ \%$ | **$0.00\ \%$** | ✅ Cumplida |
| **Puntaje de Accesibilidad** | Usabilidad | Auditoría Google Lighthouse | $\ge 90\ / 100$ | **$100\ / 100$** | ✅ Superada |
| **Violaciones WCAG 2.1 AA** | Usabilidad | Conteo de violaciones en axe-core | $= 0$ | **$0$ violaciones** | ✅ Cumplida |
| **Deuda Técnica** | Mantenibilidad | Modelo SQALE en SonarQube | Rating A ($< 5\ \text{días}$) | **Sin evidencia:** SonarQube está configurado pero nunca se ejecutó (B-09) | ⏳ Pendiente |
| **Puntaje de Mutación (MSI)** | Mantenibilidad | $\frac{\text{Mutantes eliminados}}{\text{Mutantes evaluados}} \times 100$ | $\ge 70\ \%$ | **$86.9\ \%$** (792 detectados / 911 válidos; `reports/mutacion/mutation.json`) | ✅ Superada |

---

## 2. Detalle Metodológico por Métrica

### 2.1 Cobertura de Código (Jest Coverage)
- **Herramienta:** Jest con `collectCoverageFrom: ['src/**/*.js', '!src/server.js']`.
- **Propósito:** Garantizar que ninguna lógica de negocio o regla comercial permanezca sin verificar.
- **Resultados Auditados:**
  - `src/domain/`: 100 % de líneas y 100 % de ramas.
  - `src/services/`: 99.6 % de líneas y 83.8 % de ramas.
  - `src/middleware/`: 96.4 % de líneas y 90.7 % de ramas.
- **Evidencia:** `coverage/index.html` y `reports/jest-resultados.json`.

### 2.2 Densidad y Gestión de Defectos
- **Registro de Defectos:** Documentado en [`tests/casos/defectos.js`](../tests/casos/defectos.js).
- **Historial:** se registraron 15 defectos formales.

| Severidad | Cerrados | Abiertos |
|---|---|---|
| Alta | DEF-06 (driver nativo en Windows / Node 24), DEF-09 (8 vulnerabilidades altas en producción) | — |
| Media | DEF-01 (estado compartido en E2E), DEF-03 (esquema zod no estricto), DEF-07 (regla mayorista oculta) | **DEF-13** (colisión del código de orden → 500), **DEF-14** (quiebre de lectura a 800 usuarios), **DEF-15** (quiebre de escritura a 300 usuarios) |
| Baja | DEF-02, DEF-04, DEF-05, DEF-08, DEF-10 (aserción incorrecta en CP-21) | **DEF-11** (cuerpo > 100 KB → 500), **DEF-12** (charset no soportado → 500) |

- **Estado actual:** 10 cerrados y **5 abiertos**, todos encontrados el 03/12/2026 con pruebas de robustez y sobrecarga. Ninguno abierto es de severidad alta, así que la densidad de defectos críticos abiertos se mantiene en 0.0 def/KLOC.
- **Análisis de causa de los abiertos:**
  - **DEF-11 y DEF-12:** errores de `body-parser` que el manejador central no traduce.
  - **DEF-13:** muy poca entropía en el código de orden y ningún reintento.
  - **DEF-14 y DEF-15:** límite de capacidad de un solo proceso con SQLite.
  - Todos tienen una corrección propuesta en `tests/casos/defectos.js` y en el backlog.
- **Defectos por herramienta que los detectó:** Stryker 2, Playwright 2, Jest 2, npm audit 1, revisión de código o visual 2, aceptación del usuario 1, pruebas de robustez 2, prueba de sobrecarga 3. Ninguno se detectó en producción, así que el *defect leakage* es 0 % (0 de 15).

### 2.2.1 Pruebas inestables (flaky)
- DEF-01 fue la única inestabilidad registrada: las pruebas E2E dependían del orden de ejecución. Se corrigió aislando los datos de cada prueba.
- En las ejecuciones del 13/11/2026 no hubo resultados distintos entre corridas repetidas. Jest dio 180/180 dos veces antes de TDD y 188/188 dos veces después. Playwright dio 31/31 dos veces, con `flaky: 0` en `reports/playwright-resultados.json`. No hay pruebas inestables abiertas.

### 2.2.2 Métricas de automatización
- **Casos de la matriz automatizados:** 57 de 62 (91.9 %). Los otros 5 son manuales a propósito (CP-MAN-01 a 05: lector de pantalla, exploratoria y teléfono real), porque cubren lo que una herramienta no puede verificar (`docs/pruebas-manuales.md`).
- **Casos por estado (03/12/2026):** 51 aprobados, 5 fallidos y 6 pendientes.
  - **Fallidos:** CP-NEG-01, CP-NEG-02, CP-CON-01, CP-SOB-01 y CP-SOB-02.
  - **Pendientes:** CP-SEG-02 y CP-MAN-01 a 05.
- **Pruebas automatizadas:** 235 (194 Jest + 31 Playwright + 10 Cucumber), todas ejecutables con un solo comando y en el pipeline (`ci.yml` o `Jenkinsfile`). Tres de las pruebas de Jest son `test.failing`: documentan DEF-11, DEF-12 y DEF-13 sin romper la suite.
- **Mejoras priorizadas a partir de estas métricas:** ver `docs/backlog-mejora.md`, donde 17 ítems se sustentan en mutantes vivos, ramas sin cubrir y resultados de las pruebas.
- **Tiempo de ejecución local (13/11/2026):** Jest ≈ 8 s, Cucumber ≈ 3 s, Playwright ≈ 32 s, estrés 3.5 min.

### 2.3 Eficiencia y Tiempos de Respuesta (k6 / Performance)
- **Medición:** Monitoreada con k6 sobre el percentil 95 (P95) con 50 usuarios concurrentes.
- **Comportamiento:**
  - Catálogo: P50 = 1.7 ms, P95 = 15.5 ms (mediana y P95 del grupo `catalogo`).
  - Checkout transaccional: P50 = 16.1 ms, P95 = 29.3 ms (métrica `tiempo_checkout`).
- **Cumplimiento:** El P95 registrado representa menos del 4 % del tiempo máximo tolerado por el SLO (2500 ms).
- **Lectura de `k6-resumen.json`:** los umbrales aparecen como `false` porque k6 exporta si el umbral *falló*; `false` significa que cumplió (detalle en `docs/pruebas-no-funcionales.md` §1.4).
- **Estrés:** el sistema soporta 200 usuarios (287 req/s) con P95 de 59 ms y 0 % de errores. El quiebre ocurre en el pico sin pausa (1 139 req/s, P50 de 350 ms) y el sistema se recupera sin degradación residual (§1.5).

### 2.4 Índice de Calidad de Mutación (Stryker Mutation Testing)
- **Herramienta:** `@stryker-mutator/core` con runner Jest.
- **Objetivo:** Verificar que las aserciones de prueba (`expect`) detecten anomalías lógicas sutiles (ejemplo: cambiar `>` por `>=`, eliminar llamadas a funciones, invertir condiciones booleanas).
- **Criterio de Aprobación:** El pipeline de GitHub Actions exige un umbral mínimo de corte (*break threshold*) de **70 %**. La suite de AyniMarket supera el 75 %, garantizando pruebas efectivas y resistentes.
