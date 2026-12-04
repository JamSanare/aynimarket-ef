'use strict';
const request = require('supertest');
const db = require('../../src/db');
const { crearApp } = require('../../src/app');

const app = crearApp();

const USUARIOS = {
  comprador: { email: 'comprador@aynimarket.pe', password: 'Comprador123' },
  artesano: { email: 'artesano@aynimarket.pe', password: 'Artesano123' },     // dueño del Torito
  retablos: { email: 'retablos@aynimarket.pe', password: 'Artesano123' },     // dueño del Retablo
  admin: { email: 'admin@aynimarket.pe', password: 'Admin1234' },
};

/** Base de datos limpia en memoria con los datos demo. */
async function prepararBD() {
  await db.migrate.rollback(undefined, true);
  await db.migrate.latest();
  await db.seed.run();
}

async function token(quien) {
  const res = await request(app).post('/api/auth/login').send(USUARIOS[quien]);
  if (res.status !== 200) throw new Error(`Login falló para ${quien}: ${res.status}`);
  return res.body.token;
}

/** Crea un comprador nuevo y devuelve su token (útil para pruebas de concurrencia). */
async function nuevoComprador(email) {
  const res = await request(app).post('/api/auth/registro').send({
    rol: 'COMPRADOR', nombres: 'Comprador Prueba', email, password: 'Prueba1234',
  });
  if (res.status !== 201) throw new Error(`Registro falló: ${JSON.stringify(res.body)}`);
  return res.body.token;
}

async function idProducto(nombre) {
  const p = await db('productos').where({ nombre }).first('idProducto');
  return p.idProducto;
}

const auth = (t) => ({ Authorization: `Bearer ${t}` });

/**
 * Guarda la evidencia de un caso de prueba (petición, respuesta y estado de la BD)
 * en reports/evidencias/<id>.json. El generador del registro de pruebas la adjunta al caso.
 */
function evidencia(id, datos) {
  const fs = require('fs');
  const path = require('path');
  const dir = path.join(__dirname, '..', '..', 'reports', 'evidencias');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ id, fecha: new Date().toISOString(), ...datos }, null, 2));
}

/** Resume una respuesta de supertest para la evidencia. */
const resp = (r) => ({ status: r.status, body: r.body });
const DATOS_ENTREGA = { direccionEntrega: 'Jr. Pizarro 520, Centro', ciudad: 'Trujillo', telefono: '949246591' };

module.exports = { app, db, request, prepararBD, token, nuevoComprador, idProducto, auth, DATOS_ENTREGA, USUARIOS, evidencia, resp };
