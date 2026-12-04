'use strict';
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const config = require('../config');
const { insertarId, bool } = require('./dbUtils');
const { ConflictError, UnauthorizedError } = require('../domain/errors');

// Hash ficticio para que el tiempo de respuesta no revele si el correo existe.
const HASH_FICTICIO = bcrypt.hashSync('x-no-user-x', config.bcryptRounds);

async function perfilPorUsuario(qb, idUsuario) {
  const u = await qb('usuarios as u')
    .join('roles as r', 'r.idRol', 'u.idRol')
    .leftJoin('compradores as c', 'c.idUsuario', 'u.idUsuario')
    .leftJoin('productores as p', 'p.idUsuario', 'u.idUsuario')
    .where('u.idUsuario', idUsuario)
    .first(
      'u.idUsuario', 'u.nombres', 'u.email', 'u.activo', 'u.passwordHash', 'r.nombreRol as rol',
      'c.idComprador', 'c.direccionEntrega', 'c.ciudad',
      'p.idProductor', 'p.nombreEmprendimiento', 'p.region', 'p.telefono',
    );
  return u;
}

function publico(u) {
  return {
    idUsuario: u.idUsuario,
    nombres: u.nombres,
    email: u.email,
    rol: u.rol,
    idComprador: u.idComprador || null,
    idProductor: u.idProductor || null,
    direccionEntrega: u.direccionEntrega || null,
    ciudad: u.ciudad || null,
    nombreEmprendimiento: u.nombreEmprendimiento || null,
    region: u.region || null,
    telefono: u.telefono || null,
  };
}

function firmarToken(u) {
  return jwt.sign(
    { rol: u.rol, nombres: u.nombres, idComprador: u.idComprador || undefined, idProductor: u.idProductor || undefined },
    config.jwt.secret,
    { subject: String(u.idUsuario), expiresIn: config.jwt.expiresIn, algorithm: 'HS256' },
  );
}

async function registrar(datos) {
  const existe = await db('usuarios').where({ email: datos.email }).first('idUsuario');
  if (existe) throw new ConflictError('Ya existe una cuenta con ese correo', 'EMAIL_DUPLICADO');

  const passwordHash = await bcrypt.hash(datos.password, config.bcryptRounds);

  const idUsuario = await db.transaction(async (trx) => {
    const rol = await trx('roles').where({ nombreRol: datos.rol }).first('idRol');
    const id = await insertarId(trx, 'usuarios', {
      idRol: rol.idRol, nombres: datos.nombres, email: datos.email, passwordHash,
    }, 'idUsuario');

    if (datos.rol === 'PRODUCTOR') {
      await trx('productores').insert({ idUsuario: id, nombreEmprendimiento: datos.nombreEmprendimiento, region: datos.region });
    } else {
      await trx('compradores').insert({ idUsuario: id, direccionEntrega: datos.direccionEntrega || null, ciudad: datos.ciudad || null });
    }
    return id;
  });

  const u = await perfilPorUsuario(db, idUsuario);
  return { usuario: publico(u), token: firmarToken(u) };
}

async function iniciarSesion({ email, password }) {
  const fila = await db('usuarios').where({ email }).first('idUsuario', 'passwordHash', 'activo');
  const ok = await bcrypt.compare(password, fila ? fila.passwordHash : HASH_FICTICIO);
  if (!fila || !ok || !bool(fila.activo)) {
    throw new UnauthorizedError('Correo o contraseña incorrectos');
  }
  const u = await perfilPorUsuario(db, fila.idUsuario);
  return { usuario: publico(u), token: firmarToken(u) };
}

async function perfil(idUsuario) {
  const u = await perfilPorUsuario(db, idUsuario);
  if (!u) throw new UnauthorizedError();
  return publico(u);
}

/** CP-24: el artesano actualiza su nombre y/o su teléfono; el cambio se guarda en la BD. */
async function actualizarPerfilProductor(idUsuario, idProductor, { nombres, telefono }) {
  await db.transaction(async (trx) => {
    if (nombres !== undefined) await trx('usuarios').where({ idUsuario }).update({ nombres });
    if (telefono !== undefined) await trx('productores').where({ idProductor }).update({ telefono });
  });
  return perfil(idUsuario);
}

module.exports = { registrar, iniciarSesion, perfil, actualizarPerfilProductor };
