'use strict';
require('dotenv').config({ quiet: true });
const path = require('path');

const env = process.env.NODE_ENV || 'development';
const isTest = env === 'test';
const isProd = env === 'production';

if (isProd && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET es obligatorio en producción');
}

module.exports = {
  env,
  isTest,
  isProd,
  port: Number(process.env.PORT || 3000),
  // DB_CLIENT=mssql usa SQL Server (producción). Por defecto SQLite para desarrollo y pruebas.
  db: {
    client: process.env.DB_CLIENT || 'sqlite',
    sqliteFile: process.env.SQLITE_FILE || (isTest ? ':memory:' : path.join(__dirname, '..', 'data', 'aynimarket.sqlite')),
    mssql: {
      server: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 1433),
      user: process.env.DB_USER || 'sa',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'BD_AyniMarket',
      options: {
        encrypt: process.env.DB_ENCRYPT === 'true',
        trustServerCertificate: process.env.DB_TRUST_CERT !== 'false',
      },
    },
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'dev-only-secret-cambiar-en-produccion',
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  },
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || (isTest ? 4 : 10)),
  uploadsDir: process.env.UPLOADS_DIR || path.join(__dirname, '..', 'uploads'),
  maxImageBytes: 2 * 1024 * 1024,
  rateLimit: {
    enabled: !isTest && process.env.RATE_LIMIT !== 'off',
  },
};
