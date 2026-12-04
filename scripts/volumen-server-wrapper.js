'use strict';
/**
 * Arranca src/server.js sobre una copia aislada de SQLite (SQLITE_FILE) sin tocar src/
 * ni la BD de demostración. Si TELEMETRY_FILE está definida, registra process.memoryUsage()
 * y el tamaño del archivo SQLite cada TELEMETRY_MS (default 30 000 ms).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const port = process.env.PORT || '3750';
const dbFile = process.env.SQLITE_FILE || path.join(os.tmpdir(), `aynimarket-vol-${port}.sqlite`);
const uploadsDir = process.env.UPLOADS_DIR || path.join(os.tmpdir(), `aynimarket-vol-uploads-${port}`);

process.env.NODE_ENV = 'development';
process.env.DB_CLIENT = 'sqlite';
process.env.SQLITE_FILE = dbFile;
process.env.UPLOADS_DIR = uploadsDir;
process.env.RATE_LIMIT = process.env.RATE_LIMIT || 'off';

if (process.env.TELEMETRY_FILE) {
  const intervalMs = Number(process.env.TELEMETRY_MS || 30000);
  const out = process.env.TELEMETRY_FILE;
  const sample = () => {
    const m = process.memoryUsage();
    let dbBytes = 0;
    try { dbBytes = fs.statSync(dbFile).size; } catch { /* aún no existe */ }
    const row = {
      ts: new Date().toISOString(),
      rssMB: Number((m.rss / 1048576).toFixed(2)),
      heapUsedMB: Number((m.heapUsed / 1048576).toFixed(2)),
      heapTotalMB: Number((m.heapTotal / 1048576).toFixed(2)),
      externalMB: Number((m.external / 1048576).toFixed(2)),
      dbSizeMB: Number((dbBytes / 1048576).toFixed(3)),
    };
    fs.appendFileSync(out, `${JSON.stringify(row)}\n`);
  };
  sample();
  const timer = setInterval(sample, intervalMs);
  timer.unref();
}

require('../src/server');
