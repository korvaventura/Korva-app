'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {nuevoBorrador,validarBorrador,exportarManifiesto,PILOTOS}=require('../../mobile/services/desafios/maestroCore');
const {prepararManifest}=require('./maestroPiloto');
const fuente='https://example.org/fixture'; // fixture sintética, nunca cartografía real
const h=(id,km,lon)=>({id,nombre:id,km,lat:0,lon,pista:'Una pista',desc:'Historia de ejemplo escrita para comprobar el contrato de datos.',fuente});
const b=()=>({...nuevoBorrador(),clave:'fixture',nombre:'Fixture',pais:'Prueba',distanciaKm:3,fuente,licencia:'Fixture únicamente',trazaRevisada:true,checkpoints:[h('inicio',0,0),h('mirador',1.5,.01),h('meta',3,.02)]});
const geo={type:'LineString',coordinates:[[0,0],[.01,0],[.02,0]]};
test('Borrador incompleto nunca exporta',()=>{assert.ok(validarBorrador(nuevoBorrador()).length);assert.throws(()=>exportarManifiesto(nuevoBorrador()));});
test('Contrato: usuario define distancia virtual, traza calcula distancia geográfica',()=>{const m=exportarManifiesto(b());assert.equal(m.publicado,false);const v=prepararManifest(m,geo);assert.equal(v.distanciaKm,3);assert.ok(v.kmGeograficos>2&&v.kmGeograficos<2.3);assert.deepEqual(v.checkpoints.map(c=>c.indice),[0,1,2]);assert.equal(v.checkpoints.at(-1).kmFisico,3);});
test('Bloquea origen, km desordenados, historia insuficiente y duplicados',()=>{const d=b();d.trazaRevisada=false;d.checkpoints[1].km=4;d.checkpoints[1].desc='Corta';d.checkpoints[1].id='inicio';assert.ok(validarBorrador(d).length>=4);});
test('Bloquea coordenadas falsas y tramos discontinuos',()=>{const d=b();d.checkpoints[1].lon=5;assert.throws(()=>prepararManifest(exportarManifiesto(d),geo));assert.throws(()=>prepararManifest(exportarManifiesto(b()),{type:'LineString',coordinates:[[0,0],[10,0],[.02,0]]}));});
test('Fantasía no se convierte en geografía real',()=>{const d=b();d.plantilla='fantasia';const m=exportarManifiesto(d);assert.ok(m.mundoFicticio);assert.ok(m.checkpoints.every(c=>c.ficcion));assert.throws(()=>prepararManifest(m,geo));});
test('Catálogo local único',()=>{assert.equal(PILOTOS.length,8);assert.equal(new Set(PILOTOS.map(p=>p[2])).size,8);});

test('Plan DEM calcula contexto regional y normaliza LineString',()=>{const {planificar}=require('./maestroPlanDEM');const p=planificar(exportarManifiesto(b()),geo);assert.equal(p.feature.type,'Feature');assert.ok(p.regional.margen>p.fino.margen);assert.ok([.16,.32,.64,1].includes(p.fino.paso));assert.throws(()=>planificar(exportarManifiesto(b()),{type:'FeatureCollection',features:[p.feature,p.feature]}));});

test('Estilo Santorini conserva mar y paleta sin cambiar kilómetros ni cámara',()=>{
 const m=exportarManifiesto(b());m.estilo.mar={nivelM:0};m.estilo.agua={oceanoContinuo:true};m.estilo.paleta.estepa='#B8A18B';
 m.estilo.pisos.inicioBosqueM=9000;m.estilo.atmosfera.horizonte='#86AFC5';
 const camera={...exportarManifiesto(b()).estilo.camara};m.estilo.camara.zoomMin=.01;
 const v=prepararManifest(m,geo);assert.equal(v.estilo.paleta.estepa,'#B8A18B');assert.equal(v.estilo.mar.nivelM,0);
 assert.equal(v.estilo.pisos.inicioBosqueM,9000);assert.equal(v.estilo.atmosfera.horizonte,'#86AFC5');
 assert.deepEqual(v.estilo.camara,camera);assert.equal(v.distanciaKm,3);
});

test('visor DEV usa archivos separados por destino',()=>{const fs=require('node:fs'),screen=fs.readFileSync('mobile/screens/MaestroVistaScreen.js','utf8');assert.ok(screen.includes('pruebaSantoriniDatos'));assert.ok(screen.includes('pruebaMaestroDatos'));assert.ok(screen.includes('route?.params?.piloto'));});
