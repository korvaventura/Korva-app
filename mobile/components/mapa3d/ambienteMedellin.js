import * as THREE from 'three';
import celdas from './medellinCeldas.json';
// Densidad de calles OSM auditada (ODbL); edificios, tren y flores son
// representaciones artísticas a escala de diorama, no huellas constructivas.
export function colorearMedellin(datos,col) {
 const {xs,zs,nx,nz,geo}=datos.campo;
 const mapa=new Map(), paso=.22;
 for(const [lat,lon,d] of celdas){const {x,z}=geo.proy.aKm(lat,lon);mapa.set(Math.round(x/paso)+','+Math.round(z/paso),d);}
 const mineral=new THREE.Color('#a49a88');
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const u=xs[i]/paso,v=zs[j]/paso,a=Math.floor(u),b=Math.floor(v);let d=0;
  for(let dy=0;dy<=1;dy++)for(let dx=0;dx<=1;dx++)d+=(mapa.get((a+dx)+','+(b+dy))||0)*(1-Math.abs(u-a-dx))*(1-Math.abs(v-b-dy));
  const t=Math.min(.91,d*1.1),k=(j*nx+i)*3;
  col[k]=col[k]*(1-t)+mineral.r*t;col[k+1]=col[k+1]*(1-t)+mineral.g*t;col[k+2]=col[k+2]*(1-t)+mineral.b*t;
 }
}
export function crearMedellin(datos,conv){
 const g=new THREE.Group(),p=datos.campo.geo.proy, h=(x,z)=>datos.campo.muestrear(x,z), box=[], flores=[];
 let seed=2027;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const poner=(arr,x,z,w,d,alto,color,extra=0,ang=0)=>{const y=h(x,z);if(!Number.isFinite(y))return;arr.push({x:conv.x(x),z:conv.z(z),y:conv.y(y+extra+alto/2),w:conv.x(w),d:conv.z(d),a:conv.y(alto),color,ang});};
 const tonos=['#a75c43','#bc8467','#d0b7a0','#c1b9aa','#8f7b6c','#e1d4bf'];
 for(const [lat,lon,d] of celdas){const q=p.aKm(lat,lon);for(let i=0;i<(d>.7?3:1);i++){
   const x=q.x+(rnd()-.5)*.15,z=q.z+(rnd()-.5)*.15;
   const alto=(d>.8?30:13)+rnd()*(d>.8?65:23);
   poner(box,x,z,.035+rnd()*.035,.035+rnd()*.04,alto,tonos[Math.floor(rnd()*tonos.length)]);
 }}
 // Flores estilizadas en Jardín Botánico y Santa Elena; no son inventario botánico.
 for(const [lat,lon] of [[6.2709,-75.5636],[6.20946,-75.49823],[6.26089,-75.49416]]){
  const q=p.aKm(lat,lon);for(let i=0;i<44;i++){const x=q.x+(rnd()-.5)*.38,z=q.z+(rnd()-.5)*.32;poner(flores,x,z,.025,.025,17,['#e44c8b','#f3ba38','#b65bda','#f06d47'][i%4],8);}
 }
 // Un tren de diorama, cercano al corredor del Metro, no una vía cartográfica.
 const t=p.aKm(6.235,-75.5709);for(let i=0;i<4;i++){const z=t.z+i*.11;poner(box,t.x,z,.065,.095,32,'#e9eee7',18);poner(box,t.x,z,.069,.096,8,'#39964a',24);poner(box,t.x,z,.052,.09,9,'#273c48',46);}
 // Cabinas de metrocable estilizadas junto al acceso a la región de Arví.
 const a=p.aKm(6.271,-75.514),b=p.aKm(6.262,-75.499);
 const cable=[];for(let i=0;i<=12;i++){let t=i/12,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;cable.push(conv.pos(x,h(x,z)+180,z));if(i%4===0)poner(box,x,z,.018,.018,180,'#7f8a86');if(i%3===1){poner(box,x,z,.07,.065,45,'#d5d9d6',127);poner(box,x,z,.071,.066,13,'#344b59',149);}}
 const linea=new THREE.Line(new THREE.BufferGeometry().setFromPoints(cable),new THREE.LineBasicMaterial({color:'#414d50'}));g.add(linea);
 function malla(arr,geo){const m=new THREE.InstancedMesh(geo,new THREE.MeshLambertMaterial({color:0xffffff}),arr.length),o=new THREE.Object3D();arr.forEach((e,i)=>{o.position.set(e.x,e.y,e.z);o.scale.set(e.w,e.a,e.d);o.rotation.y=e.ang;o.updateMatrix();m.setMatrixAt(i,o.matrix);m.setColorAt(i,new THREE.Color(e.color));});m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;g.add(m);}
 malla(box,new THREE.BoxGeometry(1,1,1));malla(flores,new THREE.IcosahedronGeometry(.7,0));return g;
}
