'use strict';
async function liberarCancelacion(supabase,order) {
 if(!order?.id) throw new Error('Cancelación sin ID Shopify');
 const {data,error}=await supabase.rpc('inventario_liberar_reservas_shopify',{
   p_pedido:String(order.id),p_evento:'cancelacion:'+String(order.id),
   p_lineas:[],p_cancelar:true
 });
 if(error) throw new Error(error.message);
 return data||0;
}
async function liberarReembolso(supabase,refund) {
 if(!refund?.id||!refund?.order_id) throw new Error('Reembolso sin IDs Shopify');
 const lineas=(refund.refund_line_items||[]).map(item=>({
   linea_id:String(item.line_item_id||item.line_item?.id||''),
   cantidad:Number(item.quantity)
 }));
 // Reembolsos por envío/ajustes sin medallas no deben liberar reservas.
 if(!lineas.length) return 0;
 const {data,error}=await supabase.rpc('inventario_liberar_reservas_shopify',{
  p_pedido:String(refund.order_id),p_evento:'reembolso:'+String(refund.id),
  p_lineas:lineas,p_cancelar:false
 });
 if(error) throw new Error(error.message);
 return data||0;
}
module.exports={liberarCancelacion,liberarReembolso};