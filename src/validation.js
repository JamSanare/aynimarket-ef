'use strict';
/** Esquemas de validación de entrada (lado servidor). Partición de equivalencia en cada campo. */
const { z } = require('zod');

const REGIONES = [
  'Amazonas', 'Áncash', 'Apurímac', 'Arequipa', 'Ayacucho', 'Cajamarca', 'Callao', 'Cusco',
  'Huancavelica', 'Huánuco', 'Ica', 'Junín', 'La Libertad', 'Lambayeque', 'Lima', 'Loreto',
  'Madre de Dios', 'Moquegua', 'Pasco', 'Piura', 'Puno', 'San Martín', 'Tacna', 'Tumbes', 'Ucayali',
];

const texto = (min, max) => z.string().trim().min(min).max(max);
const dinero = z.coerce.number().positive().max(99999999.99)
  .refine((n) => Math.round(n * 100) === Number((n * 100).toFixed(6)), 'Máximo dos decimales');
const entero = z.coerce.number().int();
const opcional = (schema) => z.preprocess((v) => (v === '' || v === undefined || v === 'null' ? null : v), schema.nullable());

const password = z.string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(72)
  .regex(/[a-z]/, 'Debe incluir una minúscula')
  .regex(/[A-Z]/, 'Debe incluir una mayúscula')
  .regex(/\d/, 'Debe incluir un número');

const registro = z.discriminatedUnion('rol', [
  z.object({
    rol: z.literal('COMPRADOR'),
    nombres: texto(2, 120),
    email: z.email().max(160).toLowerCase(),
    password,
    direccionEntrega: opcional(texto(5, 200)).optional(),
    ciudad: opcional(texto(2, 80)).optional(),
  }),
  z.object({
    rol: z.literal('PRODUCTOR'),
    nombres: texto(2, 120),
    email: z.email().max(160).toLowerCase(),
    password,
    nombreEmprendimiento: texto(2, 120),
    region: z.enum(REGIONES),
  }),
]);

const login = z.object({
  email: z.email().toLowerCase(),
  password: z.string().min(1).max(72),
});

// Objeto estricto: parámetros desconocidos o anidados (?region[$ne]=x) se rechazan.
const filtrosCatalogo = z.strictObject({
  q: z.string().trim().max(80).optional(),
  region: z.enum(REGIONES).optional(),
  idCategoria: entero.positive().optional(),
  precioMin: z.coerce.number().min(0).optional(),
  precioMax: z.coerce.number().min(0).optional(),
  pagina: entero.min(1).default(1),
  tamanoPagina: entero.min(1).max(48).default(12),
}).refine((f) => f.precioMin == null || f.precioMax == null || f.precioMin <= f.precioMax, {
  message: 'El precio mínimo no puede ser mayor que el máximo',
  path: ['precioMin'],
});

const itemCarrito = z.object({
  idProducto: entero.positive(),
  cantidad: entero.min(1).max(10000),
});

const cantidadCarrito = z.object({ cantidad: entero.min(1).max(10000) });

const checkout = z.object({
  direccionEntrega: texto(5, 200),
  ciudad: texto(2, 80),
  telefono: z.string().trim().regex(/^9\d{8}$/, 'Ingrese un celular peruano de 9 dígitos que empiece con 9'),
});

const producto = z.object({
  nombre: texto(3, 120),
  descripcion: texto(10, 1000),
  idCategoria: entero.positive(),
  precioMinorista: dinero,
  precioMayorista: opcional(dinero),
  cantidadMinimaMayorista: opcional(entero),
  stockActual: entero.min(0).max(1000000),
  textoAlternativo: texto(10, 250),
  activo: z.preprocess((v) => (v === 'true' ? true : v === 'false' ? false : v), z.boolean()).optional(),
});

const cambioEstado = z.object({ estado: z.string().min(1).max(20) });

// CP-24: al menos un campo; el teléfono sigue el mismo formato de celular peruano del checkout.
const perfilProductor = z.object({
  nombres: texto(2, 120).optional(),
  telefono: z.string().trim().regex(/^9\d{8}$/, 'Ingrese un celular peruano de 9 dígitos que empiece con 9').optional(),
}).refine((d) => d.nombres !== undefined || d.telefono !== undefined, { message: 'Indique nombres o teléfono para actualizar' });

const idParam = z.object({ id: entero.positive() });

module.exports = {
  REGIONES, registro, login, filtrosCatalogo, itemCarrito, cantidadCarrito, checkout, producto, cambioEstado, idParam, perfilProductor,
};
