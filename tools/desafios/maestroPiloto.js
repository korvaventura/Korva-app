'use strict';
// Entrada única para nuevos pilotos, sin red ni producción.
// Real: manifiesto exportado + GPX/GeoJSON auditado + DEM fino (+ DEM regional).
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {compilarGeografia,gpxPuntos}=require('./compilarGeografia');
const {hornearReal}=require('./hornearDEMDesafio');
const {deserializarDiorama}=require('../../mobile/services/mapa3d/horneadoCore');
const {validarBorrador,exportarManifiesto}=require('../../mobile/services/desafios/maestroCore');
function prepararManifest(m,geo){
 if(m?.versionMaestro!==1||m.mundoFicticio||m.plantilla==='fantasia')throw Error('El compilador real exige un manifiesto real v1. La ficción requiere escena propia.');
 const b={version:1,clave:m.clave,nombre:m.nombre,pais:m.pais,distanciaKm:m.distanciaKm,plantilla:m.plantilla,fuente:m.recorrido?.fuenteGpxGeojson,licencia:m.recorrido?.licencia,trazaRevisada:m.recorrido?.verificado,checkpoints:m.checkpoints?.map(cp=>({...cp,fuente:cp.fuentes?.[0]}))};
 const errores=validarBorrador(b);if(errores.length)throw Error(errores.join('\n'));
 const clean=exportarManifiesto(b);
 // Conservar exclusivamente los ajustes visuales declarativos permitidos.
 // Nunca importar flags de publicación, geometría, ruta, checkpoints ni cámara:
 // la cámara validada mantiene los controles del visor genérico.
 if(m.estilo && typeof m.estilo==='object'){
  const esHex=v=>typeof v==='string'&&/^#[0-9a-fA-F]{6}$/.test(v);
  for(const seccion of ['paleta','pisos','luz','atmosfera']){
   const extras=m.estilo[seccion];
   if(!extras||typeof extras!=='object'||Array.isArray(extras))continue;
   if(seccion==='paleta'){
    for(const [k,v] of Object.entries(extras))if(esHex(v)&&Object.prototype.hasOwnProperty.call(clean.estilo.paleta,k))clean.estilo.paleta[k]=v;
   } else if(seccion==='pisos'){
    for(const [k,v] of Object.entries(extras))if(typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<100000)clean.estilo.pisos[k]=v;
   } else if(seccion==='luz'){
    const vals={};
    for(const [k,v] of Object.entries(extras))if(['colorSol','colorCielo','colorSuelo','colorRelleno'].includes(k)&&esHex(v))vals[k]=v;
    else if(['intensidadSol','intensidadHemi','intensidadRelleno','sombraMin'].includes(k)&&typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=5)vals[k]=v;
    clean.estilo.luz={...(clean.estilo.luz||{}),...vals};
   } else {
    for(const [k,v] of Object.entries(extras))if(['horizonte','medio','cenit','resplandor'].includes(k)&&esHex(v))clean.estilo.atmosfera[k]=v;
   }
  }
 }
 // Exageración del relieve: límite deliberado, sin cambiar km ni DEM.
 if(typeof m.estilo?.exageracion==='number'&&m.estilo.exageracion>=1&&m.estilo.exageracion<=5)clean.estilo.exageracion=m.estilo.exageracion;
 const g=compilarGeografia(clean,geo);
 const pts=g.trazado.puntos;let minLat=90,maxLat=-90,minLon=180,maxLon=-180;
 for(const [lat,lon] of pts){minLat=Math.min(minLat,lat);maxLat=Math.max(maxLat,lat);minLon=Math.min(minLon,lon);maxLon=Math.max(maxLon,lon);}
 if(maxLon-minLon>180)throw Error('Cruce antimeridiano: necesita preparación específica.');
 const ancho=Math.max((maxLat-minLat)*111.2,(maxLon-minLon)*111.2*Math.cos((maxLat+minLat)*Math.PI/360));
 clean.estilo.resolucionKm=Math.max(.10,ancho/150);
 return {...clean,kmGeograficos:g.trazado.totalRealKm,checkpoints:clean.checkpoints.map((cp,i)=>({...cp,indice:g.hitos[i].indice,lat:g.trazado.puntos[g.hitos[i].indice][0],lon:g.trazado.puntos[g.hitos[i].indice][1]}))};
}
function empaquetar(escena,horneado,checkpoints,destino,credito){
 const d=deserializarDiorama(escena,horneado);
 assert.ok(d.ruta.length>=2&&Number.isFinite(escena.distanciaKm)&&escena.distanciaKm>0);
 assert.equal(d.ruta[0].km,0);assert.equal(d.ruta.at(-1).km,escena.distanciaKm);
 assert.ok(checkpoints.length>=2&&checkpoints[0].id==='inicio'&&checkpoints.at(-1).id==='meta');
 assert.equal(checkpoints[0].kmFisico,0);assert.equal(checkpoints.at(-1).kmFisico,escena.distanciaKm);
 assert.ok(checkpoints.every((cp,i)=>Number.isFinite(cp.kmFisico)&&(!i||cp.kmFisico>checkpoints[i-1].kmFisico)));
 fs.mkdirSync(destino,{recursive:true});
 const archivo=path.join(destino,'pruebaMaestroDatos.js');
 fs.writeFileSync(archivo,'// PILOTO DEV. No publicar.\nmodule.exports = '+JSON.stringify({escena:{...escena,etiquetasCompactas:true,etiquetasSeparadas:true,etiquetaFinal:true},horneado,checkpoints,credito})+';\n');
 return archivo;
}
function compilarReal(manifestFile,trazaFile,demFile,destino,regional){
 const out=path.resolve(destino);fs.mkdirSync(out,{recursive:true});
 const raw=fs.readFileSync(trazaFile,'utf8');
 const geo=trazaFile.toLowerCase().endsWith('.gpx')?{type:'LineString',coordinates:gpxPuntos(raw).map(([lat,lon])=>[lon,lat])}:JSON.parse(raw);
 const m=prepararManifest(JSON.parse(fs.readFileSync(manifestFile,'utf8')),geo);
 const mp=path.join(out,'manifest.validado.json'),gp=path.join(out,'recorrido.validado.geojson');
 fs.writeFileSync(mp,JSON.stringify(m,null,2));fs.writeFileSync(gp,JSON.stringify(geo));
 hornearReal(mp,gp,demFile,out,regional);
 const escena=require(path.join(out,'escena3d.js')),pack=require(path.join(out,'horneado3d.js'));
 const archivo=empaquetar({...escena,id:'maestro_'+escena.id},pack,m.checkpoints,out,m.recorrido.licencia+' · DEM Mapzen / Tilezen · piloto no navegable');
 return {archivo,km:m.distanciaKm,kmGeograficos:m.kmGeograficos,publicado:false};
}
if(require.main===module){
 const args=process.argv.slice(2);
 if(args[0]==='--banco'){
   const out=path.resolve(args[1]||'/tmp/maestro');
   const {hornear}=require('./hornearBrujula');const d=hornear(out);
   console.log(empaquetar(d.escena,d.horneado,d.checkpoints,out,'Universo ficticio original · ejemplo de visor genérico'));
 }else{
   if(args.length<4)throw Error('Uso: node tools/desafios/maestroPiloto.js manifiesto.json traza.geojson|gpx dem.json salida/ [regional.dem.json]');
   console.log(JSON.stringify(compilarReal(...args),null,2));
 }
}
module.exports={prepararManifest,empaquetar,compilarReal};
