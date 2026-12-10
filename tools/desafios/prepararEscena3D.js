'use strict';
// Metadatos compatibles con terrenoCore de Korva para un recorrido geográfico.
// NO genera terreno ficticio: exige DEM auditado al hornear para cualquier mapa real.
const { crearProyeccion }=require('../../mobile/services/mapa3d/terrenoCore');
const estilo=require('../../mobile/services/mapa3d/escenas/monteFuji');

function prepararEscena3D(manifest,geografia,opciones={}){
 if(!geografia?.ruta?.length||!geografia.trazado?.puntos?.length)throw Error('Falta traza geográfica');
 if(!geografia.trazado?.fuente?.licencia)throw Error('Falta licencia del trazado');
 const puntos=geografia.trazado.puntos;
 const centro={lat:(Math.min(...puntos.map(p=>p[0]))+Math.max(...puntos.map(p=>p[0])))/2,
               lon:(Math.min(...puntos.map(p=>p[1]))+Math.max(...puntos.map(p=>p[1])))/2};
 const proyeccion=crearProyeccion(centro);
 const coordenadas=puntos.map(([lat,lon])=>proyeccion.aKm(lat,lon));
 const minX=Math.min(...coordenadas.map(p=>p.x)),maxX=Math.max(...coordenadas.map(p=>p.x));
 const minZ=Math.min(...coordenadas.map(p=>p.z)),maxZ=Math.max(...coordenadas.map(p=>p.z));
 const ancho=Math.max(maxX-minX,maxZ-minZ);
 const pad=Math.max(2,ancho*.13),kmPorUnidad=Math.max(2,ancho/9);
 return {
  id:manifest.clave,distanciaKm:manifest.distanciaKm,
  presentacion:{eyebrow:manifest.pais.toUpperCase()+' · DESAFÍO VIRTUAL',
     titulo:manifest.nombre},
  semilla:Math.abs([...manifest.clave].reduce((a,x)=>Math.imul(a,31)+x.charCodeAt(0)|0,2027)),
  centro,
  limitesKm:{minX:minX-pad,maxX:maxX+pad,minZ:minZ-pad,maxZ:maxZ+pad},
  resolucionKm:opciones.resolucionKm||Math.max(.25,Math.min(1.25,ancho/65)),
  mundo:{extensionKm:Math.max(35,ancho*1.5),crecimiento:1.25},
  kmPorUnidad,exageracion:3,pasoRutaKm:Math.max(.1,ancho/120),
  elevacionRutaUnidades:.02,
  ruta:geografia.ruta,perfilRuta:'terreno',
  corredor:{planoKm:.18,paredM:250,potencia:1.7,suavizadoM:35,suavizadoPerfilKm:.3},
  aguas:[],
  relieve:{requiereReal:true,masas:[],picos:[],fajas:[],colinas:{base:0,amp:0}},
  pisos:{...estilo.pisos,lineaArbolesM:manifest.clave==='aconcagua'?3500:950,
    lineaNieveM:manifest.clave==='aconcagua'?4600:1250},
  paleta:{...estilo.paleta},
  luz:{...estilo.luz,alcanceSombraKm:Math.max(3,Math.min(12,ancho/3))},
  camara:{...estilo.camara,objetivo:[0,.1,0],elevacionGrados:42,
    azimutGrados:30,distancia:Math.max(9,ancho/kmPorUnidad*1.2)},
  atmosfera:{...estilo.atmosfera},agua:{...estilo.agua},
  etiquetas:manifest.checkpoints.map(cp=>({
    id:cp.id,texto:cp.nombre,lat:cp.lat,lon:cp.lon,tipo:'hito'
  })),
  mapaNoNavegable:true
 };
}
function adjuntarRelieve(escena,muestrear){
 if(typeof muestrear!=='function')throw Error('El mapa 3D necesita un DEM verificado y una función muestrear');
 return {...escena,relieve:{...escena.relieve,real:{muestrear}}};
}
module.exports={prepararEscena3D,adjuntarRelieve};
