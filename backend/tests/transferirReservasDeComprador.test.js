'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { fusionarCompradorVerificado } = require('../lib/transferirReservasDeComprador');

test('una sola RPC: no realiza dos updates parciales desde Node', async () => {
  const calls = [];
  const supabase = { async rpc(name, args) {
    calls.push({ name, args });
    return { data: { resultado: 'fusionado', reservas_trasladadas: 2, pendientes_trasladados: 1 }, error: null };
  } };
  const result = await fusionarCompradorVerificado(supabase, 'viejo', 'nuevo');
  assert.equal(result.reservas_trasladadas, 2);
  assert.deepEqual(calls, [{
    name: 'admin_fusionar_comprador_shopify',
    args: { p_usuario_compra: 'viejo', p_usuario_auth: 'nuevo' },
  }]);
});

test('error de transacción se propaga sin reintentos ni más operaciones', async () => {
  let intentos = 0;
  const db = { async rpc() { intentos++; return { data: null, error: { message: 'conflicto' } }; } };
  await assert.rejects(fusionarCompradorVerificado(db, 'viejo', 'nuevo'), /transaccional falló/);
  assert.equal(intentos, 1);
});

test('respuesta incompleta rechazada', async () => {
  const db = { async rpc() { return { data: null, error: null }; } };
  await assert.rejects(fusionarCompradorVerificado(db, 'viejo', 'nuevo'), /no confirmó/);
});

test('IDs inválidos no efectúan ningún cambio', async () => {
  let intentos = 0;
  const db = { async rpc() { intentos++; return {}; } };
  await assert.rejects(fusionarCompradorVerificado(db, 'a', 'a'), /inválidos/);
  await assert.rejects(fusionarCompradorVerificado(db, '', 'b'), /inválidos/);
  assert.equal(intentos, 0);
});

test('SQL privilegios cerrados y transferencia de referencias antes de DELETE', () => {
  const sql = fs.readFileSync(path.join(__dirname, '../sql/admin_fusionar_comprador_shopify.sql'), 'utf8');
  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path = ''/i);
  assert.match(sql, /revoke all on function[\s\S]*from public, anon, authenticated/i);
  assert.match(sql, /grant execute on function[\s\S]*to service_role/i);
  assert.match(sql, /update public\.shopify_inscripcion_reservas/i);
  assert.match(sql, /update public\.shopify_unidades_pendientes/i);
  assert.ok(sql.indexOf('delete from public.users') > sql.indexOf('update public.shopify_unidades_pendientes'));
});
