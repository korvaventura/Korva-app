'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { levantarBackend } = require('./helpers/backendHijo');

const index = fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8');
const datos = () => ({
  users: [{
    id: '11111111-1111-4111-8111-111111111111',
    email: 'persona@example.invalid',
    name: 'Corredor ficticio',
    strava_token: 'TOKEN_FICTICIO_QUE_NO_DEBE_SALIR',
    shipping_address: { calle: 'PRIVADO' },
  }],
  challenges: [],
  user_challenges: [],
  activities: [],
  progreso_eventos: [],
});

test('contrato: las rutas sensibles exigen requireAdmin', () => {
  assert.match(index, /app\.get\('\/test-db', requireAdmin, async/);
  assert.match(index, /app\.get\('\/test\/bib\/:userId\/:challengeId', requireAdmin, async/);
});

test('HTTP: /test-db sin JWT devuelve 401 y nunca lee usuarios', async () => {
  const b = await levantarBackend({
    flag: '', tablas: datos(), entorno: { ADMIN_EMAILS: 'admin-prueba@korva.run' },
  });
  const respuesta = await b.pedir({ metodo: 'GET', ruta: '/test-db' });
  const salida = await b.cerrar();
  assert.equal(respuesta.status, 401);
  assert.equal(salida.registro.filter(x => x.tabla === 'users' && x.tipo === 'select').length, 0);
});

test('HTTP: /test-db con token admin no devuelve datos privados', async () => {
  const b = await levantarBackend({
    flag: '', tablas: datos(), entorno: { ADMIN_EMAILS: 'admin-prueba@korva.run' },
  });
  const respuesta = await b.pedir({
    metodo: 'GET', ruta: '/test-db',
    headers: { Authorization: 'Bearer token-admin-prueba' },
  });
  const salida = await b.cerrar();
  assert.equal(respuesta.status, 200);
  assert.equal('data' in respuesta.body, false);
  assert.doesNotMatch(JSON.stringify(respuesta.body), /persona@example.invalid|TOKEN_FICTICIO|PRIVADO/);
  assert.ok(salida.registro.some(x => x.tabla === 'users' && x.tipo === 'select'));
});

test('HTTP: /test/bib/:userId/:challengeId sin JWT no genera ni envia nada', async () => {
  const b = await levantarBackend({
    flag: '', tablas: datos(), entorno: { ADMIN_EMAILS: 'admin-prueba@korva.run' },
  });
  const respuesta = await b.pedir({
    metodo: 'GET',
    ruta: '/test/bib/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222',
  });
  const salida = await b.cerrar();
  assert.equal(respuesta.status, 401);
  assert.equal(salida.efectos.emails.length, 0);
  assert.equal(salida.efectos.certificados.length, 0);
  assert.equal(salida.registro.filter(x => x.tabla === 'users' && x.tipo === 'select').length, 0);
});
