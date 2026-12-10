'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { transferirReservasDeComprador } = require('../lib/transferirReservasDeComprador');

function fakeDb(failTable) {
  const calls = [];
  return {
    calls,
    from(table) {
      return {
        update(changes) {
          return {
            async eq(field, oldId) {
              calls.push({ table, changes, field, oldId });
              return { error: table === failTable ? { message: 'FK error' } : null };
            },
          };
        },
      };
    },
  };
}

test('traslada referencias en ambas tablas sin alterar cantidades ni estados', async () => {
  const db = fakeDb();
  await transferirReservasDeComprador(db, 'viejo', 'nuevo');
  assert.deepEqual(db.calls.map(x => x.table), ['shopify_inscripcion_reservas', 'shopify_unidades_pendientes']);
  for (const c of db.calls) {
    assert.deepEqual(c.changes, { purchaser_user_id: 'nuevo' });
    assert.equal(c.field, 'purchaser_user_id');
    assert.equal(c.oldId, 'viejo');
  }
});

test('un error en la primera tabla detiene el flujo antes del borrado', async () => {
  const db = fakeDb('shopify_inscripcion_reservas');
  await assert.rejects(transferirReservasDeComprador(db, 'viejo', 'nuevo'), /shopify_inscripcion_reservas/);
  assert.equal(db.calls.length, 1);
});

test('un error en la segunda tabla se propaga, no se oculta', async () => {
  const db = fakeDb('shopify_unidades_pendientes');
  await assert.rejects(transferirReservasDeComprador(db, 'viejo', 'nuevo'), /shopify_unidades_pendientes/);
  assert.equal(db.calls.length, 2);
});

test('rechaza comprador sin ID o mismo propietario', async () => {
  const db = fakeDb();
  await assert.rejects(transferirReservasDeComprador(db, 'viejo', 'viejo'));
  await assert.rejects(transferirReservasDeComprador(db, null, 'nuevo'));
  assert.equal(db.calls.length, 0);
});
