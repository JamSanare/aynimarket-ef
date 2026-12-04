'use strict';
// Reconstruye la base de datos: rollback total, migraciones y datos demo.
const db = require('../src/db');

(async () => {
  try {
    await db.migrate.rollback(undefined, true);
    await db.migrate.latest();
    await db.seed.run();
    console.log('Base de datos reiniciada con datos demo.');
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  } finally {
    await db.destroy();
  }
})();
