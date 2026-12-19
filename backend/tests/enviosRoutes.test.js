'use strict';
// Rutas /admin/envios con un Supabase falso en memoria. Nunca abre conexiones externas
// (el servidor HTTP escucha solo en 127.0.0.1 y el correo usa un transporte falso).
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { crearEnviosRoutes, estadoDespacho, snapshotDireccion } = require('../routes/envios');
const { plantillaDespacho, tipoDePlantilla, enviarMailDespacho } = require('../lib/emailsDespacho');

const UC1 = '11111111-1111-4111-8111-111111111111';
const UC2 = '22222222-2222-4222-8222-222222222222';
const ENV = '33333333-3333-4333-8333-333333333333';

// Query encadenable: registra la operación y la resuelve con responder(tabla, op).
function fakeSupabase(responder) {
  const log = [];
  const from = tabla => {
    const op = { tabla, tipo: 'select', filtros: [], datos: null };
    const q = {
      select() { return q; }, order() { return q; }, range() { return q; },
      eq(c, v) { op.filtros.push(['eq', c, v]); return q; },
      in(c, v) { op.filtros.push(['in', c, v]); return q; },
      update(d) { op.tipo = 'update'; op.datos = d; return q; },
      insert(d) { op.tipo = 'insert'; op.datos = d; return q; },
      maybeSingle() { op.unico = true; return q; },
      single() { op.unico = true; return q; },
      then(ok, mal) { log.push(op); return Promise.resolve(responder(op)).then(ok, mal); },
    };
    return q;
  };
  const rpc = async (nombre, args) => { const op = { tabla: 'rpc:' + nombre, tipo: 'rpc', datos: args }; log.push(op); return responder(op); };
  return { supabase: { from, rpc }, log };
}

