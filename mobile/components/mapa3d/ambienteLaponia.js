import * as THREE from 'three';
// Decoración invernal estilizada; no representa el inventario real de árboles.
export function crearLaponia(datos,conv,escena){
 const grupo=new THREE.Group(),c=datos.campo,l=escena.limitesKm;
 let seed=2027;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const puntos=[];
 for(let i=0;i<4300;i++){
  const pad=9;
  const x=l.minX-pad+rnd()*(l.maxX-l.minX+2*pad),z=l.minZ-pad+rnd()*(l.maxZ-l.minZ+2*pad),h=c.muestrear(x,z);
  const d=Math.min(...datos.ruta.map(p=>Math.hypot(p.x-x,p.z-z)));
  const bosque=.5+.25*Math.sin(x*1.2+Math.cos(z*.8)*2)+.25*Math.cos(z*1.7+x*.4);
  if(rnd()>Math.exp(-Math.pow(d/10,2))*(.25+.75*bosque))continue;
  if(h<180||h>390)continue;
  if(Math.abs(c.muestrear(x+.25,z)-h)>30)continue;
  if(datos.ruta.some(p=>Math.abs(p.x-x)<.18&&Math.abs(p.z-z)<.18))continue;
  puntos.push({x,z,h,s:.85+rnd()*.7});
 }
 const verde=new THREE.MeshStandardMaterial({color:'#426d75'}),nieve=new THREE.MeshStandardMaterial({color:'#d4e3ec'}),obj=new THREE.Object3D();
 const capa=(mat,rad,altura,offset)=>{
  const mesh=new THREE.InstancedMesh(new THREE.ConeGeometry(conv.x(rad),conv.y(altura),6),mat,puntos.length);
  puntos.forEach((p,i)=>{obj.position.set(conv.x(p.x),conv.y(p.h+offset*p.s),conv.z(p.z));obj.scale.setScalar(p.s);obj.rotation.y=i*2.39996;obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);});
  mesh.instanceMatrix.needsUpdate=true;grupo.add(mesh);
 };
 // Tres pisos cónicos, copa ancha y nieve: silueta legible a escala cartográfica.
 capa(verde,.135,105,62);capa(verde,.092,94,112);capa(nieve,.112,65,87);capa(nieve,.068,60,133);
 const muro=new THREE.MeshStandardMaterial({color:'#654b3e'}),techo=new THREE.MeshStandardMaterial({color:'#e2ebf3'}),luz=new THREE.MeshBasicMaterial({color:'#ffc473'});
 for(const cp of escena.etiquetas.filter(e=>['inicio','muonio','meta','pallas'].includes(e.id))){
  const p=c.geo.proy.aKm(cp.lat,cp.lon);
  for(let j=0;j<3;j++){
   const x=p.x+.18+j*.14,z=p.z+.25,h=c.muestrear(x,z),w=conv.x(.095),alto=conv.y(24);
   const casa=new THREE.Mesh(new THREE.BoxGeometry(w,alto,w*.7),muro);casa.position.set(conv.x(x),conv.y(h)+alto/2,conv.z(z));grupo.add(casa);
   const roof=new THREE.Mesh(new THREE.CylinderGeometry(0,w*.68,conv.y(20),4),techo);roof.rotation.y=Math.PI/4;roof.position.set(conv.x(x),conv.y(h+33),conv.z(z));grupo.add(roof);
   const ventana=new THREE.Mesh(new THREE.BoxGeometry(w*.25,alto*.35,w*.72),luz);ventana.position.set(conv.x(x),conv.y(h+13),conv.z(z));grupo.add(ventana);
  }
 }
 return grupo;
}
