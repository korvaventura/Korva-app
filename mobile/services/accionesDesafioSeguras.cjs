'use strict';

// Migración de las escrituras centrales. Sin flag usa EXACTAMENTE las rutas
// legacy. Con flag exige sesión propia y no vuelve a legacy ante un fallo.
const RUTAS = Object.freeze({
  inscribir: '/challenges/inscribir',
  manual: '/actividades/manual',
  pausar: '/challenges/pausar',
  reanudar: '/challenges/reanudar',
});

async function enviarAccionDesafio({
  supabase, fetchImpl, backendUrl, userId, accion, payload = {},
  usarRutasSeguras = false, signal, legacyToken,
}) {
  if (!Object.prototype.hasOwnProperty.call(RUTAS, accion)) throw new Error('ACCION_NO_PERMITIDA');
  if (typeof userId !== 'string' || !userId.trim()) throw new Error('USER_ID_REQUIRED');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('PAYLOAD_INVALIDO');
  const fetcher = fetchImpl || fetch;
  const base = backendUrl.replace(/\/$/, '');
  if (!usarRutasSeguras) {
    return fetcher(base + RUTAS[accion], {
      method: 'POST',
      ...(signal ? { signal } : {}),
      headers: {
        'Content-Type': 'application/json',
        ...(legacyToken ? { Authorization: `Bearer ${legacyToken}` } : {}),
      },
      body: JSON.stringify({ ...payload, user_id: userId }),
    });
  }
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const session = data?.session;
  if (!session?.access_token || session.user?.id !== userId) throw new Error('SESSION_REQUIRED_OR_MISMATCH');

  const { user_id: _ignored, ...safePayload } = payload;
  return fetcher(base + '/v2' + RUTAS[accion], {
    method: 'POST',
    ...(signal ? { signal } : {}),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(safePayload),
  });
}

module.exports = { enviarAccionDesafio };
