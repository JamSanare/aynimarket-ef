'use strict';
process.env.NODE_ENV = 'test';
process.env.DB_CLIENT = 'sqlite';
process.env.SQLITE_FILE = ':memory:';
process.env.UPLOADS_DIR = require('path').join(require('os').tmpdir(), 'aynimarket-test-uploads');
