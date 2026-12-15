import * as THREE from 'three';
// Capadocia DEV: columnas de toba estilizadas, distribuidas en pequeñas familias.
// Decoración artística NO georreferenciada: el relieve y la ruta siguen viniendo del DEM/GPX.
export function crearCapadocia(datos,conv) {
 const grupo=new THREE.Group(),ruta=datos.ruta||[];
 if(ruta.length<20)return grupo;
 let seed=20261215;
 const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const piedras=['#D1AB92','#C49C85','#B98A77','#D8BCA5'];
 const materiales=piedras.map(color=>new THREE.MeshStandardMaterial({color,roughness:.98,flatShading:true,side:THREE.DoubleSide}));
 const coronas=['#9D7566','#A88372','#B48B77'].map(color=>new THREE.MeshStandardMaterial({color,roughness:1,flatShading:true,side:THREE.DoubleSide}));
 const dentro=(x,z)=>x>datos.campo.minX+1&&x<datos.campo.maxX-1&&z>datos.campo.minZ+1&&z<datos.campo.maxZ-1;
 // Un único cuerpo con hombros erosionados, sin piezas apiladas ni tapas cónicas.
 // La silueta cambia entre variantes; distintas capas se unen sin dejar huecos.
 const forma=(tipo)=>{
  const lados=11,radios=tipo===0?[.15,.16,.135,.11,.084,.077,.088,.091,.075,.038,.005]
    :tipo===1?[.17,.155,.13,.105,.092,.078,.084,.089,.072,.035,.005]
    :[.13,.145,.12,.10,.083,.07,.072,.082,.07,.039,.005];
  const y=[0,.055,.12,.19,.27,.34,.385,.425,.465,.5,.515];
  const pos=[],ind=[];
  for(let r=0;r<radios.length;r++)for(let k=0;k<lados;k++){
   const a=Math.PI*2*k/lados;
   const variacion=1+.085*Math.sin(k*2.7+r*.6+tipo*3)+.065*Math.sin(k*4.8+r*1.7);
   const radio=radios[r]*variacion;
   pos.push(Math.cos(a)*radio+Math.sin(r*.55+tipo)*r*.003,y[r],Math.sin(a)*radio+Math.cos(r*.43)*r*.002);
  }
  for(let r=0;r<radios.length-1;r++)for(let k=0;k<lados;k++){
   const a=r*lados+k,b=r*lados+(k+1)%lados,c=(r+1)*lados+k,d=(r+1)*lados+(k+1)%lados;
   ind.push(a,b,c,b,d,c);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(ind);
  g.computeVertexNormals();return g;
 };
 const geos=[forma(0),forma(1),forma(2)];
 const families=[.16,.33,.51,.67,.84];
 const instancias=[];
 for(let grupoIdx=0;grupoIdx<families.length;grupoIdx++){
  const i=Math.floor(families[grupoIdx]*(ruta.length-1)),p=ruta[i],q=ruta[Math.min(ruta.length-1,i+8)];
  const dx=q.x-p.x,dz=q.z-p.z,l=Math.hypot(dx,dz)||1;
  const lado=grupoIdx%2?1:-1;
  const origen={x:p.x-dz/l*(1.0+grupoIdx*.11)*lado,z:p.z+dx/l*(1.0+grupoIdx*.11)*lado};
  for(let n=0;n<5;n++){
   const x=origen.x+(rnd()-.5)*.8,z=origen.z+(rnd()-.5)*.8;
   if(!dentro(x,z)||ruta.some(r=>Math.hypot(r.x-x,r.z-z)<.33))continue;
   const h=datos.campo.muestrear(x,z);if(!Number.isFinite(h))continue;
   instancias.push({x,z,h,rot:rnd()*Math.PI*2,escala:.50+rnd()*.65,tipo:(n+grupoIdx)%3,color:(n+grupoIdx)%4});
  }
 }
 const obj=new THREE.Object3D();
 for(let t=0;t<3;t++)for(let c=0;c<4;c++){
  const items=instancias.filter(i=>i.tipo===t&&i.color===c);if(!items.length)continue;
  const mesh=new THREE.InstancedMesh(geos[t],materiales[c],items.length);
  items.forEach((p,i)=>{
   obj.position.set(conv.x(p.x),conv.y(p.h)-.02,conv.z(p.z));
   obj.rotation.set(0,p.rot,0);obj.scale.set(p.escala*.8,p.escala,p.escala*.8);
   obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;mesh.frustumCulled=false;grupo.add(mesh);
 }
 // Dos globos pequeños, no deben competir con ruta o paisaje.
 const tejidos=['#C47B54','#D5BA98'];
 const cesta=new THREE.MeshStandardMaterial({color:'#705646',roughness:1});
 for(let k=0;k<2;k++){
  const p=ruta[Math.floor([.26,.78][k]*(ruta.length-1))];
  const x=p.x+[1.7,-1.9][k],z=p.z+[.8,-1.2][k];
  if(!dentro(x,z))continue;
  const h=datos.campo.muestrear(x,z);if(!Number.isFinite(h))continue;
  const g=new THREE.Group(),tela=new THREE.MeshStandardMaterial({color:tejidos[k],roughness:.9});
  const globo=new THREE.Mesh(new THREE.SphereGeometry(.09,12,10),tela);
  globo.scale.set(.9,1.25,.9);globo.position.y=.16;g.add(globo);
  const canasta=new THREE.Mesh(new THREE.BoxGeometry(.045,.045,.043),cesta);canasta.position.y=-.065;g.add(canasta);
  g.position.set(conv.x(x),conv.y(h)+.5+k*.11,conv.z(z));grupo.add(g);
 }
 return grupo;
}
