'use strict';
/**
 * Cliente Knex para SQLite usando el módulo integrado de Node.js (node:sqlite).
 *
 * Por qué: el paquete better-sqlite3 necesita compilar código C++ cuando no hay un
 * binario precompilado para la versión de Node (p. ej. Node 24 en Windows), lo que
 * obliga a instalar Visual Studio. node:sqlite viene incluido en Node ≥ 22.13, así que
 * `npm install` funciona en cualquier PC sin herramientas de compilación.
 *
 * Reutiliza el dialecto better-sqlite3 de Knex (misma generación de SQL) y solo
 * reemplaza la conexión y la ejecución de consultas.
 */
const ClientBetterSQLite3 = require('knex/lib/dialects/better-sqlite3');

// node:sqlite emite un aviso "ExperimentalWarning" al cargarse; se silencia solo ese aviso.
const emitirAvisoOriginal = process.emitWarning;
process.emitWarning = function filtrarAviso(aviso, ...resto) {
  const texto = typeof aviso === 'string' ? aviso : aviso?.message;
  if (texto && texto.includes('SQLite is an experimental feature')) return;
  emitirAvisoOriginal.call(process, aviso, ...resto);
};

class ClienteSQLiteNativo extends ClientBetterSQLite3 {
  _driver() {
    return require('node:sqlite');
  }

  async acquireRawConnection() {
    return new this.driver.DatabaseSync(this.connectionSettings.filename);
  }

  async destroyRawConnection(connection) {
    connection.close();
  }

  async _query(connection, obj) {
    if (!obj.sql) throw new Error('The query is empty');
    if (!connection) throw new Error('No connection provided');

    const sentencia = connection.prepare(obj.sql);
    const parametros = this._formatBindings(obj.bindings);

    // Las sentencias que devuelven columnas (SELECT, ... RETURNING) se leen con all().
    if (sentencia.columns().length > 0) {
      obj.response = sentencia.all(...parametros).map((fila) => ({ ...fila }));
      return obj;
    }

    const resultado = sentencia.run(...parametros);
    obj.response = resultado;
    obj.context = { lastID: Number(resultado.lastInsertRowid), changes: Number(resultado.changes) };
    return obj;
  }

  _formatBindings(bindings) {
    return super._formatBindings(bindings).map((b) => (b === undefined ? null : b));
  }
}

Object.assign(ClienteSQLiteNativo.prototype, { driverName: 'node:sqlite' });

module.exports = ClienteSQLiteNativo;
