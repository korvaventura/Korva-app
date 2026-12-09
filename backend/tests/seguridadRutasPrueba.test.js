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

test('perfil V2 protege acceso con JWT y mismo usuario', () => {
  assert.match(source, /app\.get\('\/v2\/perfil\/:userId', requireUser, requireSameUser\(req => req\.params\.userId\)/);
  assert.match(source, /req\.perfilSeguro = true/);
  assert.match(source, /usuario: usuarioRespuesta/);
});
test('perfil legacy conserva su ruta y respuesta sin cambio de URL', () => {
  assert.ok(source.includes("app.get('/perfil/:userId', perfilConEstadisticasHandler);"));
  assert.match(source, /: usuario;\s*res\.json\(\{\s*usuario: usuarioRespuesta/);
});
test('perfil V2 usa lista blanca de columnas y no expone credenciales', () => {
  const block = source.match(/const usuarioRespuesta = req\.perfilSeguro([\s\S]*?): usuario;/);
  assert.ok(block);
  for (const field of ['strava_token', 'garmin_token', 'strava_refresh_token', 'push_token']) {
    assert.ok(!block[1].includes("'"+field+"'"), field);
  }
});

test('borrado V2 de cuenta exige JWT y propietario y reutiliza handler existente', () => {
  assert.ok(source.includes("app.delete('/v2/usuarios/:userId', requireUser, requireSameUser(req => req.params.userId), eliminarCuentaHandler);"));
  assert.ok(source.includes("app.delete('/usuarios/:userId', eliminarCuentaHandler);"));
});
test('borrado V2 de actividades exige JWT y asigna usuario verificado', () => {
  const match = source.match(/app\.delete\('\/v2\/actividades\/:actividadId', requireUser, \(req, res\) => \{([\s\S]*?)\n\}\);/);
  assert.ok(match);
  assert.ok(match[1].includes("user_id: req.userId"));
  assert.ok(match[1].includes('eliminarActividadHandler(req, res)'));
  assert.ok(source.includes("app.delete('/actividades/:actividadId', eliminarActividadHandler);"));
});

for (const [ruta, handler] of [
  ['/v2/challenges/inscribir', 'inscribirChallengeHandler'],
  ['/v2/actividades/manual', 'registrarManualHandler'],
  ['/v2/challenges/pausar', 'pausarChallengeHandler'],
  ['/v2/challenges/reanudar', 'reanudarChallengeHandler'],
]) {
  test(`V2 ${ruta}: valida JWT y usa ID autenticado, no body.user_id`, () => {
    const escaped = ruta.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const head = source.indexOf(`app.post('${ruta}', requireUser, (req, res) => {`);
    assert.ok(head >= 0, 'ruta protegida');
    const body = source.slice(head, head + 230);
    assert.ok(body.includes('user_id: req.userId'));
    assert.ok(body.includes(`return ${handler}(req, res);`));
  });
}
test('las cuatro rutas antiguas siguen disponibles sin modificación de nombres', () => {
  for (const [path, name] of [
    ['/challenges/inscribir', 'inscribirChallengeHandler'],
    ['/actividades/manual', 'registrarManualHandler'],
    ['/challenges/pausar', 'pausarChallengeHandler'],
    ['/challenges/reanudar', 'reanudarChallengeHandler'],
  ]) {
    assert.ok(source.includes(`app.post('${path}', ${name});`));
  }
});
