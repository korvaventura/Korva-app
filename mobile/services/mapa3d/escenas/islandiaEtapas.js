'use strict';
const base=require('./islandia');
const {crearHistoriaEtapa}=require('../../desafios/islandiaEtapas');
function escenaIslandiaEtapa(lado){
 const h=crearHistoriaEtapa(lado);
 return {escena:{...base,id:h.clave,modeloMeshyId:'islandia',tramoIslandia:lado,distanciaKm:h.distanciaKm,
   presentacion:{eyebrow:'ISLANDIA · DESAFÍO VIRTUAL',titulo:h.titulo},capitulos:h.capitulos},
   horneado:require('./islandia.horneado'),checkpoints:h.checkpoints,distanciaFisica:h.distanciaKm};
}
module.exports={escenaIslandiaEtapa};
