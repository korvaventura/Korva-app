'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { levantarBackend } = require('./helpers/backendHijo');

const index = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
const protectedRoutes = [
  ['post', '/admin/marcar-cargado'], ['post', '/admin/medalla-enviada'],
  ['post', '/admin/grupo-enviado'], ['get', '/admin/export-envios'],
  ['get', '/admin/todos-inscriptos'], ['get', '/admin/evidencias'],
  ['get', '/admin/challenges-activos'], ['get', '/admin/registro-grupos'],
  ['get', '/admin/pedidos-grupales'], ['post', '/admin/challenges'],
  ['put', '/admin/challenges/:id'], ['get', '/admin/metricas'],
];

test('every /admin route is guarded with requireAdmin before handler', () => {
  const actual = [...index.matchAll(/app\.(get|post|put|patch|delete)\('(\/admin\/[^']+)',([^\n]*)/g)];
  assert.equal(actual.length, protectedRoutes.length, 'unexpected new admin route: review guard coverage');
  for (const [method, route] of protectedRoutes) {
    const declaration = actual.find((m) => m[1] === method && m[2] === route);
    assert.ok(declaration, `missing ${method.toUpperCase()} ${route}`);
    assert.match(declaration[3].trimEnd(), /^ requireAdmin, async \(req, res\) => \{$/, `unguarded ${route}`);
  }
});

test('unauthenticated requests to sensitive admin endpoints are denied without database writes', async () => {
  const b = await levantarBackend({
    flag: '',
    tablas: { users: [], user_challenges: [], activities: [], challenges: [], progreso_eventos: [] },
    entorno: { ADMIN_EMAILS: 'admin-prueba@korva.run' },
  });
  try {
    for (const [metodo, ruta] of [
      ['GET', '/admin/export-envios'], ['GET', '/admin/todos-inscriptos'],
      ['GET', '/admin/registro-grupos'], ['GET', '/admin/pedidos-grupales'],
      ['POST', '/admin/marcar-cargado'], ['POST', '/admin/medalla-enviada'],
    ]) {
      const res = await b.pedir({ metodo, ruta });
      assert.equal(res.status, 401, `${metodo} ${ruta}`);
    }
  } finally {
    const salida = await b.cerrar();
    assert.equal(salida.registro.filter((r) => ['update', 'insert', 'upsert', 'delete'].includes(r.tipo)).length, 0);
    assert.equal(salida.efectos.emails.length, 0);
  }
});
