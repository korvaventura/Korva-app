'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { consultarLecturaUsuario } = require('../services/usuarioSeguroApi.cjs');

const base = 'https://backend.example.invalid';
function session(userId = 'a') {
  return { auth: { getSession: async () => ({
    data: { session: { user: { id: userId }, access_token: 'TOKEN_A' } },
    error: null,
  }) } };
}
function client() {
  const requests = [];
  return { requests, fetchImpl: async (...args) => {
    requests.push(args);
    return { ok: true, json: async () => ({ ok: true }) };
  }};
}

test('por defecto conserva URL legacy y no requiere JWT', async () => {
  const c = client();
  await consultarLecturaUsuario({ fetchImpl: c.fetchImpl, backendUrl: base, userId: 'a', recurso: 'perfil' });
  assert.equal(c.requests[0][0], base + '/perfil/a');
  assert.equal(c.requests[0][1], undefined);
});

test('opción activa usa V2 y JWT del usuario propio', async () => {
  const c = client();
  await consultarLecturaUsuario({ supabase: session(), fetchImpl: c.fetchImpl,
    backendUrl: base, userId: 'a', recurso: 'perfil', usarRutasSeguras: true });
  assert.equal(c.requests[0][0], base + '/v2/perfil/a');
  assert.equal(c.requests[0][1].headers.Authorization, 'Bearer TOKEN_A');
});

test('lectura V2 de actividades usa la ruta correcta', async () => {
  const c = client();
  await consultarLecturaUsuario({ supabase: session(), fetchImpl: c.fetchImpl,
    backendUrl: base, userId: 'a', recurso: 'actividades', usarRutasSeguras: true });
  assert.equal(c.requests[0][0], base + '/v2/usuarios/actividades/a');
});

test('sesión ajena o ausente impide consultar y nunca usa ruta legacy', async () => {
  for (const supabase of [session('b'), { auth: { getSession: async () => ({ data: { session: null } }) } }]) {
    const c = client();
    await assert.rejects(consultarLecturaUsuario({ supabase, fetchImpl: c.fetchImpl,
      backendUrl: base, userId: 'a', recurso: 'perfil', usarRutasSeguras: true }), /SESSION_REQUIRED_OR_MISMATCH/);
    assert.equal(c.requests.length, 0);
  }
});

test('si ruta V2 falla, no reintenta contra endpoint público', async () => {
  const requests = [];
  const fetchImpl = async (url) => { requests.push(url); return { ok: false, status: 403 }; };
  const res = await consultarLecturaUsuario({ supabase: session(), fetchImpl,
    backendUrl: base, userId: 'a', recurso: 'perfil', usarRutasSeguras: true });
  assert.equal(res.status, 403);
  assert.deepEqual(requests, [base + '/v2/perfil/a']);
});

test('rechaza recursos no reconocidos antes de llamar al backend', async () => {
  const c = client();
  await assert.rejects(consultarLecturaUsuario({ fetchImpl: c.fetchImpl, backendUrl: base,
    userId: 'a', recurso: 'usuarios/direccion' }), /RECURSO_NO_PERMITIDO/);
  assert.equal(c.requests.length, 0);
});

test('Perfil muestra Strava conectado por estado sin requerir exponer credencial', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const screen = fs.readFileSync(path.resolve(__dirname, '../screens/PerfilScreen.js'), 'utf8');
  assert.match(screen, /const stravaConectado = .*strava_habilitado \|\| stravaHabilitado;/);
});
