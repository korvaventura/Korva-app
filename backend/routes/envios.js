'use strict';
const express = require('express');

// Registro de paquetes despachados (tablas envios + envio_medallas, ver sql/envios_v1.sql).
// Reemplaza la hoja "Logistica Envios". requireAdmin se aplica ANTES de montar este router.
//
// El despacho de cada medalla sigue pasando por el RPC de inventario
// (inventario_registrar_grupo_logistica), igual que /admin/grupo-enviado: descuenta stock
// de forma transaccional y no permite despachar dos veces la misma inscripción.

const ESTADOS = ['pendiente', 'cargado', 'enviado_local', 'enviado_int', 'entregado', 'problema'];
const DEPOSITOS = ['china', 'argentina', 'colombia'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const texto = (v, max = 500) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const limpiarPais = p => String(p || '').replace(/\s*\([^)]*\)/g, '').trim();
const esArgentina = p => limpiarPais(p).toLowerCase() === 'argentina';
const fechaValida = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const hoyArgentina = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);

// Estado del paquete apenas sale: local solo si sale de Argentina y va a Argentina.
function estadoDespacho(deposito, pais) {
  return deposito === 'argentina' && esArgentina(pais) ? 'enviado_local' : 'enviado_int';
}

// Copia de la dirección del usuario al momento del envío (si cambia después, el envío conserva la original).
function snapshotDireccion(usuario) {
  const d = usuario?.shipping_address;
  if (!d || typeof d !== 'object') return null;
  const campos = ['nombre', 'direccion', 'ciudad', 'codigo_postal', 'pais', 'telefono', 'referencia'];
  const copia = {};
  campos.forEach(k => { if (d[k]) copia[k] = d[k]; });
  return Object.keys(copia).length ? copia : null;
}

// Fila de envios → formato que usa el Admin.
function formatearEnvio(e) {
  const medallas = (e.envio_medallas || []).map(m => ({
    user_challenge_id: m.user_challenge_id,
    challenge: m.user_challenges?.challenges?.title || null,
    user_id: m.user_challenges?.user_id || null,
  }));
  const personas = new Set(medallas.map(m => m.user_id).filter(Boolean));
  const { envio_medallas, ...resto } = e;
  return {
    ...resto,
    medallas: medallas.map(({ user_id, ...m }) => m),
    es_grupo: personas.size > 1,
  };
}

