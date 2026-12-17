'use strict';

// Preparación PURA de filas para 1001-Y KORVA.
// No consulta Supabase, no escribe Sheets y no cambia estados del Admin.
const HEADERS = Object.freeze([
  'Name', 'Units', 'status', 'SKU', 'Mail address', 'Address',
  'Country', 'City', 'Postal code', 'Cel phone', 'Indications',
  'TRACKING NUMBER', 'WARNINGS',
]);
const ESTADO_INICIAL = 'WAITING CONFIRMATION';

function limpio(v) { return String(v == null ? '' : v).trim().replace(/\s+/g, ' '); }
function clave(v) { return limpio(v).toLocaleLowerCase('es'); }
function unico(partes) {
  const vistos = new Set();
  return partes.map(limpio).filter(p => p && !vistos.has(clave(p)) && (vistos.add(clave(p)), true));
}
function construirDireccion(d = {}) {
  const calle = limpio(d.direccion);
  const ciudad = limpio(d.ciudad);
  const provincia = limpio(d.provincia);
  const cp = limpio(d.codigo_postal);
  const pais = limpio(d.pais);
  const referencia = unico([d.referencia, d.indicaciones]);
  const segmentos = unico([calle, ciudad, provincia, cp ? 'C.P. ' + cp : '', pais]);
  let completa = segmentos.join(', ');
  if (referencia.length) completa += (completa ? '. ' : '') + 'Reference: ' + referencia.join('; ');
  return completa;
}
function normalizarDeposito(v) { return clave(v); }
function validarPedido(p) {
  if (!p || !limpio(p.id)) throw new Error('Falta ID de pedido/envío');
  if (!Array.isArray(p.items) || !p.items.length) throw new Error('Faltan medallas');
  if (!p.destinatario || !limpio(p.destinatario.nombre)) throw new Error('Falta destinatario');
  if (!p.direccion || !limpio(p.direccion.direccion) || !limpio(p.direccion.pais)) {
    throw new Error('Falta dirección o país: requiere revisión');
  }
}
// Una fila por SKU. Para órdenes con medallas distintas se generan varias filas
// asociadas al mismo identificador de envío (no se mezclan SKUs en una celda).
function prepararFilasChina(pedido) {
  validarPedido(pedido);
  if (normalizarDeposito(pedido.deposito) !== 'china') return [];
  // La elegibilidad se decide en el sistema de logística que ya usa Korva;
  // este módulo NO decide si los desafíos están completos.
  if (pedido.aptoParaCargar !== true) throw new Error('Envío no habilitado para preparación');
  const d = pedido.direccion;
  const agrupados = new Map();
  for (const item of pedido.items) {
    const sku = limpio(item.sku);
    const cantidad = Number(item.cantidad);
    if (!sku || !Number.isSafeInteger(cantidad) || cantidad <= 0) {
      throw new Error('SKU o cantidad inválidos; revisar pedido');
    }
    agrupados.set(sku, (agrupados.get(sku) || 0) + cantidad);
  }
  const rows = [];
  for (const [sku, cantidad] of agrupados) {
    rows.push({
      identificador_interno: limpio(pedido.id) + ':' + sku,
      valores: [
        limpio(pedido.destinatario.nombre), cantidad, ESTADO_INICIAL, sku,
        limpio(pedido.destinatario.email), construirDireccion(d),
        limpio(d.pais), limpio(d.ciudad), limpio(d.codigo_postal),
        limpio(d.telefono), unico([d.referencia, d.indicaciones]).join('; '),
        '', '',
      ],
    });
  }
  return rows;
}
module.exports = { HEADERS, ESTADO_INICIAL, construirDireccion, prepararFilasChina };
