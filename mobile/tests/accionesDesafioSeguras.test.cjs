'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { enviarAccionDesafio } = require('../services/accionesDesafioSeguras.cjs');
const root = 'https://korva-ficticio.invalid';
const session = { auth: { getSession: async () => ({
  data: { session: { access_token: 'token-a', user: { id: 'usuario-a' } } }
}) } };
const factory = () => {
  const requests = [];
  return { requests, fetchImpl: async (url, init) => {
    requests.push({ url, init });
    return { status: 200, ok: true, json: async () => ({ mensaje: 'ok' }) };
  } };
};
test('sin flag las cuatro acciones usan las rutas legacy y conservan user_id', async () => {
  for (const [accion, ruta] of [
    ['inscribir','/challenges/inscribir'],
    ['manual','/actividades/manual'],
    ['pausar','/challenges/pausar'],
    ['reanudar','/challenges/reanudar']
  ]) {
    const m = factory();
    await enviarAccionDesafio({ fetchImpl: m.fetchImpl, backendUrl: root,
      userId: 'usuario-a', accion, payload: { challenge_id: 'desafio-1' } });
    assert.equal(m.requests.length, 1);
    assert.equal(m.requests[0].url, root + ruta);
    assert.equal(m.requests[0].init.method, 'POST');
    assert.equal(JSON.parse(m.requests[0].init.body).user_id, 'usuario-a');
    assert.equal(m.requests[0].init.headers.Authorization, undefined);
  }
});
test('modo seguro firma cuatro rutas V2 con JWT y nunca manda user_id manipulable', async () => {
  for (const [accion, ruta] of [
    ['inscribir','/v2/challenges/inscribir'],
    ['manual','/v2/actividades/manual'],
    ['pausar','/v2/challenges/pausar'],
    ['reanudar','/v2/challenges/reanudar']
  ]) {
    const m = factory();
    await enviarAccionDesafio({ supabase: session, fetchImpl: m.fetchImpl,
      backendUrl: root, userId: 'usuario-a', accion, payload: { challenge_id: 'desafio-1', user_id: 'usuario-b' },
      usarRutasSeguras: true });
    assert.equal(m.requests[0].url, root + ruta);
    assert.equal(m.requests[0].init.headers.Authorization, 'Bearer token-a');
    assert.equal(Object.hasOwn(JSON.parse(m.requests[0].init.body), 'user_id'), false);
  }
});
test('modo seguro rechaza usuarios ajenos sin enviar solicitudes', async () => {
  const m = factory();
  await assert.rejects(enviarAccionDesafio({ supabase: session, fetchImpl: m.fetchImpl,
    backendUrl: root, userId: 'usuario-b', accion: 'manual', usarRutasSeguras: true }), /SESSION_REQUIRED_OR_MISMATCH/);
  assert.equal(m.requests.length, 0);
});
test('nunca usa legacy como fallback cuando V2 responde error', async () => {
  let llamadas = 0;
  const res = await enviarAccionDesafio({ supabase: session,
    fetchImpl: async () => { llamadas += 1; return { ok: false, status: 403 }; },
    backendUrl: root, userId: 'usuario-a', accion: 'pausar', usarRutasSeguras: true });
  assert.equal(res.status, 403);
  assert.equal(llamadas, 1);
});
test('conserva el token legacy y AbortSignal existentes en Registrar', async () => {
  const m = factory(), controller = new AbortController();
  await enviarAccionDesafio({ fetchImpl: m.fetchImpl, backendUrl: root, userId: 'usuario-a',
    accion: 'reanudar', payload: { challenge_id: 'ch' }, signal: controller.signal, legacyToken: 'old-token' });
  assert.equal(m.requests[0].init.signal, controller.signal);
  assert.equal(m.requests[0].init.headers.Authorization, 'Bearer old-token');
});
test('las tres pantallas usan el helper con flag explícita', () => {
  for (const f of ['CatalogoScreen.js', 'RegistroManualScreen.js', 'PerfilScreen.js']) {
    const src = fs.readFileSync(path.join(__dirname, '../screens', f), 'utf8');
    assert.match(src, /enviarAccionDesafio\(/);
    assert.match(src, /EXPO_PUBLIC_KORVA_SECURE_WRITES === '1'/);
  }
});
