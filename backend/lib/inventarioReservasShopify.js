'use strict';
// Reserva de inventario al recibir una compra PAGADA; independiente de user_challenges.
// La función SQL es idempotente por (pedido, línea) y nunca descuenta stock físico.
const PRODUCT_CHALLENGE_MAP = Object.freeze({
 '15473077780658':'54865c93-6b1b-4d2b-8324-71d705133998',
 '15473077878962':'e6424df6-3949-4503-8af0-69408b4b34a2',
 '8780043288754':'ae54af78-dc6f-4cf5-af31-2c077ba58048',
 '8908019957938':'85a362a5-eee7-456d-9027-358d44446004',
 '8908019466418':'64442b1d-12b8-4a58-a951-50ea10cb2131',
 '8999917191346':'881936a8-2282-4b7d-a94d-24a7c796d789'
});
function obtenerLineasReservables(orden) {
 if (!orden || String(orden.financial_status||'').toLowerCase()!=='paid') return [];
 const pedido=String(orden.id||'');
 if(!pedido) throw new Error('Pedido sin ID Shopify');
 const pais=orden.shipping_address?.country_code || orden.shipping_address?.country || orden.billing_address?.country_code || '';
 const fecha=orden.processed_at || orden.created_at || null;
 const resultado=[],vistos=new Set();
 for (const line of orden.line_items||[]) {
  const challengeId=PRODUCT_CHALLENGE_MAP[String(line.product_id||'')];
  if(!challengeId) continue;
  const linea=String(line.id||'');
  if(!linea) throw new Error('Línea Shopify sin ID: '+pedido);
  if(vistos.has(linea)) throw new Error('Línea Shopify duplicada: '+linea);
  vistos.add(linea);
  const cantidad=Number(line.quantity);
  if(!Number.isSafeInteger(cantidad)||cantidad<1||cantidad>10000) throw new Error('Cantidad inválida: '+linea);
  resultado.push({p_pedido:pedido,p_linea:linea,p_challenge:challengeId,p_cantidad:cantidad,p_pais:pais,p_pagado:fecha});
 }
 return resultado;
}
async function reservarOrdenPagada(supabase,orden) {
 const lineas=obtenerLineasReservables(orden);
 for(const args of lineas) {
  const {error}=await supabase.rpc('inventario_registrar_reserva_shopify',args);
  if(error) throw new Error('No se pudo reservar una unidad de la orden '+args.p_pedido+' línea '+args.p_linea+': '+error.message);
 }
 return {lineas:lineas.length,unidades:lineas.reduce((n,l)=>n+l.p_cantidad,0)};
}
module.exports={obtenerLineasReservables,reservarOrdenPagada,PRODUCT_CHALLENGE_MAP};