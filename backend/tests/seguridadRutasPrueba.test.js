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
]) {
  test(`ruta ${route} requiere autenticación administrativa`, () => {
    assert.ok(source.includes(`app.get('${route}', requireAdmin, async (req, res) => {`));
  });
}
