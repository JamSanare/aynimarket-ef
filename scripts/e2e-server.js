'use strict';
// Servidor para pruebas E2E: base SQLite temporal y limpia en cada ejecución.
const fs = require('fs');
const os = require('os');
const path = require('path');

const archivo = path.join(os.tmpdir(), `aynimarket-e2e-${process.env.PORT || 3100}.sqlite`);
fs.rmSync(archivo, { force: true });
process.env.NODE_ENV = 'development';
process.env.DB_CLIENT = 'sqlite';
process.env.SQLITE_FILE = archivo;
process.env.UPLOADS_DIR = path.join(os.tmpdir(), 'aynimarket-e2e-uploads');

require('../src/server');
