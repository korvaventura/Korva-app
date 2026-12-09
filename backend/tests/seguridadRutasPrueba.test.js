const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Regression guard: these GET routes can issue emails and reserve certificate serials.
// Never expose them without the Supabase-authenticated requireAdmin middleware.
const source = fs.readFileSync(path.resolve(__dirname, '../index.js'), 'utf8');
for (const route of [
  '/test/bib/:userId',
  '/test/certificado/:userId/:challengeId',
  '/test/reenviar-certificados',
  '/test/reenviar-todos-bibs-nuevos',
  '/test/bib/:userId/:challengeId',
  '/test-db',
]) {
  test(`ruta ${route} requiere autenticación administrativa`, () => {
    assert.ok(source.includes(`app.get('${route}', requireAdmin, async (req, res) => {`));
  });
}

test('test-db no responde con perfiles completos ni credenciales', () => {
  const body = source.match(/app\.get\('\/test-db', requireAdmin, async \(req, res\) => \{([\s\S]*?)\n\}\);/);
  assert.ok(body, 'ruta test-db protegida');
  assert.ok(body[1].includes(".select('id')"), 'solo consulta un identificador no sensible');
  assert.ok(!body[1].includes('data });'), 'no devuelve datos de perfil');
});
