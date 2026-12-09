'use strict';

// Pruebas HTTP reales de Express + router V2 con DB/Auth completamente ficticias.
// No se levanta index.js ni se conecta a Supabase/Railway. El router no consulta datos reales en esta prueba.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { crearUsuariosSegurosRoutes } = require('../routes/usuariosSeguros');

const ID_A = '11111111-1111-4111-8111-111111111111';
const ID_B = '22222222-2222-4222-8222-222222222222';

function baseFicticia() {
  const cuentas = new Map([
    [ID_A, { id: ID_A, email: 'a@example.invalid', name: 'A', avatar_url: null,
      shipping_address: { ciudad: 'Ciudad ficticia' }, pais: 'AR',
      strava_token: 'secreto-no-debe-salir', push_token: 'ExpoPushToken[anterior]' }],
    [ID_B, { id: ID_B, email: 'b@example.invalid', name: 'B',
      strava_token: 'secreto-b', push_token: null }],
  ]);
  const escrituras = [];
  const consultas = [];
  const db = {
    from(tabla) {
      assert.equal(tabla, 'users');
      return {
        select(columnas) {
          consultas.push({ tipo: 'select', columnas });
          return {
            eq(columna, id) {
              assert.equal(columna, 'id');
              return {
                async maybeSingle() {
                  const fila = cuentas.get(id);
                  if (!fila) return { data: null, error: null };
                  const campos = columnas.split(',').map(x => x.trim());
                  return { data: Object.fromEntries(campos.map(k => [k, fila[k] ?? null])), error: null };
                }
              };
            }
          };
        },
        update(cambios) {
          return {
            eq(columna, id) {
              assert.equal(columna, 'id');
              return {
                select() {
                  return {
                    async maybeSingle() {
                      const fila = cuentas.get(id);
                      if (!fila) return { data: null, error: null };
                      Object.assign(fila, cambios);
                      escrituras.push({ id, cambios });
                      return { data: { id }, error: null };
                    }
                  };
                }
              };
            }
          };
        }
      };
    }
  };
  return { db, cuentas, escrituras, consultas };
}
const requerirSesionFicticia = (req, res, next) => {
  const token = req.headers.authorization;
  if (token === 'Bearer token-a') { req.userId = ID_A; return next(); }
  if (token === 'Bearer token-b') { req.userId = ID_B; return next(); }
  return res.status(401).json({ error: 'Sesion ausente o no valida' });
};

async function conServidor(prueba) {
  const estado = baseFicticia();
  const app = express();
  app.use(express.json());
  app.use('/v2/usuarios', crearUsuariosSegurosRoutes({
    supabase: estado.db, requireUser: requerirSesionFicticia
  }));
  const servidor = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    const url = 'http://127.0.0.1:' + servidor.address().port;
    const pedir = async (ruta, { metodo = 'GET', token, body } = {}) => {
      const respuesta = await fetch(url + ruta, {
        method: metodo,
        headers: {
          ...(token ? { authorization: 'Bearer ' + token } : {}),
          ...(body !== undefined ? { 'content-type': 'application/json' } : {})
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      return { status: respuesta.status, body: await respuesta.json() };
    };
    await prueba({ ...estado, pedir });
  } finally {
    await new Promise((resolve, reject) => servidor.close(err => err ? reject(err) : resolve()));
  }
}

test('HTTP: sin token, perfil propio da 401 sin leer datos', async () => {
  await conServidor(async ({ pedir, consultas }) => {
    const r = await pedir('/v2/usuarios/perfil/' + ID_A);
    assert.equal(r.status, 401);
    assert.equal(consultas.length, 0);
  });
});
test('HTTP: token valido A no puede consultar perfil B', async () => {
  await conServidor(async ({ pedir, consultas }) => {
    const r = await pedir('/v2/usuarios/perfil/' + ID_B, { token: 'token-a' });
    assert.equal(r.status, 403);
    assert.equal(consultas.length, 0);
  });
});
test('HTTP: perfil A no devuelve Strava ni token push', async () => {
  await conServidor(async ({ pedir }) => {
    const r = await pedir('/v2/usuarios/perfil/' + ID_A, { token: 'token-a' });
    assert.equal(r.status, 200);
    assert.equal(r.body.usuario.id, ID_A);
    assert.equal(r.body.usuario.email, 'a@example.invalid');
    assert.equal('strava_token' in r.body.usuario, false);
    assert.equal('push_token' in r.body.usuario, false);
  });
});
test('HTTP: envio de token push sin autenticacion no escribe', async () => {
  await conServidor(async ({ pedir, escrituras }) => {
    const r = await pedir('/v2/usuarios/push-token', {
      metodo: 'POST', body: { user_id: ID_A, push_token: 'ExpoPushToken[nuevo123]' }
    });
    assert.equal(r.status, 401);
    assert.equal(escrituras.length, 0);
  });
});
test('HTTP: usuario A no puede usar user_id del body para escribir sobre B', async () => {
  await conServidor(async ({ pedir, escrituras, cuentas }) => {
    const anteriorB = structuredClone(cuentas.get(ID_B));
    const r = await pedir('/v2/usuarios/push-token', {
      metodo: 'POST', token: 'token-a', body: {
        user_id: ID_B, push_token: 'ExpoPushToken[abc123]'
      }
    });
    assert.equal(r.status, 200);
    assert.deepEqual(escrituras.map(x => x.id), [ID_A]);
    assert.equal(cuentas.get(ID_A).push_token, 'ExpoPushToken[abc123]');
    assert.deepEqual(cuentas.get(ID_B), anteriorB);
  });
});
test('HTTP: token invalido no permite leer otro perfil', async () => {
  await conServidor(async ({ pedir, consultas }) => {
    const r = await pedir('/v2/usuarios/perfil/' + ID_A, { token: 'invalido' });
    assert.equal(r.status, 401);
    assert.equal(consultas.length, 0);
  });
});

test('HTTP: dirección V2 exige sesión y no escribe nada sin token', async () => {
  await conServidor(async ({ pedir, escrituras }) => {
    const r = await pedir('/v2/usuarios/direccion', {
      metodo: 'POST', body: { user_id: ID_B, shipping_address: { pais: 'AR' } }
    });
    assert.equal(r.status, 401);
    assert.equal(escrituras.length, 0);
  });
});
test('HTTP: dirección V2 ignora user_id ajeno y modifica solo al autenticado', async () => {
  await conServidor(async ({ pedir, escrituras, cuentas }) => {
    const antes = structuredClone(cuentas.get(ID_B));
    const r = await pedir('/v2/usuarios/direccion', {
      metodo: 'POST', token: 'token-a', body: {
        user_id: ID_B, nombre_completo: 'Persona Prueba',
        shipping_address: { pais: 'AR', ciudad: 'Ciudad Prueba' }
      }
    });
    assert.equal(r.status, 200);
    assert.deepEqual(escrituras.map(x => x.id), [ID_A]);
    assert.equal(cuentas.get(ID_A).name, 'Persona Prueba');
    assert.deepEqual(cuentas.get(ID_B), antes);
    assert.equal('strava_token' in r.body.usuario, false);
    assert.equal('push_token' in r.body.usuario, false);
  });
});
test('HTTP: dirección V2 rechaza cuerpo inválido sin cambiar datos', async () => {
  await conServidor(async ({ pedir, escrituras }) => {
    const r = await pedir('/v2/usuarios/direccion', {
      metodo: 'POST', token: 'token-a', body: { shipping_address: 'no es objeto' }
    });
    assert.equal(r.status, 400);
    assert.equal(escrituras.length, 0);
  });
});
