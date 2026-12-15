'use strict';
// Solo piloto DEV: consultar GPX regional; no publicar ni redistribuir comercialmente.
const https=require('node:https'),fs=require('node:fs'),path=require('node:path');
const {gpxPuntos,distancias}=require('../compilarGeografia');
const {nuevoBorrador,exportarManifiesto}=require('../../../mobile/services/desafios/maestroCore');
const FUENTE='https://www.discovercappadocia.com/assets/upload/bisiklet/mtb-20-goreme-kiliclar-kizilcukur-cavusin-goreme.gpx';
const PAGINA='https://www.discovercappadocia.com/bisiklet/goreme-swords-valley-rose-red-valleys-love-valley-zemi-valley-goreme/51';
function descargar(u,redirs=0){
 if(redirs>3) return Promise.reject(Error('Exceso de redirecciones'));
 return new Promise((resolve,reject)=>{
  https.get(u,{headers:{'User-Agent':'Korva-Maestro-DEV/0.1 (internal research; no redistribution)','Accept':'application/gpx+xml,application/xml,text/xml,*/*'}},res=>{
   if(res.statusCode>=300&&res.statusCode<400&&res.headers.location){res.resume();return resolve(descargar(new URL(res.headers.location,u).href,redirs+1));}
   if(res.statusCode!==200){res.resume();return reject(Error('GPX HTTP '+res.statusCode));}
   let data='';res.setEncoding('utf8');res.on('data',x=>{data+=x;if(data.length>12e6)res.destroy(Error('GPX demasiado grande'));});
   res.on('end',()=>resolve(data));res.on('error',reject);
  }).on('error',reject);
 });
}
async function main(){
 const xml=await descargar(FUENTE), bruto=gpxPuntos(xml);
 const puntos=bruto.filter((p,i)=>i===0||p[0]!==bruto[i-1][0]||p[1]!==bruto[i-1][1]);
 const {acumulado,totalKm,saltos}=distancias(puntos);
 if(puntos.length<40||totalKm<5||totalKm>180||saltos.length)throw Error('GPX no apto: '+JSON.stringify({vertices:puntos.length,totalKm,saltos:saltos.slice(0,3)}));
 const n=10,indices=[0];
 for(let i=1;i<n-1;i++){
  const target=totalKm*i/(n-1);
  let j=indices.at(-1)+1;
  while(j<puntos.length-(n-i)&&acumulado[j]<target)j++;
  indices.push(j);
 }
 indices.push(puntos.length-1);
 if(new Set(indices).size!==n)throw Error('Anclas repetidas');
 const nombres=['Inicio · Göreme','Valle de las Espadas','Tierra volcánica','Valles de piedra','Iglesias excavadas','Rocas de colores','Miradores de Capadocia','Formaciones gigantes','Último valle','Meta · Göreme'];
 const pistas=['La travesía comienza entre rocas volcánicas.','El camino empieza a internarse entre paredes talladas.','La roca conserva el rastro del tiempo.','Un paisaje esculpido por agua y viento.','La historia también se encuentra dentro de la piedra.','Observá cómo cambia el tono de los valles.','La perspectiva del paisaje se transforma.','Las formaciones dominan el horizonte.','El último tramo exige constancia.','Completaste la travesía entre valles.'];
 const relatos=[
  'Capadocia es conocida por sus valles de origen volcánico. Comienza un recorrido virtual por un territorio donde la erosión convirtió la roca en formas extraordinarias.',
  'Los senderos de la región atraviesan corredores de roca y pendientes naturales. Esta etapa celebra el primer esfuerzo sostenido de una aventura de trail.',
  'La toba volcánica es uno de los materiales que definen el paisaje de Capadocia. Con el paso de muchísimo tiempo, el clima y la erosión fueron modelando el terreno.',
  'En Capadocia, la geología no funciona como simple decorado: determina las formas del camino y las vistas del entorno. Cada kilómetro virtual descubre otra perspectiva.',
  'Durante siglos, comunidades de la región excavaron viviendas y espacios religiosos en la roca blanda. La relación entre paisaje y vida humana es parte de su identidad.',
  'Los valles de la región exhiben tonos cálidos y texturas cambiantes. Las diferencias de color y la incidencia de la luz vuelven especial cada panorámica.',
  'Un mirador invita a observar el terreno como un conjunto de valles y formaciones conectadas. Desde aquí la travesía se comprende como un camino y no una postal.',
  'Las llamadas chimeneas de hadas son formaciones naturales características de Capadocia. La erosión diferencial ayuda a explicar sus siluetas singulares.',
  'La última etapa recupera el motivo central del desafío: avanzar con constancia a través de un paisaje irrepetible. El progreso se gana kilómetro a kilómetro.',
  'Llegaste al final de la travesía virtual de Capadocia. La meta reconoce el esfuerzo acumulado y la exploración de uno de los paisajes volcánicos más singulares del mundo.'
 ];
 const kmVirtual=Math.max(5,Math.round(totalKm));
 const borrador=nuevoBorrador('montana');
 Object.assign(borrador,{clave:'capadocia',nombre:'Capadocia · prueba 3D local',pais:'Turquía',distanciaKm:kmVirtual,fuente:FUENTE,licencia:'Uso solo para evaluación interna DEV. Descarga accesible; permiso de reutilización comercial y redistribución NO acreditado. Fuente: '+PAGINA,trazaRevisada:true});
 borrador.checkpoints=indices.map((j,i)=>({id:i===0?'inicio':i===n-1?'meta':'etapa_'+i,nombre:nombres[i],km:i===0?0:i===n-1?kmVirtual:+(kmVirtual*acumulado[j]/totalKm).toFixed(3),lat:puntos[j][0],lon:puntos[j][1],pista:pistas[i],desc:relatos[i],fuente:PAGINA,ficcion:false}));
 // Hitos temáticos: los nombres intermedios NO pretenden geolocalizar POIs. Revisar posiciones antes de uso público.
 const manifesto=exportarManifiesto(borrador),dir='tools/desafios/maestro/entrada';
 // Capadocia DEV: sustrato de toba volcánica y valles erosionados. No DEM sintético.
 // Se preservan cámara, rutas, anclas y distancias del primer piloto aprobado.
 manifesto.estilo.exageracion=2.3;
 manifesto.estilo.pisos={
  ...manifesto.estilo.pisos,
  inicioBosqueM:9500,bosqueAlSurZ:9500,lineaArbolesM:9500,
  lineaNieveM:12500,nieveBajaHaciaSurM:0,intensidadOtono:0
 };
 manifesto.estilo.paleta={
  ...manifesto.estilo.paleta,
  estepa:'#C4A080',turba:'#AD846B',bosque:'#B99B7D',bosqueClaro:'#C6A788',
  lengaOtono:'#BB8E71',vega:'#B5A083',pedrero:'#D3AE92',roca:'#AE7968',
  nieve:'#E2C9B2',costa:'#C8A48B',sombra:'#8C766F'
 };
 manifesto.estilo.atmosfera={...manifesto.estilo.atmosfera,
  horizonte:'#B9A394',medio:'#BDA49A',cenit:'#8EA3B9',resplandor:'#EAC6A2'};
 manifesto.estilo.luz={colorSuelo:'#B68D78',colorSol:'#FFE1BE',
  colorCielo:'#D9C7B9',intensidadSol:1.7,intensidadHemi:1.5,
  intensidadRelleno:1.1,sombraMin:.94};
 fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifesto,null,2)+'\n');
 fs.writeFileSync(path.join(dir,'recorrido.geojson'),JSON.stringify({type:'Feature',properties:{fuente:FUENTE,uso:'Piloto DEV interno; no publicar',attribution:'Discover Cappadocia / Ahiler Development Agency'},geometry:{type:'LineString',coordinates:puntos.map(([lat,lon])=>[lon,lat])}}));
 console.log(JSON.stringify({kmGeograficos:totalKm,kmVirtuales:kmVirtual,vertices:puntos.length,hitos:n,fuente:FUENTE,uso:'SOLO DEV, licencia comercial pendiente'}));
}
main().catch(e=>{console.error(e);process.exitCode=1});
