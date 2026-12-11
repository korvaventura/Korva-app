'use strict';
// Hornea diorama de TEST con elevación real; NO escribe en mobile ni en Supabase.
const fs=require('node:fs'),path=require('node:path');
const {exportar}=require('./compilarGeografia');
const {prepararEscena3D,adjuntarRelieve}=require('./prepararEscena3D');
const {cargarDEM}=require('./leerDEM');
const {construirDatosDiorama}=require('../../mobile/services/mapa3d/terrenoCore');
const {serializarDiorama,deserializarDiorama}=require('../../mobile/services/mapa3d/horneadoCore');

function hornearReal(geoPath,demPath,destino){
 const salida=path.resolve(destino);
 const feature=JSON.parse(fs.readFileSync(geoPath,'utf8'));
 const completo=Array.isArray(feature.properties?.visits);
 const geografia=completo?exportar(require('./chalten/manifest.json'),feature,salida):require('./probarTrazaOSM').compilarMuestra(geoPath,salida);
 const manifest=completo?require('./chalten/manifest.json'):{
  clave:'chalten_muestra_osm',nombre:'El Chaltén · prototipo técnico Laguna de los Tres',pais:'Argentina',distanciaKm:127,
  checkpoints:geografia.hitos.map((a,i)=>({id:a.id,nombre:'Marcador técnico '+i,lat:geografia.trazado.puntos[a.indice][0],lon:geografia.trazado.puntos[a.indice][1],kmFisico:geografia.ruta[a.indice].km}))
 };
 if(completo&&Math.abs(geografia.resumen.kmGeograficos-121.274)>.05)throw Error('Distancia geográfica inesperada');
 const escena=prepararEscena3D(manifest,geografia,{resolucionKm:completo?.16:.26});
 // Experimento SOLO para El Chaltén: los colores se hornean, por lo tanto
 // NO alcanza con cambiar la paleta en el visor una vez generado el terreno.
 // Ajustar aquí primero; solo extraer una base reutilizable si el render mejora.
 escena.pisos={
   ...escena.pisos,
   inicioBosqueM:0, bosqueAlSurZ:-999,
   lineaArbolesM:1100, lineaNieveM:2050,
   nieveBajaHaciaSurM:0,intensidadOtono:.15
 };
 escena.paleta={
   ...escena.paleta,
   estepa:'#586b5d',turba:'#526459',bosque:'#254f3a',
   bosqueClaro:'#40765b',lengaOtono:'#987552',
   pedrero:'#757977',roca:'#585f67',nieve:'#e9f0f3',
   costa:'#647577',vega:'#6a8564',sombra:'#aab6c0'
 };
 escena.luz={
   ...escena.luz,
   solDir:[.65,.9,.3],sombraMin:.84,
   alcanceSombraKm:2,radioOclusionKm:.55,
   intensidadSol:1.5,intensidadHemi:1.45,intensidadRelleno:.7,colorSuelo:'#788a83'
 };
 escena.exageracion=completo?2.5:3.5;
 if(completo){escena.luz={...escena.luz,sombraMin:.94,intensidadHemi:1.8,intensidadRelleno:1.0,solDir:[.45,1,.35]};escena.paleta={...escena.paleta,sombra:'#dce3e6',bosque:'#355943',bosqueClaro:'#587c56'};}
 // La cobertura DEM es finita: no extrapolar terreno ni crear una falsa cordillera.
 // El visor controla el encuadre y la niebla, sin mover el relieve real.
 const data=JSON.parse(fs.readFileSync(demPath,'utf8'));
 // Usar el DEM disponible como contexto real, con reserva para la proyección.
 const l=escena.limitesKm;
 const disponible=Math.min(l.minX-data.minX,data.maxX-l.maxX,l.minZ-data.minZ,data.maxZ-l.maxZ);
 if(disponible<3)throw Error('DEM sin margen suficiente para el diorama');
 escena.mundo={extensionKm:Math.min(27,disponible-2),crecimiento:1.3,
   pasoContextoKm:completo?.85:1.25,radioContextoKm:completo?42:32};
 escena.atmosfera={...escena.atmosfera,bordePorProfundidad:true,cerca:1.1,lejos:2.4,...(completo?{fusionBordeKm:12,horizonte:'#a0b3bc'}:{})};
 const baseDEM=cargarDEM(demPath,escena.centro);
 const relieve=completo?require('./chalten/aguaReal').conAgua(baseDEM,escena.centro):baseDEM;
 const conDEM=adjuntarRelieve(escena,relieve);
 const altura=relieve(0,0).h;
 escena.camara={...escena.camara,elevacionGrados:completo?65:58,distancia:completo?15:10.5,...(completo?{azimutGrados:180,elevacionMinGrados:42,elevacionMaxGrados:82,zoomMin:.62,zoomMax:1.23,protegerTerreno:true}:{}),objetivo:[0,altura/1000*escena.exageracion/escena.kmPorUnidad+.15,0]};
 const dibujado=construirDatosDiorama(conDEM);
 const pack=serializarDiorama(dibujado);
 const roundtrip=deserializarDiorama(conDEM,pack);
 if(pack.version!==2||roundtrip.ruta.length<2)throw Error('Horneado 3D inválido');
 if(roundtrip.ruta.at(-1).km!==manifest.distanciaKm)throw Error('Meta virtual incorrecta en horneado');
 fs.writeFileSync(path.join(salida,'horneado3d.js'),
  '// TEST con DEM Mapzen. Sin aprobación visual o de uso comercial.\nmodule.exports = '+JSON.stringify(pack)+';\n');
 // El visor debe usar exactamente los metadatos del horneado, no la escena
 // preliminar de compilarMuestra (que tenía cámara, luces y escala distintas).
 fs.writeFileSync(path.join(salida,'escena3d.js'),
  '// TEST: metadatos de la escena realmente horneada.\nmodule.exports = '+JSON.stringify(escena,null,2)+';\n');
 const reporte={
  geografia:geografia.resumen,relieve:{
   proveedor:data.source,teselas:data.tiles.length,resolucionGrilla:[data.nx,data.nz],
   elevacionCentroM:Math.round(altura),licenciaAtribucion:data.attribution,
   limMin:data.heightsM.reduce((x,y)=>Math.min(x,y),Infinity),
   limMax:data.heightsM.reduce((x,y)=>Math.max(x,y),-Infinity)
  },
  escenaHorneada:true,contextoRealKm:escena.mundo.extensionKm,cuadricula3D:[pack.nx,pack.nz],
  vertices3D:roundtrip.ruta.length,
  kmMeta:roundtrip.ruta.at(-1).km,
  publicado:false,avisos:[
   'Escena experimental con checkpoints geográficos; solo piloto.',
   'Ruta OSM: '+geografia.resumen.kmGeograficos+' km; objetivo virtual '+manifest.distanciaKm+' km.',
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
