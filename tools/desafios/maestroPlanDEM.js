'use strict';
// Prevalida la ruta y calcula cobertura de relieve antes de descargar.
const fs=require('node:fs'),path=require('node:path');
const {prepararManifest}=require('./maestroPiloto');
function planificar(manifest,geo){
 if(geo.type==='FeatureCollection'&&geo.features?.length!==1)throw Error('Entregar una sola línea continua, no seleccionar una feature automáticamente.');
 const m=prepararManifest(manifest,geo);
 const g=geo.type==='FeatureCollection'?geo.features[0].geometry:geo.type==='Feature'?geo.geometry:geo;
 if(g.type!=='LineString')throw Error('Se exige LineString continuo');
 let minLat=90,maxLat=-90,minLon=180,maxLon=-180;
 for(const [lon,lat] of g.coordinates){minLat=Math.min(minLat,lat);maxLat=Math.max(maxLat,lat);minLon=Math.min(minLon,lon);maxLon=Math.max(maxLon,lon);}
 if(Math.max(Math.abs(minLat),Math.abs(maxLat))>84)throw Error('Fuera de cobertura normal del DEM; preparación específica necesaria.');
 const x=(maxLon-minLon)*111.2*Math.cos((minLat+maxLat)*Math.PI/360),z=(maxLat-minLat)*111.2;
 const ancho=Math.max(x,z),pad=Math.max(2,ancho*.13);
 const margenFino=Math.ceil(pad+8),margenRegional=Math.ceil(pad+m.estilo.extensionKm+Math.max(22,m.estilo.extensionKm*.45));
 const celdas=(margen,paso)=>(Math.ceil((x+2*margen)/paso)+1)*(Math.ceil((z+2*margen)/paso)+1);
 const paso=[.16,.32,.64,1].find(p=>p>=m.estilo.resolucionKm*.7&&celdas(margenFino,p)<=280000);
 if(!paso||margenRegional>220||celdas(margenRegional,1)>390000)throw Error('Corredor demasiado extenso: preparar DEM específico. No reducir cobertura sin revisión.');
 return {manifest:m,feature:{type:'Feature',properties:{piloto:true},geometry:g},fino:{zoom:paso<=.16?12:paso<=.32?11:10,paso,margen:margenFino},regional:{zoom:9,paso:1,margen:margenRegional}};
}
if(require.main===module){
 const [mp,gp,out]=process.argv.slice(2);
 const p=planificar(JSON.parse(fs.readFileSync(mp,'utf8')),JSON.parse(fs.readFileSync(gp,'utf8')));
 fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'plan.json'),JSON.stringify(p,null,2));fs.writeFileSync(path.join(out,'recorrido.geojson'),JSON.stringify(p.feature));
 console.log(JSON.stringify({fino:p.fino,regional:p.regional,kmGeograficos:p.manifest.kmGeograficos},null,2));
}
module.exports={planificar};
