'use strict';
// Contrato Santorini DEV: la línea peatonal no puede teletransportarse ni atravesar agua.
// Exige terreno real antes de hornear; no corrige ni inventa puntos de la ruta.
const fs=require('node:fs');
const {cargarDEM}=require('../leerDEM');
const R=111.2;
const [geoFile,demFile]=process.argv.slice(2);
if(!geoFile||!demFile)throw Error('Uso: node validarSantorini.js recorrido.geojson dem-fino.json');
const feature=JSON.parse(fs.readFileSync(geoFile,'utf8'));
const puntos=feature?.geometry?.coordinates;
if(!Array.isArray(puntos)||puntos.length<80)throw Error('Ruta no válida');
const minLat=Math.min(...puntos.map(p=>p[1])),maxLat=Math.max(...puntos.map(p=>p[1]));
const minLon=Math.min(...puntos.map(p=>p[0])),maxLon=Math.max(...puntos.map(p=>p[0]));
const centro={lat:(minLat+maxLat)/2,lon:(minLon+maxLon)/2};
const kmLon=R*Math.cos(centro.lat*Math.PI/180);
const dem=cargarDEM(demFile,centro);
const h=(p)=>dem((p[0]-centro.lon)*kmLon,(centro.lat-p[1])*R).h;
let samples=0,minAlt=Infinity,dist=0,bad=[],longest=0;
for(let i=1;i<puntos.length;i++){
 const a=puntos[i-1],b=puntos[i],dx=(b[0]-a[0])*kmLon,dz=(b[1]-a[1])*R;
 const len=Math.hypot(dx,dz);
 longest=Math.max(longest,len);dist+=len;
 const steps=Math.max(1,Math.ceil(len/.035));
 for(let j=0;j<=steps;j++){
  const t=j/steps,p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  const elev=h(p);minAlt=Math.min(minAlt,elev);samples++;
  if(elev<2)bad.push({segmento:i,lat:+p[1].toFixed(6),lon:+p[0].toFixed(6),elevacion:+elev.toFixed(1)});
 }
}
if(longest>.22)throw Error('Ruta con salto de '+longest.toFixed(3)+' km, no aprobar');
if(bad.length)throw Error('TRAZA SOBRE EL MAR: '+bad.length+'/'+samples+' muestras. Primeras: '+JSON.stringify(bad.slice(0,5)));
if(dist<8||dist>16)throw Error('Distancia geográfica improbable '+dist.toFixed(2)+' km');
console.log(JSON.stringify({estado:'CONTINUA_Y_SOBRE_TIERRA',kmGeograficos:dist,minElevacionM:minAlt,muestras:samples,maxAristaKm:longest}));
