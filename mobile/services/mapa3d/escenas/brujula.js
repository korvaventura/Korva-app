// Coordenadas de un universo ficticio, no son ubicaciones terrestres.
const base=require('./monteFuji');
const historia=require('../../desafios/brujula');
module.exports={
 id:'brujula',distanciaKm:51,mundoFicticio:true,presentacion:{eyebrow:'KORVA · EDICIÓN ESPECIAL',titulo:'La Brújula · Cuatro elementos'},
 semilla:51021,centro:{lat:0,lon:0},limitesKm:{minX:-11,maxX:11,minZ:-11,maxZ:11},
 resolucionKm:.13,mundo:{extensionKm:65,crecimiento:1.3,pasoContextoKm:.8,radioContextoKm:20,crecimientoLejano:1.25},
 kmPorUnidad:2.6,exageracion:2.6,pasoRutaKm:.10,elevacionRutaUnidades:.035,
 ruta:historia.checkpoints.map(({lat,lon,km})=>({lat,lon,km})).flatMap(p=>p.km===23?[p,{lat:.1/111.2,lon:-8/111.2,km:24},{lat:-3.2/111.2,lon:-9.4/111.2,km:25.5}]:[p]),perfilRuta:'terreno',
 corredor:{planoKm:.10,paredM:1100,potencia:1.3,suavizadoM:12,suavizadoPerfilKm:.12,respetarAgua:true},
 aguas:[],relieve:{masas:[],picos:[],fajas:[],colinas:{base:200,amp:300}},
 pisos:{...base.pisos,lineaArbolesM:1000,lineaNieveM:2000},
 paleta:{...base.paleta},luz:{...base.luz,solDir:[.45,1,.35],sombraMin:.75,alcanceSombraKm:3,radioOclusionKm:.55,intensidadSol:1.4,intensidadHemi:1.6,intensidadRelleno:.8},
 camara:{objetivo:[0,.35,0],elevacionGrados:66,elevacionMinGrados:37,elevacionMaxGrados:82,azimutGrados:180,azimutMaxGrados:null,distancia:15,fov:45,aspectoReferencia:.82,zoomGeneral:1,zoomMin:.52,zoomMax:1.12,radioPan:1.45,protegerTerreno:true},
 atmosfera:{horizonte:'#344f62',resplandor:'#edc795',medio:'#6d9db9',cenit:'#23476e',sinNiebla:true,fusionBordeKm:9},
 agua:{color:'#249ab1',somero:'#79dec7',medio:'#249ab1',profundo:'#16556e',profundidadColorM:65,espuma:'#c3f9e0'},
 etiquetas:[],etiquetasCompactas:true,etiquetasSeparadas:true,etiquetaFinal:true,alturaPinUnidades:.045,mapaNoNavegable:true
};
