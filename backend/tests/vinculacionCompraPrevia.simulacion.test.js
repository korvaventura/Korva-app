'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { simularVinculacion } = require('./helpers/simularVinculacionCompra');

const OLD = 'comprador-shopify-1', NEW = 'auth-usuario-2', C = 'fin-del-mundo';
const auth = { id: NEW, email: 'corredor@ejemplo.com', email_confirmed_at: '2026-12-02T12:00:00Z' };
function escenario() {
  return {
    users: [
      { id: OLD, email: 'corredor@ejemplo.com', name: 'Comprador Shopify' },
      { id: NEW, email: 'corredor@ejemplo.com', name: 'Corredor Auth' },
    ],
    user_challenges: [
      { id: 'uc1', user_id: OLD, challenge_id: C, status: 'active', km_completed: 48.5, km_base: 10, group_id: null },
    ],
    activities: [
      { id: 'a1', user_id: OLD, distance_km: 15.5, external_id: 'strava-123' },
      { id: 'a2', user_id: OLD, distance_km: 23, external_id: 'gps-234' },
    ],
    invitations: [],
  };
}
function ejecutar(estado, overrides = {}) {
  return simularVinculacion({ estado, authUser: auth, cuentaDestinoId: NEW, compradorId: OLD, ...overrides });
}
test('compra previa + registro con email verificado: vincula el desafio preservando km y actividades', () => {
  const inicial = escenario(), copia = structuredClone(inicial);
  const r = ejecutar(inicial);
  assert.equal(r.motivo, 'VINCULACION_SIMULADA');
  assert.equal(r.vinculado, true);
  assert.equal(r.estado.user_challenges[0].user_id, NEW);
  assert.equal(r.estado.user_challenges[0].km_completed, 48.5);
  assert.equal(r.estado.user_challenges[0].km_base, 10);
  assert.deepEqual(r.estado.activities.map(a => a.user_id), [NEW, NEW]);
  assert.deepEqual(r.estado.activities.map(a => a.external_id), ['strava-123', 'gps-234']);
  assert.deepEqual(inicial, copia, 'no debe modificar los datos originales');
});
test('registro pendiente de verificar: no transfiere compras, progreso ni actividades', () => {
  const inicial = escenario();
  const r = ejecutar(inicial, { authUser: { ...auth, email_confirmed_at: null } });
  assert.equal(r.motivo, 'CORREO_NO_VERIFICADO');
  assert.equal(r.vinculado, false);
  assert.deepEqual(r.estado, inicial);
});
test('intento de suplantacion por correo distinto: rechazado sin mutaciones', () => {
  const inicial = escenario();
  const r = ejecutar(inicial, { authUser: { ...auth, email: 'intruso@ejemplo.com' } });
  assert.equal(r.motivo, 'CORREO_NO_COINCIDE');
  assert.deepEqual(r.estado, inicial);
});
test('un user_id declarado de otra cuenta no autoriza transferencia', () => {
  const inicial = escenario();
  const r = ejecutar(inicial, { cuentaDestinoId: 'tercero' });
  assert.equal(r.motivo, 'PERFIL_INEXISTENTE');
  assert.deepEqual(r.estado, inicial);
});
test('un usuario Auth no puede transferir a otra cuenta existente', () => {
  const inicial = escenario();
  inicial.users.push({ id: 'tercero', email: auth.email });
  const r = ejecutar(inicial, { cuentaDestinoId: 'tercero' });
  assert.equal(r.motivo, 'IDENTIDAD_NO_COINCIDE');
  assert.deepEqual(r.estado, inicial);
});
test('la cuenta destino no puede declarar un correo distinto del confirmado', () => {
  const inicial = escenario();
  inicial.users[1].email = 'otro@ejemplo.com';
  const r = ejecutar(inicial);
  assert.equal(r.motivo, 'DESTINO_EMAIL_NO_COINCIDE');
  assert.deepEqual(r.estado, inicial);
});
test('compras duplicadas en destino se bloquean para revision sin perder progreso', () => {
  const inicial = escenario();
  inicial.user_challenges.push({ id: 'uc2', user_id: NEW, challenge_id: C, km_completed: 30 });
  const r = ejecutar(inicial);
  assert.equal(r.motivo, 'DESAFIO_DUPLICADO_REQUIERE_REVISION');
  assert.deepEqual(r.estado, inicial);
});
test('compras diferentes se preservan como desafios independientes', () => {
  const inicial = escenario();
  inicial.user_challenges.push({ id: 'uc2', user_id: NEW, challenge_id: 'monte-fuji', km_completed: 3 });
  const r = ejecutar(inicial);
  assert.equal(r.vinculado, true);
  assert.equal(r.estado.user_challenges.length, 2);
  assert.deepEqual(r.estado.user_challenges.map(u => [u.challenge_id, u.km_completed]), [
    [C, 48.5], ['monte-fuji', 3]
  ]);
});
test('grupos vinculados a comprador previo se reservan para revision', () => {
  const inicial = escenario();
  inicial.user_challenges[0].group_id = OLD;
  const r = ejecutar(inicial);
  assert.equal(r.motivo, 'GRUPO_O_INVITACION_REQUIERE_REVISION');
  assert.deepEqual(r.estado, inicial);
});
test('invitaciones con comprador previo no pierden referencias', () => {
  const inicial = escenario();
  inicial.invitations.push({ id: 'i1', created_by: OLD });
  const r = ejecutar(inicial);
  assert.equal(r.motivo, 'GRUPO_O_INVITACION_REQUIERE_REVISION');
  assert.deepEqual(r.estado, inicial);
});
test('repetir vinculacion ya completada no vuelve a transferir ni duplicar', () => {
  const primera = ejecutar(escenario());
  assert.equal(primera.vinculado, true);
  const segunda = simularVinculacion({
    estado: primera.estado, authUser: auth, compradorId: NEW, cuentaDestinoId: NEW
  });
  assert.equal(segunda.motivo, 'YA_VINCULADO');
  assert.deepEqual(segunda.estado, primera.estado);
});
test('no se permite fusionar perfiles inexistentes', () => {
  const inicial = escenario();
  const r = ejecutar(inicial, { compradorId: 'id-inexistente' });
  assert.equal(r.motivo, 'PERFIL_INEXISTENTE');
  assert.deepEqual(r.estado, inicial);
});
