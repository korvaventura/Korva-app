'use strict';

// Write operations keep the legacy behavior until the backend V2 is deployed and
// an explicit mobile release enables secure writes.
async function operacionUsuario({
  supabase, fetchImpl, backendUrl, userId, accion, actividadId,
  usarRutasSeguras = false,
}) {
  if (!['eliminar-cuenta', 'eliminar-actividad'].includes(accion)) throw new Error('ACCION_NO_PERMITIDA');
  if (typeof userId !== 'string' || !userId.trim()) throw new Error('USER_ID_REQUIRED');
  if (accion === 'eliminar-actividad' && (typeof actividadId !== 'string' || !actividadId.trim())) {
    throw new Error('ACTIVIDAD_ID_REQUIRED');
  }

  const fetcher = fetchImpl || fetch;
  const base = backendUrl.replace(/\/$/, '');
  const actividadPath = actividadId ? encodeURIComponent(actividadId) : '';

  if (!usarRutasSeguras) {
    if (accion === 'eliminar-cuenta') {
      return fetcher(`${base}/usuarios/${encodeURIComponent(userId)}`, { method: 'DELETE' });
    }
    return fetcher(`${base}/actividades/${actividadPath}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId }),
    });
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const session = data?.session;
  if (!session?.access_token || session.user?.id !== userId) throw new Error('SESSION_REQUIRED_OR_MISMATCH');
  const route = accion === 'eliminar-cuenta'
    ? `/v2/usuarios/${encodeURIComponent(userId)}`
    : `/v2/actividades/${actividadPath}`;

  // Auth errors are final: no retry to public legacy routes.
  return fetcher(base + route, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
}

module.exports = { operacionUsuario };
