'use strict';

// Operación administrativa de soporte, NO apta para endpoints públicos.
// La titularidad debe comprobarse antes de invocar esta función.
// La RPC de PostgreSQL efectúa la fusión completa en UNA sola transacción.
async function fusionarCompradorVerificado(supabase, usuarioCompra, usuarioAuth) {
  if (!usuarioCompra || !usuarioAuth || usuarioCompra === usuarioAuth) {
    throw new Error('IDs inválidos para fusionar perfiles');
  }
  if (typeof supabase?.rpc !== 'function') {
    throw new Error('Cliente Supabase con RPC requerido');
  }
  const { data, error } = await supabase.rpc('admin_fusionar_comprador_shopify', {
    p_usuario_compra: usuarioCompra,
    p_usuario_auth: usuarioAuth,
  });
  if (error) throw new Error('La fusión transaccional falló: ' + error.message);
  if (!data || data.resultado !== 'fusionado') {
    throw new Error('La RPC no confirmó una fusión correcta');
  }
  return data;
}
module.exports = { fusionarCompradorVerificado };
