'use strict';
// Hornea diorama de TEST con elevación real; NO escribe en mobile ni en Supabase.
const fs=require('node:fs'),path=require('node:path');
const {exportar}=require('./compilarGeografia');
const {prepararEscena3D,adjuntarRelieve}=require('./prepararEscena3D');
const {cargarDEM,combinarDEM}=require('./leerDEM');
const {construirDatosDiorama}=require('../../mobile/services/mapa3d/terrenoCore');
const {serializarDiorama,deserializarDiorama}=require('../../mobile/services/mapa3d/horneadoCore');

function hornearReal(manifestPath,geoPath,demPath,destino,regionalPath){
 const salida=path.resolve(destino);
 const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
 const feature=JSON.parse(fs.readFileSync(geoPath,'utf8'));
 const geografia=exportar(manifest,feature,salida);
 if(Math.abs(geografia.resumen.kmGeograficos-manifest.kmGeograficos)>.05)throw Error('Distancia geográfica inesperada');
 const completo=true;
 const escena=prepararEscena3D(manifest,geografia,{resolucionKm:manifest.estilo.resolucionKm??.16});
 escena.pisos={...escena.pisos,...manifest.estilo.pisos};
 escena.paleta={...escena.paleta,...manifest.estilo.paleta};
 escena.exageracion=manifest.estilo.exageracion;
 escena.luz={...escena.luz,solDir:[.45,1,.35],sombraMin:.94,alcanceSombraKm:2,radioOclusionKm:.55,intensidadSol:1.5,intensidadHemi:1.8,intensidadRelleno:1.0,colorSuelo:'#788a83',...manifest.estilo.luz};
 const data=JSON.parse(fs.readFileSync(demPath,'utf8'));
 // Usar el DEM disponible como contexto real, con reserva para la proyección.
 const l=escena.limitesKm;
 const regional=regionalPath?JSON.parse(fs.readFileSync(regionalPath,'utf8')):null;
 const cobertura=regional||data;
 const disponible=Math.min(l.minX-cobertura.minX,cobertura.maxX-l.maxX,l.minZ-cobertura.minZ,cobertura.maxZ-l.maxZ);
 if(disponible<3)throw Error('DEM sin margen suficiente para el diorama');
 escena.mundo={extensionKm:Math.min(manifest.estilo.extensionKm??27,disponible-2),crecimiento:1.3,
   pasoContextoKm:completo?.85:1.25,radioContextoKm:regional?24:completo?42:32,...(regional?{crecimientoLejano:1.22}:{})};
 escena.atmosfera={...escena.atmosfera,bordePorProfundidad:true,cerca:1.1,lejos:2.4,...(completo?{fusionBordeKm:12,horizonte:'#a0b3bc'}:{})};
 if(manifest.estilo.mar){escena.mar=manifest.estilo.mar;escena.agua={...escena.agua,...manifest.estilo.agua};escena.corredor={...escena.corredor,respetarAgua:true};}
 escena.atmosfera={...escena.atmosfera,...manifest.estilo.atmosfera};
 const baseDEM=regional?combinarDEM(data,regional,escena.centro):cargarDEM(demPath,escena.centro);
 const relieve=manifest.estilo.mar ? (x,z)=>{const r=baseDEM(x,z);return r.h<=0 ? {h:Math.min(-1,r.h),agua:0} : r;} : baseDEM;
 const conDEM=adjuntarRelieve(escena,relieve);
 const altura=relieve(0,0).h;
 escena.camara={...escena.camara,elevacionGrados:completo?65:58,distancia:completo?15:10.5,...(completo?{azimutGrados:180,elevacionMinGrados:42,elevacionMaxGrados:82,zoomMin:.62,zoomMax:1.23,protegerTerreno:true}:{}),objetivo:[0,altura/1000*escena.exageracion/escena.kmPorUnidad+.15,0],...manifest.estilo.camara};
 // Cámara DEM específica para Santorini: paisaje de la caldera en vista oblicua.
 // Sin cambios de ruta, kilómetros ni controles del visor.
 if(manifest.clave==='santorini'){
  escena.camara={...escena.camara,elevacionGrados:56,azimutGrados:204,distancia:11.9};
 }
 if(escena.atmosfera.aurora){escena.etiquetasSeparadas=true;escena.etiquetaFinal=true;}
 const dibujado=construirDatosDiorama({...conDEM,luz:escena.luz,paleta:escena.paleta});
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
  ...(regional?{relieveRegional:{teselas:regional.tiles.length,resolucionGrilla:[regional.nx,regional.nz],fuente:regional.source}}:{}),
  escenaHorneada:true,contextoRealKm:escena.mundo.extensionKm,cuadricula3D:[pack.nx,pack.nz],
  vertices3D:roundtrip.ruta.length,
  kmMeta:roundtrip.ruta.at(-1).km,
  publicado:false,avisos:[
   'Escena experimental con checkpoints geográficos; solo piloto.',
   'Ruta cartográfica: '+geografia.resumen.kmGeograficos+' km; objetivo virtual '+manifest.distanciaKm+' km.',
   'Los datos DEM públicos no sustituyen cartografía de precisión ni navegación.',
   'La aplicación y los usuarios existentes no fueron modificados.'
  ]
 };
 fs.writeFileSync(path.join(salida,'reporte_dem_real.json'),JSON.stringify(reporte,null,2)+'\n');
 return reporte;
}
if(require.main===module){
 const [manifest,geo,dem,out,regional]=process.argv.slice(2);
 if(!manifest||!geo||!dem||!out)throw Error('Uso: node tools/desafios/hornearDEMDesafio.js manifest.json ruta.geojson dem.json carpeta/');
 console.log(JSON.stringify(hornearReal(manifest,geo,dem,out,regional),null,2));
}
module.exports={hornearReal};
