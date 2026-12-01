'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { coincideUsuarioAutenticado, requireSameUser } = require('../middleware/requireSameUser');

function ejecutar(req) {
  const resultado = { codigo: null, respuesta: null, next: 0 };
  const res = {
    status(codigo) { resultado.codigo = codigo; return this; },
    json(datos) { resultado.respuesta = datos; return this; },
  };
  const middleware = requireSameUser(solicitud => solicitud.params.userId);
  middleware(req, res, () => { resultado.next += 1; });
  return resultado;
}

test('solamente permite el mismo ID autenticado', () => {
  assert.equal(coincideUsuarioAutenticado('u1', 'u1'), true);
  assert.equal(coincideUsuarioAutenticado('u1', 'u2'), false);
  assert.equal(coincideUsuarioAutenticado('', 'u1'), false);
  assert.equal(coincideUsuarioAutenticado('u1', null), false);
});
test('sin sesion devuelve 401 y no llama al handler', () => {
  const resultado = ejecutar({ params: { userId: 'u1' } });
  assert.equal(resultado.codigo, 401);
  assert.equal(resultado.next, 0);
});
test('usuario ajeno devuelve 403', () => {
  const resultado = ejecutar({ userId: 'u1', params: { userId: 'u2' } });
  assert.equal(resultado.codigo, 403);
  assert.equal(resultado.next, 0);
});
test('usuario propio continua', () => {
  const resultado = ejecutar({ userId: 'u1', params: { userId: 'u1' } });
  assert.equal(resultado.codigo, null);
  assert.equal(resultado.next, 1);
});
test('una ruta mal configurada falla de forma segura', () => {
  assert.throws(() => requireSameUser(null), TypeError);
});
