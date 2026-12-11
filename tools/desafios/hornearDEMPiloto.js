'use strict';
// Hornea diorama de TEST con elevación real; NO escribe en mobile ni en Supabase.
const fs=require('node:fs'),path=require('node:path');
const {compilarMuestra}=require('./probarTrazaOSM');
const {prepararEscena3D,adjuntarRelieve}=require('./prepararEscena3D');
const {cargarDEM}=require('./leerDEM');
const {construirDatosDiorama}=require('../../mobile/services/mapa3d/terrenoCore');
const {serializarDiorama,deserializarDiorama}=require('../../mobile/services/mapa3d/horneadoCore');

function hornearReal(geoPath,demPath,destino){
 const salida=path.resolve(destino),geografia=compilarMuestra(geoPath,salida);
 const manifest={
  clave:'chalten_muestra_osm',nombre:'El Chaltén · prototipo técnico Laguna de los Tres',
  pais:'Argentina',distanciaKm:127,
  checkpoints:geografia.hitos.map((h,i)=>({
   id:h.id,nombre:'Marcador técnico '+i,
   lat:geografia.trazado.puntos[h.indice][0],
   lon:geografia.trazado.puntos[h.indice][1],
   kmFisico:geografia.ruta[h.indice].km
  }))
 };
 const escena=prepararEscena3D(manifest,geografia,{resolucionKm:.42});
 // La fuente DEM cubre recorrido + 7 km: limitar la región de dibujo.
 escena.mundo={extensionKm:2,crecimiento:1.3};
 escena.luz={...escena.luz,alcanceSombraKm:2,radioOclusionKm:1.2};
 const data=JSON.parse(fs.readFileSync(demPath,'utf8'));
 const relieve=cargarDEM(demPath,escena.centro);
 const conDEM=adjuntarRelieve(escena,relieve);
 const altura=relieve(0,0).h;
 const dibujado=construirDatosDiorama(conDEM);
 const pack=serializarDiorama(dibujado);
 const roundtrip=deserializarDiorama(conDEM,pack);
 if(pack.version!==2||roundtrip.ruta.length<2)throw Error('Horneado 3D inválido');
 if(roundtrip.ruta.at(-1).km!==127)throw Error('Meta virtual incorrecta en horneado');
 fs.writeFileSync(path.join(salida,'horneado3d.js'),
  '// TEST con DEM Mapzen. Sin aprobación visual o de uso comercial.\nmodule.exports = '+JSON.stringify(pack)+';\n');
 const reporte={
  geografia:geografia.resumen,relieve:{
   proveedor:data.source,teselas:data.tiles.length,resolucionGrilla:[data.nx,data.nz],
   elevacionCentroM:Math.round(altura),licenciaAtribucion:data.attribution,
   limMin:data.heightsM.reduce((x,y)=>Math.min(x,y),Infinity),
   limMax:data.heightsM.reduce((x,y)=>Math.max(x,y),-Infinity)
  },
  escenaHorneada:true,cuadricula3D:[pack.nx,pack.nz],
  vertices3D:roundtrip.ruta.length,
  kmMeta:roundtrip.ruta.at(-1).km,
  publicado:false,avisos:[
   'Escena experimental con marcadores técnicos, no se integró en la app.',
   'La ruta OSM real mide 11,25 km: 127 km es distancia virtual de prueba.',
   'Los datos DEM públicos no sustituyen cartografía de precisión ni navegación.',
   'La aplicación y los usuarios existentes no fueron modificados.'
  ]
 };
 fs.writeFileSync(path.join(salida,'reporte_dem_real.json'),JSON.stringify(reporte,null,2)+'\n');
 return reporte;
}
if(require.main===module){
 const [geo,dem,out]=process.argv.slice(2);
 if(!geo||!dem||!out)throw Error('Uso: node tools/desafios/hornearDEMPiloto.js ruta.geojson dem.json carpeta/');
 console.log(JSON.stringify(hornearReal(geo,dem,out),null,2));
}
module.exports={hornearReal};
