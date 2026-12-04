'use strict';
/**
 * Registro de defectos encontrados durante el desarrollo y la validación.
 * `regresion` indica la prueba que impide que el defecto vuelva a aparecer.
 */
const DEFECTOS = [
  {
    id: 'DEF-01', severidad: 'Media', estado: 'Cerrado', detectadoPor: 'Playwright (suite completa)',
    descripcion: 'Las pruebas E2E dependían del orden de ejecución: el carrito conservaba productos de una prueba anterior y cambiaba los totales esperados.',
    causa: 'Estado compartido en la base de datos entre pruebas.',
    correccion: 'Cada prueba prepara sus datos vía API (vaciarCarrito, crearPedido en tests/e2e/apoyo.js).',
    regresion: 'CP-E2E-01, CP-E2E-03',
  },
  {
    id: 'DEF-02', severidad: 'Baja', estado: 'Cerrado', detectadoPor: 'Playwright (RF-03)',
    descripcion: 'Al pedir más unidades que el stock, la validación nativa del navegador (max) bloqueaba el envío y no se mostraba el mensaje del servidor.',
    causa: 'Atributo max en el input sin novalidate en el formulario.',
    correccion: 'novalidate en el formulario de compra; el servidor responde con el stock real disponible.',
    regresion: 'CP-E2E-02',
  },
  {
    id: 'DEF-03', severidad: 'Media', estado: 'Cerrado', detectadoPor: 'Jest (seguridad)',
    descripcion: 'Parámetros anidados en el catálogo (?region[$ne]=x) se ignoraban en silencio en lugar de rechazarse.',
    causa: 'Esquema zod no estricto: aceptaba claves desconocidas.',
    correccion: 'z.strictObject en filtrosCatalogo.',
    regresion: 'catalog.test.js · "parámetros con estructura de objeto son rechazados"',
  },
  {
    id: 'DEF-04', severidad: 'Baja', estado: 'Cerrado', detectadoPor: 'Revisión de código',
    descripcion: 'Estilos aplicados por JavaScript al fieldset de filtros, contrarios a la política CSP del proyecto.',
    causa: 'Uso de element.style en lugar de clases CSS.',
    correccion: 'Clase CSS grupo-sin-borde.',
    regresion: 'CP-NF-01 (axe sobre el catálogo)',
  },
  {
    id: 'DEF-05', severidad: 'Baja', estado: 'Cerrado', detectadoPor: 'Revisión visual de capturas',
    descripcion: 'Los totales del pedido en la confirmación se mostraban sin alinear.',
    causa: 'La lista de definición usaba la clase de otro componente.',
    correccion: 'Nueva clase resumen-orden.',
    regresion: 'Captura de evidencia de CP-E2E-01',
  },
  {
    id: 'DEF-06', severidad: 'Alta', estado: 'Cerrado', detectadoPor: 'Prueba de aceptación del usuario (Windows, Node 24)',
    descripcion: 'npm install fallaba: better-sqlite3 exigía compilar código nativo con Visual Studio.',
    causa: 'No existía binario precompilado de better-sqlite3 para Node 24 en Windows.',
    correccion: 'Cliente Knex propio sobre el módulo integrado node:sqlite (src/sqliteNativo.js).',
    regresion: 'Toda la suite de integración se ejecuta sobre node:sqlite',
  },
  {
    id: 'DEF-07', severidad: 'Media', estado: 'Cerrado', detectadoPor: 'Stryker (pruebas de mutación)',
    descripcion: 'Ninguna prueba verificaba que una sola línea mayorista convierta la orden en mayorista cuando el subtotal no supera S/ 300: el mutante que eliminaba esa regla sobrevivía.',
    causa: 'Los casos existentes superaban el umbral de S/ 300 y ocultaban la regla.',
    correccion: 'Nuevo caso con 40 kiwichas (S/ 240) y casos límite de escala incompleta, cantidad mínima 2 y precio mayorista 0.',
    regresion: 'CP-UNI-04',
  },
  {
    id: 'DEF-08', severidad: 'Baja', estado: 'Cerrado', detectadoPor: 'Stryker (pruebas de mutación)',
    descripcion: 'La validación de cantidad incluía una condición redundante (typeof) que ninguna prueba podía distinguir.',
    causa: 'Number.isInteger ya rechaza valores no numéricos.',
    correccion: 'Se eliminó la condición redundante.',
    regresion: 'CP-UNI-02',
  },
  {
    id: 'DEF-09', severidad: 'Alta', estado: 'Cerrado', detectadoPor: 'npm audit (CP-SEG-03)',
    descripcion: '8 vulnerabilidades de severidad alta en dependencias de producción: @azure/msal-node (vía mssql), follow-redirects y basic-ftp (vía chromedriver).',
    causa: 'chromedriver y selenium-webdriver estaban declarados como dependencias de producción aunque solo son herramientas de prueba (ningún archivo de src/ los usa); versiones transitivas desactualizadas en el lockfile.',
    correccion: 'chromedriver y selenium-webdriver movidos a devDependencies; npm audit fix (sin --force) actualizó msal-node y follow-redirects. Producción: 0 vulnerabilidades (reports/npm-audit-produccion.json).',
    regresion: 'CP-SEG-03 · job "seguridad" del pipeline (npm audit --omit=dev --audit-level=high bloquea el merge)',
  },
  {
    id: 'DEF-10', severidad: 'Baja', estado: 'Cerrado', detectadoPor: 'Jest (re-ejecución completa de la suite)',
    descripcion: 'CP-21 (persistencia del carrito) fallaba aunque el carrito sí persistía: la aserción esperaba un objeto anidado producto.idProducto.',
    causa: 'Defecto de la prueba, no del sistema: la API devuelve el ítem del carrito plano (idProducto en el primer nivel).',
    correccion: 'Aserción alineada con el contrato de GET /api/carrito usado en cart.test.js.',
    regresion: 'CP-21-01 (tests/integration/casos-faltantes.test.js)',
  },
  // ---- Defectos ABIERTOS encontrados el 03/12/2026 con pruebas de robustez y sobrecarga ----
  {
    id: 'DEF-11', severidad: 'Baja', estado: 'Abierto', detectadoPor: 'Prueba de robustez (CP-NEG-01)',
    descripcion: 'Un cuerpo JSON mayor a 100 KB responde 500 "Ocurrió un error inesperado" en lugar de 413 Payload Too Large.',
    causa: 'manejarErrores (src/middleware/index.js) solo traduce el JSON malformado (entity.parse.failed); el PayloadTooLargeError de express.json (type entity.too.large) cae al caso genérico 500.',
    correccion: 'Propuesta: traducir entity.too.large a AppError(413) con un mensaje claro. Pendiente.',
    regresion: 'CP-NEG-01 (tests/integration/robustez.test.js, test.failing: pasará a test normal al corregirse)',
  },
  {
    id: 'DEF-12', severidad: 'Baja', estado: 'Abierto', detectadoPor: 'Prueba de robustez (CP-NEG-02)',
    descripcion: 'Un Content-Type con charset no soportado (por ejemplo latin9) responde 500 en lugar de 415 Unsupported Media Type.',
    causa: 'El UnsupportedMediaTypeError de body-parser (type charset.unsupported) no se traduce en manejarErrores.',
    correccion: 'Propuesta: traducir charset.unsupported y encoding.unsupported a AppError(415). Pendiente.',
    regresion: 'CP-NEG-02 (tests/integration/robustez.test.js, test.failing)',
  },
  {
    id: 'DEF-13', severidad: 'Media', estado: 'Abierto', detectadoPor: 'Prueba de sobrecarga (CP-SOB-02) y prueba determinística (CP-CON-01)',
    descripcion: 'Si dos órdenes reciben el mismo código aleatorio, el checkout falla con 500. Bajo carga ocurrió 1 vez con 50 compradores (ejecución 1) y 1 vez con 100 y con 200 (ejecución 2). El carrito se conserva y el comprador puede reintentar.',
    causa: 'generarCodigo (src/services/orderService.js) usa solo 3 bytes aleatorios por día (16.7 millones de códigos) y codigoOrden es UNIQUE: con unas 1 150 órdenes en un día la probabilidad de colisión es de cerca de 4 % (paradoja del cumpleaños). No hay reintento ante la violación de unicidad.',
    correccion: 'Propuesta: más entropía en el código (por ejemplo 6 bytes) y reintentar la generación si el INSERT viola la unicidad. Pendiente.',
    regresion: 'CP-CON-01 (tests/integration/robustez.test.js, test.failing con randomBytes forzado)',
  },
  {
    id: 'DEF-14', severidad: 'Media', estado: 'Abierto', detectadoPor: 'Prueba de sobrecarga de lectura (CP-SOB-01)',
    descripcion: 'Con 800 usuarios consultando el catálogo sin pausa, entre 4.95 % y 5.88 % de las conexiones se cortan (2 de 2 ejecuciones). Con 400 usuarios hay 0 % de fallos; con 1 600 también se midió 0 % en ambas corridas.',
    causa: 'Las fallas son errores de red (conexiones rechazadas o cortadas), no respuestas 5xx: la ráfaga de conexiones nuevas supera lo que el servidor de un solo hilo y la pila TCP local aceptan a tiempo. El comportamiento no lineal (800 falla, 1 600 no) y el generador en la misma máquina impiden aislar la causa sin un generador externo.',
    correccion: 'Propuesta: repetir con un generador externo (B-16), aumentar el backlog de conexiones del servidor y evaluar node:cluster o un balanceador. Pendiente.',
    regresion: 'CP-SOB-01 (scripts/sobrecarga.js, reports/sobrecarga-resumen.json)',
  },
  {
    id: 'DEF-15', severidad: 'Media', estado: 'Abierto', detectadoPor: 'Prueba de sobrecarga de escritura (CP-SOB-02)',
    descripcion: 'Con 300 compradores agregando al carrito y confirmando a la vez, fallan el 58.39 % de las peticiones y el P95 sube a 3 130 ms. Con 200 compradores todavía cumple (P95 2 302 ms, 0.04 % de fallos).',
    causa: 'El throughput de escritura se mantiene en unas 110 a 130 req/s sin importar los usuarios, porque SQLite serializa las escrituras en una sola conexión. Las peticiones hacen cola y, con 300 usuarios, el servidor deja de aceptar conexiones a tiempo.',
    correccion: 'Propuesta: usar SQL Server en producción (escrituras concurrentes, B-12) y limitar la concurrencia de checkout con una cola. Pendiente.',
    regresion: 'CP-SOB-02 (scripts/sobrecarga.js, reports/sobrecarga-resumen.json)',
  },
  // ---- Defectos ABIERTOS encontrados el 04/12/2026 en exploración asistida y pruebas a escala ----
  {
    id: 'DEF-16', severidad: 'Baja', estado: 'Abierto', detectadoPor: 'Ejecución asistida CP-MAN-03 (sesión exploratoria carrito)',
    descripcion: 'Cuando un producto tiene stockActual menor que cantidadMinimaMayorista (p. ej. Retablo Ayacuchano: stock 5, mínimo mayorista 6), el carrito sugiere "Agrega 1 más para pagar S/ 95.00 c/u." y sugerirMayorista() devuelve sugerencia aunque no existe stock suficiente para alcanzar la escala.',
    causa: 'Ni sugerirMayorista (src/domain/pricing.js) ni el cálculo duplicado en el frontend (public/js/vistas/carrito.js L80 y L90, ver B-14) verifican que producto.stockActual >= producto.cantidadMinimaMayorista antes de sugerir agregar unidades.',
    correccion: 'Propuesta: devolver null en sugerirMayorista cuando stockActual < cantidadMinimaMayorista y consumir sugerenciaMayorista desde la API en carrito.js (cierra B-14). Pendiente.',
    regresion: 'DEF-16 (tests/unit/sugerencia-mayorista.test.js, test.failing)',
  },
  {
    id: 'DEF-17', severidad: 'Media', estado: 'Abierto', detectadoPor: 'Prueba grande de carrito y orden (CP-VOL-02)',
    descripcion: 'POST /api/carrito/items rechaza cantidad=99 999 (>10 000) con HTTP 400, pero mediante llamadas sucesivas de ≤10 000 unidades (p. ej. 9×10 000 + 9 999) cartService.agregar() permite acumular 99 999 unidades en una línea y completar el checkout.',
    causa: 'El límite máximo de 10 000 unidades solo se valida en Zod sobre la cantidad recibida en cada petición (src/validation.js L64), no sobre la cantidad acumulada resultante en cartService.agregar() (src/services/cartService.js L108).',
    correccion: 'Propuesta: validar nueva <= 10000 en cartService.agregar() lanzando ValidationError (400) cuando se supere el tope por línea. Pendiente.',
    regresion: 'CP-VOL-02 / DEF-17 (tests/integration/volumen.test.js, test.failing)',
  },
  {
    id: 'DEF-18', severidad: 'Media', estado: 'Abierto', detectadoPor: 'Prueba grande de entradas y registro masivo (CP-VOL-08)',
    descripcion: 'Ante registros simultáneos con el mismo correo (10 000 peticiones en 50 oleadas de 200), 1 devolvió 201, 9 903 devolvieron 409 y 96 respondieron HTTP 500 (ERROR_INTERNO) en lugar de 409 EMAIL_DUPLICADO. Solo se creó 1 usuario en BD.',
    causa: 'Condición de carrera TOCTOU en authService.registrar() (src/services/authService.js L51–60): el chequeo previo SELECT usuarios WHERE email ocurre antes de await bcrypt.hash(), permitiendo que peticiones concurrentes lleguen al INSERT y fallen con UNIQUE constraint failed sin ser capturado como ConflictError.',
    correccion: 'Propuesta: capturar el error de violación de unicidad en el INSERT de usuarios y traducirlo a ConflictError (HTTP 409, EMAIL_DUPLICADO). Pendiente.',
    regresion: 'CP-VOL-08 / DEF-18 (tests/integration/volumen.test.js, test.failing)',
  },
  {
    id: 'DEF-19', severidad: 'Baja', estado: 'Abierto', detectadoPor: 'Prueba grande de crecimiento de auditoría (CP-VOL-09)',
    descripcion: 'Con 50 000 registros en auditoria_productos, GET /api/admin/auditoria ignora el parámetro ?idUsuario (devuelve todos los usuarios), limita la respuesta a 200 filas fijas sin paginación (49 800 registros inaccesibles vía API) y carece de índice en idUsuario (EXPLAIN QUERY PLAN: SCAN a).',
    causa: 'src/routes.js L98–101 solo extrae idProducto y auditService.listar() aplica .limit(200) sin soporte de paginación ni filtro por idUsuario; la migración inicial solo indexa idProducto.',
    correccion: 'Propuesta: agregar filtro por idUsuario y paginación (pagina/tamanoPagina) con validación Zod en GET /api/admin/auditoria, y crear índice compuesto (idUsuario, idAuditoria). Pendiente.',
    regresion: 'CP-VOL-09 / DEF-19 (tests/integration/volumen.test.js, test.failing)',
  },
];

module.exports = { DEFECTOS };
