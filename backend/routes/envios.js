'use strict';
const express = require('express');

// Registro de paquetes despachados (tablas envios + envio_medallas, ver sql/envios_v1.sql).
// Reemplaza la hoja "Logistica Envios". requireAdmin se aplica ANTES de montar este router.
//
// Todo el despacho (inventario + status shipped + envios + envio_medallas) se hace en UNA
// transacción con la función SQL envios_registrar_despacho (sql/envios_v2_despacho_atomico.sql),
// que internamente usa el mismo RPC de inventario que /admin/grupo-enviado.
// El correo se manda DESPUÉS del commit y depende de ENVIOS_CORREO_MODO (apagado por defecto).

const ESTADOS = ['pendiente', 'cargado', 'enviado_local', 'enviado_int', 'entregado', 'problema'];
const DEPOSITOS = ['china', 'argentina', 'colombia'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const texto = (v, max = 500) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const fechaValida = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const hoyArgentina = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);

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

// Para /admin/medalla-enviada y /admin/grupo-enviado: después de que ellos registran el despacho
// con su propio RPC, agrega el paquete a la tabla envios (sin tocar inventario ni estados).
// Apagado por defecto: solo corre con ENVIOS_REGISTRO_LEGACY=1. Nunca rompe el flujo viejo.
async function registrarPaqueteLegacy(supabase, { ids, destinatario, tracking, operador }, env = process.env) {
  if (String(env.ENVIOS_REGISTRO_LEGACY || '') !== '1') return { registrado: false, motivo: 'flag_apagada' };
  try {
    const { data, error } = await supabase.rpc('envios_registrar_despacho', {
      p_inscripciones: ids, p_destinatario: destinatario, p_tracking: tracking,
      p_operador: operador || 'admin-legacy', p_registrar_inventario: false,
    });
    if (error) throw error;
    return { registrado: true, envio_id: data };
  } catch (e) {
    console.error('[envios] registro legacy', ids, e.message);
    return { registrado: false, motivo: e.message };
  }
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

  // Manda el correo. Solo marca mail_enviado si le llegó al cliente (modo "real").
  // Nunca lanza: devuelve { ok, modo, error }.
  async function mandarCorreo(envio) {
    try {
      const r = await enviarMailDespacho(envio);
      const modo = r?.modo || 'real';
      if (modo === 'real') {
        const { error } = await supabase.from('envios').update({ mail_enviado: true }).eq('id', envio.id);
        if (error) throw error;
      }
      return { ok: true, modo };
    } catch (e) {
      if (e.codigo !== 'correos_desactivados') console.error('[envios] correo', envio.id, e.message);
      return { ok: false, modo: e.codigo === 'correos_desactivados' ? 'desactivado' : null, error: e.message };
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

    // Destinatario: obligatorio y explícito cuando el paquete tiene medallas de varias personas.
    const { data: ucs, error: lecturaError } = await supabase.from('user_challenges')
      .select('id, user_id, challenge_id').in('id', ids);
    if (lecturaError) throw lecturaError;
    if ((ucs || []).length !== ids.length) return fallo(res, 404, 'Alguna medalla no existe.');
    const personas = [...new Set(ucs.map(u => u.user_id))];
    // Se puede indicar con el user_id o con una de las medallas de esa persona (es lo que manda el Admin).
    let destinatario = b.destinatario_user_id || null;
    if (!destinatario && b.destinatario_user_challenge_id) {
      const uc = ucs.find(u => u.id === b.destinatario_user_challenge_id);
      if (!uc) return fallo(res, 400, 'El destinatario tiene que ser una de las personas del paquete.');
      destinatario = uc.user_id;
    }
    if (!destinatario) {
      if (personas.length > 1) {
        return fallo(res, 400, 'El paquete tiene medallas de varias personas: indicá quién lo recibe.', { personas });
      }
      destinatario = personas[0];
    }
    if (!UUID.test(String(destinatario)) || !personas.includes(destinatario)) {
      return fallo(res, 400, 'El destinatario tiene que ser una de las personas del paquete.');
    }

    // Todo o nada en Postgres.
    const { data: envioId, error: rpcError } = await supabase.rpc('envios_registrar_despacho', {
      p_inscripciones: ids,
      p_destinatario: destinatario,
      p_tracking: tracking,
      p_deposito: b.deposito_id || null,
      p_transportista: texto(b.transportista, 80),
      p_tracking_ultima_milla: texto(b.tracking_ultima_milla, 150),
      p_fecha_despacho: fechaValida(b.fecha_despacho) ? b.fecha_despacho : hoyArgentina(),
      p_nota: texto(b.nota, 500),
      p_operador: 'admin-envios',
      p_registrar_inventario: true,
    });
    if (rpcError) return fallo(res, 409, 'No se registró el envío: ' + rpcError.message);

    // Después del commit: correo (según ENVIOS_CORREO_MODO) y push al cliente.
    let correo = { ok: false, modo: null, error: null };
    if (notificar) {
      const envio = await leerEnvio(envioId);
      correo = await mandarCorreo(envio);
      if (correo.ok && correo.modo === 'real' && enviarPushNotification) {
        const usuarios = await getUsersByIds(personas);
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
      envio_id: envioId,
      medallas: ids.length,
      mail_enviado: correo.ok && correo.modo === 'real',
      mail_modo: correo.modo,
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
    if (!correo.ok) return fallo(res, correo.modo === 'desactivado' ? 409 : 502, 'No se pudo mandar el correo.', { detalle: correo.error });
    res.json({ ok: true, mail_enviado: correo.modo === 'real', mail_modo: correo.modo });
  }));

  return router;
}

module.exports = { crearEnviosRoutes, registrarPaqueteLegacy, formatearEnvio, ESTADOS };
