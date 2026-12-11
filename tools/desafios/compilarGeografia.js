'use strict';
// Compilador puro y reproducible de geografía para desafíos Korva.
// Recibe una traza REAL (GeoJSON LineString / GPX) con procedencia declarada.
// NO descarga rutas, inventa conexiones, modifica producción ni publica escenas.
const fs=require('node:fs');
const path=require('node:path');
const R=6371.0088;
const rad=x=>x*Math.PI/180;
const num=x=>typeof x==='number'&&Number.isFinite(x);
const valido=p=>Array.isArray(p)&&p.length>=2&&num(p[0])&&num(p[1])&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180;
function km(a,b){
 const dlat=rad(b[0]-a[0]),dlon=rad(b[1]-a[1]);
 const x=Math.sin(dlat/2)**2+Math.cos(rad(a[0]))*Math.cos(rad(b[0]))*Math.sin(dlon/2)**2;
 return 2*R*Math.asin(Math.min(1,Math.sqrt(x)));
}
function geojsonLineas(data){
 let geometry=data?.type==='Feature'?data.geometry:data?.type==='FeatureCollection'?data.features?.[0]?.geometry:data;
 if(!geometry) throw Error('GeoJSON sin geometría');
 if(geometry.type!=='LineString')throw Error('Se admite solo LineString continuo: MultiLineString requiere seleccionar y unir trazas verificadas');
 if(!Array.isArray(geometry.coordinates)||geometry.coordinates.length<2)throw Error('LineString sin vértices suficientes');
 return geometry.coordinates.map((p,i)=>{
   const ll=[p[1],p[0]];
   if(!valido(ll))throw Error('Coordenada WGS84 inválida en '+i);
   return ll;
 });
}
function gpxPuntos(xml){
 if(typeof xml!=='string'||!/<gpx\b/i.test(xml)) throw Error('GPX inválido');
 const segmentos=[...xml.matchAll(/<trkseg\b[^>]*>([\s\S]*?)<\/trkseg>/gi)];
 if(segmentos.length>1) throw Error('GPX con varios segmentos: unir solo tras verificar continuidad');
 const text=segmentos.length===1?segmentos[0][1]:xml;
 const tags=[...text.matchAll(/<(?:trkpt|rtept)\b([^>]*?)(?:\/>|>)/gi)];
 if(tags.length<2)throw Error('GPX sin track/ruta con puntos');
 return tags.map((m,i)=>{
   const lat=m[1].match(/\blat\s*=\s*["']([^"']+)["']/i);
   const lon=m[1].match(/\blon\s*=\s*["']([^"']+)["']/i);
   const p=[Number(lat?.[1]),Number(lon?.[1])];
   if(!valido(p))throw Error('GPX con coordenada inválida en '+i);
   return p;
 });
}
function distancias(puntos, maxSaltoKm=2.5){
 let total=0;const acum=[0],saltos=[];
 for(let i=1;i<puntos.length;i++){
   const d=km(puntos[i-1],puntos[i]);
   if(d>maxSaltoKm)saltos.push({desde:i-1,hasta:i,saltoKm:+d.toFixed(3)});
   total+=d;acum.push(total);
 }
 return {acumulado:acum,totalKm:total,saltos};
}
function ajustarHitos(puntos,acumulado,checkpoints,umbralKm=1.5){
 const hitos=[];let anterior=-1;
 for(const cp of checkpoints){
   const p=[cp.lat,cp.lon];
   if(!valido(p))throw Error('Faltan coordenadas verificadas para '+cp.id);
   let idx=-1,min=Infinity;
   if(cp.indice!==undefined){
     if(!Number.isInteger(cp.indice)||cp.indice<0||cp.indice>=puntos.length)throw Error('Índice inválido: '+cp.id);
     idx=cp.indice;min=km(p,puntos[idx]);
     if(min>0.001)throw Error('Ancla explícita no coincide: '+cp.id);
   }else puntos.forEach((x,i)=>{let d=km(p,x);if(d<min){min=d;idx=i}});
   if(min>umbralKm)throw Error('Checkpoint '+cp.id+' a '+min.toFixed(2)+' km de la traza (máx '+umbralKm+' km)');
   if(idx<=anterior)throw Error('Checkpoint '+cp.id+' no aparece después del anterior: revisar sentido/desvíos');
   hitos.push({id:cp.id,indice:idx,distanciaAlTrackKm:+min.toFixed(3),kmReal:+acumulado[idx].toFixed(3)});
   anterior=idx;
 }
 return hitos;
}
function compilarGeografia(manifest,geo,opciones={}){
 const m=structuredClone(manifest);
 if(!Number.isFinite(m.distanciaKm)||m.distanciaKm<=0)throw Error('Definir distancia virtual para el recorrido');
 if(!m.recorrido?.verificado||!m.recorrido?.fuenteGpxGeojson||!m.recorrido?.licencia)
   throw Error('Falta procedencia, licencia o verificación de la traza: no generar mapa');
 const puntos=typeof geo==='string'?gpxPuntos(geo):geojsonLineas(geo);
 const {acumulado,totalKm,saltos}=distancias(puntos,opciones.maxSaltoKm??2.5);
 if(saltos.length)throw Error('Traza discontinua: '+JSON.stringify(saltos.slice(0,3)));
 const hitos=ajustarHitos(puntos,acumulado,m.checkpoints,opciones.umbralKm??1.5);
 if(hitos[0].indice!==0 || hitos.at(-1).indice!==puntos.length-1)
   throw Error('La primera y la última ancla deben coincidir con los extremos del trazado');
 if(m.checkpoints[0].kmFisico!==0||m.checkpoints.at(-1).kmFisico!==m.distanciaKm)
   throw Error('Km virtuales de comienzo y meta no coinciden con distancia total');
 for(let i=1;i<m.checkpoints.length;i++)
   if(!(m.checkpoints[i].kmFisico>m.checkpoints[i-1].kmFisico))
     throw Error('Km virtuales no crecientes en '+m.checkpoints[i].id);
 const anclas=Object.fromEntries(hitos.map(x=>[x.id,x.indice]));
 const kmRealAnclas=Object.fromEntries(hitos.map(x=>[x.id,x.kmReal]));
 const virtualPorIndice=new Map(hitos.map((h,i)=>[h.indice,m.checkpoints[i].kmFisico]));
 const ruta=puntos.map(([lat,lon],i)=>({
   lat,lon,...(virtualPorIndice.has(i)?{km:virtualPorIndice.get(i)}:{})
 }));
 const latMin=Math.min(...puntos.map(p=>p[0])),latMax=Math.max(...puntos.map(p=>p[0]));
 const lonMin=Math.min(...puntos.map(p=>p[1])),lonMax=Math.max(...puntos.map(p=>p[1]));
 const proyectar=([lat,lon])=>({
   x:+(40+(lon-lonMin)/Math.max(lonMax-lonMin,0.0001)*720).toFixed(2),
   y:+(220-(lat-latMin)/Math.max(latMax-latMin,0.0001)*180).toFixed(2)
 });
 function kmVirtual(idx){
   let i=1;
   while(i<hitos.length-1&&idx>hitos[i].indice)i++;
   const a=hitos[i-1],b=hitos[i],ini=m.checkpoints[i-1].kmFisico,fin=m.checkpoints[i].kmFisico;
   const t=(acumulado[idx]-acumulado[a.indice])/Math.max(1e-9,acumulado[b.indice]-acumulado[a.indice]);
   return +(ini+(fin-ini)*Math.max(0,Math.min(1,t))).toFixed(3);
 }
 const salto=Math.max(1,Math.floor(puntos.length/250));
 const indices=new Set(hitos.map(x=>x.indice));
 for(let i=0;i<puntos.length;i+=salto)indices.add(i);
 indices.add(puntos.length-1);
 const mapa2d={
  titulo:m.nombre,distanciaFisica:m.distanciaKm,clima:'mixto',
  segmentos:[...indices].sort((a,b)=>a-b).map(i=>({km:kmVirtual(i),...proyectar(puntos[i])})),
  checkpoints:m.checkpoints.map((cp,i)=>({...cp,...proyectar(puntos[hitos[i].indice])}))
 };
 return {
  trazado:{fuente:{url:m.recorrido.fuenteGpxGeojson,licencia:m.recorrido.licencia,
    tipo:m.recorrido.tipo||'ruta de referencia',uso:'representación virtual, no navegación'},
   puntos,anclas,kmRealAnclas,totalRealKm:+totalKm.toFixed(3)},
  mapa2d,ruta,hitos,
  resumen:{clave:m.clave,kmVirtuales:m.distanciaKm,kmGeograficos:+totalKm.toFixed(2),
   vertices:puntos.length,checkpoints:hitos.length,licencia:m.recorrido.licencia,
   advertencia:'La ruta visual no sustituye guías, permisos ni navegación; sin DEM real aún no hay relieve validado.'}
 };
}
function exportar(manifest,geo,destino){
 const out=compilarGeografia(manifest,geo);
 const dir=path.resolve(destino);fs.mkdirSync(dir,{recursive:true});
 const escribir=(nombre,body)=>fs.writeFileSync(path.join(dir,nombre),body);
 escribir('trazado.js','// GENERADO desde traza verificada (no editar a mano).\nmodule.exports = '+JSON.stringify(out.trazado)+';\n');
 escribir('mapa2d.js','// GENERADO; respaldo de mapa bidimensional.\nmodule.exports = '+JSON.stringify(out.mapa2d)+';\n');
 escribir('ruta3d.js','// GENERADO; ruta WGS84 con anclas de km virtuales. Relieve pendiente.\nmodule.exports = '+JSON.stringify(out.ruta)+';\n');
 escribir('reporte.json',JSON.stringify({...out.resumen,hitos:out.hitos},null,2)+'\n');
 return out;
}
if(require.main===module){
 const [manifestPath,geoPath,destino]=process.argv.slice(2);
 if(!manifestPath||!geoPath||!destino)throw Error('Uso: node tools/desafios/compilarGeografia.js manifest.json traza.gpx|geojson salida/');
 const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
 const raw=fs.readFileSync(geoPath,'utf8');
 const geo=geoPath.toLowerCase().endsWith('.gpx')?raw:JSON.parse(raw);
 console.log(JSON.stringify(exportar(manifest,geo,destino).resumen,null,2));
}
module.exports={gpxPuntos,geojsonLineas,distancias,ajustarHitos,compilarGeografia,exportar};
