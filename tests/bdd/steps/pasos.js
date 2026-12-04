'use strict';
/**
 * Definiciones de pasos Gherkin (Cucumber) ejecutadas contra la API real
 * con una base SQLite en memoria. Cada escenario empieza con datos limpios.
 */
require('../../setup-env');
const assert = require('node:assert/strict');
const { Before, AfterAll, Given, When, Then, setDefaultTimeout } = require('@cucumber/cucumber');
const { app, db, request, prepararBD, token, nuevoComprador, idProducto, auth, DATOS_ENTREGA } = require('../../integration/helpers');

setDefaultTimeout(20_000);

Before(async function () {
  await prepararBD();
  this.tComprador = await token('comprador');
});
AfterAll(() => db.destroy());


/* ---------- HU-01 ---------- */
Given('que el comprador visualiza el producto {string} con precio minorista de S\\/ {float}', async function (nombre, minorista) {
  this.idProducto = await idProducto(nombre);
  const p = (await request(app).get(`/api/productos/${this.idProducto}`)).body;
  assert.equal(p.precioMinorista, minorista);
  this.producto = p;
});

Given('el precio mayorista es de S\\/ {float} para compras mayores o iguales a {int} unidades', function (mayorista, minimo) {
  assert.equal(this.producto.precioMayorista, mayorista);
  assert.equal(this.producto.cantidadMinimaMayorista, minimo);
});

Given('el stock actual disponible en inventario es de {int} unidades', function (stock) {
  assert.equal(this.producto.stockActual, stock);
});

When('el comprador agrega una cantidad de {int} unidades al carrito de compras', async function (cantidad) {
  const res = await request(app).post('/api/carrito/items').set(auth(this.tComprador)).send({ idProducto: this.idProducto, cantidad });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  this.linea = res.body.items.find((i) => i.idProducto === this.idProducto);
});

When('el comprador intenta agregar una cantidad de {int} unidades al carrito de compras', async function (cantidad) {
  this.respuesta = await request(app).post('/api/carrito/items').set(auth(this.tComprador)).send({ idProducto: this.idProducto, cantidad });
});

Then('el sistema debe fijar el precio unitario en S\\/ {float}', function (esperado) {
  assert.equal(this.linea.precioUnitario, esperado);
});

Then('el subtotal de la línea en el carrito debe calcularse exactamente en S\\/ {float}', function (esperado) {
  assert.equal(this.linea.subtotalLinea, esperado);
});

Then('la línea debe marcarse como {string}', function (tipo) {
  assert.equal(this.linea.tipoPrecio, tipo);
});

Then('el sistema debe rechazar la operación con el código {int}', function (codigo) {
  assert.equal(this.respuesta.status, codigo);
});

/* ---------- HU-02 ---------- */
async function crearProducto(world, datos) {
  const tp = await token('artesano');
  const cat = await db('categorias').first('idCategoria');
  const res = await request(app).post('/api/productor/productos').set(auth(tp)).send({
    nombre: 'Producto BDD', descripcion: 'Producto creado por el escenario BDD', idCategoria: cat.idCategoria,
    stockActual: 100, textoAlternativo: 'Imagen de un producto de prueba', ...datos,
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  world.idProducto = res.body.idProducto;
}

Given('un producto con precio minorista de S\\/ {float} y precio mayorista de S\\/ {float} desde {int} unidades', async function (min, may, desde) {
  await crearProducto(this, { precioMinorista: min, precioMayorista: may, cantidadMinimaMayorista: desde });
});

Given('un producto con precio minorista de S\\/ {float} sin precio mayorista', async function (min) {
  await crearProducto(this, { precioMinorista: min, precioMayorista: null, cantidadMinimaMayorista: null });
});

Given('el comprador tiene {int} unidades de ese producto en el carrito', async function (cantidad) {
  const res = await request(app).post('/api/carrito/items').set(auth(this.tComprador)).send({ idProducto: this.idProducto, cantidad });
  assert.equal(res.status, 201);
});

When('el comprador confirma la compra con datos de entrega válidos', async function () {
  const res = await request(app).post('/api/ordenes/checkout').set(auth(this.tComprador)).send(DATOS_ENTREGA);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  [this.orden] = res.body.ordenes;
});

Then('la orden debe catalogarse como {string}', function (tipo) { assert.equal(this.orden.tipoOrden, tipo); });
Then('el subtotal de los productos debe ser S\\/ {float}', function (v) { assert.equal(this.orden.subtotal, v); });
Then('el costo de envío asignado debe ser S\\/ {float}', function (v) { assert.equal(this.orden.montoEnvio, v); });
Then('la comisión de la plataforma debe ser S\\/ {float} \\({int} %)', function (v, pct) {
  assert.equal(this.orden.montoComisionPlataforma, v);
  assert.equal(this.orden.porcentajeComision, pct);
});
Then('el monto a liquidar al artesano debe ser S\\/ {float}', function (v) { assert.equal(this.orden.montoLiquidacionProductor, v); });
Then('el monto total cobrado al cliente debe ser S\\/ {float}', function (v) { assert.equal(this.orden.montoTotal, v); });
Then('el estado inicial de la orden debe ser {string}', function (e) { assert.equal(this.orden.estadoOrden, e); });

/* ---------- HU-03 ---------- */
Given('que el producto {string} cuenta con un stock disponible de {int} unidades', async function (nombre, stock) {
  this.idProducto = await idProducto(nombre);
  await db('productos').where({ idProducto: this.idProducto }).update({ stockActual: stock });
});

Given('dos compradores tienen {int} unidades de {string} en su carrito', async function (cantidad, nombre) {
  const id = await idProducto(nombre);
  this.compradores = [await nuevoComprador('bdd-uno@correo.pe'), await nuevoComprador('bdd-dos@correo.pe')];
  for (const t of this.compradores) {
    const res = await request(app).post('/api/carrito/items').set(auth(t)).send({ idProducto: id, cantidad });
    assert.equal(res.status, 201);
  }
});

When('ambos compradores intentan confirmar la compra simultáneamente', async function () {
  this.resultados = await Promise.all(this.compradores.map((t) => request(app).post('/api/ordenes/checkout').set(auth(t)).send(DATOS_ENTREGA)));
});

Then('exactamente una transacción debe completarse', function () {
  assert.deepEqual(this.resultados.map((r) => r.status).sort(), [201, 409]);
});

Then('la otra transacción debe ser abortada con el mensaje {string}', function (mensaje) {
  assert.equal(this.resultados.find((r) => r.status === 409).body.error.mensaje, mensaje);
});

Then('el stock de {string} debe quedar en {int} unidad(es)', async function (nombre, esperado) {
  const p = await db('productos').where({ idProducto: await idProducto(nombre) }).first('stockActual');
  assert.equal(p.stockActual, esperado);
});

Then('debe existir una sola orden de compra', async function () {
  const [{ n }] = await db('ordenes_compra').count({ n: '*' });
  assert.equal(Number(n), 1);
});


