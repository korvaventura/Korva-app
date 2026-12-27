'use strict';
const {TIENDA_ARGENTINA}=require('./shopifyTiendas');

// Persistir procedencia de inscripciones nuevas únicamente. No cambiar estado ni km.
async function vincularInscripcionArgentina(supabase,{orderId,challengeId,userChallengeId}) {
 if(!orderId||!challengeId||!userChallengeId)throw new Error('Origen de inscripción incompleto');
 const {error}=await supabase.from('shopify_inscripciones_origen').insert({
  order_id:String(orderId),shop_domain:TIENDA_ARGENTINA,
  challenge_id:challengeId,user_challenge_id:userChallengeId
 });
 if(error?.code==='23505'){
  const {data,error:readError}=await supabase.from('shopify_inscripciones_origen')
   .select('user_challenge_id,challenge_id').eq('order_id',String(orderId)).eq('challenge_id',challengeId).maybeSingle();
  if(readError||String(data?.user_challenge_id)!==String(userChallengeId))throw new Error('Conflicto de propiedad de inscripción Shopify AR');
  return {existente:true};
 }
 if(error)throw error;
 return {existente:false};
}

// No cancelar automáticamente inscripciones por email, nombres o fecha.
// Dejar un evento idempotente y una clave para conciliación de la compra exacta.
async function revisarEventoArgentina(supabase,{tipo,orderId,eventoId}) {
 if(!['cancelled','refund'].includes(tipo)||!orderId||!eventoId)throw new Error('Evento Shopify AR incompleto');
 const {error}=await supabase.from('shopify_eventos_revision').upsert({
  shop_domain:TIENDA_ARGENTINA,order_id:String(orderId),tipo,evento_id:String(eventoId),
  estado:'pendiente'
 },{onConflict:'shop_domain,tipo,evento_id',ignoreDuplicates:true});
 if(error)throw error;
 return {pendienteRevision:true};
}
module.exports={vincularInscripcionArgentina,revisarEventoArgentina};
