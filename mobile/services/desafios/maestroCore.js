'use strict';
// Contrato compartido entre editor móvil DEV y compilador local. No publica.
const PLANTILLAS={
 montana:{exageracion:2.3,extensionKm:80,pisos:{lineaArbolesM:2100,lineaNieveM:2900},paleta:{estepa:'#788363',bosque:'#35543c',roca:'#77736e',nieve:'#edf1f5'}},
 urbano:{exageracion:1.7,extensionKm:45,pisos:{lineaArbolesM:3400,lineaNieveM:6000},paleta:{estepa:'#879c65',bosque:'#397047',roca:'#82766c'}},
 salar:{exageracion:2.5,extensionKm:80,pisos:{inicioBosqueM:9999,lineaNieveM:5100},paleta:{estepa:'#e8e5df',turba:'#c8c0b4',bosque:'#ae967d',roca:'#816a5d'}},
 boreal:{exageracion:3.5,extensionKm:80,pisos:{lineaArbolesM:450,lineaNieveM:340},paleta:{estepa:'#c5d4e1',bosque:'#849da9',roca:'#8799af',nieve:'#f0f7fb'},atmosfera:{aurora:true,horizonte:'#436079',medio:'#102a46',cenit:'#07142d',resplandor:'#567e9e'}},
 costa:{exageracion:2.6,extensionKm:85,mar:{nivelM:0},agua:{oceanoContinuo:true,color:'#286178',opacidad:1,elevacionM:1.5}},
 fantasia:{exageracion:3.1,extensionKm:65}
};
const PILOTOS=[
 ['El Chaltén',122,'ElChaltenPrueba','montana'],['Aconcagua',125,'AconcaguaPrueba','montana'],['Salar de Uyuni',143,'UyuniPrueba','salar'],['Medellín',52,'MedellinPrueba','urbano'],['Noruega',274,'NoruegaPrueba','boreal'],['Finlandia',61,'FinlandiaPrueba','boreal'],['Dolomitas',118,'DolomitasPrueba','montana'],['Brújula de Korva',51,'BrujulaPrueba','fantasia']
];
const cpVacio=(id='')=>({id,nombre:'',km:'',lat:'',lon:'',pista:'',desc:'',fuente:'',ficcion:false});
function nuevoBorrador(plantilla='montana'){
 return {version:1,clave:'',nombre:'',pais:'',distanciaKm:'',plantilla,fuente:'',licencia:'',trazaRevisada:false,checkpoints:[{...cpVacio('inicio'),km:'0'},cpVacio('meta')]};
}
const num=v=>typeof v==='number'?v:typeof v==='string'&&v.trim()!==''?Number(v.replace(',','.')):NaN;
const txt=v=>typeof v==='string'?v.trim():'';
const url=v=>/^https?:\/\/[^\s]+$/i.test(txt(v));
function validarBorrador(b){
 const errores=[];const total=num(b?.distanciaKm),fantasia=b?.plantilla==='fantasia';
 if(!b||b.version!==1)return ['Formato de borrador inválido.'];
 if(!/^[a-z][a-z0-9_]{1,39}$/.test(txt(b.clave)))errores.push('Clave: 2–40 caracteres, minúsculas, números y guion bajo.');
 if(!txt(b.nombre)||!txt(b.pais))errores.push('Completá nombre y país (o universo ficticio).');
 if(!Number.isFinite(total)||total<=0||total>50000)errores.push('Distancia virtual inválida.');
 if(!Object.prototype.hasOwnProperty.call(PLANTILLAS,b.plantilla))errores.push('Elegí un estilo.');
 if(!fantasia&&(!url(b.fuente)||!txt(b.licencia)||b.trazaRevisada!==true))errores.push('Ruta real: fuente HTTPS/HTTP, licencia y revisión humana necesarias.');
 const cps=b.checkpoints;
 if(!Array.isArray(cps)||cps.length<2||cps.length>100)return [...errores,'Se necesitan entre 2 y 100 checkpoints.'];
 const ids=new Set();let anterior=-Infinity;
 cps.forEach((cp,i)=>{
  const n=i+1,k=num(cp?.km),id=txt(cp?.id);
  if(!/^[a-z][a-z0-9_]{0,39}$/.test(id)||ids.has(id))errores.push('Hito '+n+': clave válida y única.');ids.add(id);
  if(!txt(cp?.nombre)||!txt(cp?.pista)||txt(cp?.desc).length<45)errores.push('Hito '+n+': nombre, pista e historia de al menos 45 caracteres.');
  if(!Number.isFinite(k)||k<0||k>total||k<=anterior)errores.push('Hito '+n+': kilometraje creciente dentro del recorrido.');anterior=k;
  if(!fantasia){const lat=num(cp?.lat),lon=num(cp?.lon);if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>89||Math.abs(lon)>180)errores.push('Hito '+n+': coordenadas WGS84 válidas.');
   if(!url(cp?.fuente))errores.push('Hito '+n+': fuente factual obligatoria (aunque incluya ficción etiquetada).');}
 });
 if(cps[0]?.id!=='inicio'||num(cps[0]?.km)!==0||cps.at(-1)?.id!=='meta'||num(cps.at(-1)?.km)!==total)errores.push('Inicio en km 0 y meta exactamente en la distancia total.');
 return errores;
}
function exportarManifiesto(b){
 const errores=validarBorrador(b);if(errores.length)throw Error(errores.join('\n'));
 const fantasia=b.plantilla==='fantasia',estilo=PLANTILLAS[b.plantilla];
 return {versionMaestro:1,clave:txt(b.clave),nombre:txt(b.nombre),pais:txt(b.pais),distanciaKm:num(b.distanciaKm),mundoFicticio:fantasia,plantilla:b.plantilla,
  checkpoints:b.checkpoints.map(cp=>({id:txt(cp.id),nombre:txt(cp.nombre),km:num(cp.km),kmFisico:num(cp.km),pista:txt(cp.pista),desc:txt(cp.desc),...(fantasia?{}:{lat:num(cp.lat),lon:num(cp.lon),fuentes:[txt(cp.fuente)]}),ficcion:fantasia||cp.ficcion===true})),
  recorrido:fantasia?{tipo:'universo ficticio original',verificado:false}:{verificado:true,fuenteGpxGeojson:txt(b.fuente),licencia:txt(b.licencia),tipo:'referencia virtual; no navegación'},
  estilo:{...estilo,atmosfera:{sinNiebla:true,fusionBordeKm:12,...estilo.atmosfera},camara:{elevacionMinGrados:37,elevacionMaxGrados:82,azimutMaxGrados:null,zoomMin:.52,zoomMax:1.12,radioPan:1.45,protegerTerreno:true}},
  publicado:false};
}
module.exports={PLANTILLAS,PILOTOS,cpVacio,nuevoBorrador,validarBorrador,exportarManifiesto};
