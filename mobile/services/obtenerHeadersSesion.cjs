'use strict';

// Adaptador de sesion para preparar solicitudes autenticadas al backend.
// No esta integrado con rutas, pantallas, ni fetch actuales.
// Inyectar el cliente Supabase existente evita inicializar nuevas sesiones.
async function obtenerHeadersSesion(supabase, userId, extraHeaders = {}) {
  if (!supabase?.auth?.getSession || typeof supabase.auth.getSession !== 'function') {
    throw new TypeError('Cliente de autenticacion invalido');
  }
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const session = data?.session;
  if (!session?.access_token || !session?.user?.id) {
    throw new Error('SESSION_REQUIRED');
  }
  if (typeof userId !== 'string' || !userId || session.user.id !== userId) {
    throw new Error('SESSION_USER_MISMATCH');
  }
  // No permitir que el llamador sobreescriba Authorization.
  const headers = { ...extraHeaders };
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === 'authorization') delete headers[key];
  }
  return { ...headers, Authorization: `Bearer ${session.access_token}` };
}

module.exports = { obtenerHeadersSesion };
