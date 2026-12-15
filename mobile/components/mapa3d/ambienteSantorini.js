import * as THREE from 'three';
// Casas cicládicas simbólicas: grupos pequeños, no edificios georreferenciados.
export function crearSantorini(datos,conv){
 const grupo=new THREE.Group(),ruta=datos.ruta||[];
 if(ruta.length<10)return grupo;
 const blanco=new THREE.MeshStandardMaterial({color:'#F5F0E6',roughness:.94});
 const cal=new THREE.MeshStandardMaterial({color:'#E8E6DD',roughness:.9});
 const azul=new THREE.MeshStandardMaterial({color:'#326FAD',roughness:.8});
 const oscuro=new THREE.MeshStandardMaterial({color:'#344D63',roughness:.9});
 const proy=datos.campo.geo.proy;
 const porKm=km=>{let i=0;while(i<ruta.length-1&&ruta[i].km<km)i++;return ruta[i];};
 const puntos=[.035,.13,.26,.89,.965];
 for(let c=0;c<puntos.length;c++){
  const p=porKm(ruta.at(-1).km*puntos[c]);
  const alrededor= c%2?1:-1;
  for(let n=0;n<5;n++){
   const x=p.x+alrededor*(.16+.12*(n%3)),z=p.z+((n-2)*.12);
   if(x<datos.campo.minX||x>datos.campo.maxX||z<datos.campo.minZ||z>datos.campo.maxZ)continue;
   if(ruta.some(v=>Math.hypot(v.x-x,v.z-z)<.10))continue;
   const h=datos.campo.muestrear(x,z);
   if(!Number.isFinite(h)||h<15)continue;
   const w=.055+(n%2)*.018,t=.045+(n%3)*.01;
   const height=.055+(n%3)*.017;
   const m=new THREE.Mesh(new THREE.BoxGeometry(w,height,t),n%3?blanco:cal);
   m.position.set(conv.x(x),conv.y(h)+height/2,conv.z(z));grupo.add(m);
   if(n===2){
    const dome=new THREE.Mesh(new THREE.SphereGeometry(.027,12,7,0,Math.PI*2,0,Math.PI/2),azul);
    dome.position.set(conv.x(x),conv.y(h)+height,conv.z(z));grupo.add(dome);
   }
   const puerta=new THREE.Mesh(new THREE.PlaneGeometry(.012,.023),oscuro);
   puerta.position.set(conv.x(x)+w/2+.0005,conv.y(h)+.014,conv.z(z));puerta.rotation.y=Math.PI/2;grupo.add(puerta);
  }
 }
 return grupo;
}
