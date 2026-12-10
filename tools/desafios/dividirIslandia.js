'use strict';
/**
 * Divide los 1.400 km de la historia original de Islandia sin alterarla.
 * Punto compartido: Egilsstaðir (km 633 original).
 * NUEVAS distancias 700/655 km VIRTUALES, provisionales y sin GPX certificado.
 * Las coordenadas y textos originales se reutilizan para revisión; no se publica.
 */
const fs=require('node:fs');
const path=require('node:path');
const fuente=require('../../mobile/services/desafios/islandia');
const { compilar }=require('./generar');
const PARTIDA='egilsstadir';
const nuevosKm={islandia_sur:700,islandia_norte:655};
const redondear=v=>Math.round(v*100)/100;
function dividirIslandia(){
 const cps=fuente.checkpoints,split=cps.findIndex(x=>x.id===PARTIDA);
 if(split<=0||split>=cps.length-1) throw new Error('No se encontró punto de unión');
 const inicioKm=cps[split].kmFisico;
 if(fuente.distanciaKm!==1400||inicioKm!==633) throw new Error('Cambió la Islandia de origen: revisar el plan');
 const lados=[
  {clave:'islandia_sur',nombre:'Islandia Sur',desde:0,hasta:split,kmInicial:0,kmFinal:inicioKm},
  {clave:'islandia_norte',nombre:'Islandia Norte',desde:split,hasta:cps.length-1,kmInicial:inicioKm,kmFinal:fuente.distanciaKm}
 ];
 return lados.map(l=>{
   const distanciaKm=nuevosKm[l.clave];
   const convertir=km=>redondear((km-l.kmInicial)/(l.kmFinal-l.kmInicial)*distanciaKm);
   const checkpoints=cps.slice(l.desde,l.hasta+1).map((cp,i,array)=>({
     ...structuredClone(cp),kmFisico:i===array.length-1?distanciaKm:convertir(cp.kmFisico),
     fuentes:[],fuenteNarrativa:'mobile/services/desafios/islandia.js',
     textoRequiereRevision:true
   }));
   const limites=fuente.capitulos.filter(c=>c.hastaKm>l.kmInicial&&c.hastaKm<=l.kmFinal);
   const capitulos=limites.map((c,i)=>({numero:i+1,id:c.id,nombre:c.nombre,hastaKm:convertir(c.hastaKm)}));
   const manifest={
    schemaVersion:1,clave:l.clave,nombre:l.nombre,pais:'Islandia',estado:'borrador',
    challengeId:null,distanciaKm,distanciaProvisional:true,narrativaPorRevisar:true,
    descripcion:'Una etapa virtual de la Ring Road, derivada de la experiencia gratuita actual. La distancia deportiva no representa necesariamente la distancia real de circulación.',
    concepto:{rutaCompartida:'Ring Road actual de Korva (1.400 km)',puntoDivision:'Egilsstaðir',kmDivisionOriginal:inicioKm,
      etapaOriginalKm:[l.kmInicial,l.kmFinal],nota:'Borrador: adaptar referencias a 1.400 km y los km deportivos de cada etapa.'},
    capitulos,checkpoints,
    recorrido:{fuenteGpxGeojson:null,verificado:false,tipo:'reutilización del contenido geográfico de la app; traza 3D no certificada'},
    mapa3d:{escenaVerificada:false,recursosHorneados:false},
    comercial:{medalCode:null,productoShopifyId:null,inventarioVerificado:false}
   };
   compilar(manifest); // Fallar ante inconsistencia de orden/campos.
   return manifest;
 });
}
function escribir(destino){
 const paquetes=dividirIslandia();
 fs.mkdirSync(destino,{recursive:true});
 for(const m of paquetes)fs.writeFileSync(path.join(destino,m.clave+'.json'),JSON.stringify(m,null,2)+'\n');
 return paquetes;
}
if(require.main===module) {
 const destino=process.argv[2];
 if(!destino) {console.error('Uso: node tools/desafios/dividirIslandia.js carpeta-borradores');process.exit(2)}
 const list=escribir(path.resolve(destino));
 for(const x of list) console.log(x.nombre+' | '+x.distanciaKm+' km | '+x.checkpoints.length+' hitos | borrador NO publicable');
}
module.exports={dividirIslandia,escribir};
