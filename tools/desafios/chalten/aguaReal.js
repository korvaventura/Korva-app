'use strict';
// Contornos OSM ODbL; nivel estimado de muestras DEM, sin batimetría inventada.
const lagos=require('./lagos.json');
function conAgua(dem,centro){
 const coef=111.2*Math.cos(centro.lat*Math.PI/180);
 const dentro=(p,x,z)=>{let ok=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[c,d]=p[j];if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)ok=!ok;}return ok;};
 const areas=lagos.map(l=>{
  const p=l.coordinates.map(([lon,lat])=>[(lon-centro.lon)*coef,(centro.lat-lat)*111.2]);
  const minX=Math.min(...p.map(t=>t[0])),maxX=Math.max(...p.map(t=>t[0])),minZ=Math.min(...p.map(t=>t[1])),maxZ=Math.max(...p.map(t=>t[1]));
  const h=[];for(let i=0;i<15;i++)for(let j=0;j<15;j++){const x=minX+(maxX-minX)*(i+.5)/15,z=minZ+(maxZ-minZ)*(j+.5)/15;if(dentro(p,x,z)){try{h.push(dem(x,z).h)}catch{}}}
  h.sort((a,b)=>a-b);return {p,minX,maxX,minZ,maxZ,nivel:h.length?Math.round(h[Math.floor(h.length/2)]):null};
 }).filter(a=>a.nivel!==null);
 return (x,z)=>{const r=dem(x,z);for(const a of areas){if(x>=a.minX&&x<=a.maxX&&z>=a.minZ&&z<=a.maxZ&&dentro(a.p,x,z))return {h:Math.min(r.h,a.nivel-1),agua:a.nivel};}return r;};
}
module.exports={conAgua};
