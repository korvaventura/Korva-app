'use strict';

// Servicio preparado para un futuro endpoint autenticado de registro de push.
// No esta conectado a ninguna ruta; NO modifica produccion por si solo.
const TOKEN_EXPO = /^(?:ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/;

async function guardarPushTokenAutenticado({ supabase, userId, pushToken }) {
  if (typeof userId !== 'string' || !userId.trim()) {
    return { status: 401, body: { error: 'Sesion requerida.' } };
  }
  if (typeof pushToken !== 'string' || pushToken.length > 256 || !TOKEN_EXPO.test(pushToken)) {
    return { status: 400, body: { error: 'Token push invalido.' } };
  }
  if (!supabase?.from || typeof supabase.from !== 'function') {
    throw new TypeError('Cliente de base de datos invalido');
  }

  // La ID viene de requireUser (JWT validado), nunca del body.
  const { data, error } = await supabase
    .from('users')
    .update({ push_token: pushToken })
    .eq('id', userId)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) return { status: 404, body: { error: 'Usuario no encontrado.' } };
  return { status: 200, body: { mensaje: 'Token guardado' } };
}

module.exports = { guardarPushTokenAutenticado };
