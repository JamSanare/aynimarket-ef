'use strict';
/**
 * La columna productores.telefono (CP-24) se agregó editando la migración inicial
 * después de que ya se había aplicado. Las bases creadas antes no la tienen y Knex no vuelve
 * a ejecutar una migración registrada, así que el inicio de sesión fallaba con
 * "no such column: p.telefono". Esta migración la agrega solo donde falta.
 */
exports.up = async function up(knex) {
  if (!(await knex.schema.hasColumn('productores', 'telefono'))) {
    await knex.schema.alterTable('productores', (t) => {
      t.string('telefono', 9); // celular peruano, opcional (CP-24)
    });
  }
};

// En bases nuevas la columna pertenece al esquema inicial; revertir esta migración no la elimina.
exports.down = async function down() {};
