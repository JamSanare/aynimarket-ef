'use strict';
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const config = require('./config');
const routes = require('./routes');
const { noEncontrado, manejarErrores } = require('./middleware');

function crearApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('query parser', 'simple'); // evita objetos anidados en query (?a[b]=c)

  // Cabeceras de seguridad y CSP estricta: sin scripts inline ni orígenes externos (mitiga XSS).
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: config.isProd ? [] : null,
      },
    },
  }));

  app.use(express.json({ limit: '100kb' }));
  app.use('/api', routes);
  app.use('/api', noEncontrado);

  app.use('/uploads', express.static(config.uploadsDir, {
    setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
  }));
  app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));

  app.use(manejarErrores);
  return app;
}

module.exports = { crearApp };
