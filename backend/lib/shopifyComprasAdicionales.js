// Una segunda orden del mismo desafío representa unidades compradas todavía sin destinatario.
// Nunca se crea otra user_challenges para el comprador; los km/certificados quedan intactos.
const cantidadPositiva = (v) => Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : 1;
const claveItem = (lineItem) => String(lineItem.id || lineItem.product_id || '');
const registrarCompraAdicional = async ({ supabase, order, lineItem, userId, challengeId }) => {
  const orderId = String(order.id || '');
  const itemKey = claveItem(lineItem);
  if (!orderId || !itemKey || !userId || !challengeId) throw new Error('Datos incompletos de compra adicional');
  const cantidad = cantidadPositiva(lineItem.quantity);
  // DO NOTHING: la misma línea jamás debe generar dos registros de compra.
  const { data, error } = await supabase.from('shopify_unidades_pendientes').upsert({
    order_id: orderId,
    order_number: String(order.order_number || order.name || ''),
    line_item_key: itemKey,
    purchaser_user_id: userId,
    challenge_id: challengeId,
    quantity: cantidad,
    estado: 'pendiente_asignacion',
  }, { onConflict: 'order_id,line_item_key', ignoreDuplicates: true }).select('id');
  if (error) throw error;
  return { orderId, cantidad, itemKey, creado: Array.isArray(data) && data.length > 0 };
};
module.exports = { registrarCompraAdicional, cantidadPositiva, claveItem };
