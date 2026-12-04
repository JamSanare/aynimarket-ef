'use strict';
/**
 * Datos de prueba iniciales. Se ejecuta sobre una BD recién migrada (npm run db:reset).
 * Usuarios demo:
 *   comprador@aynimarket.pe / Comprador123
 *   artesano@aynimarket.pe  / Artesano123   (Puno – Torito de Pucará)
 *   retablos@aynimarket.pe  / Artesano123   (Ayacucho – Retablo Ayacuchano)
 *   admin@aynimarket.pe     / Admin1234
 */
const bcrypt = require('bcryptjs');
const config = require('../../src/config');

const CATEGORIAS = [
  ['Cerámica', 'ARTESANAL'],
  ['Textiles', 'ARTESANAL'],
  ['Retablos y tallados', 'ARTESANAL'],
  ['Joyería y platería', 'ARTESANAL'],
  ['Granos andinos', 'AGRICOLA'],
  ['Café y cacao', 'AGRICOLA'],
  ['Miel y derivados', 'AGRICOLA'],
];

const PRODUCTORES = [
  { email: 'artesano@aynimarket.pe', nombres: 'Rosa Mamani Quispe', emprendimiento: 'Cerámica Pucará Mamani', region: 'Puno' },
  { email: 'retablos@aynimarket.pe', nombres: 'Teodoro Huamán Ccori', emprendimiento: 'Retablos Huamán', region: 'Ayacucho' },
  { email: 'tejidos@aynimarket.pe', nombres: 'Lucía Ccahuana Puma', emprendimiento: 'Tejidos Chinchero', region: 'Cusco' },
  { email: 'cafe@aynimarket.pe', nombres: 'Julio Tafur Vásquez', emprendimiento: 'Café Alto Utcubamba', region: 'Amazonas' },
  { email: 'quinua@aynimarket.pe', nombres: 'Marina Ruiz Chávez', emprendimiento: 'Granos Andinos Cajabamba', region: 'Cajamarca' },
  { email: 'plata@aynimarket.pe', nombres: 'Ernesto Rodríguez León', emprendimiento: 'Filigrana Catacaos', region: 'Piura' },
  { email: 'miel@aynimarket.pe', nombres: 'Gloria Sánchez Alva', emprendimiento: 'Apícola Callejón de Huaylas', region: 'Áncash' },
];

// [emprendimiento, categoria, nombre, descripcion, minorista, mayorista, minMayorista, stock, alt]
const PRODUCTOS = [
  ['Cerámica Pucará Mamani', 'Cerámica', 'Torito de Pucará', 'Torito de cerámica vidriada pintado a mano, símbolo de protección y prosperidad en los techos andinos. 18 cm de alto.', 45, 32, 12, 50,
    'Torito de cerámica de Pucará pintado a mano en tonos ocre, blanco y verde, con cuernos largos y adornos florales en el lomo'],
  ['Cerámica Pucará Mamani', 'Cerámica', 'Iglesia de techo de Pucará', 'Pequeña iglesia de cerámica que se coloca sobre los techos para bendecir el hogar.', 38, 27, 12, 40,
    'Iglesia de cerámica blanca con dos campanarios, cruz dorada en la cima y detalles pintados en rojo'],
  ['Retablos Huamán', 'Retablos y tallados', 'Retablo Ayacuchano', 'Retablo de madera de cedro con dos niveles que representa una fiesta patronal, figuras modeladas en pasta de papa y yeso.', 120, 95, 6, 5,
    'Retablo ayacuchano de madera con puertas abiertas pintadas con flores, en su interior dos niveles con figuras de músicos y danzantes en una fiesta patronal'],
  ['Retablos Huamán', 'Retablos y tallados', 'Mate burilado de Huanta', 'Calabaza seca tallada a buril con escenas de la vida campesina.', 65, 48, 10, 25,
    'Mate burilado de color dorado con escenas de campesinos sembrando y cosechando grabadas en líneas negras finas'],
  ['Tejidos Chinchero', 'Textiles', 'Chalina de alpaca bebé', 'Chalina tejida a telar de cintura con fibra de alpaca bebé y tintes naturales de cochinilla y nogal.', 85, 64, 10, 60,
    'Chalina de alpaca doblada, color rojo carmín con franjas de rombos en tonos crema y marrón'],
  ['Tejidos Chinchero', 'Textiles', 'Manta andina tradicional', 'Lliclla de lana de oveja con iconografía inca tejida a mano. 1.2 x 1.2 m.', 160, 125, 5, 18,
    'Manta andina extendida con franjas multicolores rojas, verdes y amarillas y figuras geométricas de rombos y llamas'],
  ['Café Alto Utcubamba', 'Café y cacao', 'Café especial tostado 500 g', 'Café arábica de altura, variedad caturra, tostado medio. Notas a chocolate y panela.', 32, 24, 20, 200,
    'Bolsa de papel kraft de café tostado de 500 gramos con granos de café derramados a su lado'],
  ['Café Alto Utcubamba', 'Café y cacao', 'Cacao en grano fermentado 1 kg', 'Granos de cacao criollo fermentados y secados al sol, ideales para chocolate artesanal.', 28, 21, 25, 150,
    'Granos de cacao marrón oscuro sobre una manta tejida, junto a una mazorca de cacao abierta'],
  ['Granos Andinos Cajabamba', 'Granos andinos', 'Quinua blanca orgánica 1 kg', 'Quinua lavada y seleccionada de cultivo orgánico certificado.', 14, 10.5, 30, 400,
    'Bolsa transparente de un kilo llena de granos de quinua blanca'],
  ['Granos Andinos Cajabamba', 'Granos andinos', 'Kiwicha reventada 250 g', 'Kiwicha reventada sin azúcar, ideal para desayunos.', 8, 6, 40, 300,
    'Bol de cerámica con kiwicha reventada de color crema'],
  ['Filigrana Catacaos', 'Joyería y platería', 'Aretes de filigrana de plata', 'Aretes de plata 950 elaborados con la técnica de filigrana de Catacaos.', 95, 72, 6, 30,
    'Par de aretes colgantes de plata con forma de flor calada en hilos finos de filigrana'],
  ['Apícola Callejón de Huaylas', 'Miel y derivados', 'Miel de abeja multifloral 1 kg', 'Miel pura cosechada en la Cordillera Blanca, sin aditivos.', 35, 26, 12, 120,
    'Frasco de vidrio con miel de color ámbar y una cuchara de madera para miel'],
];

