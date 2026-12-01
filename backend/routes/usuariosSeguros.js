'use strict';

// Router V2 experimental. NO montado en backend/index.js.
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
