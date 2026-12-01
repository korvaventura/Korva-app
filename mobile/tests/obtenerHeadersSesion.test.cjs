'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { obtenerHeadersSesion } = require('../services/obtenerHeadersSesion.cjs');

function auth(session, error = null) {
  return { auth: { getSession: async () => ({ data: { session }, error }) } };
}

test('adjunta JWT solo cuando la sesion pertenece al usuario esperado', async () => {
  const headers = await obtenerHeadersSesion(
    auth({ access_token: 'token-prueba', user: { id: 'usuario-a' } }),
    'usuario-a',
    { 'Content-Type': 'application/json' }
  );
  assert.deepEqual(headers, {
    'Content-Type': 'application/json',
    Authorization: 'Bearer token-prueba',
  });
});

test('bloquea el usuario diferente al de la sesion', async () => {
  await assert.rejects(
    obtenerHeadersSesion(auth({ access_token: 'token-prueba', user: { id: 'usuario-a' } }), 'usuario-b'),
    /SESSION_USER_MISMATCH/
  );
});

test('bloquea ausencia de sesion o de token (registro sin sesion incluida)', async () => {
  await assert.rejects(obtenerHeadersSesion(auth(null), 'usuario-a'), /SESSION_REQUIRED/);
  await assert.rejects(obtenerHeadersSesion(auth({ user: { id: 'usuario-a' } }), 'usuario-a'), /SESSION_REQUIRED/);
});

test('no acepta Authorization entregado por el llamador', async () => {
  const headers = await obtenerHeadersSesion(
    auth({ access_token: 'token-bueno', user: { id: 'usuario-a' } }),
    'usuario-a',
    { authorization: 'Bearer falso', Authorization: 'Bearer otro', 'X-Korva': 'test' }
  );
  assert.equal(headers.Authorization, 'Bearer token-bueno');
  assert.equal(headers.authorization, undefined);
  assert.equal(headers['X-Korva'], 'test');
});

test('propaga un error de sesion sin reintentar ni realizar solicitudes', async () => {
  await assert.rejects(obtenerHeadersSesion(auth(null, new Error('Error de sesion')), 'usuario-a'), /Error de sesion/);
});
