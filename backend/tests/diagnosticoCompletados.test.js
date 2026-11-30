const test = require('node:test');
const assert = require('node:assert/strict');
const { clasificarDesafio, generarDiagnostico } = require('../lib/diagnosticoCompletados');
const fs = require('node:fs');
const path = require('node:path');
const base = (overrides = {}) => ({
  status: 'active', objetivo_km: 68, km_completed_actual: 40,
  km_progreso_sombra: 40, pausas: { pausado_ahora: false },
  user_challenge_id: 'uc1', user_id: 'u1', challenge_id: 'c1', ...overrides,
});
test('meta calculada en activo se identifica sin completar ni enviar efectos', () => {
  assert.equal(clasificarDesafio(base({ km_completed_actual: 60, km_progreso_sombra: 68 })).tipo, 'meta_calculada_activo');
});
test('meta calculada en pausa requiere revisión, no se ignora', () => {
  assert.equal(clasificarDesafio(base({ km_progreso_sombra: 68, pausas: { pausado_ahora: true } })).tipo, 'meta_calculada_pausado');
});
test('valor guardado sobre la meta no autoriza completar si cálculo válido es menor', () => {
  assert.equal(clasificarDesafio(base({ km_completed_actual: 70, km_progreso_sombra: 55 })).tipo, 'meta_guardada_no_validada');
});
test('diferencias de progreso y terminales se clasifican correctamente', () => {
  assert.equal(clasificarDesafio(base({ km_progreso_sombra: 38 })).tipo, 'diferencia_progreso');
  assert.equal(clasificarDesafio(base({ status: 'shipped', km_completed_actual: 70 })), null);
  assert.equal(clasificarDesafio(base({ objetivo_km: null })), null);
  assert.equal(clasificarDesafio(base()), null);
});
test('resumen no trata desafíos cercanos a meta como finalizados', () => {
  const r = generarDiagnostico([base(), base({ km_completed_actual: 67.9, km_progreso_sombra: 67.9 }), base({ km_progreso_sombra: 68 })]);
  assert.equal(r.resumen.revisados, 3);
  assert.equal(r.resumen.meta_calculada, 1);
  assert.equal(r.resumen.sospechosos, 1);
});
test('endpoint administrativo exige dry_run=1 y requireAdmin', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../routes/reconciliarProgresoAdmin.js'), 'utf8');
  assert.match(src, /router\.get\('\/'\s*,\s*requireAdmin/);
  assert.match(src, /req\.query\.dry_run !== '1'/);
  assert.doesNotMatch(src, /\.update\(|\.insert\(|\.delete\(|\.rpc\(/);
});
