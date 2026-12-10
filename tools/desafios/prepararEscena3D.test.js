'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {compilarGeografia}=require('./compilarGeografia');
const {prepararEscena3D,adjuntarRelieve}=require('./prepararEscena3D');
const {construirDatosDiorama}=require('../../mobile/services/mapa3d/terrenoCore');
const {serializarDiorama,deserializarDiorama}=require('../../mobile/services/mapa3d/horneadoCore');
const base={clave:'mapa_de_prueba',nombre:'Mapa sintético',pais:'Argentina',distanciaKm:10,
 recorrido:{verificado:true,fuenteGpxGeojson:'https://example.org/sintetico.geojson',licencia:'ODbL'},
 checkpoints:[{id:'inicio',nombre:'Inicio',lat:-32.8,lon:-69.95,kmFisico:0},
  {id:'meta',nombre:'Meta',lat:-32.795,lon:-69.945,kmFisico:10}]};
const geo={type:'LineString',coordinates:[[-69.95,-32.8],[-69.948,-32.799],[-69.947,-32.797],[-69.945,-32.795]]};
test('genera escena 3D sin importar geografía de Monte Fuji',()=>{
 const modelo=compilarGeografia(base,geo);
 const escena=prepararEscena3D(base,modelo,{resolucionKm:1});
 assert.equal(escena.id,base.clave);
 assert.equal(escena.distanciaKm,base.distanciaKm);
 assert.equal(escena.ruta.length,geo.coordinates.length);
 assert.equal(escena.aguas.length,0);
 assert.equal(escena.relieve.requiereReal,true);
 assert.equal(escena.relieve.picos.length,0);
 assert.deepEqual(escena.ruta.filter(p=>p.km!=null).map(p=>p.km),[0,10]);
});
test('no permite hornear sin fuente DEM real',()=>{
 const escena=prepararEscena3D(base,compilarGeografia(base,geo),{resolucionKm:1});
 assert.throws(()=>construirDatosDiorama(escena),/falta el relieve real/);
 assert.throws(()=>adjuntarRelieve(escena,null),/DEM verificado/);
});
test('la escena se puede hornear con una DEM simulada únicamente en pruebas',()=>{
 const escena=prepararEscena3D(base,compilarGeografia(base,geo),{resolucionKm:1});
 const fixture=adjuntarRelieve(escena,(x,z)=>({h:700+2*x+z,agua:-Infinity}));
 const datos=construirDatosDiorama(fixture);
 assert.ok(datos.ruta.length>4);
 assert.ok(datos.campo.nx>5);
 const pack=serializarDiorama(datos);
 const decoded=deserializarDiorama(fixture,pack);
 assert.equal(decoded.ruta.length,pack.ruta.length);
 assert.equal(pack.version,2);
});
