'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

// Mockeamos SOLO Express antes de cargar el router. Ningun servidor ni red.
const originalLoad = Module._load;
const rutas = {};
Module._load = function(request, parent, isMain) {
  if (request === 'express') return {
    Router() {
      return {
        get(path, ...handlers) { rutas['GET ' + path] = handlers; },
        post(path, ...handlers) { rutas['POST ' + path] = handlers; },
      };
    }
  };
  return originalLoad.call(this, request, parent, isMain);
};
const { crearUsuariosSegurosRoutes } = require('../routes/usuariosSeguros');
Module._load = originalLoad;

function dbSimulada() {
  const consultas = [];
  return {
    consultas,
    from(tabla) {
      consultas.push(['from', tabla]);
      return {
        select(columnas) {
          consultas.push(['select', columnas]);
          return {
            eq(col, id) {
              consultas.push(['eq', col, id]);
              return { async maybeSingle() { return { data: { id, email: 'prueba@example.invalid' }, error: null }; } };
            }
          };
        },
        update(cambios) {
          consultas.push(['update', cambios]);
          return {
            eq(col, id) {
              consultas.push(['eq', col, id]);
              return {
                select() {
                  return { async maybeSingle() { return { data: { id }, error: null }; } };
                }
              };
            }
          };
        }
      };
    }
  };
}

function resSimulada() {
  return {
    code: 200, payload: null,
    status(code) { this.code = code; return this; },
    json(payload) { this.payload = payload; return this; },
  };
}

async function ejecutar(handlers, req) {
  const res = resSimulada();
  async function siguiente(i) {
    if (i === handlers.length) return;
    let llamadaNext = false;
    await handlers[i](req, res, () => { llamadaNext = true; });
    if (llamadaNext) await siguiente(i + 1);
  }
  await siguiente(0);
  return res;
}

const db = dbSimulada();
const requireUserSimulado = (req, res, next) => {
  if (req.headers?.authorization === 'Bearer usuario-a') {
    req.userId = 'usuario-a';
    return next();
  }
  return res.status(401).json({ error: 'Falta sesion.' });
};
crearUsuariosSegurosRoutes({ supabase: db, requireUser: requireUserSimulado });

test('la ruta V2 no requiere montar ni iniciar servidor', () => {
  assert.equal(rutas['GET /perfil/:userId'].length, 3);
  assert.equal(rutas['POST /push-token'].length, 2);
});

test('perfil de otro usuario: 403 y ninguna lectura', async () => {
  db.consultas.length = 0;
  const res = await ejecutar(rutas['GET /perfil/:userId'], {
    headers: { authorization: 'Bearer usuario-a' }, params: { userId: 'usuario-b' }
  });
  assert.equal(res.code, 403);
  assert.equal(db.consultas.length, 0);
});

test('perfil sin sesion: 401 y ninguna lectura', async () => {
  db.consultas.length = 0;
  const res = await ejecutar(rutas['GET /perfil/:userId'], {
    headers: {}, params: { userId: 'usuario-a' }
  });
  assert.equal(res.code, 401);
  assert.equal(db.consultas.length, 0);
});

test('perfil propio: solo columnas expresamente permitidas', async () => {
  db.consultas.length = 0;
  const res = await ejecutar(rutas['GET /perfil/:userId'], {
    headers: { authorization: 'Bearer usuario-a' }, params: { userId: 'usuario-a' }
  });
  assert.equal(res.code, 200);
  const select = db.consultas.find(c => c[0] === 'select')[1];
  assert.ok(!select.includes('strava_token'));
  assert.ok(!select.includes('push_token'));
  assert.ok(!select.includes('*'));
  assert.deepEqual(db.consultas.find(c => c[0] === 'eq'), ['eq', 'id', 'usuario-a']);
});

test('token push: siempre usa id autenticado y no id del body', async () => {
  db.consultas.length = 0;
  const res = await ejecutar(rutas['POST /push-token'], {
    headers: { authorization: 'Bearer usuario-a' },
    body: { user_id: 'usuario-b', push_token: 'ExpoPushToken[abc123]' }
  });
  assert.equal(res.code, 200);
  assert.deepEqual(db.consultas.find(c => c[0] === 'eq'), ['eq', 'id', 'usuario-a']);
});

test('token push sin sesion: denegado sin escrituras', async () => {
  db.consultas.length = 0;
  const res = await ejecutar(rutas['POST /push-token'], {
    headers: {}, body: { push_token: 'ExpoPushToken[abc123]' }
  });
  assert.equal(res.code, 401);
  assert.equal(db.consultas.length, 0);
});
