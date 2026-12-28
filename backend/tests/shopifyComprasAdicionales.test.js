const test = require('node:test');
const assert = require('node:assert/strict');
const { registrarCompraAdicional, cantidadPositiva } = require('../lib/shopifyComprasAdicionales');
const createDb = () => {
  const rows = [];
  let writes = 0;
  const supabase = { from: (table) => {
    assert.equal(table, 'shopify_unidades_pendientes');
    return { upsert: (row, opts) => ({
      select: async (columns) => {
        writes++;
        assert.equal(columns, 'id');
        assert.equal(opts.onConflict, 'order_id,line_item_key');
        assert.equal(opts.ignoreDuplicates, true);
        if (rows.find(x => x.order_id === row.order_id && x.line_item_key === row.line_item_key)) {
          return { data: [], error: null };
        }
        rows.push(row);
        return { data: [{ id: 'test-id' }], error: null };
      },
    }) };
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
  const first = await registrarCompraAdicional(args(db.supabase));
  const retry = await registrarCompraAdicional(args(db.supabase));
  assert.equal(first.creado, true);
  assert.equal(retry.creado, false);
  assert.equal(db.rows.length, 1);
});
test('dos unidades de orden adicional se conservan para asignar', async () => {
  const db = createDb();
  await registrarCompraAdicional({ ...args(db.supabase), lineItem: { id: 42, quantity: 2 } });
  assert.equal(db.rows[0].quantity, 2);
});
test('errores de base son visibles y no se silencian', async () => {
  const db = { from: () => ({ upsert: () => ({select: async () => ({data:null,error: new Error('base no disponible')}) }) }) };
  await assert.rejects(registrarCompraAdicional(args(db)), /base no disponible/);
});
test('validar datos incompletos y cantidades inválidas', async () => {
  const db = createDb();
  await assert.rejects(registrarCompraAdicional({ ...args(db.supabase), order: {} }), /incompletos/);
  assert.equal(cantidadPositiva(0),1);
});

const crypto = require('node:crypto');
const { levantarBackend } = require('./helpers/backendHijo');
test('webhook real: segunda orden conserva la compra sin tocar el progreso existente', async () => {
  const secreto = 'secreto-test-compras-extra';
  const U = '11111111-1111-4111-8111-111111111111';
  const C = 'ae54af78-dc6f-4cf5-af31-2c077ba58048';
  const orden = JSON.stringify({
    id: 432101, order_number: 432, email: 'comprador@ejemplo.com',
    line_items: [{ id: 9876, product_id: 8780043288754, quantity: 1 }],
  });
  const firma = crypto.createHmac('sha256', secreto).update(orden).digest('base64');
  const b = await levantarBackend({
    flag: '',
    entorno: { SHOPIFY_WEBHOOK_SECRET: secreto, SHOPIFY_COMPRAS_ADICIONALES: '1' },
    tablas: {
      users: [{ id: U, email: 'comprador@ejemplo.com', name: 'Comprador' }],
      challenges: [{ id: C, title: 'Fin del Mundo', total_distance_km: 103,
        modalidades: [{ tipo: 'run', version: 'estandar', distancia_km: 103 }] }],
      user_challenges: [{ id: 'uc-existente', user_id: U, challenge_id: C, status: 'active',
        km_completed: 57.5, version: 'estandar', modalidad: 'run', pausado: false, certificado_serial: null }],
      activities: [], shopify_orders_procesadas: [], shopify_unidades_pendientes: [],
      progreso_eventos: [],
    },
  });
  const respuesta = await b.pedir({
    metodo: 'POST', ruta: '/shopify/webhook/order', crudo: orden,
    headers: { 'x-shopify-shop-domain': 'rbbe00-bh.myshopify.com', 'x-shopify-hmac-sha256': firma },
  });
  const salida = await b.cerrar();
  assert.equal(respuesta.status, 200, JSON.stringify(respuesta.body));
  assert.equal(salida.db.user_challenges.length, 1);
  assert.equal(salida.db.user_challenges[0].km_completed, 57.5);
  assert.equal(salida.db.user_challenges[0].status, 'active');
  assert.equal(salida.db.progreso_eventos.length, 0);
  assert.equal(salida.db.shopify_unidades_pendientes.length, 1);
  assert.equal(salida.db.shopify_unidades_pendientes[0].order_id, '432101');
  assert.equal(salida.db.shopify_unidades_pendientes[0].quantity, 1);
});

test('webhook real: dos inscripciones activas preexistentes no provocan una tercera', async () => {
  const secreto = 'secreto-test-duplicados-historicos';
  const U = '11111111-1111-4111-8111-111111111111';
  const C = 'ae54af78-dc6f-4cf5-af31-2c077ba58048';
  const orden = JSON.stringify({
    id: 432102, order_number: 433, email: 'comprador@ejemplo.com',
    line_items: [{ id: 9877, product_id: 8780043288754, quantity: 1 }],
  });
  const firma = crypto.createHmac('sha256', secreto).update(orden).digest('base64');
  const b = await levantarBackend({
    flag: '',
    entorno: { SHOPIFY_WEBHOOK_SECRET: secreto, SHOPIFY_COMPRAS_ADICIONALES: '1' },
    tablas: {
      users: [{ id: U, email: 'comprador@ejemplo.com', name: 'Comprador' }],
      challenges: [{ id: C, title: 'Fin del Mundo', total_distance_km: 103 }],
      user_challenges: [
        { id: 'uc1', user_id: U, challenge_id: C, status: 'active', km_completed: 12.5 },
        { id: 'uc2', user_id: U, challenge_id: C, status: 'active', km_completed: 24.5 },
      ],
      activities: [], shopify_orders_procesadas: [],
      shopify_unidades_pendientes: [], progreso_eventos: [],
    },
  });
  const resp = await b.pedir({
    metodo: 'POST', ruta: '/shopify/webhook/order', crudo: orden,
    headers: { 'x-shopify-shop-domain': 'rbbe00-bh.myshopify.com', 'x-shopify-hmac-sha256': firma },
  });
  const salida = await b.cerrar();
  assert.equal(resp.status, 200, JSON.stringify(resp.body));
  assert.deepEqual(salida.db.user_challenges.map(u => u.km_completed), [12.5,24.5]);
  assert.equal(salida.db.user_challenges.length, 2);
  assert.equal(salida.db.shopify_unidades_pendientes.length, 1);
  assert.equal(salida.db.progreso_eventos.length, 0);
});

test('webhooks simultáneos de dos órdenes: una inscripción y otra unidad pendiente', async () => {
  const secreto = 'shopify-concurrencia-test';
  const U = '11111111-1111-4111-8111-111111111111';
  const C = 'ae54af78-dc6f-4cf5-af31-2c077ba58048';
  const b = await levantarBackend({
    flag: '',
    entorno: {
      SHOPIFY_WEBHOOK_SECRET: secreto,
      SHOPIFY_COMPRAS_ADICIONALES: '1',
      PRUEBA_PDF_FALSO: '1',
    },
    tablas: {
      users: [{ id: U, email: 'simultaneo@ejemplo.com', name: 'Cliente Simultáneo', bib_number: '0099' }],
      challenges: [{ id: C, title: 'Fin del Mundo', total_distance_km: 103,
        modalidades: [{ tipo: 'run', version: 'estandar', distancia_km: 103 }] }],
      user_challenges: [], activities: [], progreso_eventos: [],
      shopify_orders_procesadas: [], shopify_inscripcion_reservas: [], shopify_unidades_pendientes: [],
    },
  });
  const pedido = (id, itemId) => {
    const crudo = JSON.stringify({ id, order_number: id, email: 'simultaneo@ejemplo.com',
      line_items: [{ id: itemId, product_id: 8780043288754, quantity: 1 }] });
    return b.pedir({ metodo: 'POST', ruta: '/shopify/webhook/order', crudo,
      headers: { 'x-shopify-shop-domain': 'rbbe00-bh.myshopify.com', 'x-shopify-hmac-sha256': crypto.createHmac('sha256', secreto).update(crudo).digest('base64') } });
  };
  const [uno, dos] = await Promise.all([pedido(8001,71), pedido(8002,72)]);
  const salida = await b.cerrar();
  assert.equal(uno.status, 200, JSON.stringify(uno.body));
  assert.equal(dos.status, 200, JSON.stringify(dos.body));
  assert.equal(salida.db.user_challenges.length, 1, 'no se permiten dos altas simultáneas');
  assert.equal(salida.db.user_challenges[0].status, 'active');
  assert.equal(salida.db.shopify_inscripcion_reservas.length, 1);
  assert.equal(salida.db.shopify_unidades_pendientes.length, 1);
  assert.equal(salida.db.progreso_eventos.length, 0);
  assert.equal(salida.efectos.emails.filter(e => e.para === 'simultaneo@ejemplo.com' && /Desafío/.test(e.asunto)).length <= 1, true);
});
