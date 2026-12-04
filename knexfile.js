'use strict';
const fs = require('fs');
const path = require('path');
const config = require('./src/config');
const ClienteSQLiteNativo = require('./src/sqliteNativo');

function buildKnexConfig() {
  const common = {
    migrations: { directory: path.join(__dirname, 'db', 'migrations') },
    seeds: { directory: path.join(__dirname, 'db', 'seeds') },
  };

  if (config.db.client === 'mssql') {
    return { ...common, client: 'mssql', connection: config.db.mssql, pool: { min: 0, max: 10 } };
  }

  if (config.db.sqliteFile !== ':memory:') {
    fs.mkdirSync(path.dirname(config.db.sqliteFile), { recursive: true });
  }
  return {
    ...common,
    client: ClienteSQLiteNativo,
    connection: { filename: config.db.sqliteFile },
    useNullAsDefault: true,
    // Una sola conexión: SQLite serializa escrituras y la BD en memoria vive en esa conexión.
    pool: {
      min: 1,
      max: 1,
      afterCreate: (conn, done) => {
        conn.exec('PRAGMA foreign_keys = ON');
        done();
      },
    },
  };
}

module.exports = buildKnexConfig();
