'use strict';

// Opt-in migration for two read-only calls. Disabled by default so current
// App Store / Play Store clients and undeployed Railway routes keep working.
async function consultarLecturaUsuario({
  supabase, fetchImpl, backendUrl, userId, recurso,
  usarRutasSeguras = false, cacheBust = false,
}) {
  if (!['perfil', 'actividades'].includes(recurso)) {
    throw new Error('RECURSO_NO_PERMITIDO');
  }
  if (typeof userId !== 'string' || !userId.trim()) {
    throw new Error('USER_ID_REQUIRED');
  }
  const fetcher = fetchImpl || fetch;
  const base = backendUrl.replace(/\/$/, '');
  const suffix = cacheBust ? `?t=${Date.now()}` : '';

  if (!usarRutasSeguras) {
    return fetcher(`${base}/${recurso}/${encodeURIComponent(userId)}${suffix}`);
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const session = data?.session;
  if (!session?.access_token || session.user?.id !== userId) {
    throw new Error('SESSION_REQUIRED_OR_MISMATCH');
  }
  const path = recurso === 'perfil'
    ? `/v2/perfil/${encodeURIComponent(userId)}`
    : `/v2/usuarios/actividades/${encodeURIComponent(userId)}`;
  // Never fall back to a public legacy endpoint after auth/HTTP failure.
  return fetcher(`${base}${path}${suffix}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
}

module.exports = { consultarLecturaUsuario };
