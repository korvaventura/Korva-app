'use strict';
const crypto = require('node:crypto');
const { getResend, enviarEmailAdmin } = require('../routes/emails');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const URL_BASE = 'https://korva-app-production.up.railway.app';
const sha = token => crypto.createHash('sha256').update(token).digest('hex');

async function enviarSolicitudFusion({ supabase, compradorId, authId, email }) {
  if (!UUID.test(String(compradorId)) || !UUID.test(String(authId)) || typeof email !== 'string') return false;
  const { data: usuarioAuth, error: authError } = await supabase.auth.admin.getUserById(authId);
  if (authError || usuarioAuth?.user?.id !== authId ||
    usuarioAuth.user.email?.trim().toLowerCase() !== email.trim().toLowerCase()) return false;

  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha(token);
  const { data: admitido, error: errorSolicitud } = await supabase.rpc(
    'solicitar_fusion_shopify_email',
    { p_comprador: compradorId, p_usuario_auth: authId, p_token_hash: tokenHash }
  );
  if (errorSolicitud) throw errorSolicitud;
  if (!admitido) return false; // Rate limit o solicitud inválida.

  const url = URL_BASE + '/usuarios/fusion/confirmar?token=' + encodeURIComponent(token);
  try {
    const { error } = await getResend().emails.send({
      from: 'Korva Aventuras <noreply@korva.run>',
      to: email,
      subject: 'Confirmá tu compra de Korva y vinculá tus desafíos',
      html: '<div style="font-family:Arial,sans-serif;max-width:540px;margin:auto;padding:25px">' +
        '<h2>Vinculá tus desafíos Korva</h2>' +
        '<p>Se creó una cuenta Korva con este correo. Para vincular los desafíos que compraste, confirmá la solicitud:</p>' +
        '<p><a href="' + url + '" style="display:inline-block;background:#FC4C02;color:white;padding:14px 20px;text-decoration:none;border-radius:8px">Confirmar vinculación</a></p>' +
        '<p>El enlace vence en 30 minutos. Si no creaste esta cuenta, ignorá este mensaje.</p>' +
        '<p>Cuando termines, cerrá sesión y volvé a entrar en la app.</p></div>',
    });
    if (error) throw new Error('Resend rechazó correo de verificación');
    // La pantalla de la app publicada informa que avisamos al equipo.
    // No enviar secretos de confirmación a soporte.
    try {
      await enviarEmailAdmin('Vinculación de compra pendiente de confirmación',
        'Correo del comprador: ' + email + '\nPerfil comprador: ' + compradorId +
        '\nCuenta Auth: ' + authId + '\nSe envió el enlace de verificación al cliente.');
    } catch (errorAdmin) { console.warn('No se pudo avisar a soporte:', errorAdmin.message); }
    return true;
  } catch (error) {
    await supabase.from('shopify_fusiones_email').delete().eq('token_hash', tokenHash);
    throw error;
  }
}

function montarConfirmacionFusion(app, supabase) {
  function respuesta(res, mensaje, codigo = 200) {
    return res.status(codigo)
      .set('Cache-Control', 'no-store')
      .set('Referrer-Policy', 'no-referrer')
      .set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'")
      .type('html').send('<!doctype html><html lang="es"><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<body style="font-family:Arial,sans-serif;max-width:520px;margin:70px auto;padding:20px">' +
        '<h1>KORVA AVENTURAS</h1><p>' + mensaje + '</p></body></html>');
  }
  app.get('/usuarios/fusion/confirmar', (req, res) => {
    const token = req.query?.token;
    if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) {
      return respuesta(res, 'El enlace no es válido.', 400);
    }
    return respuesta(res, 'Confirmá que querés vincular a tu cuenta los desafíos comprados con este correo.' +
      '<form method="post" action="/usuarios/fusion/confirmar">' +
      '<input type="hidden" name="token" value="' + token + '">' +
      '<button style="background:#FC4C02;color:white;border:0;padding:14px;cursor:pointer">Vincular mis desafíos</button></form>');
  });
  app.post('/usuarios/fusion/confirmar', require('express').urlencoded({ extended: false, limit: '2kb' }), async (req, res) => {
    const token = req.body?.token;
    if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) {
      return respuesta(res, 'El enlace no es válido.', 400);
    }
    try {
      const { data, error } = await supabase.rpc('confirmar_fusion_shopify_email', { p_token_hash: sha(token) });
      if (error || data?.resultado !== 'fusionado') return respuesta(res, 'No pudimos vincular la compra. Contactá a soporte Korva.', 409);
      return respuesta(res, '¡Tus desafíos ya están vinculados! Cerrá sesión en Korva y volvé a entrar.');
    } catch (error) {
      console.error('Fusión confirmada por correo falló:', error.message);
      return respuesta(res, 'No pudimos completar la vinculación. Contactá a soporte.', 500);
    }
  });
}
module.exports = { enviarSolicitudFusion, montarConfirmacionFusion };
