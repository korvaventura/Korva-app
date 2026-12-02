'use strict';

// SIMULADOR EXCLUSIVO PARA TESTS. NO es el algoritmo productivo ni una transaccion SQL.
// Reproduce un carrito Shopify que creo un users.id previo al alta Auth y permite
// comprobar invariantes antes de diseñar una migracion segura.
const { evaluarReclamoCompra, normalizarEmail } = require('../../lib/evaluarReclamoCompra');

function simularVinculacion({ estado, authUser, cuentaDestinoId, compradorId }) {
  // No mutar el fixture: un rechazo no puede modificar kilometros ni propiedad.
  const siguiente = structuredClone(estado);
  const compra = siguiente.users.find(u => u.id === compradorId);
  const destino = siguiente.users.find(u => u.id === cuentaDestinoId);
  if (!compra || !destino) {
    return { vinculado: false, motivo: 'PERFIL_INEXISTENTE', estado: siguiente };
  }

  const decision = evaluarReclamoCompra({
    authUser, compradorEmail: compra.email, cuentaDestinoId,
  });
  if (!decision.permitido) return { vinculado: false, motivo: decision.motivo, estado: siguiente };

  if (normalizarEmail(destino.email) !== normalizarEmail(authUser.email)) {
    return { vinculado: false, motivo: 'DESTINO_EMAIL_NO_COINCIDE', estado: siguiente };
  }
  if (compradorId === cuentaDestinoId) {
    return { vinculado: true, motivo: 'YA_VINCULADO', estado: siguiente };
  }

  const compras = siguiente.user_challenges.filter(uc => uc.user_id === compradorId);
  const actividades = siguiente.activities.filter(a => a.user_id === compradorId);

  // En lugar de fusionar filas incompatible con progreso distinto, se bloquea.
  if (compras.some(uc => siguiente.user_challenges.some(
    otra => otra.user_id === cuentaDestinoId && otra.challenge_id === uc.challenge_id
  ))) {
    return { vinculado: false, motivo: 'DESAFIO_DUPLICADO_REQUIERE_REVISION', estado: siguiente };
  }

  // Las participaciones grupales pueden referenciar al comprador como lider.
  // No se mutan hasta contar con una transaccion SQL que contemple todas las FK.
  if (siguiente.user_challenges.some(uc => uc.group_id === compradorId)
      || (siguiente.invitations || []).some(i => i.created_by === compradorId || i.used_by === compradorId)) {
    return { vinculado: false, motivo: 'GRUPO_O_INVITACION_REQUIERE_REVISION', estado: siguiente };
  }

  // Simulacion logica de transferencia, SIN escribir Supabase.
  for (const uc of compras) uc.user_id = cuentaDestinoId;
  for (const actividad of actividades) actividad.user_id = cuentaDestinoId;

  // El simulador NO elimina el registro de compra; el borrado real requiere
  // una transaccion y revision FK fuera de este entorno.
  return { vinculado: true, motivo: 'VINCULACION_SIMULADA', estado: siguiente };
}

module.exports = { simularVinculacion };