function crearEnviosRoutes({ supabase, getUsersByIds, getChallengesByIds, enviarMailDespacho, enviarPushNotification = null }) {
  const router = express.Router();
  const fallo = (res, status, mensaje, extra = {}) => res.status(status).json({ error: mensaje, ...extra });
  const safe = fn => async (req, res) => {
    try { await fn(req, res); }
    catch (e) {
      console.error('[envios]', req.method, req.path, e.message);
      if (!res.headersSent) fallo(res, 500, 'No se pudo completar la operación de envíos.', { detalle: e.message });
    }
  };

  async function leerEnvio(id) {
    const { data, error } = await supabase.from('envios').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    return data;
  }

  // Manda el correo y marca mail_enviado. Nunca lanza: devuelve { ok, error }.
  async function mandarCorreo(envio) {
    try {
      await enviarMailDespacho(envio);
      const { error } = await supabase.from('envios').update({ mail_enviado: true }).eq('id', envio.id);
      if (error) throw error;
      return { ok: true };
    } catch (e) {
      console.error('[envios] correo', envio.id, e.message);
      return { ok: false, error: e.message };
    }
  }

  // GET /admin/envios → todos los envíos con sus medallas (en páginas de 1000, el máximo de Supabase).
  router.get('/', safe(async (_req, res) => {
    const filas = [];
    for (let desde = 0; ; desde += 1000) {
      const { data, error } = await supabase.from('envios')
        .select('*, envio_medallas(user_challenge_id, user_challenges(user_id, challenges(title)))')
        .order('created_at', { ascending: false })
        .order('sheet_fila', { ascending: false, nullsFirst: true })
        .range(desde, desde + 999);
      if (error) throw error;
      filas.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    res.json(filas.map(formatearEnvio));
  }));

  // POST /admin/envios → registra un paquete nuevo con una o más medallas.
  router.post('/', safe(async (req, res) => {
    const b = req.body || {};
    const ids = Array.isArray(b.user_challenge_ids) ? [...new Set(b.user_challenge_ids)] : [];
    if (!ids.length || ids.length > 20 || ids.some(id => typeof id !== 'string' || !UUID.test(id))) {
      return fallo(res, 400, 'Elegí al menos una medalla válida.');
    }
    const tracking = texto(b.tracking_number, 150);
    if (!tracking) return fallo(res, 400, 'Falta el número de seguimiento.');
    if (b.deposito_id != null && !DEPOSITOS.includes(b.deposito_id)) return fallo(res, 400, 'Depósito inválido.');
    if (b.fecha_despacho != null && b.fecha_despacho !== '' && !fechaValida(b.fecha_despacho)) {
      return fallo(res, 400, 'Fecha de despacho inválida.');
    }
    const notificar = b.notificar !== false;

    const { data: ucs, error: lecturaError } = await supabase.from('user_challenges')
      .select('id, user_id, challenge_id, status, envio_estado').in('id', ids);
    if (lecturaError) throw lecturaError;
    if ((ucs || []).length !== ids.length) return fallo(res, 404, 'Alguna medalla no existe.');
    const noDisponibles = ucs.filter(u => !['active', 'completed', 'cargado'].includes(u.status) || u.envio_estado === 'despachado');
    if (noDisponibles.length) return fallo(res, 409, 'Alguna medalla ya fue enviada o cambió de estado.');
    const { data: yaEnPaquete, error: paqueteError } = await supabase.from('envio_medallas')
      .select('user_challenge_id').in('user_challenge_id', ids);
    if (paqueteError) throw paqueteError;
    if ((yaEnPaquete || []).length) return fallo(res, 409, 'Alguna medalla ya está en otro envío.');

    // Destinatario: quien recibe el paquete es la persona de la primera medalla elegida
    // (en compras grupales, la compradora; el Admin la pone primero).
    const usuarios = await getUsersByIds(ucs.map(u => u.user_id));
    const principal = usuarios[ucs.find(u => u.id === ids[0]).user_id] || {};
    const direccion = snapshotDireccion(principal);
    const pais = limpiarPais(direccion?.pais);
    const deposito = b.deposito_id || null;

    // 1) Inventario + envio_estado, todo o nada (mismo RPC que /admin/grupo-enviado).
    const { error: rpcError } = await supabase.rpc('inventario_registrar_grupo_logistica', {
      p_inscripciones: ids, p_tracking: tracking, p_operador: 'admin-envios',
    });
    if (rpcError) return fallo(res, 409, 'No se pudo registrar el despacho en inventario.', { detalle: rpcError.message });

    // 2) Estado deportivo: las terminadas pasan a shipped (las activas siguen corriendo).
    const terminadas = ucs.filter(u => u.status !== 'active').map(u => u.id);
    if (terminadas.length) {
      const { error } = await supabase.from('user_challenges')
        .update({ status: 'shipped' }).in('id', terminadas).in('status', ['completed', 'cargado']);
      if (error) throw error;
    }

    // 3) El paquete.
    const { data: envio, error: envioError } = await supabase.from('envios').insert({
      user_id: principal.id || ucs[0].user_id,
      email: principal.email ? String(principal.email).toLowerCase() : null,
      nombre: direccion?.nombre || principal.name || null,
      direccion,
      pais: pais || null,
      ciudad: direccion?.ciudad || null,
      estado: estadoDespacho(deposito, pais),
      deposito_id: deposito,
      transportista: texto(b.transportista, 80),
      tracking_number: tracking,
      tracking_ultima_milla: texto(b.tracking_ultima_milla, 150),
      fecha_despacho: fechaValida(b.fecha_despacho) ? b.fecha_despacho : hoyArgentina(),
      nota: texto(b.nota, 500),
      origen: 'admin',
    }).select('*').single();
    if (envioError) throw envioError;
    const { error: medallasError } = await supabase.from('envio_medallas')
      .insert(ids.map(id => ({ envio_id: envio.id, user_challenge_id: id })));
    if (medallasError) throw medallasError;

    // 4) Aviso al cliente (si falla, el envío queda guardado y se puede reintentar con /:id/mail).
    let correo = { ok: false, error: null };
    if (notificar) {
      correo = await mandarCorreo(envio);
      if (correo.ok && enviarPushNotification) {
        const challenges = getChallengesByIds ? await getChallengesByIds(ucs.map(u => u.challenge_id)) : {};
        for (const uc of ucs) {
          const u = usuarios[uc.user_id];
          if (!u?.push_token) continue;
          const titulo = challenges[uc.challenge_id]?.title || 'tu desafío';
          try {
            await enviarPushNotification(u.push_token, '📦 Tu medalla está en camino!', `Tu medalla de ${titulo} fue enviada. Pronto la tenés en casa 🏅`);
          } catch (e) { console.error('[envios] push', uc.id, e.message); }
        }
      }
    }

    res.status(201).json({
      ok: true,
      envio_id: envio.id,
      medallas: ids.length,
      mail_enviado: correo.ok,
      ...(notificar && !correo.ok ? { mail_error: correo.error } : {}),
    });
  }));

  // PATCH /admin/envios/:id → estado, nota y tracking de última milla.
  router.patch('/:id', safe(async (req, res) => {
    const { id } = req.params;
    if (!UUID.test(id)) return fallo(res, 400, 'Envío inválido.');
    const b = req.body || {};
    const cambios = {};
    if (b.estado !== undefined) {
      if (!ESTADOS.includes(b.estado)) return fallo(res, 400, 'Estado inválido.');
      cambios.estado = b.estado;
    }
    if (b.nota !== undefined) cambios.nota = texto(b.nota, 500);
    if (b.tracking_ultima_milla !== undefined) cambios.tracking_ultima_milla = texto(b.tracking_ultima_milla, 150);
    if (!Object.keys(cambios).length) return fallo(res, 400, 'No hay cambios.');

    const actual = await leerEnvio(id);
    if (!actual) return fallo(res, 404, 'Envío no encontrado.');
    if (cambios.estado === 'entregado' && !actual.fecha_entrega) cambios.fecha_entrega = hoyArgentina();

    const { data, error } = await supabase.from('envios').update(cambios).eq('id', id).select('*').single();
    if (error) throw error;
    res.json({ ok: true, envio: data });
  }));

  // POST /admin/envios/:id/mail → (re)envía el correo de despacho.
  router.post('/:id/mail', safe(async (req, res) => {
    const { id } = req.params;
    if (!UUID.test(id)) return fallo(res, 400, 'Envío inválido.');
    const envio = await leerEnvio(id);
    if (!envio) return fallo(res, 404, 'Envío no encontrado.');
    if (!envio.email) return fallo(res, 409, 'El envío no tiene email.');
    if (!envio.tracking_number) return fallo(res, 409, 'El envío no tiene número de seguimiento.');
    const correo = await mandarCorreo(envio);
    if (!correo.ok) return fallo(res, 502, 'No se pudo mandar el correo.', { detalle: correo.error });
    res.json({ ok: true, mail_enviado: true });
  }));

  return router;
}

module.exports = { crearEnviosRoutes, estadoDespacho, snapshotDireccion, formatearEnvio, ESTADOS };
