// Clasificación en SOLO LECTURA del progreso 4A. No escribe ni inicia efectos.
// No considera residual de Health: una coincidencia debe verificarse con el motor
// productivo antes de permitir completar automáticamente.
const UMBRAL_KM = 0.000001;
const clasificarDesafio = (d) => {
  if (d.status !== 'active') return null;
  const meta = Number(d.objetivo_km);
  if (!Number.isFinite(meta) || meta <= 0) return null;
  const guardado = Number(d.km_completed_actual || 0);
  const calculado = Number(d.km_progreso_sombra || 0);
  if (!Number.isFinite(guardado) || !Number.isFinite(calculado)) return null;
  const alcanzaCalculado = calculado + UMBRAL_KM >= meta;
  const alcanzaGuardado = guardado + UMBRAL_KM >= meta;
  const diferencia = Math.abs(guardado - calculado) > 0.01;
  if (alcanzaCalculado) return {
    tipo: d.pausas?.pausado_ahora ? 'meta_calculada_pausado' : 'meta_calculada_activo',
    prioridad: 'alta', requiere_revision_motor: true,
  };
  if (alcanzaGuardado) return {
    tipo: 'meta_guardada_no_validada', prioridad: 'alta', requiere_revision_motor: true,
  };
  if (diferencia) return {
    tipo: 'diferencia_progreso', prioridad: 'media', requiere_revision_motor: true,
  };
  return null;
};
const generarDiagnostico = (desafios = []) => {
  const casos = [];
  for (const d of desafios) {
    const clasificacion = clasificarDesafio(d);
    if (clasificacion) casos.push({
      user_challenge_id: d.user_challenge_id,
      user_id: d.user_id,
      challenge_id: d.challenge_id,
      titulo: d.challenge_titulo,
      version: d.version,
      pausado: d.pausas?.pausado_ahora === true,
      km_actual: d.km_completed_actual,
      km_calculado_4a: d.km_progreso_sombra,
      km_objetivo: d.objetivo_km,
      ...clasificacion,
    });
  }
  return {
    casos,
    resumen: {
      revisados: desafios.length,
      sospechosos: casos.length,
      meta_calculada: casos.filter(x => x.tipo.startsWith('meta_calculada')).length,
      meta_guardada_no_validada: casos.filter(x => x.tipo === 'meta_guardada_no_validada').length,
      diferencias: casos.filter(x => x.tipo === 'diferencia_progreso').length,
    },
  };
};
module.exports = { clasificarDesafio, generarDiagnostico };