exports.seed = async function seed(knex) {
  const hash = (pwd) => bcrypt.hashSync(pwd, config.bcryptRounds);

  await knex('roles').insert([{ nombreRol: 'ADMIN' }, { nombreRol: 'PRODUCTOR' }, { nombreRol: 'COMPRADOR' }]);
  const roles = Object.fromEntries((await knex('roles').select()).map((r) => [r.nombreRol, r.idRol]));

  await knex('categorias').insert(CATEGORIAS.map(([nombreCategoria, tipo]) => ({ nombreCategoria, tipo })));
  const categorias = Object.fromEntries((await knex('categorias').select()).map((c) => [c.nombreCategoria, c.idCategoria]));

  await knex('usuarios').insert({ idRol: roles.ADMIN, nombres: 'Administración AyniMarket', email: 'admin@aynimarket.pe', passwordHash: hash('Admin1234') });

  await knex('usuarios').insert({ idRol: roles.COMPRADOR, nombres: 'Carmen Vega Torres', email: 'comprador@aynimarket.pe', passwordHash: hash('Comprador123') });
  const comprador = await knex('usuarios').where({ email: 'comprador@aynimarket.pe' }).first();
  await knex('compradores').insert({ idUsuario: comprador.idUsuario, direccionEntrega: 'Av. España 1450', ciudad: 'Trujillo' });

  const pwdArtesano = hash('Artesano123');
  const productores = {};
  for (const p of PRODUCTORES) {
    await knex('usuarios').insert({ idRol: roles.PRODUCTOR, nombres: p.nombres, email: p.email, passwordHash: pwdArtesano });
    const u = await knex('usuarios').where({ email: p.email }).first();
    await knex('productores').insert({ idUsuario: u.idUsuario, nombreEmprendimiento: p.emprendimiento, region: p.region, numeroCuentaBancaria: null });
    const prod = await knex('productores').where({ idUsuario: u.idUsuario }).first();
    productores[p.emprendimiento] = prod.idProductor;
  }

  await knex('productos').insert(PRODUCTOS.map(([emp, cat, nombre, descripcion, min, may, minMay, stock, alt]) => ({
    idProductor: productores[emp],
    idCategoria: categorias[cat],
    nombre,
    descripcion,
    precioMinorista: min,
    precioMayorista: may,
    cantidadMinimaMayorista: minMay,
    stockActual: stock,
    imagenUrl: null,
    textoAlternativo: alt,
  })));
};
