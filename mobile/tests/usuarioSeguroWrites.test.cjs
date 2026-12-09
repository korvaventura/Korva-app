'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { operacionUsuario } = require('../services/usuarioSeguroWrites.cjs');

function mock() {
  const llamadas = [];
  const fetchImpl = async (...args) => {
    llamadas.push(args);
    return { ok: true, json: async () => ({ mensaje: 'OK' }) };
  };
  const sesion = {
    auth: { getSession: async () => ({
      data: { session: { access_token: 'token-valido', user: { id: 'usuario-a' } } }
    }) }
  };
  return { llamadas, fetchImpl, sesion };
}
const url = 'https://backend.example.invalid';
test('modo por defecto conserva eliminación legacy de cuenta', async () => {
  const m = mock();
  await operacionUsuario({ fetchImpl: m.fetchImpl, backendUrl: url, userId: 'usuario-a', accion: 'eliminar-cuenta' });
  assert.deepEqual(m.llamadas[0], [url+'/usuarios/usuario-a', { method: 'DELETE' }]);
});
test('modo por defecto conserva eliminación legacy de actividad y cuerpo', async () => {
  const m = mock();
  await operacionUsuario({ fetchImpl: m.fetchImpl, backendUrl: url, userId: 'usuario-a',
    accion: 'eliminar-actividad', actividadId: 'id-actividad' });
  assert.equal(m.llamadas[0][0], url+'/actividades/id-actividad');
  assert.deepEqual(JSON.parse(m.llamadas[0][1].body), {user_id:'usuario-a'});
});
test('eliminación V2 envía JWT propio y no envía user_id manipulable', async () => {
  const m = mock();
  await operacionUsuario({ supabase: m.sesion, fetchImpl: m.fetchImpl, backendUrl: url, userId: 'usuario-a',
    accion: 'eliminar-actividad', actividadId: 'id-actividad', usarRutasSeguras: true });
  assert.equal(m.llamadas[0][0], url+'/v2/actividades/id-actividad');
  assert.equal(m.llamadas[0][1].headers.Authorization, 'Bearer token-valido');
  assert.equal(m.llamadas[0][1].body, undefined);
});
test('eliminación V2 cuenta exige sesión propia', async () => {
  const m = mock();
  await operacionUsuario({ supabase: m.sesion, fetchImpl: m.fetchImpl, backendUrl: url,
    userId: 'usuario-a', accion: 'eliminar-cuenta', usarRutasSeguras: true });
  assert.equal(m.llamadas[0][0], url+'/v2/usuarios/usuario-a');
  assert.equal(m.llamadas[0][1].headers.Authorization, 'Bearer token-valido');
});
test('V2 rechaza cuenta ajena antes de enviar solicitud', async () => {
  const m = mock();
  await assert.rejects(operacionUsuario({ supabase: m.sesion, fetchImpl: m.fetchImpl, backendUrl: url,
    userId: 'usuario-b', accion: 'eliminar-cuenta', usarRutasSeguras: true }), /SESSION_REQUIRED_OR_MISMATCH/);
  assert.equal(m.llamadas.length, 0);
});
test('V2 no reintenta ruta legacy ante fallo de red o HTTP', async () => {
  const m = mock();
  let count = 0;
  const fetchImpl = async (u) => { count++; return { ok: false, status: 401 }; };
  const r = await operacionUsuario({ supabase: m.sesion, fetchImpl, backendUrl: url,
    userId: 'usuario-a', accion: 'eliminar-cuenta', usarRutasSeguras: true });
  assert.equal(r.status, 401);
  assert.equal(count, 1);
});

test('dirección legacy conserva exactamente el endpoint y los datos', async () => {
  const m = mock();
  const shippingAddress = { ciudad: 'Rio Grande', pais: 'Argentina' };
  await operacionUsuario({ fetchImpl: m.fetchImpl, backendUrl: url, userId: 'usuario-a',
    accion: 'guardar-direccion', shippingAddress, nombreCompleto: 'Persona Prueba' });
  assert.equal(m.llamadas[0][0], url+'/usuarios/direccion');
  assert.deepEqual(JSON.parse(m.llamadas[0][1].body), {
    user_id: 'usuario-a', shipping_address: shippingAddress, nombre_completo: 'Persona Prueba'
  });
});

test('dirección segura V2 lleva JWT pero jamás user_id del body', async () => {
  const m = mock();
  const shippingAddress = { ciudad: 'Rio Grande', pais: 'Argentina' };
  await operacionUsuario({ supabase: m.sesion, fetchImpl: m.fetchImpl, backendUrl: url, userId: 'usuario-a',
    accion: 'guardar-direccion', shippingAddress, nombreCompleto: 'Persona Prueba', usarRutasSeguras: true });
  assert.equal(m.llamadas[0][0], url+'/v2/usuarios/direccion');
  assert.equal(m.llamadas[0][1].method, 'POST');
  assert.equal(m.llamadas[0][1].headers.Authorization, 'Bearer token-valido');
  assert.deepEqual(JSON.parse(m.llamadas[0][1].body), {
    shipping_address: shippingAddress, nombre_completo: 'Persona Prueba'
  });
});

test('dirección segura rechaza sesión ajena sin escribir', async () => {
  const m = mock();
  await assert.rejects(operacionUsuario({ supabase: m.sesion, fetchImpl: m.fetchImpl, backendUrl: url,
    userId: 'usuario-b', accion: 'guardar-direccion', shippingAddress: { pais: 'AR' },
    usarRutasSeguras: true }), /SESSION_REQUIRED_OR_MISMATCH/);
  assert.equal(m.llamadas.length, 0);
});
