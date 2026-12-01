'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const main = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');

test('ruta de prueba de bib especifico exige autorizacion administrativa', () => {
  assert.match(main, /app\.get\('\/test\/bib\/:userId\/:challengeId',\s*requireAdmin,\s*async/);
});
test('test-db no expone filas ni SELECT * de users', () => {
  const inicio = main.indexOf("app.get('/test-db'");
  const siguiente = main.indexOf("app.get('/challenges'", inicio);
  assert.ok(inicio >= 0 && siguiente > inicio);
  const bloque = main.slice(inicio, siguiente);
  assert.doesNotMatch(bloque, /\.select\(['"]\*['"]\)/);
  assert.doesNotMatch(bloque, /res\.json\([^)]*\bdata\b/);
  assert.match(bloque, /\.select\('id'\)/);
});
