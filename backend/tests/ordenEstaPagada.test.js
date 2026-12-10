'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ordenEstaPagada } = require('../lib/ordenEstaPagada');

test('solamente paid activa la compra', () => {
  assert.equal(ordenEstaPagada({financial_status:'paid'}), true);
  assert.equal(ordenEstaPagada({financial_status:'PAID'}), true);
  for(const financial_status of ['pending','authorized','partially_paid','voided','refunded','partially_refunded','unpaid','']) {
    assert.equal(ordenEstaPagada({financial_status}), false, financial_status);
  }
  assert.equal(ordenEstaPagada(null), false);
});

test('orders/create es inerte y solo orders/paid puede procesar una compra', () => {
  const code = fs.readFileSync(path.join(__dirname, '../routes/shopify.js'), 'utf8');
  const gate = code.indexOf('if (!ordenEstaPagada(order))');
  const inventory = code.indexOf('await reservarOrdenPagada(supabase, order)');
  const mark = code.indexOf(".from('shopify_orders_procesadas')\n      .insert");
  assert.ok(gate > 0 && gate < inventory && inventory < mark);
  assert.match(code, /router\.post\('\/webhook\/order'[\s\S]*?Orden recibida; esperando evento de pago/);
  assert.match(code, /router\.post\('\/webhook\/paid',[^\n]+procesarOrdenPagada\)/);
  assert.doesNotMatch(code, /router\.post\('\/webhook\/order',[^\n]+procesarOrdenPagada\)/);
  assert.equal((code.match(/router\.post\('\/webhook\/paid'/g)||[]).length, 1);
});

test('error de procesamiento no confirma el pedido como éxito', () => {
  const code = fs.readFileSync(path.join(__dirname, '../routes/shopify.js'), 'utf8');
  assert.match(code, /Error procesando compra Shopify; reintentar/);
  assert.match(code, /return res\.status\(503\)\.json\(\{ error: 'No se pudo vincular el comprador' \}\)/);
});
