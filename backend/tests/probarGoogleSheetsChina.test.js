'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { generateKeyPairSync, createVerify } = require('node:crypto');
const { credenciales, crearAssertion, validarDestino, endpoint, probarGoogleSheets } = require('../scripts/probarGoogleSheetsChina');

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const privatePem = privateKey.export({ format: 'pem', type: 'pkcs8' });
const credentials = { type: 'service_account', client_email: 'korva-sheets@example.iam.gserviceaccount.com', private_key: privatePem };
const env = { GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify(credentials),
  GOOGLE_SHEETS_SPREADSHEET_ID: '15Iij8rfAeY2C0L4WvcH3mv4bzqX0uIaNoRMff6Od89E',
  GOOGLE_SHEETS_TAB: 'China - TEST' };

test('bloquea cualquier destino que no sea la hoja de prueba', () => {
  assert.throws(() => validarDestino({ ...env, GOOGLE_SHEETS_TAB: 'Hoja 1' }), /bloqueada/);
  assert.throws(() => validarDestino({ ...env, GOOGLE_SHEETS_SPREADSHEET_ID: 'otro' }), /bloqueada/);
});
test('rechaza credenciales inválidas sin revelarlas', () => {
  assert.throws(() => credenciales('{'), /inválido/);
  assert.throws(() => credenciales('{}'), /incompleta/);
});
test('JWT lleva alcance de Sheets y se firma RSA', () => {
  const jwt = crearAssertion(credentials, 1750000000);
  const parts = jwt.split('.');
  assert.equal(parts.length, 3);
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url'));
  assert.equal(payload.scope, 'https://www.googleapis.com/auth/spreadsheets');
  assert.equal(payload.exp - payload.iat, 3600);
  const verifier = createVerify('RSA-SHA256');
  verifier.update(parts[0] + '.' + parts[1]);
  verifier.end();
  assert.ok(verifier.verify(publicKey, Buffer.from(parts[2], 'base64url')));
});
test('modo lectura: no escribe ni expone información de celdas', async () => {
  const calls = [];
  const http = async (url, opts) => {
    calls.push([String(url), opts]);
    if (String(url).includes('/token')) return { ok: true, json: async () => ({ access_token: 'mock' }) };
    return { ok: true, json: async () => ({ values: [['Name'], ['PRUEBA']] }) };
  };
  const result = await probarGoogleSheets({ env, http });
  assert.deepEqual(result, { ok: true, modo: 'lectura', filasLeidas: 2 });
  assert.equal(calls.length, 2);
  assert.equal(calls[1][1].method, undefined);
});
test('modo append: agrega una sola fila ficticia y conserva columnas', async () => {
  let written;
  const http = async (url, opts) => {
    if (String(url).includes('/token')) return { ok: true, json: async () => ({ access_token: 'mock' }) };
    assert.ok(String(url).includes(':append'));
    written = JSON.parse(opts.body).values;
    return { ok: true, json: async () => ({ updates: { updatedRange: 'China - TEST!A2:M2' } }) };
  };
  const result = await probarGoogleSheets({ env, http, append: true });
  assert.equal(result.modo, 'fila_ficticia');
  assert.equal(written.length, 1);
  assert.equal(written[0].length, 13);
  assert.equal(written[0][2], 'WAITING CONFIRMATION');
  assert.equal(written[0][3], 'TEST-NO-SHIP');
  assert.equal(written[0][5].includes('Reference: TEST'), true);
});
test('fallo de autorización no muestra tokens', async () => {
  const http = async () => ({ ok: false, status: 401 });
  await assert.rejects(probarGoogleSheets({ env, http }), /HTTP 401/);
});
