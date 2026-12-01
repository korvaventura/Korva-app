'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { guardarPushTokenAutenticado } = require('../lib/guardarPushTokenAutenticado');

function simularSupabase() {
  const llamadas = [];
  return {
    llamadas,
    from(tabla) {
      llamadas.push({ accion: 'tabla', valor: tabla });
      return {
        update(cambios) {
          llamadas.push({ accion: 'update', valor: cambios });
          return {
            eq(columna, valor) {
              llamadas.push({ accion: 'eq', columna, valor });
              return {
                select(columnas) {
                  llamadas.push({ accion: 'select', valor: columnas });
                  return {
                    async maybeSingle() { return { data: { id: valor }, error: null }; }
                  };
                }
              };
            }
          };
        }
      };
    }
  };
}

test('guarda solo token push del usuario autenticado', async () => {
  const db = simularSupabase();
  const respuesta = await guardarPushTokenAutenticado({
    supabase: db,
    userId: 'usuario-autenticado',
    pushToken: 'ExponentPushToken[abc123_XY]',
  });
  assert.equal(respuesta.status, 200);
  assert.deepEqual(db.llamadas, [
    { accion: 'tabla', valor: 'users' },
    { accion: 'update', valor: { push_token: 'ExponentPushToken[abc123_XY]' } },
    { accion: 'eq', columna: 'id', valor: 'usuario-autenticado' },
    { accion: 'select', valor: 'id' },
  ]);
});

test('sin sesion no toca la base de datos', async () => {
  const db = simularSupabase();
  const respuesta = await guardarPushTokenAutenticado({ supabase: db, userId: '', pushToken: 'ExpoPushToken[abc]' });
  assert.equal(respuesta.status, 401);
  assert.equal(db.llamadas.length, 0);
});

test('token push invalido no toca la base de datos', async () => {
  const db = simularSupabase();
  const respuesta = await guardarPushTokenAutenticado({ supabase: db, userId: 'u1', pushToken: 'basura' });
  assert.equal(respuesta.status, 400);
  assert.equal(db.llamadas.length, 0);
});

test('devuelve 404 cuando no existe usuario', async () => {
  const db = {
    from() {
      return { update() {
        return { eq() {
          return { select() {
            return { maybeSingle: async () => ({ data: null, error: null }) };
          } };
        } };
      } };
    }
  };
  const respuesta = await guardarPushTokenAutenticado({
    supabase: db, userId: 'u1', pushToken: 'ExpoPushToken[abc]'
  });
  assert.equal(respuesta.status, 404);
});
