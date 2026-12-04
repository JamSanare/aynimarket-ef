'use strict';
const config = require('./config');
const db = require('./db');
const { crearApp } = require('./app');

async function iniciar() {
  await db.migrate.latest();
  // Si la BD está vacía (primer arranque en desarrollo), carga los datos demo.
  if (!config.isProd) {
    const [{ n }] = await db('roles').count({ n: '*' });
    if (Number(n) === 0) {
      await db.seed.run();
      console.log('Datos demo cargados.');
    }
  }

  const server = crearApp().listen(config.port, () => {
    console.log(`AyniMarket escuchando en http://localhost:${config.port} (BD: ${config.db.client})`);
  });

  const cerrar = () => server.close(() => db.destroy().then(() => process.exit(0)));
  process.on('SIGINT', cerrar);
  process.on('SIGTERM', cerrar);
}

iniciar().catch((err) => {
  console.error('No se pudo iniciar el servidor:', err);
  process.exit(1);
});
