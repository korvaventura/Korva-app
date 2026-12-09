'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { crearUsuariosSegurosRoutes } = require('../routes/usuariosSeguros');

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

async function servidor(fixture = {}) {
  const cambios = [], consultas = [];
  const db = { from(tabla) {
    assert.equal(tabla, 'users');
    return {
      select(campos) {
        const query = { filtros: [], select: campos };
        const api = {
          eq(k, v) { query.filtros.push([k, v]); return api; },
          neq(k, v) { query.filtros.push(['neq:'+k, v]); return api; },
          async maybeSingle() {
            consultas.push(query);
            return { data: fixture.existe ? { id: B } : null, error: null };
          },
        };
        return api;
      },
      upsert(data) {
        cambios.push(data);
        return {
          select() { return {
            async single() { return { data: { id: data.id, email: data.email, name: data.name }, error: null }; },
          }; },
        };
      },
    };
  } };
  const auth = (req, res, next) => {
    if (req.headers.authorization !== 'Bearer correcto') return res.status(401).json({ error: 'sin sesion' });
    req.userId = A;
    req.authUser = fixture.sinConfirmar
      ? { id: A, email: 'verificado@example.invalid', email_confirmed_at: null }
      : { id: A, email: 'verificado@example.invalid', email_confirmed_at: '2026-12-01T00:00:00Z' };
    next();
  };
  const app = express();
  app.use(express.json());
  app.use('/v2/usuarios', crearUsuariosSegurosRoutes({ supabase: db, requireUser: auth }));
  const server = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  async function request(body, token = 'correcto') {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/v2/usuarios/crear-perfil', {
      method: 'POST', headers: { 'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  }
  return { cambios, consultas, request, close: () => new Promise(resolve => server.close(resolve)) };
}

test('registro V2 sin token no consulta ni escribe en Supabase', async () => {
  const t = await servidor();
  try {
    const r = await t.request({ user_id: B, email: 'otro@example.invalid', name: 'Persona' }, null);
    assert.equal(r.status, 401);
    assert.equal(t.consultas.length, 0);
    assert.equal(t.cambios.length, 0);
  } finally { await t.close(); }
});
test('registro V2 usa identidad y email del JWT, nunca campos falsificados', async () => {
  const t = await servidor();
  try {
    const r = await t.request({ user_id: B, email: 'victima@example.invalid', name: 'Persona Segura' });
    assert.equal(r.status, 200);
    assert.equal(t.cambios.length, 1);
    assert.deepEqual(t.cambios[0], { id: A, email: 'verificado@example.invalid', name: 'Persona Segura' });
    assert.equal(r.data.usuario.email, 'verificado@example.invalid');
  } finally { await t.close(); }
});
test('registro V2 no acepta email sin confirmar', async () => {
  const t = await servidor({ sinConfirmar: true });
  try {
    const r = await t.request({ name: 'Persona' });
    assert.equal(r.status, 403);
    assert.equal(t.cambios.length, 0);
  } finally { await t.close(); }
});
test('registro V2 no fusiona compras o actividades de otro usuario por email', async () => {
  const t = await servidor({ existe: true });
  try {
    const r = await t.request({ name: 'Persona' });
    assert.equal(r.status, 409);
    assert.equal(t.cambios.length, 0);
  } finally { await t.close(); }
});
