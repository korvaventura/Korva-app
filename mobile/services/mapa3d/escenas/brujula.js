// Coordenadas de un universo ficticio, no son ubicaciones terrestres.
const base=require('./monteFuji');
const historia=require('../../desafios/brujula');
// Curvas suaves con anclas kilométricas exactas. Las sinuosidades son ficticias.
const anclas=historia.checkpoints.map(({lat,lon,km})=>({lat,lon,km})).flatMap(p=>p.km===23?[p,{lat:.1/111.2,lon:-8/111.2,km:24},{lat:-3.2/111.2,lon:-9.4/111.2,km:25.5}]:[p]);
const ruta=anclas.flatMap((a,i)=>{
 const b=anclas[i+1];if(!b)return [a];
 const dx=b.lon-a.lon,dz=b.lat-a.lat,n=Math.hypot(dx,dz),desvio=Math.min(.38/111.2,n*.13)*(i%2?1:-1);
 return [a,...[.2,.4,.6,.8].map(t=>({lat:a.lat+dz*t+dx/n*desvio*Math.sin(t*Math.PI),lon:a.lon+dx*t-dz/n*desvio*Math.sin(t*Math.PI),km:a.km+(b.km-a.km)*t}))];
});
module.exports={
 id:'brujula',distanciaKm:51,mundoFicticio:true,presentacion:{eyebrow:'KORVA · EDICIÓN ESPECIAL',titulo:'La Brújula · Cuatro elementos'},
 semilla:51021,centro:{lat:0,lon:0},limitesKm:{minX:-11,maxX:11,minZ:-11,maxZ:11},
 resolucionKm:.095,mundo:{extensionKm:65,crecimiento:1.3,pasoContextoKm:.8,radioContextoKm:20,crecimientoLejano:1.25},
 kmPorUnidad:2.6,exageracion:3.1,pasoRutaKm:.10,elevacionRutaUnidades:.035,
 ruta,perfilRuta:'terreno',
 corredor:{planoKm:.10,paredM:1100,potencia:1.3,suavizadoM:12,suavizadoPerfilKm:.12,respetarAgua:true},
 aguas:[],relieve:{masas:[],picos:[],fajas:[],colinas:{base:200,amp:300}},
 pisos:{...base.pisos,lineaArbolesM:1000,lineaNieveM:2000},
 paleta:{...base.paleta},luz:{...base.luz,solDir:[-.70,.75,.48],sombraMin:.55,alcanceSombraKm:3,radioOclusionKm:.55,intensidadSol:1.4,intensidadHemi:1.1,intensidadRelleno:.55},
 camara:{objetivo:[0,.65,0],elevacionGrados:54,elevacionMinGrados:35,elevacionMaxGrados:82,azimutGrados:160,azimutMaxGrados:null,distancia:13.4,fov:45,aspectoReferencia:.82,zoomGeneral:1,zoomMin:.52,zoomMax:1.12,radioPan:1.45,protegerTerreno:true},
 atmosfera:{horizonte:'#344f62',resplandor:'#edc795',medio:'#6d9db9',cenit:'#23476e',sinNiebla:true,fusionBordeKm:9},
 agua:{color:'#249ab1',somero:'#a4ebdc',medio:'#30c4cc',profundo:'#227b9d',profundidadColorM:65,espuma:'#c3f9e0'},
 etiquetas:[],etiquetasCompactas:true,etiquetasSeparadas:true,etiquetaFinal:true,alturaPinUnidades:.045,mapaNoNavegable:true
};
