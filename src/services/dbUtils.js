'use strict';
/** Utilidades para que el mismo código funcione en SQL Server y SQLite. */

/** Inserta una fila y devuelve el id generado. */
async function insertarId(qb, tabla, datos, columnaId) {
  const filas = await qb(tabla).insert(datos, [columnaId]);
  const v = filas[0];
  return typeof v === 'object' && v !== null ? v[columnaId] : v;
}

/** Normaliza fechas: SQLite devuelve 'YYYY-MM-DD HH:MM:SS' en UTC sin zona. */
function aISO(valor) {
  if (valor == null) return null;
  if (valor instanceof Date) return valor.toISOString();
  const s = String(valor);
  return /[zZ]|[+-]\d\d:?\d\d$/.test(s) ? new Date(s).toISOString() : new Date(`${s.replace(' ', 'T')}Z`).toISOString();
}

const num = (v) => (v == null ? null : Number(v));
const bool = (v) => v === true || v === 1 || v === '1';

/** Escapa comodines de LIKE para que la búsqueda sea literal. */
function patronLike(texto) {
  return `%${texto.toLowerCase().replace(/[\\%_[]/g, (c) => `\\${c}`)}%`;
}

/**
 * En SQL Server marca la sesión como "API" para que el trigger de auditoría
 * directa no duplique los registros que la aplicación ya inserta.
 */
async function marcarOrigenApi(trx) {
  if (trx.client.config.client === 'mssql') {
    await trx.raw("EXEC sp_set_session_context @key = N'origen', @value = N'API'");
  }
}

module.exports = { insertarId, aISO, num, bool, patronLike, marcarOrigenApi };
