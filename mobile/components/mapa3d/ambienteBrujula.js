import * as THREE from 'three';
// Diorama de fantasía original. Todos los objetos son geometría local.
export function crearAmbienteBrujula(datos,conv){
 const grupo=new THREE.Group(), piso=(x,z)=>conv.y(datos.campo.muestrear(x,z));
 const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.82,...extra});
 const roca=mat('#857869'),piedra=mat('#b6aa8b'),bronce=mat('#e9b861',{metalness:.48,roughness:.35}),madera=mat('#60412c');
 const pino=mat('#254b32'),hoja=mat('#5a824e'),cristal=mat('#7de7d6',{metalness:.12,roughness:.25,emissive:'#137569',emissiveIntensity:.3});
 const lava=mat('#dc3017',{emissive:'#b91505',emissiveIntensity:.65,side:THREE.DoubleSide});
 const lavaCaliente=mat('#ffe486',{emissive:'#ff7500',emissiveIntensity:1.2,side:THREE.DoubleSide});
 const agua=mat('#74e9ed',{emissive:'#197589',emissiveIntensity:.32,roughness:.3,side:THREE.DoubleSide});
 const espuma=mat('#ecffff',{emissive:'#a0d6df',emissiveIntensity:.24,side:THREE.DoubleSide});
 const poner=(g,m,x,z,subida=0)=>{const o=new THREE.Mesh(g,m);o.position.set(conv.x(x),piso(x,z)+subida,conv.z(z));grupo.add(o);return o;};
 let sem=5121;const rnd=()=>{sem=(Math.imul(1664525,sem)+1013904223)>>>0;return sem/4294967296;};
 // AIRE: molinos de piedra con velas de tela que se distinguen desde arriba.
 const tela=mat('#f5e4bd',{side:THREE.DoubleSide});
 for(const [x,z] of [[-6.8,-4.8],[-5.2,-5.4],[-3.8,-6.1]]){
   poner(new THREE.CylinderGeometry(.09,.15,.42,8),piedra,x,z,.21);
   poner(new THREE.ConeGeometry(.145,.18,8),madera,x,z,.49);
   const eje=poner(new THREE.SphereGeometry(.052,10,8),bronce,x,z,.39);
   for(let i=0;i<4;i++){const a=i*Math.PI/2+.4;const aspa=new THREE.Mesh(new THREE.BoxGeometry(.075,.34,.025),tela);aspa.position.set(eje.position.x+Math.sin(a)*.19,eje.position.y+Math.cos(a)*.19,eje.position.z+.12);aspa.rotation.z=-a;grupo.add(aspa);}
 }
 // Islas levitantes fuera del corredor; pequeñas nubes locales, no niebla.
 const nube=new THREE.MeshBasicMaterial({color:'#f7eee0',transparent:true,opacity:.52,depthWrite:false});
 for(const [x,z,s,alto] of [[-8.7,-3.1,.48,.55],[-5,-10.1,.58,.8],[-9.4,-9,.33,.65]]){
   const y=piso(x,z)+alto;
   const base=new THREE.Mesh(new THREE.ConeGeometry(s*.8,s*1.7,7),roca);base.rotation.z=Math.PI;base.position.set(conv.x(x),y,conv.z(z));grupo.add(base);
   const cima=new THREE.Mesh(new THREE.DodecahedronGeometry(s,0),mat('#c8b477'));cima.scale.set(1,.27,.9);cima.position.set(conv.x(x),y+s*.8,conv.z(z));grupo.add(cima);
   for(let j=0;j<3;j++){const n=new THREE.Mesh(new THREE.SphereGeometry(s*.31,9,6),nube);n.scale.set(1.8,.47,.9);n.position.set(conv.x(x)+(j-1)*s*.37,y-s*.40,conv.z(z)+s*.45);grupo.add(n);}
 }
 // Cintas de superficie anchas, no líneas de navegación. Cada borde se
 // ajusta individualmente al terreno para que la lava siga las laderas.
 const cinta=(cadena,ancho,material,alto=.023)=>{
   const curva=new THREE.CatmullRomCurve3(cadena.map(([x,z])=>new THREE.Vector3(x,0,z)));
   const pos=[],idx=[],pasos=80;
   for(let i=0;i<=pasos;i++){
     const t=i/pasos,p=curva.getPoint(t),d=curva.getTangent(t),n=Math.hypot(d.x,d.z)||1;
     const w=ancho*(.62+.38*Math.sin(t*Math.PI)+.15*Math.sin(t*38));
     for(const signo of [-1,1]){const x=p.x-d.z/n*w*signo,z=p.z+d.x/n*w*signo;pos.push(conv.x(x),piso(x,z)+alto,conv.z(z));}
     if(i){const a=(i-1)*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}
   }
   const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();grupo.add(new THREE.Mesh(geo,material));
 };
 // FUEGO: cráter luminoso, ríos anchos y ramificados fuera del recorrido.
 for(const cadena of [[[5,-5],[5.35,-5.65],[5.7,-6.25],[5.9,-6.85],[6.05,-7.45]],[[5,-5],[4.4,-4.65],[4.05,-4],[3.65,-3.4],[3.05,-2.85]],[[4.05,-4],[4.4,-3.5],[4.7,-3.05]]]){
   cinta(cadena,.17,lava,.041);cinta(cadena,.055,lavaCaliente,.052);
 }
 poner(new THREE.SphereGeometry(.23,20,10).scale(1,.20,1),lava,5,-5,.055);
 poner(new THREE.SphereGeometry(.135,16,8).scale(1,.13,1),lavaCaliente,5,-5,.095);
 // AGUA: cascada desde la quebrada norte y cristales en las orillas.
 cinta([[-6.15,.2],[-6,.47],[-6.15,.78],[-6.1,1.13],[-6.05,1.45]],.15,agua,.05);
 cinta([[-6.15,.2],[-6,.47],[-6.15,.78],[-6.1,1.13],[-6.05,1.45]],.052,espuma,.067);
 const gem=new THREE.ConeGeometry(.08,.32,5);
 for(const [x,z] of [[-8.8,1.8],[-8.2,4.7],[-5.5,5.9],[-3.5,3.9],[-3.8,1.3]]){
   for(let i=0;i<4;i++){const c=poner(gem,cristal,x+i*.18,z+i*.12,.13);c.rotation.z=(i-1.5)*.21;c.scale.setScalar(.75+rnd()*.65);}
 }
 // TIERRA: pinar instanciado de varias alturas, prados y ruinas.
 const capacidad=260;
 const troncos=new THREE.InstancedMesh(new THREE.CylinderGeometry(.018,.029,.16,6),madera,capacidad);
 const copas=new THREE.InstancedMesh(new THREE.ConeGeometry(.095,.32,7),pino,capacidad);
 const copas2=new THREE.InstancedMesh(new THREE.ConeGeometry(.069,.24,7),hoja,capacidad);
 const ob=new THREE.Object3D();let n=0;
 for(let j=0;j<1400&&n<capacidad;j++){const x=.8+rnd()*9.0,z=1.8+rnd()*8.1,h=datos.campo.muestrear(x,z);
   if(h>1250||Math.hypot(x-4,z-2)<1.4||datos.ruta.some(p=>Math.hypot(p.x-x,p.z-z)<.25))continue;
   const s=.68+rnd()*.88;ob.scale.setScalar(s);
   for(const [mesh,y] of [[troncos,.08],[copas,.22],[copas2,.36]]){ob.position.set(conv.x(x),conv.y(h)+y*s,conv.z(z));ob.updateMatrix();mesh.setMatrixAt(n,ob.matrix);}n++;
 }
 for(const m of [troncos,copas,copas2]){m.count=n;grupo.add(m);}
 // Restos de un templo con dos portales, columnas y dinteles.
 for(const [x,z] of [[3.2,7.1],[7.3,3.8]]){
   const y=piso(x,z);
   for(const dx of [-.25,.25]){const p=new THREE.Mesh(new THREE.BoxGeometry(.10,.43,.13),piedra);p.position.set(conv.x(x)+dx,y+.21,conv.z(z));grupo.add(p);
     const cap=new THREE.Mesh(new THREE.BoxGeometry(.15,.07,.18),roca);cap.position.set(conv.x(x)+dx,y+.44,conv.z(z));grupo.add(cap);}
   poner(new THREE.BoxGeometry(.64,.10,.17),piedra,x,z,.50);
 }
 // META: plataforma, anillos concéntricos y púas de los cuatro elementos.
 const x=4,z=2,y=piso(x,z);
 poner(new THREE.CylinderGeometry(.73,.84,.18,40),roca,x,z,.025);
 poner(new THREE.CylinderGeometry(.64,.70,.11,40),piedra,x,z,.15);
 for(const radio of [.60,.45]){const anillo=poner(new THREE.TorusGeometry(radio,.037,10,48),bronce,x,z,.24);anillo.rotation.x=Math.PI/2;}
 const colores=['#e3cd87','#ff6a30','#42d1df','#7aae72'];
 for(let i=0;i<4;i++){const a=i*Math.PI/2;const punta=new THREE.Mesh(new THREE.ConeGeometry(.13,.50,4),mat(colores[i],{metalness:.25}));punta.position.set(conv.x(x)+Math.sin(a)*.30,y+.27,conv.z(z)+Math.cos(a)*.30);punta.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(Math.sin(a),0,Math.cos(a)));grupo.add(punta);}
 poner(new THREE.CylinderGeometry(.11,.18,.23,10),bronce,x,z,.33);
 poner(new THREE.OctahedronGeometry(.13),cristal,x,z,.53);
 return grupo;
}
