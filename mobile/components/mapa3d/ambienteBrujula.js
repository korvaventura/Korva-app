import * as THREE from 'three';
// Objetos de autor: molino de viento, lava, cristales y bosque, brújula de bronce.
export function crearAmbienteBrujula(datos,conv){
 const grupo=new THREE.Group(), piso=(x,z)=>conv.y(datos.campo.muestrear(x,z));
 const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.8,...extra});
 const roca=mat('#746957'),bronce=mat('#e4b66f',{metalness:.62,roughness:.32}),madera=mat('#573924');
 const pino=mat('#244c32'),hoja=mat('#42764e'),cristal=mat('#7eebdb',{metalness:.12,roughness:.28,emissive:'#167e80',emissiveIntensity:.25});
 const lava=mat('#ff5015',{emissive:'#ff4300',emissiveIntensity:1.3});
 const poner=(g,m,x,z,subida=0)=>{const o=new THREE.Mesh(g,m);o.position.set(conv.x(x),piso(x,z)+subida,conv.z(z));grupo.add(o);return o;};
 const cilindro=new THREE.CylinderGeometry(.045,.075,.23,8);
 const aspas=new THREE.BoxGeometry(.035,.31,.025);
 for(const [x,z] of [[-6.8,-4.8],[-5.2,-5.4],[-3.8,-6.1]]){
   poner(cilindro,roca,x,z,.115);
   const eje=poner(new THREE.SphereGeometry(.028,8,6),bronce,x,z,.25);
   for(let i=0;i<4;i++){const a=i*Math.PI/2+.4;const aspa=new THREE.Mesh(aspas,bronce);aspa.position.set(eje.position.x+Math.sin(a)*.13,eje.position.y+Math.cos(a)*.13,eje.position.z+.04);aspa.rotation.z=-a;grupo.add(aspa);}
 }
 // Corriente luminosa pegada a la superficie: evita cilindros flotantes.
 for(const cadena of [[[5,-5],[5.3,-5.8],[5.8,-6.6],[6.2,-7.1],[6.3,-7.8]],[[5,-5],[4.3,-4.5],[3.8,-3.8],[3.2,-3.1],[3.0,-2.3]]]){
   const pts=[];
   for(let i=1;i<cadena.length;i++)for(let j=0;j<10;j++){const t=j/10,x=THREE.MathUtils.lerp(cadena[i-1][0],cadena[i][0],t),z=THREE.MathUtils.lerp(cadena[i-1][1],cadena[i][1],t);pts.push(new THREE.Vector3(conv.x(x),piso(x,z)+.018,conv.z(z)));}
   const c=new THREE.CatmullRomCurve3(pts);grupo.add(new THREE.Mesh(new THREE.TubeGeometry(c,48,.037,5,false),lava));
 }
 poner(new THREE.SphereGeometry(.16,16,8).scale(1,.12,1),lava,5,-5,.035);
 const piedra=new THREE.ConeGeometry(.045,.18,5);
 for(const [x,z] of [[-8.7,1.8],[-8.2,4.7],[-5.5,5.9],[-3.5,3.9],[-3.8,1.3]]){
   for(let i=0;i<3;i++){const c=poner(piedra,cristal,x+i*.14,z+i*.12,.07);c.rotation.z=(i-1)*.18;}
 }
 // Instancias: siluetas claras de pinos sin decenas de draw calls.
 let sem=5121;const rnd=()=>{sem=(Math.imul(1664525,sem)+1013904223)>>>0;return sem/4294967296;};
 const troncos=new THREE.InstancedMesh(new THREE.CylinderGeometry(.013,.018,.11,5),madera,70);
 const copas=new THREE.InstancedMesh(new THREE.ConeGeometry(.075,.24,7),pino,70);
 const copas2=new THREE.InstancedMesh(new THREE.ConeGeometry(.055,.17,7),hoja,70);
 const ob=new THREE.Object3D();let n=0;
 for(let j=0;j<180&&n<70;j++){const x=1+rnd()*8,z=2+rnd()*8,h=datos.campo.muestrear(x,z);if(h>950||datos.ruta.some(p=>Math.hypot(p.x-x,p.z-z)<.30))continue;const s=.7+rnd()*.7;ob.scale.setScalar(s);
  for(const [mesh,y] of [[troncos,.055],[copas,.17],[copas2,.27]]){ob.position.set(conv.x(x),conv.y(h)+y*s,conv.z(z));ob.updateMatrix();mesh.setMatrixAt(n,ob.matrix);}n++;
 }
 for(const m of [troncos,copas,copas2]){m.count=n;grupo.add(m);}
 // Monumento final, anillo de bronce y cuatro puntas.
 const x=4,z=2,y=piso(x,z)+.09;
 poner(new THREE.CylinderGeometry(.46,.5,.12,32),roca,x,z,.035);
 const anillo=poner(new THREE.TorusGeometry(.35,.038,8,40),bronce,x,z,.12);anillo.rotation.x=Math.PI/2;
 const colores=['#e3cd87','#ff6a30','#42d1df','#7aae72'];
 for(let i=0;i<4;i++){const a=i*Math.PI/2;const punta=new THREE.Mesh(new THREE.ConeGeometry(.095,.28,4),mat(colores[i],{metalness:.35}));punta.position.set(conv.x(x)+Math.sin(a)*.19,y+.07,conv.z(z)+Math.cos(a)*.19);punta.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(Math.sin(a),0,Math.cos(a)));grupo.add(punta);}
 poner(new THREE.SphereGeometry(.10,12,8),bronce,x,z,.15);
 return grupo;
}
