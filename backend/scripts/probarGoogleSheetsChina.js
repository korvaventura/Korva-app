'use strict';

// Prueba manual y aislada para la hoja de China. NUNCA se ejecuta al iniciar el backend.
// Ejecutar exclusivamente en admin-test con GOOGLE_SHEETS_SPREADSHEET_ID de prueba.
// GET por defecto; para agregar UNA fila ficticia: node scripts/probarGoogleSheetsChina.js --append-test
const crypto = require('node:crypto');

const TOKEN_URI = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const TEST_SHEET_ID = '15Iij8rfAeY2C0L4WvcH3mv4bzqX0uIaNoRMff6Od89E';
const TEST_TAB = 'China - TEST';

function credenciales(raw) {
  if (!raw) throw new Error('Falta GOOGLE_SERVICE_ACCOUNT_JSON');
  let obj;
  try { obj = JSON.parse(raw); } catch (_) { throw new Error('JSON de Google inválido'); }
  if (obj.type !== 'service_account' || !obj.client_email || !obj.private_key) {
    throw new Error('Cuenta de servicio incompleta');
  }
  if (obj.token_uri && obj.token_uri !== TOKEN_URI) throw new Error('token_uri no reconocido');
  return obj;
}
function base64url(data) { return Buffer.from(data).toString('base64url'); }
function crearAssertion(account, now = Math.floor(Date.now() / 1000)) {
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64url(JSON.stringify({
    iss: account.client_email,
    scope: SCOPE,
    aud: TOKEN_URI,
    iat: now,
    exp: now + 3600,
  }));
  const input = header + '.' + payload;
  const sign = crypto.createSign('RSA-SHA256');
  sign.update(input);
  sign.end();
  return input + '.' + sign.sign(account.private_key).toString('base64url');
}
async function obtenerToken(account, http = fetch) {
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: crearAssertion(account),
  });
  const response = await http(TOKEN_URI, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('OAuth rechazó la autenticación: HTTP ' + response.status);
  const data = await response.json();
  if (!data.access_token) throw new Error('OAuth no devolvió token');
  return data.access_token;
}
function validarDestino(env) {
  if (env.GOOGLE_SHEETS_SPREADSHEET_ID !== TEST_SHEET_ID || env.GOOGLE_SHEETS_TAB !== TEST_TAB) {
    throw new Error('Prueba bloqueada: el destino no es la hoja de test autorizada');
  }
  return { id: TEST_SHEET_ID, tab: TEST_TAB };
}
function endpoint(id, tab, operation) {
  const range = encodeURIComponent("'" + tab.replaceAll("'", "''") + "'!A:M");
  return 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(id) +
    '/values/' + range + (operation === 'append' ? ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS' : '');
}
async function probarGoogleSheets({ append = false, env = process.env, http = fetch } = {}) {
  const { id, tab } = validarDestino(env);
  const account = credenciales(env.GOOGLE_SERVICE_ACCOUNT_JSON);
  const token = await obtenerToken(account, http);
  const url = endpoint(id, tab, append ? 'append' : 'read');
  const headers = { Authorization: 'Bearer ' + token };
  if (!append) {
    const response = await http(url, { headers, signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('Lectura Sheets falló: HTTP ' + response.status);
    const data = await response.json();
    // Sin imprimir nombres/direcciones de la hoja.
    return { ok: true, modo: 'lectura', filasLeidas: data.values?.length ?? 0 };
  }
  const stamp = new Date().toISOString();
  const values = [[
    'PRUEBA KORVA ' + stamp, 1, 'WAITING CONFIRMATION', 'TEST-NO-SHIP',
    'test@example.invalid', 'Calle Ficticia 123, Ciudad Demo, C.P. 00000, País Demo. Reference: TEST',
    'País Demo', 'Ciudad Demo', '00000', '0000000000', 'NO ENVIAR — PRUEBA', '', '',
  ]];
  const response = await http(url, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ majorDimension: 'ROWS', values }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Escritura Sheets falló: HTTP ' + response.status);
  const result = await response.json();
  return { ok: true, modo: 'fila_ficticia', rango: result.updates?.updatedRange || null };
}
if (require.main === module) {
  probarGoogleSheets({ append: process.argv.includes('--append-test') })
    .then((result) => { process.stdout.write(JSON.stringify(result) + '\n'); })
    .catch((error) => { process.stderr.write('ERROR: ' + error.message + '\n'); process.exitCode = 1; });
}
module.exports = { credenciales, crearAssertion, validarDestino, endpoint, probarGoogleSheets };
