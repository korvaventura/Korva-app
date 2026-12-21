'use strict';
// Rutas /admin/envios con un Supabase falso en memoria. Nunca abre conexiones externas
// (el servidor HTTP escucha solo en 127.0.0.1 y el correo usa un transporte falso).
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { crearEnviosRoutes, registrarPaqueteLegacy } = require('../routes/envios');
const { plantillaDespacho, tipoDePlantilla, enviarMailDespacho, modoCorreo } = require('../lib/emailsDespacho');

const UC1 = '11111111-1111-4111-8111-111111111111';
const UC2 = '22222222-2222-4222-8222-222222222222';
const ENV = '33333333-3333-4333-8333-333333333333';
const U1 = 'aaaaaaaa-0000-4000-8000-000000000001';
const U2 = 'aaaaaaaa-0000-4000-8000-000000000002';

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

// Supabase falso para POST: lectura de inscripciones, RPC atómico y relectura del envío.
function supabasePost({ ucs, rpc = { data: ENV, error: null }, envio = { id: ENV, email: 'a@ejemplo.invalid', tracking_number: 'YT1' } }) {
  return fakeSupabase(op => {
    if (op.tabla === 'user_challenges') return { data: ucs };
    if (op.tipo === 'rpc') return rpc;
    if (op.tabla === 'envios' && op.tipo === 'select') return { data: envio };
    return { data: null, error: null };
  });
}
const correoReal = async () => ({ id: 'm1', modo: 'real' });

test('POST: una sola llamada al RPC atómico con todos los datos, y correo después', async () => {
  const correos = [];
  const { supabase, log } = supabasePost({ ucs: [{ id: UC1, user_id: U1, challenge_id: 'c1' }, { id: UC2, user_id: U1, challenge_id: 'c2' }] });
  const s = await servidor({ supabase, getUsersByIds: async () => ({}), getChallengesByIds: async () => ({}),
    enviarMailDespacho: async e => { correos.push(e); return { modo: 'real' }; } });
  try {
    const r = await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1, UC2], deposito_id: 'china', transportista: 'YunExpress', tracking_number: ' YT123 ', fecha_despacho: '2026-12-20' } });
    assert.equal(r.status, 201);
    assert.equal(r.body.mail_enviado, true);
    const rpcs = log.filter(o => o.tipo === 'rpc');
    assert.equal(rpcs.length, 1, 'un solo RPC: todo o nada');
    assert.equal(rpcs[0].tabla, 'rpc:envios_registrar_despacho');
    assert.deepEqual(rpcs[0].datos.p_inscripciones, [UC1, UC2]);
    assert.equal(rpcs[0].datos.p_destinatario, U1, 'una sola persona: es la destinataria');
    assert.equal(rpcs[0].datos.p_tracking, 'YT123');
    assert.equal(rpcs[0].datos.p_registrar_inventario, true);
    assert.ok(!log.some(o => o.tipo === 'insert' || (o.tabla === 'user_challenges' && o.tipo === 'update')), 'el endpoint no escribe tablas por su cuenta');
    assert.equal(correos.length, 1);
    assert.ok(log.some(o => o.tabla === 'envios' && o.tipo === 'update' && o.datos.mail_enviado === true));
  } finally { await s.cerrar(); }
});

test('POST: grupo de varias personas exige destinatario explícito y que sea del paquete', async () => {
  const { supabase, log } = supabasePost({ ucs: [{ id: UC1, user_id: U1 }, { id: UC2, user_id: U2 }] });
  const s = await servidor({ supabase, getUsersByIds: async () => ({}), enviarMailDespacho: correoReal });
  try {
    const sin = await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1, UC2], tracking_number: 'T' } });
    assert.equal(sin.status, 400);
    assert.match(sin.body.error, /quién lo recibe/);
    const ajeno = await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1, UC2], tracking_number: 'T', destinatario_user_id: 'cccccccc-0000-4000-8000-000000000009' } });
    assert.equal(ajeno.status, 400);
    assert.ok(!log.some(o => o.tipo === 'rpc'), 'sin destinatario válido no toca inventario');
    const ok = await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1, UC2], tracking_number: 'T', destinatario_user_id: U2, notificar: false } });
    assert.equal(ok.status, 201);
    assert.equal(log.filter(o => o.tipo === 'rpc')[0].datos.p_destinatario, U2);
    const porMedalla = await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1, UC2], tracking_number: 'T', destinatario_user_challenge_id: UC1, notificar: false } });
    assert.equal(porMedalla.status, 201);
    assert.equal(log.filter(o => o.tipo === 'rpc')[1].datos.p_destinatario, U1, 'la medalla UC1 es de U1');
  } finally { await s.cerrar(); }
});

test('POST: validaciones antes de tocar la base', async () => {
  const { supabase, log } = supabasePost({ ucs: [{ id: UC1, user_id: U1 }] });
  const s = await servidor({ supabase, getUsersByIds: async () => ({}), enviarMailDespacho: correoReal });
  try {
    assert.equal((await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1], tracking_number: '' } })).status, 400);
    assert.equal((await s.pedir('/', { method: 'POST', body: { user_challenge_ids: ['x'], tracking_number: 'T' } })).status, 400);
    assert.equal((await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1], tracking_number: 'T', deposito_id: 'marte' } })).status, 400);
    assert.equal((await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1], tracking_number: 'T', fecha_despacho: 'ayer' } })).status, 400);
    assert.ok(!log.some(o => o.tipo === 'rpc'));
  } finally { await s.cerrar(); }
});

