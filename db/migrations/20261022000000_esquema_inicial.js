'use strict';
/**
 * Esquema relacional de AyniMarket (3FN).
 * Corrige respecto al diagrama de clases original:
 *  - productos.cantidadMinimaMayorista y productos.textoAlternativo (RF-07, HU-04)
 *  - ordenes_compra con tipo, subtotal, % comisión, envío e idProductor (una orden por artesano)
 *  - tabla auditoria_productos inmutable (RNF-06)
 */

const money = (t, name) => t.decimal(name, 10, 2).notNullable();

exports.up = async function up(knex) {
  const client = knex.client.config.client;

  await knex.schema.createTable('roles', (t) => {
    t.increments('idRol').primary();
    t.string('nombreRol', 20).notNullable().unique();
  });

  await knex.schema.createTable('usuarios', (t) => {
    t.increments('idUsuario').primary();
    t.integer('idRol').unsigned().notNullable().references('idRol').inTable('roles');
    t.string('nombres', 120).notNullable();
    t.string('email', 160).notNullable().unique();
    t.string('passwordHash', 100).notNullable();
    t.boolean('activo').notNullable().defaultTo(true);
    t.timestamp('fechaRegistro').notNullable().defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('productores', (t) => {
    t.increments('idProductor').primary();
    t.integer('idUsuario').unsigned().notNullable().unique().references('idUsuario').inTable('usuarios');
    t.string('nombreEmprendimiento', 120).notNullable();
    t.string('region', 40).notNullable();
    t.string('numeroCuentaBancaria', 30);
    t.string('telefono', 9);   // celular peruano, opcional (CP-24)
  });

  await knex.schema.createTable('compradores', (t) => {
    t.increments('idComprador').primary();
    t.integer('idUsuario').unsigned().notNullable().unique().references('idUsuario').inTable('usuarios');
    t.string('direccionEntrega', 200);
    t.string('ciudad', 80);
  });

  await knex.schema.createTable('categorias', (t) => {
    t.increments('idCategoria').primary();
    t.string('nombreCategoria', 60).notNullable().unique();
    t.string('tipo', 12).notNullable(); // ARTESANAL | AGRICOLA
    t.boolean('activo').notNullable().defaultTo(true);
  });

  await knex.schema.createTable('productos', (t) => {
    t.increments('idProducto').primary();
    t.integer('idProductor').unsigned().notNullable().references('idProductor').inTable('productores');
    t.integer('idCategoria').unsigned().notNullable().references('idCategoria').inTable('categorias');
    t.string('nombre', 120).notNullable();
    t.string('descripcion', 1000).notNullable();
    money(t, 'precioMinorista');
    t.decimal('precioMayorista', 10, 2);
    t.integer('cantidadMinimaMayorista');
    t.integer('stockActual').notNullable();
    t.string('imagenUrl', 255);
    t.string('textoAlternativo', 250).notNullable();
    t.boolean('activo').notNullable().defaultTo(true);
    t.timestamp('fechaCreacion').notNullable().defaultTo(knex.fn.now());
    t.index(['idCategoria']);
    t.index(['idProductor']);
    // Última línea de defensa contra stock negativo (HU-03) y precios inválidos.
    t.check('?? >= 0', ['stockActual'], 'ck_productos_stock_no_negativo');
    t.check('?? > 0', ['precioMinorista'], 'ck_productos_precio_minorista');
  });

  await knex.schema.createTable('carrito_items', (t) => {
    t.increments('idCarritoItem').primary();
    t.integer('idComprador').unsigned().notNullable().references('idComprador').inTable('compradores');
    t.integer('idProducto').unsigned().notNullable().references('idProducto').inTable('productos');
    t.integer('cantidad').notNullable();
    t.unique(['idComprador', 'idProducto']);
    t.check('?? > 0', ['cantidad'], 'ck_carrito_cantidad');
  });

  await knex.schema.createTable('ordenes_compra', (t) => {
    t.increments('idOrden').primary();
    t.string('codigoOrden', 30).notNullable().unique();
    t.integer('idComprador').unsigned().notNullable().references('idComprador').inTable('compradores');
    t.integer('idProductor').unsigned().notNullable().references('idProductor').inTable('productores');
    t.timestamp('fechaOrden').notNullable().defaultTo(knex.fn.now());
    t.string('tipoOrden', 10).notNullable(); // MAYORISTA | MINORISTA
    money(t, 'subtotal');
    t.decimal('porcentajeComision', 5, 2).notNullable();
    money(t, 'montoComisionPlataforma');
    money(t, 'montoLiquidacionProductor');
    money(t, 'montoEnvio');
    money(t, 'montoTotal');
    t.string('estadoOrden', 20).notNullable().defaultTo('Pendiente');
    t.string('direccionEntrega', 200).notNullable();
    t.string('ciudadEntrega', 80).notNullable();
    t.string('telefonoContacto', 15).notNullable();
    t.index(['idComprador']);
    t.index(['idProductor']);
  });

  await knex.schema.createTable('detalle_orden', (t) => {
    t.increments('idDetalle').primary();
    t.integer('idOrden').unsigned().notNullable().references('idOrden').inTable('ordenes_compra');
    t.integer('idProducto').unsigned().notNullable().references('idProducto').inTable('productos');
    t.string('nombreProductoHistorico', 120).notNullable();
    t.integer('cantidad').notNullable();
    money(t, 'precioUnitarioHistorico');
    t.string('tipoPrecio', 10).notNullable(); // MAYORISTA | MINORISTA
    money(t, 'subtotalLinea');
  });

  await knex.schema.createTable('auditoria_productos', (t) => {
    t.increments('idAuditoria').primary();
    t.integer('idProducto').unsigned().notNullable().references('idProducto').inTable('productos');
    t.integer('idUsuario').unsigned().notNullable().references('idUsuario').inTable('usuarios');
    t.string('campo', 40).notNullable();
    t.string('valorAnterior', 40);
    t.string('valorNuevo', 40).notNullable();
    t.string('motivo', 120).notNullable();
    t.timestamp('fecha').notNullable().defaultTo(knex.fn.now());
    t.index(['idProducto']);
  });

  // RNF-06: la bitácora de auditoría es de solo inserción.
  if (client === 'mssql') {
    await knex.raw(`
      CREATE TRIGGER trg_auditoria_inmutable ON auditoria_productos
      INSTEAD OF UPDATE, DELETE AS
      BEGIN
        THROW 51000, 'La bitacora de auditoria es inmutable', 1;
      END`);
  } else {
    await knex.raw(`
      CREATE TRIGGER trg_auditoria_no_update BEFORE UPDATE ON auditoria_productos
      BEGIN SELECT RAISE(ABORT, 'La bitacora de auditoria es inmutable'); END;`);
    await knex.raw(`
      CREATE TRIGGER trg_auditoria_no_delete BEFORE DELETE ON auditoria_productos
      BEGIN SELECT RAISE(ABORT, 'La bitacora de auditoria es inmutable'); END;`);
  }
};

exports.down = async function down(knex) {
  for (const table of [
    'auditoria_productos', 'detalle_orden', 'ordenes_compra', 'carrito_items',
    'productos', 'categorias', 'compradores', 'productores', 'usuarios', 'roles',
  ]) {
    await knex.schema.dropTableIfExists(table);
  }
};
