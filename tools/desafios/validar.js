'use strict';

// Motor de validación independiente de Expo, React Native y Supabase.
// No consulta servicios externos ni muta registros de producción.
function validarDesafio({ clave, historia, mapa, escena, trazado }) {
  const errores = [];
  const avisos = [];
  const fallo = (mensaje) => errores.push(mensaje);
  const esNumero = (v) => typeof v === 'number' && Number.isFinite(v);

  if (!clave || typeof clave !== 'string') fallo('falta clave del desafío');
  if (!historia || !esNumero(historia.distanciaKm) || historia.distanciaKm <= 0) fallo('distanciaKm inválida');
  if (!mapa || !mapa.CHALLENGE_ID || !/^[0-9a-f-]{36}$/i.test(mapa.CHALLENGE_ID)) fallo('falta challenge UUID en mapa');
  if (!Array.isArray(historia?.checkpoints) || historia.checkpoints.length < 2) fallo('mínimo dos checkpoints');
  if (!Array.isArray(historia?.capitulos) || !historia.capitulos.length) fallo('falta división en capítulos');

  const checkpoints = historia?.checkpoints || [];
  const capitulos = historia?.capitulos || [];
  const ids = new Set();
  let ultimo = -Infinity;
  for (const [i, cp] of checkpoints.entries()) {
    if (!cp || typeof cp.id !== 'string' || !cp.id.trim()) { fallo('checkpoint ' + i + ' sin id'); continue; }
    if (ids.has(cp.id)) fallo('checkpoint duplicado: ' + cp.id);
    ids.add(cp.id);
    if (!esNumero(cp.kmFisico) || cp.kmFisico < 0 || cp.kmFisico > historia.distanciaKm) fallo('km inválidos: ' + cp.id);
    if (esNumero(cp.kmFisico) && cp.kmFisico <= ultimo) fallo('kilómetros no crecientes: ' + cp.id);
    ultimo = cp.kmFisico;
    if (!esNumero(cp.lat) || Math.abs(cp.lat) > 90 || !esNumero(cp.lon) || Math.abs(cp.lon) > 180) fallo('coordenadas WGS84 inválidas: ' + cp.id);
    if (!cp.nombre || !cp.desc || !cp.pista) fallo('texto incompleto: ' + cp.id);
    if (!Array.isArray(cp.fuentes) || !cp.fuentes.every(x => typeof x === 'string' && x.startsWith('https://')) || cp.fuentes.length === 0) avisos.push('falta fuente HTTPS verificable: ' + cp.id);
    if (!trazado || !trazado.anclas || !Number.isInteger(trazado.anclas[cp.id])) fallo('sin ancla de mapa: ' + cp.id);
    else if (trazado.anclas[cp.id] < 0 || trazado.anclas[cp.id] >= (trazado.puntos?.length || 0)) fallo('ancla fuera del trazado: ' + cp.id);
  }
  if (checkpoints.length && checkpoints[0].kmFisico !== 0) fallo('primer checkpoint no comienza en 0 km');
  if (checkpoints.length && checkpoints.at(-1).kmFisico !== historia.distanciaKm) fallo('último checkpoint no coincide con distancia total');
  let ultimoCap = -Infinity;
  for (const [i, cap] of capitulos.entries()) {
    if (!esNumero(cap?.hastaKm) || cap.hastaKm <= ultimoCap || cap.hastaKm > historia.distanciaKm) fallo('capítulo desordenado: ' + i);
    ultimoCap = cap.hastaKm;
  }
  if (capitulos.length && capitulos.at(-1).hastaKm !== historia.distanciaKm) fallo('capítulos no terminan en distancia total');
  if (escena?.distanciaKm !== historia?.distanciaKm) fallo('escena 3D y narrativa tienen distintas distancias');
  if (mapa?.config?.distanciaFisica !== historia?.distanciaKm) fallo('mapa 2D y narrativa tienen distintas distancias');
  if (!Array.isArray(trazado?.puntos) || trazado.puntos.length < 2) fallo('trazado geográfico ausente');
  if (!Array.isArray(escena?.ruta) || escena.ruta.length < 2) fallo('escena no tiene ruta');
  return { clave, challenge_id: mapa?.CHALLENGE_ID || null, kilometros: historia?.distanciaKm || null,
    checkpoints: checkpoints.length, capitulos: capitulos.length,
    vertices: trazado?.puntos?.length || 0, errores, avisos, valido: errores.length === 0 };
}
module.exports = { validarDesafio };
