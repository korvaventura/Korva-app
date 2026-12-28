'use strict';
// Reserva de inventario al recibir una compra PAGADA; independiente de user_challenges.
// La función SQL es idempotente por (pedido, línea) y nunca descuenta stock físico.
const {TIENDA_GLOBAL,TIENDA_ARGENTINA,challengeDeProducto}=require('./shopifyTiendas');
function obtenerLineasReservables(orden,dominio=TIENDA_GLOBAL) {
 if (!orden || String(orden.financial_status||'').toLowerCase()!=='paid') return [];
 const pedido=String(orden.id||'');
 if(!pedido) throw new Error('Pedido sin ID Shopify');
 const pais=orden.shipping_address?.country_code || orden.shipping_address?.country || orden.billing_address?.country_code || '';
 const fecha=orden.processed_at || orden.created_at || null;
 const resultado=[],vistos=new Set();
 for (const line of orden.line_items||[]) {
  const challengeId=challengeDeProducto(dominio,line.product_id);
  if(!challengeId) continue;
  const linea=String(line.id||'');
  if(!linea) throw new Error('Línea Shopify sin ID: '+pedido);
  if(vistos.has(linea)) throw new Error('Línea Shopify duplicada: '+linea);
  vistos.add(linea);
  const cantidad=Number(line.quantity);
  if(!Number.isSafeInteger(cantidad)||cantidad<1||cantidad>10000) throw new Error('Cantidad inválida: '+linea);
  resultado.push({p_pedido:pedido,p_linea:linea,p_challenge:challengeId,p_cantidad:cantidad,p_pais:pais,p_pagado:fecha,p_deposito:dominio===TIENDA_ARGENTINA?'argentina':null,p_tienda:dominio});
 }
 return resultado;
}
async function reservarOrdenPagada(supabase,orden,dominio=TIENDA_GLOBAL) {
 const lineas=obtenerLineasReservables(orden,dominio);
 for(const args of lineas) {
  const {error}=await supabase.rpc('inventario_registrar_reserva_shopify',args);
  if(error) throw new Error('No se pudo reservar una unidad de la orden '+args.p_pedido+' línea '+args.p_linea+': '+error.message);
 }
 return {lineas:lineas.length,unidades:lineas.reduce((n,l)=>n+l.p_cantidad,0)};
}
module.exports={obtenerLineasReservables,reservarOrdenPagada};