'use strict';
// Prueba HTTP del circuito real de rutas V2 con Supabase y usuarios ficticios.
// Cero servicios externos, cero credenciales, cero impacto sobre compras reales.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const express = require('express');
const { pausarDesafio } = require('../lib/pausarDesafio');

const ID_A = '11111111-1111-4111-8111-111111111111';
const ID_B = '22222222-2222-4222-8222-222222222222';
const CH = '33333333-3333-4333-8333-333333333333';
const source = fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8');

function bloque(inicio, fin) {
  const a = source.indexOf(inicio), b = source.indexOf(fin, a);
  assert.ok(a >= 0 && b > a, 'Contrato fuente de ruta: ' + inicio);
  return source.slice(a, b);
}

function crearBaseFake() {
  const desafios = [];
  const actividades = [];
  const operaciones = [];
  function from(table) {
    const q = { table, filtros: [], accion: 'select', payload: null, cols: '*' };
    const api = {
      select(cols) { q.cols = cols || '*'; return api; },
      eq(col, val) { q.filtros.push([col, val]); return api; },
      in(col, vals) { q.filtros.push([col, vals]); return api; },
      not() { return api; },
      gte() { return api; },
      order() { return api; },
      limit() { return api; },
      insert(obj) { q.accion = 'insert'; q.payload = obj; return api; },
      update(obj) { q.accion = 'update'; q.payload = obj; return api; },
      async single() { const r = await ejecutar(); return { ...r, data: Array.isArray(r.data) ? r.data[0] || null : r.data }; },
      async maybeSingle() { const r = await ejecutar(); return { ...r, data: Array.isArray(r.data) ? r.data[0] || null : r.data }; },
      then(resolve, reject) { return ejecutar().then(resolve, reject); },
    };
    let ejecutado = null;
    function ejecutar() {
      if (ejecutado) return ejecutado;
      ejecutado = Promise.resolve().then(() => {
        const array = table === 'user_challenges' ? desafios : table === 'activities' ? actividades : null;
        if (!array) throw new Error('Tabla inesperada: '+table);
        const matches = row => q.filtros.every(([col, val]) =>
          Array.isArray(val) ? val.includes(row[col]) : row[col] === val);
        const encontrados = array.filter(matches);
        if (q.accion === 'insert') {
          const nuevo = { id: 'id-' + (array.length + 1), ...q.payload };
          if (table === 'user_challenges') Object.assign(nuevo, {
            pausado: false, pausado_at: null, periodos_pausados: [],
            challenges: { title: 'Ficticio', total_distance_km: 100 },
          });
          array.push(nuevo);
          operaciones.push({ table, action: 'insert', id: nuevo.user_id });
          return { data: nuevo, error: null };
        }
        if (q.accion === 'update') {
          for (const row of encontrados) Object.assign(row, q.payload);
          operaciones.push({ table, action: 'update', ids: encontrados.map(r => r.user_id) });
          return { data: encontrados.map(r => ({ id: r.id })), error: null };
        }
        return { data: encontrados.map(r => ({ ...r })), error: null, count: encontrados.length };
      });
      return ejecutado;
    }
    return api;
  }
  return { db: { from }, desafios, actividades, operaciones };
}

const requireUser = (req, res, next) => {
  const token = req.headers.authorization;
  if (token === 'Bearer usuario-a') { req.userId = ID_A; return next(); }
  if (token === 'Bearer usuario-b') { req.userId = ID_B; return next(); }
  return res.status(401).json({ error: 'Sesion requerida' });
};

async function iniciar() {
  const state = crearBaseFake();
  const app = express();
  app.use(express.json());
  const { VERSIONES, versionDesdePedido } = require('../lib/versionDesafio');
  const ctx = {
    app, supabase: state.db, requireUser, VERSIONES, versionDesdePedido,
    writerMotorActivo: () => false,
    actividadManualMotorActiva: () => false,
    efectosMotorActivos: () => false,
    pausarDesafio,
    recalcularKmUsuario: async userId => {
      for (const uc of state.desafios.filter(d => d.user_id === userId && !d.pausado)) {
        uc.km_completed = state.actividades.filter(a => a.user_id === userId)
          .reduce((sum, a) => sum + Number(a.distance_km || 0), 0);
      }
    },
    recalcularKmConPausas: async () => {},
    verificarYEnviarNotificacionRacha: async () => {},
    enviarNotificacionProgreso: async () => {},
    distanciaDeLaVersion: () => 100,
    logMotor: () => {},
    console,
    Date,
  };
  for (const [ini, fin] of [
    ["const inscribirChallengeHandler = ", "const perfilConEstadisticasHandler = "],
    ["const registrarManualHandler = ", "const getUsersByIds = "],
    ["const pausarChallengeHandler = ", "// Función auxiliar: recalcular km ignorando períodos pausados"],
  ]) vm.runInNewContext(bloque(ini, fin), ctx, { timeout: 1000 });

  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  async function pedir(url, token, body) {
    const r = await fetch('http://127.0.0.1:' + server.address().port + url, {
      method: 'POST',
      headers: {
        ...(token ? { authorization: 'Bearer ' + token } : {}),
        'content-type': 'application/json',
      },
      body: JSON.stringify(body || {}),
    });
    return { status: r.status, body: await r.json() };
  }
  return { ...state, pedir, baseUrl: 'http://127.0.0.1:' + server.address().port, cerrar: () => new Promise(resolve => server.close(resolve)) };
}

