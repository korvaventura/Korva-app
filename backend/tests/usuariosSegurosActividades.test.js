'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

// Express mocked only to capture middleware chain; no server or database access.
const originalLoad = Module._load;
const routes = {};
Module._load = function (name, parent, isMain) {
  if (name === 'express') return {
    Router: () => ({
      get: (path, ...handlers) => { routes['GET ' + path] = handlers; },
      post: (path, ...handlers) => { routes['POST ' + path] = handlers; }
    })
  };
  return originalLoad.call(this, name, parent, isMain);
};
const { crearUsuariosSegurosRoutes } = require('../routes/usuariosSeguros');
Module._load = originalLoad;

function fakeDb() {
  const reads = [];
  const build = (table) => ({
    select(columns) { reads.push([table, 'select', columns]); return this; },
    eq(field, val) { reads.push([table, 'eq', field, val]); return this; },
    in(field, vals) { reads.push([table, 'in', field, vals]); return this; },
    order(field, opts) { reads.push([table, 'order', field, opts]); return this; },
    limit(n) {
      reads.push([table, 'limit', n]);
      return table === 'user_challenges'
        ? Promise.resolve({ data: [{ started_at: '2026-01-01' }], error: null })
        : this;
    },
    gte(field, val) {
      reads.push([table, 'gte', field, val]);
      return Promise.resolve({ data: [{ id: 'actividad-propia' }], error: null });
    }
  });
  return { reads, from: build };
}
const db = fakeDb();
const requireUser = (req, res, next) => {
  if (req.token === 'usuario-a') { req.userId = 'usuario-a'; return next(); }
  return res.status(401).json({ error: 'Sesion requerida' });
};
crearUsuariosSegurosRoutes({ supabase: db, requireUser });

async function simulate(token, userId) {
  const req = { token, params: { userId } };
  const res = {
    statusCode: 200, payload: null,
    status(n) { this.statusCode = n; return this; },
    json(x) { this.payload = x; return this; }
  };
  const handlers = routes['GET /actividades/:userId'];
  async function next(i) {
    if (i >= handlers.length) return;
    let proceed = false;
    await handlers[i](req, res, () => { proceed = true; });
    if (proceed) await next(i + 1);
  }
  await next(0);
  return res;
}
test('GET V2 actividades exige sesion antes de consultar', async () => {
  db.reads.length = 0;
  const res = await simulate(null, 'usuario-a');
  assert.equal(res.statusCode, 401);
  assert.equal(db.reads.length, 0);
});
test('GET V2 actividades rechaza otro usuario antes de consultar', async () => {
  db.reads.length = 0;
  const res = await simulate('usuario-a', 'usuario-b');
  assert.equal(res.statusCode, 403);
  assert.equal(db.reads.length, 0);
});
test('GET V2 actividades conserva filtro, fecha de corte y limite', async () => {
  db.reads.length = 0;
  const res = await simulate('usuario-a', 'usuario-a');
  assert.equal(res.statusCode, 200);
  assert.equal(res.payload[0].id, 'actividad-propia');
  assert.deepEqual(db.reads.find(x => x[0] === 'activities' && x[1] === 'eq' && x[2] === 'user_id'), ['activities', 'eq', 'user_id', 'usuario-a']);
  assert.ok(db.reads.some(x => x[0] === 'activities' && x[1] === 'limit' && x[2] === 100));
  assert.ok(db.reads.some(x => x[0] === 'activities' && x[1] === 'gte' && x[2] === 'recorded_at' && x[3] === '2026-01-01'));
});
