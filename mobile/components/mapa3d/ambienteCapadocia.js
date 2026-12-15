import * as THREE from 'three';
// Capadocia: utilería escultórica simbólica en posiciones relativas al recorrido.
// NO son puntos turísticos georreferenciados ni alteraciones del DEM real.
// Usa una geometría compartida, InstancedMesh y materiales mate de toba volcánica.
export function crearCapadocia(datos, conv) {
 const grupo=new THREE.Group(),ruta=datos.ruta||[];
 if(ruta.length<3)return grupo;
 let sem=20271215;
 const aleatorio=()=>{sem=(Math.imul(1664525,sem)+1013904223)>>>0;return sem/4294967296;};
 const mat=color=>new THREE.MeshStandardMaterial({color,roughness:.96,flatShading:true});
 const roca=[mat('#C7A58B'),mat('#B78F7A'),mat('#D7B9A0'),mat('#AA7869')];
 const oscura=mat('#81665D');
 const cuerpo=new THREE.CylinderGeometry(.055,.095,.45,7,1);
 const corona=new THREE.ConeGeometry(.115,.12,7);
 const total=58,base=new THREE.Object3D(),cap=new THREE.Object3D();
 const columnas=roca.map(m=>new THREE.InstancedMesh(cuerpo,m,total));
 const sombreros=new THREE.InstancedMesh(corona,oscura,total);
 const conteos=[0,0,0,0];let n=0;
 const pasos=[.10,.23,.37,.54,.69,.82,.91];
 const dentro=(x,z)=>x>datos.campo.minX+1&&x<datos.campo.maxX-1&&z>datos.campo.minZ+1&&z<datos.campo.maxZ-1;
 for(const t of pasos){
  const p=ruta[Math.floor(t*(ruta.length-1))],q=ruta[Math.min(ruta.length-1,Math.floor(t*(ruta.length-1))+5)];
  const dx=q.x-p.x,dz=q.z-p.z,len=Math.hypot(dx,dz)||1;
  for(let i=0;i<8;i++){
   const lado=i%2===0?1:-1,desvio=(.48+aleatorio()*.95)*lado;
   const longitudinal=(aleatorio()-.5)*1.5;
   const x=p.x-dz/len*desvio+dx/len*longitudinal;
   const z=p.z+dx/len*desvio+dz/len*longitudinal;
   if(!dentro(x,z)||datos.ruta.some(r=>Math.hypot(r.x-x,r.z-z)<.22))continue;
   const h=datos.campo.muestrear(x,z);if(!Number.isFinite(h))continue;
   const altura=.55+aleatorio()*1.1,radio=.6+aleatorio()*.55;
   const k=i%roca.length,idx=conteos[k]++;
   base.position.set(conv.x(x),conv.y(h)+altura*.45/2,conv.z(z));
   base.rotation.set(0,aleatorio()*6.28,0);
   base.scale.set(radio,altura,radio);base.updateMatrix();columnas[k].setMatrixAt(idx,base.matrix);
   cap.position.set(conv.x(x),conv.y(h)+altura*.45+.06*altura,conv.z(z));
   cap.rotation.set(0,base.rotation.y,0);cap.scale.set(radio*1.05,altura,radio*1.05);
   cap.updateMatrix();sombreros.setMatrixAt(n++,cap.matrix);
  }
 }
 columnas.forEach((mesh,i)=>{mesh.count=conteos[i];mesh.instanceMatrix.needsUpdate=true;mesh.frustumCulled=false;grupo.add(mesh);});
 sombreros.count=n;sombreros.instanceMatrix.needsUpdate=true;sombreros.frustumCulled=false;grupo.add(sombreros);
 // Globos aerostáticos: pocos y discretos, elevados sobre los valles;
 // objetos escénicos, nunca puntos de navegación.
 const telas=['#D9A16E','#B86248','#D4C3AB'];
 const tela=telas.map(c=>mat(c)),cesta=mat('#74584A'),cuerda=mat('#E7D6B8');
 for(let i=0;i<3;i++){
  const p=ruta[Math.floor([.18,.51,.78][i]*(ruta.length-1))];
  const x=p.x+[-1.1,1.25,-.85][i],z=p.z+[.65,-1.0,-.75][i];
  if(!dentro(x,z))continue;
  const h=datos.campo.muestrear(x,z),y=conv.y(h)+.9+i*.17;
  const g=new THREE.Group();
  const globo=new THREE.Mesh(new THREE.SphereGeometry(.17,12,9),tela[i]);
  globo.scale.set(.83,1.23,.83);globo.position.y=.25;g.add(globo);
  const barquilla=new THREE.Mesh(new THREE.BoxGeometry(.085,.075,.075),cesta);barquilla.position.y=-.08;g.add(barquilla);
  for(const sx of [-.045,.045])for(const sz of [-.03,.03]){
   const cordel=new THREE.Mesh(new THREE.CylinderGeometry(.003,.003,.20,4),cuerda);
   cordel.position.set(sx*.7,.035,sz);g.add(cordel);
  }
  g.position.set(conv.x(x),y,conv.z(z));grupo.add(g);
 }
 return grupo;
}
