import * as THREE from 'three';
// Rorbuer simbólicas en las poblaciones del trazado, no edificios georreferenciados.
export function crearLofoten(datos,conv){
 const grupo=new THREE.Group(),proy=datos.campo.geo.proy,locs=[[67.87954,12.97778],[67.92816,13.08339],[67.9453,13.13261],[68.0353,13.34794],[68.15657,14.20651],[68.23556,14.56183]];
 const mat=new THREE.MeshStandardMaterial({color:'#a13228'}),techo=new THREE.MeshStandardMaterial({color:'#343e47'}),ventana=new THREE.MeshBasicMaterial({color:'#f5c36a'});
 for(const [lat,lon] of locs){const p=proy.aKm(lat,lon);let n=0;for(let a=0;a<16&&n<4;a++){const ang=a*Math.PI/8,x=p.x+Math.cos(ang)*.18,z=p.z+Math.sin(ang)*.18,h=datos.campo.muestrear(x,z);if(h<3||h>80)continue;n++;const w=conv.x(.10),d=conv.z(.075),alto=conv.y(30),base=conv.y(h);const caja=new THREE.Mesh(new THREE.BoxGeometry(w,alto,d),mat);caja.position.set(conv.x(x),base+alto/2,conv.z(z));grupo.add(caja);const roof=new THREE.Mesh(new THREE.CylinderGeometry(0,w*.72,conv.y(20),4),techo);roof.rotation.y=Math.PI/4;roof.position.set(conv.x(x),base+alto+conv.y(9),conv.z(z));roof.scale.z=.75;grupo.add(roof);const window=new THREE.Mesh(new THREE.BoxGeometry(w*.25,alto*.3,d*1.015),ventana);window.position.set(conv.x(x),base+alto*.56,conv.z(z));grupo.add(window);}}
 return grupo;
}