import * as THREE from 'three';
// Santorini DEV: asentamientos blancos, terrazas y pared de caldera basados en
// posiciones relativas al sendero real. Modelos estilizados NO georreferenciados.
// El GPX, relieve DEM, distancias y checkpoints NO se modifican aquí.
export function crearSantorini(datos,conv){
 const group=new THREE.Group(),route=datos.ruta||[];
 if(route.length<20)return group;
 let seed=20261216;
 const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const inside=(x,z)=>x>datos.campo.minX+.3&&x<datos.campo.maxX-.3&&z>datos.campo.minZ+.3&&z<datos.campo.maxZ-.3;
 const H=(x,z)=>datos.campo.muestrear(x,z);
 const routeLen=route.at(-1).km||11;
 const at=t=>{const km=t*routeLen;let i=0;while(i<route.length-1&&route[i].km<km)i++;return route[i]};
 const side=(p,q)=>{
  const dx=q.x-p.x,dz=q.z-p.z,l=Math.hypot(dx,dz)||1;
  const n={x:-dz/l,z:dx/l},hn=H(p.x+n.x*.48,p.z+n.z*.48),hp=H(p.x-n.x*.48,p.z-n.z*.48);
  return hn<hp?n:{x:-n.x,z:-n.z};
 };
 const milk=['#F8F5EB','#ECECE3','#FFF6E8','#D8DFDF'].map(color=>new THREE.MeshStandardMaterial({color,roughness:.9}));
 const blue=new THREE.MeshStandardMaterial({color:'#1F69AD',roughness:.77});
 const door=new THREE.MeshStandardMaterial({color:'#315578',roughness:.87});
 const stairs=new THREE.MeshStandardMaterial({color:'#D6CAB9',roughness:.93});
 const shapes=[new THREE.BoxGeometry(.059,.044,.046),new THREE.BoxGeometry(.049,.034,.057),new THREE.BoxGeometry(.064,.032,.044)];
 const houses=[];
 // El blanco debe leerse desde el plano general, no como objetos aislados de 5 casas.
 // Los núcleos se fijan al recorrido: Fira/Firostefani/Imerovigli y Oia.
 const settlements=[
  {t:.025,count:45,width:.53,reach:.36},
  {t:.115,count:34,width:.42,reach:.30},
  {t:.27,count:56,width:.62,reach:.40},
  {t:.915,count:38,width:.47,reach:.32},
  {t:.977,count:58,width:.56,reach:.35}
 ];
 for(const [ci,c] of settlements.entries()){
  const p=at(c.t),q=at(Math.min(.999,c.t+.015)),v=side(p,q);
  const tx=v.z,tz=-v.x;
  for(let j=0;j<c.count;j++){
   const along=(rnd()-.5)*c.width;
   // La mayor parte del caserío se apoya en TIERRA, con fachadas junto a la cornisa.
   const off=(rnd()-.77)*c.reach;
   const x=p.x+tx*along+v.x*off,z=p.z+tz*along+v.z*off;
   if(!inside(x,z)||route.some(a=>Math.hypot(a.x-x,a.z-z)<.034))continue;
   const h=H(x,z);
   if(!Number.isFinite(h)||h<10||h>650)continue;
   houses.push({x,z,h,color:(j+ci)%milk.length,shape:j%shapes.length,rot:(rnd()-.5)*.32,
    size:.75+rnd()*.50,featured:j===Math.floor(c.count/3)&&ci%2===0});
  }
 }
 const dummy=new THREE.Object3D();
 for(let shape=0;shape<shapes.length;shape++)for(let color=0;color<milk.length;color++){
  const items=houses.filter(x=>x.shape===shape&&x.color===color);
  if(!items.length)continue;
  const mesh=new THREE.InstancedMesh(shapes[shape],milk[color],items.length);
  items.forEach((x,i)=>{
   dummy.position.set(conv.x(x.x),conv.y(x.h)+.015*x.size,conv.z(x.z));
   dummy.rotation.set(0,x.rot,0);dummy.scale.setScalar(x.size);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;mesh.frustumCulled=false;group.add(mesh);
 }
 // Terrazas y pequeños muros sostienen el carácter de las poblaciones en ladera.
 const terraceGeo=new THREE.BoxGeometry(.061,.009,.035);
 const terraces=houses.filter((_,i)=>i%3===1);
 const terrainMesh=new THREE.InstancedMesh(terraceGeo,stairs,terraces.length);
 terraces.forEach((x,i)=>{
  dummy.position.set(conv.x(x.x),conv.y(x.h)+.006,conv.z(x.z)+.023);
  dummy.rotation.set(0,x.rot,0);dummy.scale.setScalar(x.size);dummy.updateMatrix();terrainMesh.setMatrixAt(i,dummy.matrix);
 });
 terrainMesh.instanceMatrix.needsUpdate=true;terrainMesh.frustumCulled=false;group.add(terrainMesh);
 // Cúpulas emblemáticas: escasas; jamás repetir una cúpula azul en cada edificio.
 const domeGeo=new THREE.SphereGeometry(.035,14,9,0,Math.PI*2,0,Math.PI/2);
 const domes=houses.filter(x=>x.featured).slice(0,3);
 for(const x of domes){
  const dome=new THREE.Mesh(domeGeo,blue);
  dome.position.set(conv.x(x.x),conv.y(x.h)+.034*x.size,conv.z(x.z));
  dome.scale.setScalar(x.size*.94);group.add(dome);
  const tower=new THREE.Mesh(new THREE.BoxGeometry(.018,.050,.018),milk[0]);
  tower.position.set(conv.x(x.x)+.057,conv.y(x.h)+.025,conv.z(x.z));group.add(tower);
 }
 // Dos hileras de fachadas con ventanales: contraste azul/blanco visible desde arriba.
 const doors=houses.filter((_,i)=>i%9===2).slice(0,14);
 for(const x of doors){
  const e=new THREE.Mesh(new THREE.BoxGeometry(.007,.018,.012),door);
  e.position.set(conv.x(x.x)+.025,conv.y(x.h)+.013,conv.z(x.z));group.add(e);
 }
 // Paredes de caldera: refuerzan visualmente la pendiente REAL en áreas donde
 // la misma muestra DEM confirma agua en uno de los flancos. No cambian alturas.
 const pos=[],idx=[],cols=[],dark=new THREE.Color('#514A48'),mid=new THREE.Color('#877366'),top=new THREE.Color('#B6A396');
 const sampleCount=Math.min(90,route.length);
 for(let k=2;k<sampleCount-2;k++){
  const t=k/(sampleCount-1),p=at(t),q=at(Math.min(.999,t+.012)),normal=side(p,q);
  const h=H(p.x,p.z),outside=H(p.x+normal.x*.50,p.z+normal.z*.50);
  if(!Number.isFinite(h)||h<75||outside>4||outside>h-55)continue;
  const len=.065,dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz)||1;
  const tx=dx/d,tz=dz/d;
  const a=pos.length/3;
  for(const sign of [-1,1]){
   const x=p.x+tx*len*sign+normal.x*.075,z=p.z+tz*len*sign+normal.z*.075;
   const up=conv.y(Math.max(50,H(p.x+tx*len*sign,p.z+tz*len*sign)));
   for(const [v,c] of [[up,top],[up*.50,mid],[conv.y(4),dark]]){
    pos.push(conv.x(x),v,conv.z(z));cols.push(c.r,c.g,c.b);
   }
  }
  idx.push(a,a+1,a+3,a+1,a+4,a+3,a+1,a+2,a+4,a+2,a+5,a+4);
 }
 if(idx.length){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));
  g.setIndex(idx);g.computeVertexNormals();
  group.add(new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide,flatShading:true})));
 }
 return group;
}
