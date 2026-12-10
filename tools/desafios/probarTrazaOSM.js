'use strict';
// Smoke test técnico: prueba un recorrido OSM real con hitos por posición de
// vértices. Son MARCADORES DE TEST, no checkpoints narrativos listos para publicar.
const fs=require('node:fs'),path=require('node:path');
const { compilarGeografia,exportar }=require('./compilarGeografia');
const { prepararEscena3D }=require('./prepararEscena3D');
function compilarMuestra(archivo,salida){
 const feature=JSON.parse(fs.readFileSync(archivo,'utf8'));
 const p=feature?.properties,coords=feature?.geometry?.coordinates;
 if(!p||p.license!=='ODbL 1.0'||!p.source?.startsWith('https://www.openstreetmap.org/relation/'))
   throw Error('Se requiere una relación OSM pública y atribuida');
 if(!Array.isArray(coords)||coords.length<100)throw Error('Traza OSM insuficiente');
 const kmVirtuales=127;
 const etapas=[0,.25,.5,.75,1];
 const checkpoints=etapas.map((etapa,i)=>{
  const index=Math.round((coords.length-1)*etapa),[lon,lat]=coords[index];
  return {id:'prueba_'+i,nombre:'Marcador técnico '+i,lat,lon,
    kmFisico:i===4?kmVirtuales:Math.round(kmVirtuales*etapa*100)/100,
    pista:'No publicable',desc:'Marcador de integración geográfica, no hito oficial',
    fuentes:[p.source]};
 });
 const manifest={clave:'chalten_muestra_osm',nombre:'El Chaltén · prueba técnica OSM',
  pais:'Argentina',distanciaKm:kmVirtuales,checkpoints,
  recorrido:{verificado:true,fuenteGpxGeojson:p.source,licencia:p.license,
    tipo:'ruta OSM, representación virtual sin navegación'}};
 const c=exportar(manifest,feature,salida);
 const escena=prepararEscena3D(manifest,c);
 fs.writeFileSync(path.join(salida,'escena3d.js'),
   '// BORRADOR DE PRUEBA: no usar en app sin DEM ni aprobación.\nmodule.exports = '+JSON.stringify(escena,null,2)+';\n');
 fs.writeFileSync(path.join(salida,'informe_integracion.json'),JSON.stringify({
   ...c.resumen,origen:p.source,trackOSM:p.route_name,recorridoPublicable:false,
   mapa2dGenerado:true,escena3dGenerada:true,relieveRealDisponible:false,
   mapa3dHorneado:false,checkpointsNarrativosVerificados:false
 },null,2));
 return c;
}
if(require.main===module){
 const [archivo,salida]=process.argv.slice(2);
 if(!archivo||!salida)throw Error('Uso: node tools/desafios/probarTrazaOSM.js entrada.geojson salida/');
 console.log(JSON.stringify(compilarMuestra(archivo,salida).resumen,null,2));
}
module.exports={compilarMuestra};
