'use strict';
// Presentación únicamente: los datos geográficos, el progreso y el horneado no cambian.
// Funciona también con un ZIP previo de Dolomitas.
function vistaDolomitas(escena) {
 if(!escena || escena.id!=='dolomitas')return escena;
 return {...escena, etiquetasCompactas:true, etiquetasSeparadas:true, etiquetaFinal:true, alturaPinUnidades:.045,
   atmosfera:{...escena.atmosfera,sinNiebla:true,fusionBordeKm:7,horizonte:'#456873',medio:'#78a5c1',cenit:'#437ba9',resplandor:'#dbe5de'},
   camara:{...escena.camara,elevacionGrados:76,elevacionMinGrados:58,elevacionMaxGrados:82,azimutGrados:180,azimutMaxGrados:32,zoomGeneral:.96,zoomMin:.52,zoomMax:1.02,radioPan:0.85,protegerTerreno:true}
 };
}
function idsEtiquetasCompactas(checkpoints,seleccionadoId){
 const ids=new Set([checkpoints[0]?.id,checkpoints.at(-1)?.id,seleccionadoId,
 checkpoints.find(cp=>cp.estadoJourney==='proximo')?.id,
 checkpoints.filter(cp=>cp.estadoJourney==='conquistado').at(-1)?.id]);
 ids.delete(undefined);ids.delete(null);return ids;
}
module.exports={vistaDolomitas,idsEtiquetasCompactas};
