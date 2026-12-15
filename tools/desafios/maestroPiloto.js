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
 // Preservar ajustes visuales acotados del manifiesto; nunca importar publicación/ruta/cámara.
 if(m.estilo && typeof m.estilo==='object'){
  const hex=v=>typeof v==='string'&&/^#[0-9a-fA-F]{6}$/.test(v);
  for(const seccion of ['paleta','pisos','atmosfera','luz']){
   const v=m.estilo[seccion];if(!v||typeof v!=='object'||Array.isArray(v))continue;
   const allowed=seccion==='paleta'?null:seccion==='pisos'?['inicioBosqueM','bosqueAlSurZ','lineaArbolesM','lineaNieveM','intensidadOtono','nieveBajaHaciaSurM']:seccion==='atmosfera'?['horizonte','medio','cenit','resplandor']:['colorSol','colorCielo','colorSuelo','colorRelleno','intensidadSol','intensidadHemi','intensidadRelleno','sombraMin'];
   for(const [k,value] of Object.entries(v)){
    if(allowed && !allowed.includes(k))continue;
    if(seccion==='paleta'&&!['estepa','turba','bosque','bosqueClaro','roca','pedrero','nieve','sombra','vega','lengaOtono','costa','fondoSomero','fondoProfundo'].includes(k))continue;
    if((seccion==='paleta'||seccion==='atmosfera'||k.startsWith('color'))?hex(value):(typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<100000)){
     clean.estilo[seccion]={...clean.estilo[seccion],[k]:value};
    }
   }
  }
  if(m.estilo.mar?.nivelM===0)clean.estilo.mar={nivelM:0};
  if(m.estilo.agua?.oceanoContinuo===true)clean.estilo.agua={oceanoContinuo:true,color:'#1A6C9A',opacidad:1,elevacionM:1.5};
  if(typeof m.estilo.exageracion==='number'&&m.estilo.exageracion>=1&&m.estilo.exageracion<=5)clean.estilo.exageracion=m.estilo.exageracion;
  if(typeof m.estilo.extensionKm==='number'&&m.estilo.extensionKm>=20&&m.estilo.extensionKm<=100)clean.estilo.extensionKm=m.estilo.extensionKm;
 }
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
