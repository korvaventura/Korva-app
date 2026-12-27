// Una segunda orden del mismo desafío representa unidades compradas todavía sin destinatario.
// Nunca se crea otra user_challenges para el comprador; los km/certificados quedan intactos.
const cantidadPositiva = (v) => Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : 1;
const claveItem = (lineItem) => String(lineItem.id || lineItem.product_id || '');
const registrarCompraAdicional = async ({ supabase, order, lineItem, userId, challengeId, shopDomain = null }) => {
  const orderId = String(order.id || '');
  const itemKey = claveItem(lineItem);
  if (!orderId || !itemKey || !userId || !challengeId) throw new Error('Datos incompletos de compra adicional');
  const cantidad = cantidadPositiva(lineItem.quantity);
  // DO NOTHING: la misma línea jamás debe generar dos registros de compra.
  const { data, error } = await supabase.from('shopify_unidades_pendientes').upsert({
    order_id: orderId,
    shop_domain: shopDomain,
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

/**
 * Primera orden que toma (usuario, desafío) queda como dueña del alta.
 * Otra orden, aunque llegue antes de finalizar la primera, no puede activar una
 * segunda inscripción: debe conservarse como compra adicional pendiente.
 * El mismo order_id puede reintentar el alta si el proceso se interrumpió.
 */
const reservarInscripcionShopify = async ({ supabase, userId, challengeId, orderId, shopDomain = null }) => {
  if (!userId || !challengeId || !orderId) throw new Error('Reserva Shopify: datos incompletos');
  const { data, error } = await supabase.from('shopify_inscripcion_reservas')
    .upsert({
      purchaser_user_id: userId, challenge_id: challengeId, order_id: String(orderId), shop_domain: shopDomain,
    }, { onConflict: 'purchaser_user_id,challenge_id', ignoreDuplicates: true })
    .select('order_id');
  if (error) throw error;
  if (Array.isArray(data) && data.length > 0) return { propia: true, nueva: true };
  const { data: existente, error: errorLeer } = await supabase.from('shopify_inscripcion_reservas')
    .select('order_id').eq('purchaser_user_id', userId).eq('challenge_id', challengeId).maybeSingle();
  if (errorLeer || !existente) throw errorLeer || new Error('No se pudo leer reserva Shopify');
  return { propia: String(existente.order_id) === String(orderId), nueva: false };
};

module.exports = { registrarCompraAdicional, reservarInscripcionShopify, cantidadPositiva, claveItem };
