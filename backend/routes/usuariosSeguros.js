'use strict';

// Router V2 optativo, aislado de endpoints legacy.
// Requiere que el caller provea middleware requireUser y cliente service-role.
// No sustituye endpoints legacy hasta migracion y test de clientes publicados.
const express = require('express');
const { requireSameUser } = require('../middleware/requireSameUser');
const { guardarPushTokenAutenticado } = require('../lib/guardarPushTokenAutenticado');

function crearUsuariosSegurosRoutes({ supabase, requireUser }) {
  if (!supabase?.from || typeof requireUser !== 'function') {
    throw new TypeError('Supabase y requireUser son obligatorios');
  }
  const router = express.Router();
  const propio = requireSameUser(req => req.params.userId);

  // Alta autenticada V2: no permite reclamar compras de otra cuenta solo con un email escrito.
  // Las compras sin vincular requieren reconciliacion posterior verificada, no fusion automatica.
  router.post('/crear-perfil', requireUser, async (req, res) => {
    try {
      const authUser = req.authUser;
      const email = typeof authUser?.email === 'string' ? authUser.email.trim().toLowerCase() : '';
      if (!authUser?.id || authUser.id !== req.userId || !email || !authUser.email_confirmed_at) {
        return res.status(403).json({ error: 'Confirmá tu correo antes de crear el perfil.' });
      }
      const nombre = typeof req.body?.name === 'string' && req.body.name.trim().length <= 160
        ? req.body.name.trim() : '';
      if (!nombre) return res.status(400).json({ error: 'Nombre inválido.' });
      const { data: otro, error: errorOtro } = await supabase.from('users')
        .select('id').eq('email', email).neq('id', req.userId).maybeSingle();
      if (errorOtro) throw errorOtro;
      if (otro) {
        // No tomar posesión de actividades, compras, tokens ni domicilios por similitud de email.
        return res.status(409).json({ error: 'Existe una compra o perfil pendiente de vincular. Contactá a soporte.' });
      }
      const { data, error } = await supabase.from('users')
        .upsert({ id: req.userId, email, name: nombre }, { onConflict: 'id' })
        .select('id,email,name').single();
      if (error) throw error;
      return res.status(200).json({ mensaje: 'Perfil creado', usuario: data });
    } catch (error) {
      console.error('Error creando perfil V2:', error.message);
      return res.status(500).json({ error: 'No se pudo crear el perfil.' });
    }
  });

  router.get('/perfil/:userId', requireUser, propio, async (req, res) => {
    try {
      // Lista blanca: NO devolver credenciales Strava, push ni otras columnas privadas.
      const { data, error } = await supabase.from('users')
        .select('id, email, name, avatar_url, shipping_address, pais')
        .eq('id', req.userId).maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: 'Perfil no encontrado.' });
      return res.json({ usuario: data });
    } catch (error) {
      console.error('Error al leer perfil V2:', error.message);
      return res.status(500).json({ error: 'No se pudo cargar el perfil.' });
    }
  });

  // Read-only replacement for legacy /actividades/:userId.
  // Retains the legacy activity cutoff, ordering, and 100-item limit.
  router.get('/actividades/:userId', requireUser, propio, async (req, res) => {
    try {
      const { data: inscripciones, error: errorInscripciones } = await supabase
        .from('user_challenges')
        .select('started_at')
        .eq('user_id', req.userId)
        .in('status', ['active', 'completed', 'shipped'])
        .order('started_at', { ascending: true })
        .limit(1);
      if (errorInscripciones) throw errorInscripciones;
      const fechaCorte = inscripciones?.[0]?.started_at || null;

      let query = supabase.from('activities').select('*')
        .eq('user_id', req.userId)
        .eq('excluida', false)
        .order('recorded_at', { ascending: false })
        .limit(100);
      if (fechaCorte) query = query.gte('recorded_at', fechaCorte);
      const { data, error } = await query;
      if (error) throw error;
      return res.json(data || []);
    } catch (error) {
      console.error('Error al leer actividades V2:', error.message);
      return res.status(500).json({ error: 'No se pudieron cargar las actividades.' });
    }
  });

  // Authenticated shipping address: only the token's user can be updated.
  router.post('/direccion', requireUser, async (req, res) => {
    try {
      const shippingAddress = req.body?.shipping_address;
      if (!shippingAddress || typeof shippingAddress !== 'object' || Array.isArray(shippingAddress)
        || JSON.stringify(shippingAddress).length > 8192) {
        return res.status(400).json({ error: 'Direccion invalida.' });
      }
      const fields = { shipping_address: shippingAddress };
      const fullName = req.body?.nombre_completo;
      if (typeof fullName === 'string' && fullName.trim().split(/\s+/).length >= 2 && fullName.length <= 200) {
        fields.name = fullName.trim();
      }
      if (typeof shippingAddress.pais === 'string' && shippingAddress.pais.length <= 100) {
        fields.pais = shippingAddress.pais;
      }
      const { data, error } = await supabase.from('users')
        .update(fields).eq('id', req.userId)
        .select('id,name,shipping_address,pais').maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: 'Usuario no encontrado.' });
      return res.json({ mensaje: 'Direccion guardada exitosamente', usuario: data });
    } catch (error) {
      console.error('Error al guardar direccion V2:', error.message);
      return res.status(500).json({ error: 'Error guardando direccion.' });
    }
  });

  router.post('/push-token', requireUser, async (req, res) => {
    try {
      const resultado = await guardarPushTokenAutenticado({
        supabase,
        userId: req.userId,
        pushToken: req.body?.push_token,
      });
      return res.status(resultado.status).json(resultado.body);
    } catch (error) {
      console.error('Error de push V2:', error.message);
      return res.status(500).json({ error: 'No se pudo registrar el token.' });
    }
  });

  return router;
}

module.exports = { crearUsuariosSegurosRoutes };
