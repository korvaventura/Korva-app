'use strict';
// Generador de fantasía aislado. No consulta ni suplanta un DEM geográfico.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const escena=require('../../mobile/services/mapa3d/escenas/brujula');
const historia=require('../../mobile/services/desafios/brujula');
const {construirDatosDiorama,crearRuido,smoothstep,lerp,indiceCercano}=require('../../mobile/services/mapa3d/terrenoCore');
const {serializarDiorama,deserializarDiorama}=require('../../mobile/services/mapa3d/horneadoCore');
const ruido=crearRuido(51021);
const g=(x,z,a,b,r)=>Math.exp(-((x-a)**2+(z-b)**2)/(r*r));
// Transición sinuosa: el color viene del material, altura y pendiente; no de cuatro cuadrados.
const peso=(x,z)=>{const e=smoothstep(-2.7,2.7,x+1.15*Math.sin(z*.65)+ruido.fbm(x*.24,z*.24,4)*3),s=smoothstep(-2.8,2.8,z+1.2*Math.sin(x*.55)+ruido.fbm(x*.27+4,z*.27,4)*3);return [(1-e)*(1-s),e*(1-s),(1-e)*s,e*s]};
function muestrear(x,z){
 const [a,f,w,t]=peso(x,z),n=ruido.fbm(x*.62,z*.62,5),n2=ruido.fbm(x*.15,z*.15,4),fine=ruido.fbm(x*1.7,z*1.7,3);
 const r=Math.hypot(x-5,z+5),theta=Math.atan2(z+5,x-5);
 const crater=2350*Math.exp(-r*r/6.5)-1500*Math.exp(-r*r/.52)+210*Math.cos(theta*10+r*.45)*Math.exp(-((r-1.6)**2)/2.1);
 const pico=(a,b,r,h)=>h*Math.pow(Math.max(0,1-Math.hypot(x-a,z-b)/r),.65);
 const cumbre=Math.max(pico(5,6,4.1,2150),pico(8,7,3.2,1880),pico(2,9,3,1400),pico(8,3,2,1550),pico(5,3.7,1.5,1050));
 const lomas=650*g(x,z,-6,-4,3.4)+850*g(x,z,-8,-8,1.9)+580*g(x,z,-3.5,-8,1.5);
 const ang=Math.atan2(z-3.1,x+6.1);
 const lago=Math.hypot((x+6.1)/2.48,(z-3.1)/2.18)+.13*Math.sin(ang*3+.6)+.09*Math.cos(ang*5)+n*.15;
 const pared=610*g(x,z,-6, .5,1.35)+420*g(x,z,-4.6,3,1.1)+380*g(x,z,-8.4,3,1.1);
 let h=a*(300+lomas+130*Math.sin(x*1.1+z*.43)+230*n+80*fine)
   +f*(330+crater+290*n+95*fine)+w*(230+pared+180*n2+100*n)+t*(340+cumbre+260*n+120*fine);
 let agua=-Infinity;
 if(lago<1){h=150-65*smoothstep(1,.25,lago);agua=150;}
 else if(lago<1.20)h=lerp(150,h,smoothstep(1,1.20,lago));
 const exterior=smoothstep(12,24,Math.hypot(x,z));h=lerp(h,380+430*n2+240*n,exterior);
 return {h:Math.max(30,h),agua};
}
function colorear(datos){
 const {campo,colores}=datos,{nx,nz,xs,zs,alturas,agua}=campo;
 const tonos=[[.73,.62,.38],[.40,.29,.23],[.35,.53,.46],[.27,.43,.23]];
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const k=j*nx+i,x=xs[i],z=zs[j],h=alturas[k];if(agua[k]>-Infinity&&h<agua[k])continue;
  const p=peso(x,z),n=ruido.fbm(x*.72,z*.72,4),fine=ruido.fbm(x*2.0,z*2.0,3),r=Math.hypot(x-5,z+5);
  const i0=Math.max(0,i-1),i1=Math.min(nx-1,i+1),j0=Math.max(0,j-1),j1=Math.min(nz-1,j+1);
  const dx=(alturas[j*nx+i1]-alturas[j*nx+i0])/((xs[i1]-xs[i0])*1000),dz=(alturas[j1*nx+i]-alturas[j0*nx+i])/((zs[j1]-zs[j0])*1000);
  const pendiente=Math.hypot(dx,dz),luz=Math.max(.48,Math.min(1.24,(.86+(dx*.54-dz*.4)/Math.sqrt(1+pendiente*pendiente)*.40+n*.18+fine*.10)));
  const piedra=smoothstep(.15,.85,pendiente)*.58+smoothstep(800,1900,h)*.42;
  const base=[0,1,2].map(c=>tonos.reduce((sum,v,b)=>sum+v[c]*p[b],0));
  const roca=[.60-.33*p[1],.57-.35*p[1],.49-.30*p[1]];
  for(let c=0;c<3;c++){
    let val=lerp(base[c],roca[c],piedra);
    val=lerp(val,[.19,.16,.15][c],p[1]*smoothstep(2.9,.65,r)*.66);
    val=lerp(val,[.84,.83,.77][c],p[3]*smoothstep(1850,2400,h)*.9);
    val=lerp(val,[.33,.40,.34][c],smoothstep(12,25,Math.hypot(x,z)));
    colores[k*3+c]=Math.max(0,Math.min(1,val*luz));
  }
 }
}
function hornear(destino){
 fs.mkdirSync(destino,{recursive:true});
 const datos=construirDatosDiorama({...escena,relieve:{...escena.relieve,real:{muestrear}}});
 colorear(datos);const pack=serializarDiorama(datos),round=deserializarDiorama(escena,pack);
 assert.equal(round.ruta.at(-1).km,51);assert.equal(round.ruta[0].km,0);
 assert.ok(round.ruta.every(p=>Number.isFinite(p.h)&&Number.isFinite(p.x)&&Number.isFinite(p.z)));
 assert.ok(datos.campo.agua.some(a=>a===150));
 assert.ok(round.ruta.every(p=>p.h>=round.campo.agua[indiceCercano(round.campo,p.x,p.z)]),'La ruta no cruza el agua');
 for(const [nombre,obj] of [['escena3d',escena],['horneado3d',pack]])fs.writeFileSync(path.join(destino,nombre+'.js'),'module.exports = '+JSON.stringify(obj)+';\n');
 fs.writeFileSync(path.join(destino,'manifest.json'),JSON.stringify(historia));
 fs.writeFileSync(path.join(destino,'reporte.json'),JSON.stringify({mundoFicticio:true,km:51,hitos:historia.checkpoints.length,grilla:[pack.nx,pack.nz],publicado:false}));
 return {escena,horneado:pack,checkpoints:historia.checkpoints};
}
if(require.main===module){const out=process.argv[2]||'/tmp/korva-lab';const datos=hornear(out);fs.mkdirSync('/tmp/korva-expo',{recursive:true});fs.writeFileSync('/tmp/korva-expo/pruebaBrujulaDatos.js','module.exports = '+JSON.stringify(datos)+';\n');}
module.exports={muestrear,peso,hornear};
