import * as THREE from 'three';
// Esculturas estilizadas de toba: objetos interpretativos, NO accidentes geográficos DEM.
export function crearCapadocia(datos,conv){
 const group=new THREE.Group(),ruta=datos.ruta||[];
 if(ruta.length<20)return group;
 const piedra=['#c1a18d','#d2b29b','#b88c7a','#cdb6a1'];
 const mats=piedra.map(color=>new THREE.MeshStandardMaterial({color,roughness:1,flatShading:true}));
 const sombrero=new THREE.MeshStandardMaterial({color:'#9c796c',roughness:1,flatShading:true});
 let seed=20824;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 // Silueta estrecha e irregular: base ancha, cuello desigual y remate desgastado.
 const crearGeo=(variant)=>{
  const rings=7, sides=9, vertices=[],indices=[];
  for(let r=0;r<rings;r++){
   const t=r/(rings-1),radius=[.10,.104,.086,.076,.071,.066,.054][r]*(1+variant*.13);
   for(let k=0;k<sides;k++){
    const a=k/sides*Math.PI*2;
    const irr=1+.13*Math.sin(k*3.1+r*1.8+variant*4)+.08*Math.cos(k*5.3-r*2.1);
    vertices.push(Math.cos(a)*radius*irr + .013*t*t*Math.sin(variant*4),
      t*.34,Math.sin(a)*radius*irr);
   }
  }
  for(let r=0;r<rings-1;r++)for(let k=0;k<sides;k++){
   const a=r*sides+k,b=r*sides+(k+1)%sides,c=(r+1)*sides+k,d=(r+1)*sides+(k+1)%sides;
   indices.push(a,b,c,b,d,c);
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setIndex(indices);geo.computeVertexNormals();return geo;
 };
 const geos=[crearGeo(.1),crearGeo(.6),crearGeo(1.2)];
 const cap=new THREE.DodecahedronGeometry(.085,0);
 const spots=[.11,.23,.39,.55,.72,.86];
 const candidate=[];
 for(const t of spots){
  const i=Math.floor(t*(ruta.length-1)),p=ruta[i],q=ruta[Math.min(i+7,ruta.length-1)];
  const dx=q.x-p.x,dz=q.z-p.z,mag=Math.hypot(dx,dz)||1;
  // conjuntos de tamaños distintos, mayor separación entre grupos
  for(let n=0;n<4;n++){
   const side=n%2===0?1:-1;
   const d=side*(.65+rnd()*.75),along=(rnd()-.5)*.75;
   const x=p.x-dz/mag*d+dx/mag*along,z=p.z+dx/mag*d+dz/mag*along;
   if(x<datos.campo.minX+1||x>datos.campo.maxX-1||z<datos.campo.minZ+1||z>datos.campo.maxZ-1)continue;
   if(ruta.some(pt=>Math.hypot(pt.x-x,pt.z-z)<.26))continue;
   const h=datos.campo.muestrear(x,z);if(!Number.isFinite(h))continue;
   candidate.push({x,z,h,scale:.6+rnd()*.9,rot:rnd()*6.28,kind:n%3,color:n%4,cap:rnd()>.6});
  }
 }
 const obj=new THREE.Object3D();
 for(let kind=0;kind<3;kind++)for(let color=0;color<4;color++){
  const items=candidate.filter(c=>c.kind===kind&&c.color===color);
  if(!items.length)continue;
  const mesh=new THREE.InstancedMesh(geos[kind],mats[color],items.length);
  items.forEach((c,j)=>{
   obj.position.set(conv.x(c.x),conv.y(c.h),conv.z(c.z));
   obj.rotation.set(0,c.rot,0);obj.scale.setScalar(c.scale);
   obj.updateMatrix();mesh.setMatrixAt(j,obj.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;mesh.frustumCulled=false;group.add(mesh);
 }
 const caps=candidate.filter(c=>c.cap);
 const capMesh=new THREE.InstancedMesh(cap,sombrero,caps.length);
 caps.forEach((c,i)=>{
  obj.position.set(conv.x(c.x),conv.y(c.h)+c.scale*.35,conv.z(c.z));
  obj.rotation.set(.09,c.rot,.09);obj.scale.set(c.scale*.95,c.scale*.32,c.scale*.78);
  obj.updateMatrix();capMesh.setMatrixAt(i,obj.matrix);
 });
 capMesh.instanceMatrix.needsUpdate=true;capMesh.frustumCulled=false;group.add(capMesh);
 // Globos de dos tamaños, secundarios y lejos de la ruta.
 const colors=['#c57552','#e7c5a0'];const basket=new THREE.MeshStandardMaterial({color:'#796253',roughness:1});
 for(let k=0;k<2;k++){
  const p=ruta[Math.floor([.19,.74][k]*(ruta.length-1))],x=p.x+[1.9,-1.6][k],z=p.z+[1.15,-.8][k];
  if(x<datos.campo.minX+1||x>datos.campo.maxX-1||z<datos.campo.minZ+1||z>datos.campo.maxZ-1)continue;
  const y=conv.y(datos.campo.muestrear(x,z))+.53+k*.13;
  const balloon=new THREE.Group();const sphere=new THREE.Mesh(new THREE.SphereGeometry(.12,12,10),new THREE.MeshStandardMaterial({color:colors[k],roughness:.82}));
  sphere.scale.set(.9,1.16,.9);sphere.position.y=.11;balloon.add(sphere);
  const cup=new THREE.Mesh(new THREE.BoxGeometry(.055,.046,.05),basket);cup.position.y=-.08;balloon.add(cup);
  balloon.position.set(conv.x(x),y,conv.z(z));group.add(balloon);
 }
 return group;
}
