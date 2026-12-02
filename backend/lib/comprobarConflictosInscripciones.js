'use strict';

// Comprueba conflictos entre inscripciones del comprador Shopify y la cuenta Auth
// ANTES de planificar una eventual migracion transaccional. No escribe datos.
// El llamador debe obtener ambos conjuntos de filas completos dentro del bloqueo
// de la futura transaccion; esta funcion NO es un permiso de fusion.
function comprobarConflictosInscripciones({ origen, destino }) {
  const razones = [];
  if (!Array.isArray(origen) || !Array.isArray(destino)) {
    return { sinConflictos: false, razones: ['INSCRIPCIONES_INCOMPLETAS'] };
  }
  const validar = (filas, nombre) => {
    const ids = new Set();
    for (const fila of filas) {
      if (!fila || typeof fila.id !== 'string' || !fila.id
          || typeof fila.challenge_id !== 'string' || !fila.challenge_id) {
        razones.push('FILA_INVALIDA_' + nombre);
        continue;
      }
      if (ids.has(fila.id)) razones.push('ID_REPETIDO_' + nombre);
      ids.add(fila.id);
    }
  };
  validar(origen, 'ORIGEN');
  validar(destino, 'DESTINO');
  const desafiosDestino = new Set(destino.map(x => x?.challenge_id).filter(Boolean));
  const desafiosOrigen = new Set();
  for (const fila of origen) {
    if (!fila?.challenge_id) continue;
    if (desafiosOrigen.has(fila.challenge_id)) razones.push('DESAFIO_REPETIDO_ORIGEN');
    desafiosOrigen.add(fila.challenge_id);
    if (desafiosDestino.has(fila.challenge_id)) razones.push('DESAFIO_YA_EXISTE_EN_DESTINO');
    // Grupos y destinatarios dependen de mas datos de los que hay en esta evaluacion.
    if (fila.group_id != null) razones.push('GRUPO_REQUIERE_REVISION');
  }
  return { sinConflictos: razones.length === 0, razones: [...new Set(razones)] };
}
module.exports = { comprobarConflictosInscripciones };