test('POST: si el RPC falla (ya despachada, otro paquete…) responde 409 y no manda correo', async () => {
  let correos = 0;
  const { supabase } = supabasePost({ ucs: [{ id: UC1, user_id: U1 }], rpc: { data: null, error: { message: 'Alguna medalla ya está en otro envío' } } });
  const s = await servidor({ supabase, getUsersByIds: async () => ({}), enviarMailDespacho: async () => { correos++; } });
  try {
    const r = await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1], tracking_number: 'T' } });
    assert.equal(r.status, 409);
    assert.match(r.body.error, /otro envío/);
    assert.equal(correos, 0);
  } finally { await s.cerrar(); }
});

test('POST: correo desactivado o en prueba no marca mail_enviado', async () => {
  for (const [modo, enviar] of [
    ['desactivado', async () => { const e = new Error('Correos desactivados'); e.codigo = 'correos_desactivados'; throw e; }],
    ['prueba', async () => ({ modo: 'prueba' })],
  ]) {
    const { supabase, log } = supabasePost({ ucs: [{ id: UC1, user_id: U1 }] });
    const s = await servidor({ supabase, getUsersByIds: async () => ({}), enviarMailDespacho: enviar });
    try {
      const r = await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1], tracking_number: 'T' } });
      assert.equal(r.status, 201, modo);
      assert.equal(r.body.mail_enviado, false, modo);
      assert.equal(r.body.mail_modo, modo);
      assert.ok(!log.some(o => o.tabla === 'envios' && o.tipo === 'update'), modo + ': no marca mail_enviado');
    } finally { await s.cerrar(); }
  }
});

test('POST: si Gmail falla, el envío queda guardado y avisa el error', async () => {
  const { supabase, log } = supabasePost({ ucs: [{ id: UC1, user_id: U1 }] });
  const s = await servidor({ supabase, getUsersByIds: async () => ({}), enviarMailDespacho: async () => { throw new Error('Gmail caído'); } });
  try {
    const r = await s.pedir('/', { method: 'POST', body: { user_challenge_ids: [UC1], tracking_number: 'T1' } });
    assert.equal(r.status, 201);
    assert.equal(r.body.mail_enviado, false);
    assert.match(r.body.mail_error, /Gmail/);
    assert.ok(!log.some(o => o.tabla === 'envios' && o.tipo === 'update'));
  } finally { await s.cerrar(); }
});

test('legacy: apagado por defecto; con la flag llama al RPC sin inventario y nunca lanza', async () => {
  let llamadas = [];
  const supabase = { rpc: async (n, a) => { llamadas.push([n, a]); return { data: ENV, error: null }; } };
  const apagado = await registrarPaqueteLegacy(supabase, { ids: [UC1], destinatario: U1, tracking: 'T' }, {});
  assert.equal(apagado.registrado, false);
  assert.equal(llamadas.length, 0);
  const prendido = await registrarPaqueteLegacy(supabase, { ids: [UC1], destinatario: U1, tracking: 'T' }, { ENVIOS_REGISTRO_LEGACY: '1' });
  assert.equal(prendido.registrado, true);
  assert.equal(llamadas[0][0], 'envios_registrar_despacho');
  assert.equal(llamadas[0][1].p_registrar_inventario, false);
  const roto = await registrarPaqueteLegacy({ rpc: async () => { throw new Error('caído'); } }, { ids: [UC1], destinatario: U1, tracking: 'T' }, { ENVIOS_REGISTRO_LEGACY: '1' });
  assert.equal(roto.registrado, false);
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
  const s = await servidor({ supabase, getUsersByIds: async () => ({}), enviarMailDespacho: async () => { enviados++; return { modo: 'real' }; } });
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
  const p = plantillaDespacho({ nombre: '<b>X</b>', pais: 'Chile', deposito_id: 'china', tracking_number: 'https://www.17track.net/?nums=YT9', tracking_ultima_milla: 'LD1' });
  assert.ok(!p.html.includes('<b>X</b>'));
  assert.ok(p.html.includes('YT9') && !p.html.includes('?nums=https'));
  assert.ok(p.html.includes('LD1'));
});

test('correo: desactivado por defecto, prueba va solo a la casilla interna, real al cliente', async () => {
  const envio = { email: 'cliente@ejemplo.invalid', nombre: 'A', pais: 'Chile', tracking_number: 'YT1' };
  let enviado = null;
  const transporte = { sendMail: async m => { enviado = m; return { messageId: 'x' }; } };
  assert.equal(modoCorreo({}), 'desactivado');
  await assert.rejects(enviarMailDespacho(envio, transporte, {}), e => e.codigo === 'correos_desactivados');
  assert.equal(enviado, null, 'desactivado: no sale nada');
  await assert.rejects(enviarMailDespacho(envio, transporte, { ENVIOS_CORREO_MODO: 'prueba' }), /ENVIOS_CORREO_PRUEBA/);
  const p = await enviarMailDespacho(envio, transporte, { ENVIOS_CORREO_MODO: 'prueba', ENVIOS_CORREO_PRUEBA: 'equipo@ejemplo.invalid' });
  assert.equal(p.modo, 'prueba');
  assert.equal(enviado.to, 'equipo@ejemplo.invalid');
  assert.match(enviado.subject, /^\[PRUEBA → cliente@ejemplo.invalid\]/);
  const r = await enviarMailDespacho(envio, transporte, { ENVIOS_CORREO_MODO: 'real' });
  assert.equal(r.modo, 'real');
  assert.equal(enviado.to, 'cliente@ejemplo.invalid');
  assert.equal(enviado.from.name, 'Korva Aventuras');
  await assert.rejects(enviarMailDespacho({ email: 'a@ejemplo.invalid' }, transporte, { ENVIOS_CORREO_MODO: 'real' }), /tracking/);
});
