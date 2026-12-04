'use strict';
/** Bitácora inmutable de cambios de precio y stock (RNF-06). */
const db = require('../db');
const { aISO } = require('./dbUtils');

const CAMPOS_PRECIO = ['precioMinorista', 'precioMayorista'];
const CAMPOS_AUDITADOS = ['precioMinorista', 'precioMayorista', 'cantidadMinimaMayorista', 'stockActual'];

function formatear(campo, valor) {
  if (valor == null) return null;
  return CAMPOS_PRECIO.includes(campo) ? Number(valor).toFixed(2) : String(Number(valor));
}

/** Compara antes/después y devuelve las filas de auditoría de los campos que cambiaron. */
function diferencias(antes, despues, { idProducto, idUsuario, motivo }) {
  return CAMPOS_AUDITADOS
    .filter((campo) => campo in despues)
    .map((campo) => ({ campo, ant: formatear(campo, antes ? antes[campo] : null), nue: formatear(campo, despues[campo]) }))
    .filter(({ ant, nue }) => ant !== nue && nue !== null)
    .map(({ campo, ant, nue }) => ({ idProducto, idUsuario, campo, valorAnterior: ant, valorNuevo: nue, motivo }));
}

async function registrar(trx, filas) {
  if (filas.length) await trx('auditoria_productos').insert(filas);
}

async function listar({ idProducto, limite = 200 } = {}) {
  const q = db('auditoria_productos as a')
    .join('productos as p', 'p.idProducto', 'a.idProducto')
    .join('usuarios as u', 'u.idUsuario', 'a.idUsuario')
    .orderBy('a.idAuditoria', 'desc')
    .limit(limite)
    .select('a.idAuditoria', 'a.idProducto', 'p.nombre as producto', 'u.nombres as usuario', 'u.email',
      'a.campo', 'a.valorAnterior', 'a.valorNuevo', 'a.motivo', 'a.fecha');
  if (idProducto) q.where('a.idProducto', idProducto);
  const filas = await q;
  return filas.map((f) => ({ ...f, fecha: aISO(f.fecha) }));
}

module.exports = { diferencias, registrar, listar, CAMPOS_AUDITADOS };