test('Circuito V2: alta ficticia, actividad 5 km, pausa, reanudación y bloqueo ajeno', async () => {
  const h = await iniciar();
  try {
    const ajeno = { user_id: ID_B, challenge_id: CH, version: 'estandar' };
    const sinToken = await h.pedir('/v2/challenges/inscribir', null, ajeno);
    assert.equal(sinToken.status, 401);
    assert.equal(h.desafios.length, 0);

    const inscripcion = await h.pedir('/v2/challenges/inscribir', 'usuario-a', ajeno);
    assert.equal(inscripcion.status, 200);
    assert.equal(h.desafios.length, 1);
    assert.equal(h.desafios[0].user_id, ID_A, 'JWT prevalece sobre user_id ajeno');
    assert.equal(h.desafios[0].status, 'pending', 'no concede desafío pagado');
    h.desafios[0].status = 'active'; // Simula confirmación externa, SIN tocar Shopify.

    const manual = await h.pedir('/v2/actividades/manual', 'usuario-a', {
      user_id: ID_B, challenge_id: CH, sport_type: 'run', distance_km: 5,
    });
    assert.equal(manual.status, 200, JSON.stringify(manual.body));
    assert.equal(h.actividades.length, 1);
    assert.equal(h.actividades[0].user_id, ID_A);
    assert.equal(h.desafios[0].km_completed, 5);

    const pausaAjena = await h.pedir('/v2/challenges/pausar', 'usuario-b', {
      user_id: ID_A, challenge_id: CH,
    });
    assert.equal(pausaAjena.status, 404);
    assert.equal(h.desafios[0].pausado, false);

    const pausa = await h.pedir('/v2/challenges/pausar', 'usuario-a', {
      user_id: ID_B, challenge_id: CH,
    });
    assert.equal(pausa.status, 200, JSON.stringify(pausa.body));
    assert.equal(h.desafios[0].pausado, true);
    assert.equal(h.desafios[0].km_completed, 5);

    const reanudar = await h.pedir('/v2/challenges/reanudar', 'usuario-a', {
      user_id: ID_B, challenge_id: CH,
    });
    assert.equal(reanudar.status, 200, JSON.stringify(reanudar.body));
    assert.equal(h.desafios[0].pausado, false);
    assert.equal(h.desafios[0].km_completed, 5);
    assert.equal(h.operaciones.some(x => x.ids?.includes(ID_B) || x.id === ID_B), false);
  } finally {
    await h.cerrar();
  }
});

test('Contrato cruzado: helper de UX real conversa por HTTP con rutas V2 del backend', {
  skip: !process.env.KORVA_MOBILE_ACTIONS_HELPER,
}, async () => {
  const { enviarAccionDesafio } = require(require('node:path').resolve(process.env.KORVA_MOBILE_ACTIONS_HELPER));
  const h = await iniciar();
  const supabase = { auth: { getSession: async () => ({
    data: { session: { user: { id: ID_A }, access_token: 'usuario-a' } },
  }) } };
  const enviar = async (accion, payload) => {
    const r = await enviarAccionDesafio({
      supabase, backendUrl: h.baseUrl, userId: ID_A, accion,
      payload, usarRutasSeguras: true,
    });
    return { status: r.status, body: await r.json() };
  };
  try {
    const inscribir = await enviar('inscribir', {
      challenge_id: CH, version: 'estandar', user_id: ID_B,
    });
    assert.equal(inscribir.status, 200, JSON.stringify(inscribir.body));
    assert.equal(h.desafios.length, 1);
    assert.equal(h.desafios[0].status, 'pending');
    assert.equal(h.desafios[0].user_id, ID_A);
    h.desafios[0].status = 'active'; // pago simulado exclusivamente en memoria

    const km = await enviar('manual', {
      challenge_id: CH, distance_km: 5, sport_type: 'run', user_id: ID_B,
    });
    assert.equal(km.status, 200, JSON.stringify(km.body));
    assert.equal(h.actividades.length, 1);
    assert.equal(h.actividades[0].user_id, ID_A);
    assert.equal(h.desafios[0].km_completed, 5);

    const pause = await enviar('pausar', { challenge_id: CH, user_id: ID_B });
    assert.equal(pause.status, 200, JSON.stringify(pause.body));
    assert.equal(h.desafios[0].pausado, true);
    const resume = await enviar('reanudar', { challenge_id: CH, user_id: ID_B });
    assert.equal(resume.status, 200, JSON.stringify(resume.body));
    assert.equal(h.desafios[0].pausado, false);
    assert.equal(h.desafios[0].km_completed, 5);

    const attempts = h.operaciones.filter(x => x.id === ID_B || x.ids?.includes(ID_B));
    assert.equal(attempts.length, 0);
    const sesionAjena = await assert.rejects(
      enviarAccionDesafio({
        supabase, backendUrl: h.baseUrl, userId: ID_B, accion: 'manual',
        payload: { challenge_id: CH, distance_km: 20 }, usarRutasSeguras: true,
      }),
      /SESSION_REQUIRED_OR_MISMATCH/,
    );
    assert.equal(h.actividades.length, 1, 'sin escritura ajena tras rechazo');
  } finally {
    await h.cerrar();
  }
});
