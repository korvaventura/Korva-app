'use strict';

// Diagnostico previo de una fusion de perfiles. SOLO evalua datos ya leidos;
// nunca cambia usuarios, km, inscripciones, grupos, compras, tokens o certificados.
// Las tablas marcadas como relacionadas fueron identificadas contra el esquema
// de Korva en diciembre de 2026. Ante informacion incompleta, falla cerrado.
const { evaluarReclamoCompra, normalizarEmail } = require('./evaluarReclamoCompra');

const TABLAS_REFERENTES = Object.freeze([
  'user_challenges', 'activities', 'invitations', 'social_groups',
  'social_group_members', 'daily_movement',
  'shopify_unidades_pendientes', 'shopify_inscripcion_reservas',
]);

function diagnosticarVinculacionCompra({
  authUser, comprador, destino, relacionados,
}) {
  const bloqueos = [];
  if (!comprador || !destino) {
    return { permitido: false, bloqueos: ['PERFIL_INEXISTENTE'] };
  }
  const identidad = evaluarReclamoCompra({
    authUser, compradorEmail: comprador.email, cuentaDestinoId: destino.id,
  });
  if (!identidad.permitido) bloqueos.push(identidad.motivo);
  if (normalizarEmail(destino.email) !== normalizarEmail(authUser?.email)
      || !normalizarEmail(destino.email)) {
    bloqueos.push('EMAIL_DESTINO_DIFERENTE');
  }
  if (comprador.id === destino.id) {
    return { permitido: bloqueos.length === 0,
      bloqueos, estado: bloqueos.length ? 'BLOQUEADO' : 'YA_VINCULADO' };
  }
  if (!relacionados || typeof relacionados !== 'object') {
    bloqueos.push('RELACIONES_NO_VERIFICADAS');
    return { permitido: false, bloqueos, estado: 'BLOQUEADO' };
  }
  for (const tabla of TABLAS_REFERENTES) {
    const registros = relacionados[tabla];
    if (!Array.isArray(registros)) {
      bloqueos.push('SIN_DATOS_' + tabla.toUpperCase());
      continue;
    }
    // Los registros deben ser exclusivamente los que referencian al comprador anterior,
    // agrupados por tabla. La consulta que los recopile debe ser auditada por separado.
    if (registros.length && tabla !== 'user_challenges' && tabla !== 'activities') {
      bloqueos.push('REFERENCIA_PENDIENTE_' + tabla.toUpperCase());
    }
  }
  const desafios = relacionados.user_challenges;
  if (Array.isArray(desafios)) {
    if (desafios.some(x => !x || !x.id || !x.challenge_id || x.user_id !== comprador.id)) {
      bloqueos.push('DESAFIOS_INCONSISTENTES');
    }
    const ids = desafios.map(x => x.challenge_id);
    if (new Set(ids).size !== ids.length) bloqueos.push('DESAFIOS_REPETIDOS_ORIGEN');
  }
  const actividades = relacionados.activities;
  if (Array.isArray(actividades)
      && actividades.some(x => !x || !x.id || x.user_id !== comprador.id)) {
    bloqueos.push('ACTIVIDADES_INCONSISTENTES');
  }
  // Aun si el diagnostico pasa, NO autoriza escritura: falta validar conflictos
  // del destino, un bloqueo transaccional y la lista total de FK de staging.
  return { permitido: bloqueos.length === 0, bloqueos,
    estado: bloqueos.length ? 'BLOQUEADO' : 'PREVALIDACION_SOLAMENTE' };
}

module.exports = { TABLAS_REFERENTES, diagnosticarVinculacionCompra };
