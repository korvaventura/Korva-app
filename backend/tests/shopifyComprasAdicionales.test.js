const test = require('node:test');
const assert = require('node:assert/strict');
const { registrarCompraAdicional, cantidadPositiva } = require('../lib/shopifyComprasAdicionales');
const createDb = () => {
  const rows = [];
  let writes = 0;
  const supabase = { from: (table) => {
    assert.equal(table, 'shopify_unidades_pendientes');
    return { upsert: async (row, opts) => {
      writes++;
      assert.equal(opts.onConflict, 'order_id,line_item_key');
      assert.equal(opts.ignoreDuplicates, true);
      if (!rows.find(x => x.order_id === row.order_id && x.line_item_key === row.line_item_key)) rows.push(row);
      return { error: null };
    } };
  } };
  return { supabase, rows, getWrites: () => writes };
};
const args = (supabase, orderId = 9001) => ({
  supabase, order: { id: orderId, order_number: 124 },
  lineItem: { id: 42, product_id: 111, quantity: 1 }, userId: 'u', challengeId: 'c',
});
test('dos órdenes distintas del mismo desafío conservan dos derechos sin crear inscripciones', async () => {
  const db = createDb();
  await registrarCompraAdicional(args(db.supabase, 9001));
  await registrarCompraAdicional(args(db.supabase, 9002));
  assert.equal(db.rows.length, 2);
  assert.deepEqual(db.rows.map(r => r.order_id), ['9001','9002']);
  assert.ok(db.rows.every(r => r.estado === 'pendiente_asignacion'));
});
test('el reintento de la misma orden y línea no duplica derechos', async () => {
  const db = createDb();
  await registrarCompraAdicional(args(db.supabase));
  await registrarCompraAdicional(args(db.supabase));
  assert.equal(db.rows.length, 1);
});
test('dos unidades de orden adicional se conservan para asignar', async () => {
  const db = createDb();
  await registrarCompraAdicional({ ...args(db.supabase), lineItem: { id: 42, quantity: 2 } });
  assert.equal(db.rows[0].quantity, 2);
});
test('errores de base son visibles y no se silencian', async () => {
  const db = { from: () => ({ upsert: async () => ({error: new Error('base no disponible')}) }) };
  await assert.rejects(registrarCompraAdicional(args(db)), /base no disponible/);
});
test('validar datos incompletos y cantidades inválidas', async () => {
  const db = createDb();
  await assert.rejects(registrarCompraAdicional({ ...args(db.supabase), order: {} }), /incompletos/);
  assert.equal(cantidadPositiva(0),1);
});
