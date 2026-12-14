// Edición especial: una sola expedición, cuatro conquistas. Universo ficticio Korva.
const etapas = [
 {id:'aire',nombre:'Aire',inicio:0,fin:5,color:'#d9bc75'},
 {id:'fuego',nombre:'Fuego',inicio:5,fin:15,color:'#ff6738'},
 {id:'agua',nombre:'Agua',inicio:15,fin:30,color:'#31c9d8'},
 {id:'tierra',nombre:'Tierra',inicio:30,fin:51,color:'#80bc78'},
];
const hitos = [
 [0,-8,-6,'inicio','El llamado','🧭','La aguja sin norte','Una mañana encontrás una brújula que no señala el norte. Sus cuatro puntas están apagadas. Una inscripción dice que no existe un rumbo correcto: solo el que te atrevés a recorrer. Hoy empieza tu expedición.'],
 [2.5,-5,-8,'vientos','Colinas del Viento','🌬️','El canto invisible','Los antiguos viajeros dejaron piedras perforadas en estas lomas. El viento atraviesa sus huecos y crea una melodía distinta cada día. Dicen que quien escucha sin apurarse encuentra el primer rumbo.'],
 [5,-1,-6,'fin_aire','Sello del Aire','🌪️','Primera orientación','En el último arco, la punta dorada despierta. El aire no te pide vencerlo: te enseña a adaptarte. Ya tenés la primera de las cuatro orientaciones de tu brújula.'],
 [8,2,-8,'cenizas','Valle de Cenizas','🔥','La tierra que respira','El suelo cambia de color y una luz rojiza se asoma entre las grietas de la roca. Una antigua fragua habría encendido aquí el corazón de la brújula, según la leyenda de este mundo.'],
 [11,7,-6,'volcan','Guardián de Brasa','🌋','El ojo del volcán','Una corona de piedra oscura rodea el cráter. Desde su flanco podés ver los ríos brillantes que bajan por la montaña. En esta leyenda, el fuego recuerda que la fuerza también necesita dirección.'],
 [15,4,-1,'fin_fuego','Sello del Fuego','🔥','Segunda orientación','La segunda punta de la brújula se enciende. Atrás quedan las laderas de ceniza; adelante, el rumor del agua. El fuego no era el destino, sino la energía que te trajo hasta acá.'],
 [19,0,0,'cauce','Puerta de las Aguas','💧','Un cauce secreto','El camino desciende hasta una quebrada de tonos turquesa. La leyenda cuenta que las gotas guardan los nombres de los viajeros que las cruzaron. El tuyo se suma con cada paso.'],
 [23,-4,0.5,'laguna','Laguna del Espejo','🌊','El cielo bajo tus pies','La laguna refleja un cielo que parece no terminar nunca. Sus orillas custodian pequeñas piedras azules. En la ficción de Korva cada una representa un recuerdo que alguien decidió llevar consigo.'],
 [27,-8,6,'orilla','Orilla de Cristal','🐚','Las voces del agua','Las olas dibujan nuevas figuras sobre la arena. Nunca hay dos iguales. Un antiguo cartógrafo decidió dejar de dibujarlas y caminar: entendió que algunas maravillas solo se conocen al recorrerlas.'],
 [30,-2,6,'fin_agua','Sello del Agua','💦','Tercera orientación','La tercera punta despierta junto al lago. El agua te enseñó constancia: no necesita ir rápido para transformar la piedra. Solo queda la dirección más profunda.'],
 [35,1,8,'bosque','Bosque de Raíces','🌲','Los árboles que recuerdan','Las raíces se entrecruzan bajo el sendero como si escondieran un mapa. Aquí, cuenta la leyenda, los árboles crecen donde alguien tomó una decisión valiente. Ya podés imaginar dónde brotaría el tuyo.'],
 [40,5,8,'piedra','Torres de Piedra','⛰️','La memoria de la montaña','En la ladera se alzan pilares que parecen tallados por gigantes. Nadie en este mundo recuerda quién los puso allí. Queda una certeza: su altura es el resultado de incontables pequeños esfuerzos.'],
 [45,8,4,'paso','Paso de los Gigantes','🪨','El último horizonte','Llegás al mirador desde el que se distinguen las cuatro tierras. Aire, fuego, agua y tierra ya no parecen destinos separados, sino partes de la misma aventura. La última aguja empieza a moverse.'],
 [51,4,2,'meta','Brújula de Korva','🏅','Las cuatro direcciones','Las cuatro puntas brillan por fin. No hay un tesoro escondido detrás del monumento: la brújula lleva grabado tu recorrido. Conquistaste los 51 km y reuniste los cuatro elementos. El rumbo siempre fue tuyo.'],
];
const checkpoints=hitos.map(([km,x,z,id,nombre,emoji,pista,desc],indice)=>({indice,km,kmFisico:km,x,z,lat:-z/111.2,lon:x/111.2,id,nombre,emoji,pista,desc}));
const estadoBrujula=km=>etapas.map(e=>({...e,progreso:Math.max(0,Math.min(1,(km-e.inicio)/(e.fin-e.inicio))),conquistada:km>=e.fin}));
module.exports={distanciaKm:51,mundoFicticio:true,etapas,checkpoints,estadoBrujula};
