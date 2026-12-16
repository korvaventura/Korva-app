'use strict';
// Contrato de integración del Maestro. Sólo emite un borrador DEV no publicable;
// jamás usa credenciales ni escribe a Shopify, Supabase o Railway.
const {coordenadasValidas}=require('../../../mobile/services/korvaMundiCore');
const ID=/^[a-z][a-z0-9_]{1,39}$/;
function generarContratoIntegracion(manifest,{escena=null,horneado=null}={}){
 if(!manifest||manifest.versionMaestro!==1||!ID.test(manifest.clave||''))throw Error('Manifiesto v1 y clave estables obligatorios');
 const km=Number(manifest.distanciaKm),hitos=manifest.checkpoints;
 if(!Number.isFinite(km)||km<=0||!Array.isArray(hitos)||hitos.length<2)throw Error('Distancia o checkpoints inválidos');
 const ids=new Set();let ultimo=-1;
 for(const [i,cp] of hitos.entries()){
  const k=Number(cp.kmFisico??cp.km);
  if(!ID.test(cp.id||'')||ids.has(cp.id)||!Number.isFinite(k)||k<=ultimo||k>km)throw Error('Checkpoint inválido o fuera de orden: '+i);
  ids.add(cp.id);ultimo=k;
 }
 if(hitos[0].id!=='inicio'||Number(hitos[0].kmFisico??hitos[0].km)!==0||hitos.at(-1).id!=='meta'||Math.abs(ultimo-km)>1e-7)throw Error('Meta o inicio inconsistentes');
 const meta=hitos.at(-1),coordenadas=coordenadasValidas(meta.lat,meta.lon);
 if(!coordenadas && !manifest.mundoFicticio)throw Error('La meta real necesita ubicación válida para KorvaMundi');
 if(escena){
  if(escena.id!=='maestro_'+manifest.clave||Number(escena.distanciaKm)!==km)throw Error('La escena y el manifiesto son de desafíos diferentes');
 }
 // Nunca autorizar flujos comerciales a partir de un artefacto visual.
 const destino={
  id:'dev-maestro-'+manifest.clave,clave:manifest.clave,
  title:manifest.nombre+' (DEV)',lugar:manifest.pais,
  ...(coordenadas||{}),total_distance_km:km,
  descripcion:'Prueba interna sin compra, progreso, dorsal ni inventario.',
  pruebaInterna:true,pantallaPrueba:'MaestroVista',piloto:manifest.clave
 };
 const evidencia={
  version:1,clave:manifest.clave,meta:meta.id,numeroHitos:hitos.length,
  distanciaVirtualKm:km,kmGeograficos:Number(manifest.kmGeograficos)||null,
  destinoMundi:destino,
  flujo:'dev_no_publicable',
  prohibiciones:{publicado:false,is_active:false,activacion:false,inscripciones:false,kmReales:false,bibs:false,reservaInventario:false,pagos:false},
  integracion:{
   mapa3d:!!(escena&&horneado),
   mapaMundi:!!coordenadas,
   checkpointNarrativa:hitos.every(cp=>typeof cp.desc==='string'&&cp.desc.trim().length>=45),
   productId:null,challengeUuid:null,medallaProduccion:null,
   catalogoVisible:false
  },
  pendientesPublicacion:[
   'aprobacion_visual','licencia_traza_y_atribucion','id_sistema_y_version',
   'producto_pago_confirmado','medalla_y_stock','pruebas_integracion_en_sandbox',
   'aprobacion_explicita_para_publicar'
  ]
 };
 return evidencia;
}
module.exports={generarContratoIntegracion};