async function servidor(deps) {
  const app = express();
  app.use(express.json());
  app.use('/admin/envios', crearEnviosRoutes(deps));
  const srv = await new Promise(r => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${srv.address().port}/admin/envios`;
  const pedir = async (path, opts = {}) => {
    const res = await fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json' }, body: opts.body && JSON.stringify(opts.body) });
    return { status: res.status, body: await res.json() };
  };
  return { pedir, cerrar: () => new Promise(r => srv.close(r)) };
}

const usuario = { id: 'u1', name: 'Ana Test', email: 'Ana@Ejemplo.invalid', push_token: null,
  shipping_address: { nombre: 'Ana T', direccion: 'Calle 1', ciudad: 'Lima', pais: 'Perú (+51)', telefono: '1' } };

test('POST crea el envío: inventario, shipped, paquete, medallas y correo', async () => {
  const correos = [];
  const { supabase, log } = fakeSupabase(op => {
    if (op.tabla === 'user_challenges' && op.tipo === 'select') return { data: [
      { id: UC1, user_id: 'u1', challenge_id: 'c1', status: 'cargado', envio_estado: 'generado' },
      { id: UC2, user_id: 'u1', challenge_id: 'c2', status: 'active', envio_estado: null }] };
    if (op.tabla === 'envio_medallas' && op.tipo === 'select') return { data: [] };
    if (op.tabla === 'envios' && op.tipo === 'insert') return { data: { id: ENV, ...op.datos } };
    return { data: null, error: null };
  });
  const s = await servidor({ supabase, getUsersByIds: async () => ({ u1: usuario }), getChallengesByIds: async () => ({}),
    enviarMailDespacho: async e => { correos.push(e); } });
  try {
    const r = await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1, UC2], deposito_id: 'china', transportista: 'YunExpress', tracking_number: ' YT123 ', fecha_despacho: '2026-12-20' } });
    assert.equal(r.status, 201);
    assert.equal(r.body.mail_enviado, true);
    assert.equal(r.body.medallas, 2);
    const rpc = log.find(o => o.tipo === 'rpc');
    assert.equal(rpc.tabla, 'rpc:inventario_registrar_grupo_logistica');
    assert.equal(rpc.datos.p_tracking, 'YT123');
    const shipped = log.find(o => o.tabla === 'user_challenges' && o.tipo === 'update');
    assert.deepEqual(shipped.filtros.find(f => f[1] === 'id')[2], [UC1], 'la inscripción activa no pasa a shipped');
    const envio = log.find(o => o.tabla === 'envios' && o.tipo === 'insert').datos;
    assert.equal(envio.estado, 'enviado_int');
    assert.equal(envio.pais, 'Perú');
    assert.equal(envio.email, 'ana@ejemplo.invalid');
    assert.equal(envio.nombre, 'Ana T');
    assert.equal(envio.fecha_despacho, '2026-12-20');
    assert.equal(log.find(o => o.tabla === 'envio_medallas' && o.tipo === 'insert').datos.length, 2);
    assert.equal(correos.length, 1);
    assert.ok(log.some(o => o.tabla === 'envios' && o.tipo === 'update' && o.datos.mail_enviado === true));
  } finally { await s.cerrar(); }
});

test('POST rechaza sin tracking, medallas inválidas o ya despachadas, sin tocar inventario', async () => {
  const { supabase, log } = fakeSupabase(op => {
    if (op.tabla === 'user_challenges') return { data: [{ id: UC1, user_id: 'u1', status: 'shipped', envio_estado: 'despachado' }] };
    return { data: [] };
  });
  const s = await servidor({ supabase, getUsersByIds: async () => ({}), enviarMailDespacho: async () => {} });
  try {
    assert.equal((await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1], tracking_number: '' } })).status, 400);
    assert.equal((await s.pedir('/', { method: 'POST', body: { user_challenge_ids: ['x'], tracking_number: 'T' } })).status, 400);
    assert.equal((await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1], tracking_number: 'T', deposito_id: 'marte' } })).status, 400);
    assert.equal((await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1], tracking_number: 'T' } })).status, 409);
    assert.ok(!log.some(o => o.tipo === 'rpc'), 'nunca llamó al RPC de inventario');
  } finally { await s.cerrar(); }
});

test('POST rechaza una medalla que ya está en otro paquete', async () => {
  const { supabase, log } = fakeSupabase(op => {
    if (op.tabla === 'user_challenges') return { data: [{ id: UC1, user_id: 'u1', status: 'cargado', envio_estado: null }] };
    if (op.tabla === 'envio_medallas') return { data: [{ user_challenge_id: UC1 }] };
    return { data: null };
  });
  const s = await servidor({ supabase, getUsersByIds: async () => ({}), enviarMailDespacho: async () => {} });
  try {
    const r = await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1], tracking_number: 'T' } });
    assert.equal(r.status, 409);
    assert.ok(!log.some(o => o.tipo === 'rpc'));
  } finally { await s.cerrar(); }
});

test('POST: si falla el correo, el envío queda guardado y avisa el error', async () => {
  const { supabase, log } = fakeSupabase(op => {
    if (op.tabla === 'user_challenges' && op.tipo === 'select') return { data: [{ id: UC1, user_id: 'u1', challenge_id: 'c1', status: 'completed' }] };
    if (op.tabla === 'envio_medallas' && op.tipo === 'select') return { data: [] };
    if (op.tabla === 'envios' && op.tipo === 'insert') return { data: { id: ENV, ...op.datos } };
    return { data: null };
  });
  const s = await servidor({ supabase, getUsersByIds: async () => ({ u1: usuario }),
    enviarMailDespacho: async () => { throw new Error('Gmail caído'); } });
  try {
    const r = await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1], tracking_number: 'T1' } });
    assert.equal(r.status, 201);
    assert.equal(r.body.mail_enviado, false);
    assert.match(r.body.mail_error, /Gmail/);
    assert.ok(!log.some(o => o.tabla === 'envios' && o.tipo === 'update'), 'no marca mail_enviado');
  } finally { await s.cerrar(); }
});

test('GET arma medallas y detecta grupos', async () => {
  const { supabase } = fakeSupabase(() => ({ data: [
    { id: 'e1', nombre: 'Grupo', envio_medallas: [
      { user_challenge_id: UC1, user_challenges: { user_id: 'u1', challenges: { title: 'Fin del Mundo' } } },
      { user_challenge_id: UC2, user_challenges: { user_id: 'u2', challenges: { title: 'Fin del Mundo' } } }] },
    { id: 'e2', nombre: 'Sola', envio_medallas: [] }] }));
  const s = await servidor({ supabase, getUsersByIds: async () => ({}), enviarMailDespacho: async () => {} });
  try {
    const r = await s.pedir('/');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body[0].medallas, [{ user_challenge_id: UC1, challenge: 'Fin del Mundo' }, { user_challenge_id: UC2, challenge: 'Fin del Mundo' }]);
    assert.equal(r.body[0].es_grupo, true);
    assert.equal(r.body[1].es_grupo, false);
    assert.equal(r.body[0].envio_medallas, undefined);
  } finally { await s.cerrar(); }
});

test('PATCH valida estado y pone fecha de entrega al marcar entregado', async () => {
  const { supabase, log } = fakeSupabase(op => {
    if (op.tabla === 'envios' && op.tipo === 'select') return { data: { id: ENV, fecha_entrega: null } };
    if (op.tabla === 'envios' && op.tipo === 'update') return { data: { id: ENV, ...op.datos } };
    return { data: null };
  });
  const s = await servidor({ supabase, getUsersByIds: async () => ({}), enviarMailDespacho: async () => {} });
  try {
    assert.equal((await s.pedir('/' + ENV, { method: 'PATCH', body: { estado: 'perdido' } })).status, 400);
    assert.equal((await s.pedir('/no-es-uuid', { method: 'PATCH', body: { estado: 'entregado' } })).status, 400);
    const r = await s.pedir('/' + ENV, { method: 'PATCH', body: { estado: 'entregado', nota: ' llegó ', tracking_ultima_milla: '' } });
    assert.equal(r.status, 200);
    const upd = log.find(o => o.tabla === 'envios' && o.tipo === 'update').datos;
    assert.equal(upd.estado, 'entregado');
    assert.equal(upd.nota, 'llegó');
    assert.equal(upd.tracking_ultima_milla, null);
    assert.match(upd.fecha_entrega, /^\d{4}-\d{2}-\d{2}$/);
  } finally { await s.cerrar(); }
});

test('POST /:id/mail reenvía y exige email y tracking', async () => {
  let envio = { id: ENV, email: 'a@ejemplo.invalid', tracking_number: null };
  let enviados = 0;
  const { supabase } = fakeSupabase(op => (op.tabla === 'envios' && op.tipo === 'select' ? { data: envio } : { data: null }));
  const s = await servidor({ supabase, getUsersByIds: async () => ({}), enviarMailDespacho: async () => { enviados++; } });
  try {
    assert.equal((await s.pedir('/' + ENV + '/mail', { method: 'POST' })).status, 409);
    envio = { ...envio, tracking_number: 'YT1' };
    const r = await s.pedir('/' + ENV + '/mail', { method: 'POST' });
    assert.equal(r.status, 200);
    assert.equal(enviados, 1);
  } finally { await s.cerrar(); }
});

test('plantillas: local solo Argentina→Argentina, escapa HTML y muestra última milla', async () => {
  assert.equal(tipoDePlantilla({ deposito_id: 'argentina', pais: 'Argentina' }), 'argentina');
  assert.equal(tipoDePlantilla({ deposito_id: 'china', pais: 'Argentina' }), 'internacional');
  assert.equal(tipoDePlantilla({ deposito_id: 'argentina', pais: 'Chile (+56)' }), 'internacional');
  assert.equal(estadoDespacho('argentina', 'Argentina'), 'enviado_local');
  assert.equal(estadoDespacho(null, 'Argentina'), 'enviado_int');
  const p = plantillaDespacho({ nombre: '<b>X</b>', pais: 'Chile', deposito_id: 'china', tracking_number: 'https://www.17track.net/?nums=YT9', tracking_ultima_milla: 'LD1' });
  assert.ok(!p.html.includes('<b>X</b>'));
  assert.ok(p.html.includes('YT9') && !p.html.includes('?nums=https'));
  assert.ok(p.html.includes('LD1'));
  assert.equal(snapshotDireccion({ shipping_address: null }), null);
});

test('correo: usa el transporte de Gmail con remitente Korva Aventuras', async () => {
  let enviado = null;
  await enviarMailDespacho({ email: 'a@ejemplo.invalid', nombre: 'A', pais: 'Chile', tracking_number: 'YT1' },
    { sendMail: async m => { enviado = m; return { messageId: 'x' }; } });
  assert.equal(enviado.from.name, 'Korva Aventuras');
  assert.equal(enviado.to, 'a@ejemplo.invalid');
  await assert.rejects(enviarMailDespacho({ email: 'a@ejemplo.invalid' }, { sendMail: async () => ({}) }), /tracking/);
});
