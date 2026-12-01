'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluarReclamoCompra } = require('../lib/evaluarReclamoCompra');

const usuario = { id: 'usuario-registrado', email: 'Corredor@Ejemplo.com', email_confirmed_at: '2026-12-01T10:00:00Z' };
const evaluar = cambios => evaluarReclamoCompra({
  authUser: usuario, compradorEmail: 'corredor@ejemplo.com',
  cuentaDestinoId: 'usuario-registrado', ...cambios
});

test('comprador verificado puede reclamar compra del mismo correo', () => {
  assert.deepEqual(evaluar(), { permitido: true, motivo: 'IDENTIDAD_VERIFICADA' });
});
test('correo no confirmado no puede reclamar desafio existente', () => {
  assert.deepEqual(evaluar({ authUser: { ...usuario, email_confirmed_at: null } }),
    { permitido: false, motivo: 'CORREO_NO_VERIFICADO' });
});
test('correo de otro comprador no permite fusion', () => {
  assert.deepEqual(evaluar({ compradorEmail: 'otra-persona@ejemplo.com' }),
    { permitido: false, motivo: 'CORREO_NO_COINCIDE' });
});
test('otro user id no permite trasladar inscripcion', () => {
  assert.deepEqual(evaluar({ cuentaDestinoId: 'cuenta-ajena' }),
    { permitido: false, motivo: 'IDENTIDAD_NO_COINCIDE' });
});
test('faltan datos del usuario autenticado: se rechaza', () => {
  assert.deepEqual(evaluar({ authUser: null }),
    { permitido: false, motivo: 'IDENTIDAD_NO_COINCIDE' });
});
test('normaliza diferencias de mayusculas y espacios en el correo', () => {
  assert.equal(evaluar({ compradorEmail: ' CORREDOR@EJEMPLO.COM ' }).permitido, true);
});
test('correo vacio no habilita vinculacion', () => {
  assert.equal(evaluar({ compradorEmail: '  ' }).permitido, false);
});
