'use strict';
// Solo piloto DEV: consultar GPX regional; no publicar ni redistribuir comercialmente.
const https=require('node:https'),fs=require('node:fs'),path=require('node:path');
const {gpxPuntos,distancias}=require('../compilarGeografia');
const {nuevoBorrador,exportarManifiesto}=require('../../../mobile/services/desafios/maestroCore');
const FUENTE='https://2016.cappadociaultratrail.com/media/courses/cappadocia-ultra-trail.kml';
const PAGINA='https://2016.cappadociaultratrail.com/';
const UNESCO='https://whc.unesco.org/en/list/357';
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
 const xml=await descargar(FUENTE);
 if(!/<kml[\\s>]/i.test(xml))throw Error('Fuente histórica no entregó KML; no reemplazar por circuito corto');
 const segmentos=[...xml.matchAll(/<LineString\\b[^>]*>[\\s\\S]*?<coordinates>([\\s\\S]*?)<\\/coordinates>[\\s\\S]*?<\\/LineString>/gi)];
 const rutas=segmentos.map(m=>m[1].trim().split(/\\s+/).map(v=>{
   const [lon,lat]=v.split(',').map(Number);return [lat,lon];
 })).filter(p=>p.length>40);
 if(!rutas.length)throw Error('KML sin LineString larga y continua');
 if(rutas.length!==1)throw Error('KML con varias LineString: requiere auditoría de continuidad');
 const bruto=rutas[0];
 if(bruto.some(p=>!Number.isFinite(p[0])||!Number.isFinite(p[1])||Math.abs(p[0])>90||Math.abs(p[1])>180))throw Error('KML con coordenadas inválidas');
 const puntos=bruto.filter((p,i)=>i===0||p[0]!==bruto[i-1][0]||p[1]!==bruto[i-1][1]);
 const {acumulado,totalKm,saltos}=distancias(puntos);
 if(puntos.length<80||totalKm<95||totalKm>135||saltos.length)throw Error('GPX no apto: '+JSON.stringify({vertices:puntos.length,totalKm,saltos:saltos.slice(0,3)}));
 const n=14,indices=[0];
 for(let i=1;i<n-1;i++){
  const target=totalKm*i/(n-1);
  let j=indices.at(-1)+1;
  while(j<puntos.length-(n-i)&&acumulado[j]<target)j++;
  indices.push(j);
 }
 indices.push(puntos.length-1);
 if(new Set(indices).size!==n)throw Error('Anclas repetidas');
 // Hitos narrativos en orden de progresión. Sus nombres describen temas, no POI falsamente anclados.
 const nombres=['Inicio · Ürgüp','Los caminos de toba','La piedra volcánica','Refugios de roca','Valles esculpidos','La ciudad en la piedra','Senderos de altura','Palomares de Capadocia','Las chimeneas de hadas','Formas imposibles','Entre mesetas','El paisaje protegido','Últimos valles','Meta · Ürgüp'];
 const pistas=[
 'Todo empieza en Ürgüp, entre las mesetas de Anatolia.','La superficie parece blanda, pero guarda memoria volcánica.',
 'Las rocas de aquí nacieron mucho antes de los caminos.','En estas tierras, excavar fue también una forma de habitar.',
 'La erosión convirtió antiguos depósitos volcánicos en corredores.','Algunas construcciones no se levantaron: se excavaron.',
 'El paisaje muestra cómo se conectan mesetas y barrancos.','La piedra conserva una curiosa historia de palomas.',
 'Una capa más resistente puede proteger la roca inferior.','No hay dos siluetas exactamente iguales.',
 'El relieve no es decoración: es el desafío.','Naturaleza y cultura comparten la misma protección.',
 'Queda un último esfuerzo entre valles y caminos.','La travesía termina donde empezó: Ürgüp.'
 ];
 const relatos=[
 'Ürgüp abre una travesía por la Anatolia central. Capadocia es famosa por sus valles volcánicos y por la manera en que la erosión convirtió la piedra en arquitectura natural. Dato curioso: el paisaje de Göreme combina patrimonio cultural y natural reconocido por la UNESCO.',
 'La toba es una roca formada por materiales expulsados durante actividad volcánica. Puede ser relativamente fácil de trabajar, algo que aprovechó la gente de Capadocia durante siglos. Mirá el terreno: la aventura empieza literalmente sobre capas de historia geológica.',
 'No son montañas pintadas a mano: muchos relieves de Capadocia se originaron en depósitos volcánicos y se transformaron por la lluvia y la erosión. Las capas presentan resistencias distintas, y esa diferencia explica parte de sus formas más extrañas.',
 'Capadocia es conocida por las viviendas, almacenes y lugares de culto excavados directamente en su roca. La piedra blanda ofrecía abrigo y también permitió crear espacios interiores sorprendentes. En este desafío, la roca cuenta tanto como el camino.',
 'Los valles de Göreme son resultado de una erosión prolongada del terreno volcánico. El agua abrió surcos y corredores mientras dejaba crestas y agujas de piedra. Dato raro: el escenario parece una escultura, pero su artista fue el tiempo.',
 'En el área de Göreme se conservan numerosas iglesias excavadas en roca, algunas con frescos bizantinos. No fueron edificios tradicionales levantados piedra por piedra: se vaciaba el interior del propio macizo. Una arquitectura que nace del terreno.',
 'El paisaje de Capadocia alterna mesetas, laderas y valles excavados en materiales volcánicos. Por eso una vista desde arriba revela una red de surcos que no se aprecia desde el sendero. Seguir avanzando permite descubrir esa escala.',
 'Los palomares excavados en paredes rocosas forman parte de la historia rural de Capadocia. Las palomas y sus excrementos tuvieron utilidad para la agricultura local. Un detalle pequeño que vincula naturaleza, trabajo humano y paisaje.',
 'Las famosas chimeneas de hadas surgen por erosión diferencial: capas o bloques de roca más resistente protegen a veces el material blando que queda debajo. Sus sombreros no son piezas añadidas, sino parte de un proceso geológico real.',
 'Algunas chimeneas de hadas tienen siluetas estrechas, otras son anchas o aparecen en conjuntos. Los cambios en resistencia, fracturas y erosión ayudan a explicar sus diferencias. La variedad es precisamente lo que las hace memorables.',
 'Capadocia no es un solo valle, sino una extensa región de mesetas y corredores rocosos. Los caminos atraviesan paisajes que cambian con la orientación del terreno y la luz. Esta etapa celebra la constancia en las distancias largas.',
 'Göreme y los sitios rupestres de Capadocia ingresaron en la Lista del Patrimonio Mundial en 1985. La UNESCO reconoce tanto los valores naturales del paisaje erosionado como los testimonios humanos excavados en la roca.',
 'Cerca del final, recordá todo lo atravesado: tobas volcánicas, valles, formaciones erosionadas y huellas de comunidades antiguas. La ruta representa un desafío acumulativo, no una carrera organizada ni un itinerario de navegación.',
 'Llegaste a la meta virtual de Ürgüp. Completaste una gran travesía por el paisaje de Capadocia y sus historias geológicas y culturales. Cada kilómetro acumulado cuenta: el logro es tuyo, sin reloj ni fecha límite.'
 ];
 const kmVirtual=114;
 const borrador=nuevoBorrador('montana');
 Object.assign(borrador,{clave:'capadocia',nombre:'Capadocia · prueba 3D local',pais:'Turquía',distanciaKm:kmVirtual,fuente:FUENTE,licencia:'Uso interno DEV de referencia: licencia comercial/redistribución no acreditada, NO publicar. Fuente histórica 2016: '+PAGINA,trazaRevisada:true});
 borrador.checkpoints=indices.map((j,i)=>({id:i===0?'inicio':i===n-1?'meta':'etapa_'+i,nombre:nombres[i],km:i===0?0:i===n-1?kmVirtual:+(kmVirtual*acumulado[j]/totalKm).toFixed(3),lat:puntos[j][0],lon:puntos[j][1],pista:pistas[i],desc:relatos[i],fuente:UNESCO,ficcion:false}));
 // Hitos temáticos: los nombres intermedios NO pretenden geolocalizar POIs. Revisar posiciones antes de uso público.
 const manifesto=exportarManifiesto(borrador),dir='tools/desafios/maestro/entrada';
 // Capadocia DEV: sustrato de toba volcánica y valles erosionados. No DEM sintético.
 // Ruta histórica de 114 km: KML real y DEM, sujeto a licencia comercial; cámara genérica sin cambios.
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
