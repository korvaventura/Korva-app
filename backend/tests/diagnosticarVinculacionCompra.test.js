'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { TABLAS_REFERENTES, diagnosticarVinculacionCompra } = require('../lib/diagnosticarVinculacionCompra');
const oldId = 'shopify-id', newId = 'auth-id';
const authUser = { id: newId, email: 'corredor@example.invalid', email_confirmed_at: '2026-12-02T12:00:00Z' };
const comprador = { id: oldId, email: 'corredor@example.invalid' };
const destino = { id: newId, email: 'corredor@example.invalid' };
function datos() {
  return Object.fromEntries(TABLAS_REFERENTES.map(t => [t, []]));
}
function evaluar(override = {}) {
  return diagnosticarVinculacionCompra({authUser, comprador, destino, relacionados: datos(), ...override});
}
test('cuenta verificada sin dependencias pendientes: solo prevalidacion, nunca escritura', () => {
  assert.deepEqual(evaluar(), { permitido: true, bloqueos: [], estado: 'PREVALIDACION_SOLAMENTE' });
});
test('correo sin verificar bloquea la fusion', () => {
  const r = evaluar({authUser: {...authUser, email_confirmed_at: null}});
  assert.ok(r.bloqueos.includes('CORREO_NO_VERIFICADO'));
});
test('correo ajeno bloquea aun con perfil ficticio', () => {
  const r = evaluar({authUser: {...authUser, email: 'intruso@example.invalid'}});
  assert.ok(r.bloqueos.includes('CORREO_NO_COINCIDE'));
});
test('destino con correo ajeno bloquea aunque el token sea valido', () => {
  assert.ok(evaluar({ destino: { id: newId, email: 'otro@example.invalid' } }).bloqueos.includes('EMAIL_DESTINO_DIFERENTE'));
});
test('sin mapa de relaciones, bloquea por seguridad', () => {
  assert.deepEqual(evaluar({relacionados: null}).bloqueos, ['RELACIONES_NO_VERIFICADAS']);
});
test('si falta una tabla del inventario, no puede autorizar', () => {
  const r = evaluar({relacionados: {activities: [], user_challenges: []}});
  assert.ok(r.bloqueos.includes('SIN_DATOS_DAILY_MOVEMENT'));
  assert.equal(r.permitido, false);
});
for (const tabla of [
  'invitations', 'social_groups', 'social_group_members', 'daily_movement',
  'shopify_unidades_pendientes', 'shopify_inscripcion_reservas'
]) {
  test('bloquea referencia sin migracion definida en ' + tabla, () => {
    const relaciones = datos();
    relaciones[tabla] = [{id: 'referencia-ficticia'}];
    const r = evaluar({ relacionados: relaciones });
    assert.ok(r.bloqueos.includes('REFERENCIA_PENDIENTE_' + tabla.toUpperCase()));
    assert.equal(r.permitido, false);
  });
}
test('preserva inscripciones y actividades validas sin modificarlas', () => {
  const relacionados = datos();
  relacionados.user_challenges = [{ id: 'uc1', user_id: oldId, challenge_id: 'fin-del-mundo', km_completed: 68, certificado_serial: 'FICTICIO' }];
  relacionados.activities = [{ id: 'a1', user_id: oldId, distance_km: 12 }];
  const antes = structuredClone(relacionados);
  const r = evaluar({relacionados});
  assert.equal(r.estado, 'PREVALIDACION_SOLAMENTE');
  assert.deepEqual(relacionados, antes);
});
test('inscripcion que pertenece a otro usuario hace fallar la prevalidacion', () => {
  const relacionados = datos();
  relacionados.user_challenges = [{ id: 'uc1', user_id: newId, challenge_id: 'c' }];
  assert.ok(evaluar({relacionados}).bloqueos.includes('DESAFIOS_INCONSISTENTES'));
});
test('actividad ajena en el inventario hace fallar la prevalidacion', () => {
  const relacionados = datos();
  relacionados.activities = [{ id: 'a1', user_id: 'tercero' }];
  assert.ok(evaluar({relacionados}).bloqueos.includes('ACTIVIDADES_INCONSISTENTES'));
});
test('inscripciones repetidas de origen requieren revision', () => {
  const relacionados = datos();
  relacionados.user_challenges = [
    { id: 'uc1', user_id: oldId, challenge_id: 'c' },
    { id: 'uc2', user_id: oldId, challenge_id: 'c' },
  ];
  assert.ok(evaluar({relacionados}).bloqueos.includes('DESAFIOS_REPETIDOS_ORIGEN'));
});
test('una identidad ya vinculada no necesita volver a mover datos', () => {
  const mismo = { id: newId, email: authUser.email };
  assert.equal(evaluar({ comprador: mismo }).estado, 'YA_VINCULADO');
});
test('no permite perfiles faltantes', () => {
  assert.deepEqual(evaluar({ comprador: null }), { permitido: false, bloqueos: ['PERFIL_INEXISTENTE'] });
});
