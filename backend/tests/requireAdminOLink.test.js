'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createRequireAdminOLink } = require('../middleware/requireAdminOLink');

const SECRET = 'korva-test-only-long-secret-at-least-24-chars';
function check({ query = {}, authorization, secret = SECRET } = {}) {
  let invoked = 0, statusCode = 200, sent = null, passed = false;
  const admin = (req, res, next) => {
    invoked++;
    if (req.headers.authorization === 'Bearer valid-admin' ||
        req.headers.authorization === 'KorvaAdmin valid-admin') return next();
    return res.status(401).json({ error: 'Falta token de autenticación.' });
  };
  const req = { headers: authorization ? { authorization } : {}, query };
  const res = { status(code) { statusCode = code; return this; }, json(body) { sent = body; return this; } };
  createRequireAdminOLink(admin, () => secret)(req, res, () => { passed = true; });
  return { passed, statusCode, sent, invoked, req };
}

test('sin header ni k devuelve 401', () => {
  const result = check();
  assert.equal(result.statusCode, 401);
  assert.equal(result.passed, false);
});
test('k incorrecta devuelve 401', () => {
  const result = check({ query: { k: 'incorrecta' } });
  assert.equal(result.statusCode, 401);
  assert.equal(result.passed, false);
});
test('k correcta permite pasar', () => {
  const result = check({ query: { k: SECRET } });
  assert.equal(result.passed, true);
  assert.equal(result.invoked, 0);
  assert.equal(result.req.adminEmail, 'admin-link');
});
test('header admin válido permite pasar', () => {
  for (const authorization of ['Bearer valid-admin', 'KorvaAdmin valid-admin']) {
    const result = check({ authorization });
    assert.equal(result.passed, true);
    assert.equal(result.invoked, 1);
  }
});
test('la opción enlace deshabilitada si clave ausente o corta', () => {
  for (const secret of ['', 'short-secret', undefined]) {
    const result = check({ query: { k: secret || '' }, secret });
    assert.equal(result.statusCode, 401);
    assert.equal(result.passed, false);
  }
});
test('un parámetro k repetido o no-string no se acepta', () => {
  const result = check({ query: { k: [SECRET, SECRET] } });
  assert.equal(result.statusCode, 401);
});
