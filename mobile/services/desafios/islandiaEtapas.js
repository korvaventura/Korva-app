'use strict';
// Preparación no publicada. La ruta gratuita, sus IDs y sus recursos quedan intactos.
const original=require('./islandia');
const CORTE=633,TOTAL=1400;
const ETAPAS=Object.freeze({sur:Object.freeze({clave:'islandia_sur',titulo:'Islandia Sur',desde:0,hasta:CORTE}),norte:Object.freeze({clave:'islandia_norte',titulo:'Islandia Norte',desde:CORTE,hasta:TOTAL})});
function etapa(lado){const e=ETAPAS[lado];if(!e)throw Error('Etapa inválida');return e;}
function crearHistoriaEtapa(lado){
 const e=etapa(lado),distanciaKm=e.hasta-e.desde;
 if(original.distanciaKm!==TOTAL||original.checkpoints.find(c=>c.id==='egilsstadir')?.kmFisico!==CORTE)throw Error('Cambió la fuente gratuita');
 const capitulos=original.capitulos.filter(c=>c.hastaKm>e.desde&&c.hastaKm<=e.hasta).map((c,i)=>({...c,numero:i+1,hastaKm:c.hastaKm-e.desde}));
 const checkpoints=original.checkpoints.filter(c=>c.kmFisico>=e.desde&&c.kmFisico<=e.hasta).map(c=>{
   const kmFisico=c.kmFisico-e.desde;
   const capitulo=capitulos.find(cap=>kmFisico<=cap.hastaKm)?.numero||capitulos.length;
   return {...c,kmFisico,capitulo};
 });
 if(lado==='sur'){
   const a=checkpoints[0],b=checkpoints.at(-1);
   a.desc='Comenzás en Reykjavík, ante una travesía de 633 km virtuales por el sur de Islandia. Cascadas, playas negras, glaciares y fiordos te esperan hasta Egilsstaðir.';
   b.desc='¡Llegaste a Egilsstaðir y completaste Islandia Sur! En la ribera de Lagarfljót termina esta etapa de 633 km. La próxima expedición te lleva al norte si decidís continuar.';
 }else{
   const a=checkpoints[0],b=checkpoints.at(-1);
   a.desc='Egilsstaðir es tu punto de partida. Desde los fiordos orientales comienza la expedición de 767 km por volcanes, auroras, paisajes del norte y el camino de regreso a Reykjavík.';
   b.pista='Reykjavík vuelve a recibir a los viajeros del norte.';
   b.desc='¡Completaste Islandia Norte! 767 km virtuales entre fiordos, volcanes, auroras y sagas hasta Reykjavík. Fin de esta expedición.';
 }
 return {clave:e.clave,titulo:e.titulo,distanciaKm,capitulos,checkpoints};
}
// La malla calibrada contiene vértices exactos en cada checkpoint, incluido 633.
// Fallar si una versión futura cambia anclas en vez de fabricar nuevas coordenadas.
function recortarTrazaEtapa(ruta,lado){
 const e=etapa(lado);
 if(!Array.isArray(ruta)||ruta[0]?.km!==0||ruta.at(-1)?.km!==TOTAL)throw Error('Traza Islandia incompatible');
 const a=ruta.findIndex(p=>p.km===e.desde),b=ruta.findIndex(p=>p.km===e.hasta);
 if(a<0||b<=a)throw Error('Falta ancla de etapa');
 return ruta.slice(a,b+1).map(p=>({...p,km:p.km-e.desde}));
}
module.exports={CORTE,TOTAL,ETAPAS,crearHistoriaEtapa,recortarTrazaEtapa};
