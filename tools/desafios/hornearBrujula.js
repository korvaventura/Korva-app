'use strict';
// Generador de fantasía aislado. No consulta ni suplanta un DEM geográfico.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const escena=require('../../mobile/services/mapa3d/escenas/brujula');
const historia=require('../../mobile/services/desafios/brujula');
const {construirDatosDiorama,crearRuido,smoothstep,lerp,indiceCercano}=require('../../mobile/services/mapa3d/terrenoCore');
const {serializarDiorama,deserializarDiorama}=require('../../mobile/services/mapa3d/horneadoCore');
const ruido=crearRuido(51021);
const g=(x,z,a,b,r)=>Math.exp(-((x-a)**2+(z-b)**2)/(r*r));
const peso=(x,z)=>{const e=smoothstep(-1.8,1.8,x+ruido.fbm(x*.2,z*.2,3)*2),s=smoothstep(-1.8,1.8,z+ruido.fbm(x*.2+4,z*.2,3)*2);return [(1-e)*(1-s),e*(1-s),(1-e)*s,e*s]};
function muestrear(x,z){
 const [a,f,w,t]=peso(x,z), n=ruido.fbm(x*.55,z*.55,4),n2=ruido.fbm(x*.13,z*.13,3);
 const r=Math.hypot(x-5,z+5),theta=Math.atan2(z+5,x-5);
 const crater=1550*Math.exp(-r*r/7.7)-850*Math.exp(-r*r/.32)+90*Math.sin(theta*9)*Math.exp(-((r-1.8)**2)/2);
 const pico=(a,b,r,h)=>h*Math.pow(Math.max(0,1-Math.hypot(x-a,z-b)/r),.72);
 const cumbre=Math.max(pico(5,6,4.5,1700),pico(8,7,3.4,1400),pico(2,9,3.2,1000),pico(8,3,2.3,1100));
 const lago=Math.hypot((x+6.1)/2.6,(z-3.1)/2.4)+n*.1;
 let h=a*(320+340*g(x,z,-6,-4,4)+150*Math.sin(x*1.1+z*.43)+140*n)
   +f*(310+crater+250*n)+w*(250+210*n2+100*n)+t*(350+cumbre+230*n);
 let agua=-Infinity;
 if(lago<1){h=150-90*smoothstep(1,.3,lago);agua=150;}
 else if(lago<1.25)h=lerp(150,h,smoothstep(1,1.25,lago));
 const exterior=smoothstep(12,25,Math.hypot(x,z)); h=lerp(h,380+300*n2+200*n,exterior);
 return {h:Math.max(30,h),agua};
}
function colorear(datos){
 const {campo,colores}=datos,{nx,nz,xs,zs,alturas,agua}=campo;
 const tonos=[[.72,.62,.36],[.47,.23,.17],[.30,.56,.48],[.24,.48,.25]];
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const k=j*nx+i,x=xs[i],z=zs[j],h=alturas[k];if(agua[k]>-Infinity&&h<agua[k])continue;
  const p=peso(x,z),n=ruido.fbm(x*.7,z*.7,3),r=Math.hypot(x-5,z+5);
  const v=tonos.map((c,b)=>c.map((v,j)=>v*p[b]));
  const base=[0,1,2].map(c=>v.reduce((a,b)=>a+b[c],0));
  const luz=Math.max(.58,Math.min(1.25,.75+(.28*colores[k*3]+.65*colores[k*3+1]+.07*colores[k*3+2])*.65+n*.30));
  let piedra=smoothstep(800,1600,h)*p[3];
  for(let c=0;c<3;c++){
    let val=lerp(base[c], [.69,.65,.57][c],piedra*.85);
    val=lerp(val,[.20,.16,.15][c],p[1]*smoothstep(2.8,.6,r)*.75);
    val=lerp(val,[.30,.39,.36][c],smoothstep(12,25,Math.hypot(x,z)));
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
