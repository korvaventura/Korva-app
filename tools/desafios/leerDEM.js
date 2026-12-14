'use strict';
// Interpolación bilineal de un recorte REAL de teselas Mapzen Terrarium.
// Fuera de la cobertura NO extrapolar ni inventar terreno; provocar error.
const fs=require('node:fs'),path=require('node:path');
const {crearProyeccion}=require('../../mobile/services/mapa3d/terrenoCore');
function crearMuestreadorDEM(data,centro){
 if(data?.version!==1||!data.previewOnly||!Array.isArray(data.heightsM)||
    data.heightsM.length!==data.nx*data.nz||data.nx<2||data.nz<2)
   throw Error('DEM inválido o incompleto');
 if(!Array.isArray(data.tiles)||data.tiles.length===0||
    data.tiles.some(x=>!/^https:/.test(x.url)||!(/^[0-9a-f]{64}$/.test(x.sha256))))
   throw Error('Falta procedencia SHA256 de elevaciones');
 const dx=(data.maxX-data.minX)/(data.nx-1),dz=(data.maxZ-data.minZ)/(data.nz-1);
 if(!(dx>0&&dz>0))throw Error('Grilla DEM degenerada');
 const origen=crearProyeccion(data.centro);
 const coef=111.2*Math.cos(data.centro.lat*Math.PI/180);
 const muestrear=(x,z)=>{
   // Coordenadas x/z se miden desde centro de escena; transformar a DEM.
   const lat=centro.lat-z/111.2,lon=centro.lon+x/(111.2*Math.cos(centro.lat*Math.PI/180));
   const demX=(lon-data.centro.lon)*coef,demZ=-(lat-data.centro.lat)*111.2;
   const gx=(demX-data.minX)/dx,gz=(demZ-data.minZ)/dz;
   if(gx<0||gx>data.nx-1||gz<0||gz>data.nz-1)
     throw Error('Terreno fuera de cobertura DEM: no extrapolar ('+demX.toFixed(2)+','+demZ.toFixed(2)+')');
   const ix=Math.min(data.nx-2,Math.floor(gx)),iz=Math.min(data.nz-2,Math.floor(gz));
   const tx=gx-ix,tz=gz-iz;
   const at=(i,j)=>data.heightsM[j*data.nx+i];
   const h0=at(ix,iz)*(1-tx)+at(ix+1,iz)*tx;
   const h1=at(ix,iz+1)*(1-tx)+at(ix+1,iz+1)*tx;
   const h=h0*(1-tz)+h1*tz;
   if(!Number.isFinite(h))throw Error('DEM con elevación inválida');
   return {h,agua:-Infinity};
 };
 return muestrear;
}
function cargarDEM(archivo,centro){
 return crearMuestreadorDEM(JSON.parse(fs.readFileSync(path.resolve(archivo),'utf8')),centro);
}
// Malla continua: conservar el DEM fino dentro de su cobertura y transicionar
// solamente en los últimos kilómetros hacia las elevaciones reales regionales.
function combinarDEM(fino,regional,centro,anchoKm=4){
 const a=crearMuestreadorDEM(fino,centro), b=crearMuestreadorDEM(regional,centro);
 const coef=111.2*Math.cos(fino.centro.lat*Math.PI/180);
 const coefEscena=111.2*Math.cos(centro.lat*Math.PI/180);
 return (x,z)=>{
   const xx=(centro.lon+x/coefEscena-fino.centro.lon)*coef;
   const zz=-(centro.lat-z/111.2-fino.centro.lat)*111.2;
   const margen=Math.min(xx-fino.minX,fino.maxX-xx,zz-fino.minZ,fino.maxZ-zz);
   if(margen<=0)return b(x,z);
   const det=a(x,z);
   if(margen>=anchoKm)return det;
   const t=margen/anchoKm, mezcla=t*t*(3-2*t);
   const ext=b(x,z);
   return {h:ext.h+(det.h-ext.h)*mezcla,agua:det.agua};
 };
}
module.exports={crearMuestreadorDEM,cargarDEM,combinarDEM};
