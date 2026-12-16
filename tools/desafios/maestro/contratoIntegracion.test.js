'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {generarContratoIntegracion}=require('./contratoIntegracion');
const manifest=()=>({
 versionMaestro:1,clave:'santorini',nombre:'Santorini',pais:'Grecia',distanciaKm:11,
 checkpoints:[
  {id:'inicio',km:0,kmFisico:0,lat:36.415,lon:25.431,desc:'Un inicio histórico en la caldera volcánica de Santorini.'},
  {id:'caldera',km:5,kmFisico:5,lat:36.44,lon:25.402,desc:'Las capas volcánicas narran una historia de miles de años.'},
  {id:'meta',km:11,kmFisico:11,lat:36.461,lon:25.374,desc:'La llegada a Oia conserva la geografía real del recorrido.'}
 ]});
test('contrato DEV usa coordenadas de meta, conserva distancia y nunca publica',()=>{
 const m=manifest(),o=generarContratoIntegracion(m,{escena:{id:'maestro_santorini',distanciaKm:11},horneado:{}});
 assert.deepEqual([o.destinoMundi.latitude,o.destinoMundi.longitude],[36.461,25.374]);
 assert.equal(o.destinoMundi.pantallaPrueba,'MaestroVista');
 assert.equal(o.integracion.mapa3d,true);
 assert.equal(o.numeroHitos,3);
 assert.deepEqual(Object.values(o.prohibiciones),[false,false,false,false,false,false,false,false]);
 assert.equal(o.integracion.productId,null);
 assert.equal(o.integracion.challengeUuid,null);
 assert.equal(o.flujo,'dev_no_publicable');
});
test('Mundi no inventa coordenadas para rutas reales',()=>{
 const m=manifest();m.checkpoints[2].lon=null;
 assert.throws(()=>generarContratoIntegracion(m),/ubicación válida/);
});
test('el contrato nunca acepta un artefacto que pertenezca a otro desafío',()=>{
 assert.throws(()=>generarContratoIntegracion(manifest(),{escena:{id:'maestro_capadocia',distanciaKm:119}}),/diferentes/);
});
test('distancias e hitos duplicados/fuera de orden impiden salida',()=>{
 const a=manifest();a.checkpoints[1].km=11;a.checkpoints[1].kmFisico=11;
 assert.throws(()=>generarContratoIntegracion(a),/Checkpoint inválido/);
 const b=manifest();b.checkpoints[1].id='meta';
 assert.throws(()=>generarContratoIntegracion(b),/Checkpoint inválido/);
 const c=manifest();c.distanciaKm=20;
 assert.throws(()=>generarContratoIntegracion(c),/Meta o inicio/);
});
test('un manifiesto no puede activar flags comerciales infiltrados',()=>{
 const m=manifest();Object.assign(m,{publicado:true,is_active:true,productId:'123',price_usd:3,shopify_token:'secret'});
 const o=generarContratoIntegracion(m);
 assert.equal(o.prohibiciones.pagos,false);assert.equal(o.integracion.productId,null);
 assert.ok(!JSON.stringify(o).includes('secret'));
});
