'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {gpxPuntos,geojsonLineas,distancias,compilarGeografia,exportar}=require('./compilarGeografia');
const base={
 clave:'traza_test',nombre:'Ruta ficticia para verificar el compilador',pais:'Test',distanciaKm:20,
 recorrido:{verificado:true,fuenteGpxGeojson:'https://example.org/licencia-ejemplo.geojson',
   licencia:'ODbL',tipo:'ruta sintética solo prueba'},
 checkpoints:[
  {id:'inicio',nombre:'Inicio',kmFisico:0,lat:-32.8,lon:-69.95},
  {id:'medio',nombre:'Medio',kmFisico:10,lat:-32.79,lon:-69.95},
  {id:'meta',nombre:'Meta',kmFisico:20,lat:-32.78,lon:-69.95}
 ]};
const geo={type:'LineString',coordinates:[[-69.95,-32.8],[-69.95,-32.795],[-69.95,-32.79],[-69.95,-32.785],[-69.95,-32.78]]};
test('GeoJSON correcto conserva orden lat, lon y km acumulados',()=>{
 assert.deepEqual(geojsonLineas(geo)[0],[-32.8,-69.95]);
 assert.equal(distancias(geojsonLineas(geo)).saltos.length,0);
});
test('compila 2D y anclas 3D de traza continua con distancia virtual distinta',()=>{
 const c=compilarGeografia(base,geo);
 assert.equal(c.resumen.kmVirtuales,20);
 assert.ok(c.resumen.kmGeograficos>2&&c.resumen.kmGeograficos<3);
 assert.deepEqual(c.trazado.anclas,{inicio:0,medio:2,meta:4});
 assert.equal(c.ruta[0].km,0);
 assert.equal(c.ruta[2].km,10);
 assert.equal(c.ruta[4].km,20);
 assert.equal(c.mapa2d.segmentos[0].km,0);
 assert.equal(c.mapa2d.segmentos.at(-1).km,20);
 assert.equal(c.mapa2d.checkpoints.length,3);
});
test('GPX de una sola traza funciona sin librerías externas',()=>{
 const xml='<gpx version="1.1"><trk><trkseg>'+geo.coordinates.map(([lon,lat])=>'<trkpt lat="'+lat+'" lon="'+lon+'"><ele>0</ele></trkpt>').join('')+'</trkseg></trk></gpx>';
 assert.deepEqual(gpxPuntos(xml),geojsonLineas(geo));
 const c=compilarGeografia(base,xml);
 assert.equal(c.ruta.length,5);
});
test('rechaza rutas discontinuas e intenta evitar líneas falsas',()=>{
 const discontinuo={type:'LineString',coordinates:[...geo.coordinates,[-69.95,-32.6]]};
 assert.throws(()=>compilarGeografia(base,discontinuo),/discontinua/);
 assert.throws(()=>geojsonLineas({type:'MultiLineString',coordinates:[geo.coordinates,geo.coordinates]}),/MultiLineString/);
 assert.throws(()=>gpxPuntos('<gpx><trkseg><trkpt lat="0" lon="1"/></trkseg><trkseg><trkpt lat="1" lon="2"/></trkseg></gpx>'),/varios segmentos/);
});
test('bloquea un hito lejos del camino o fuera de orden',()=>{
 const fuera=structuredClone(base);
 fuera.checkpoints[1].lon=-69.89;
 assert.throws(()=>compilarGeografia(fuera,geo),/a .* km de la traza/);
 const mal=structuredClone(base);
 mal.checkpoints[1].lat=-32.8;
 assert.throws(()=>compilarGeografia(mal,geo),/después del anterior/);
});
test('bloquea borradores sin fuente y licencia; no inventa traza',()=>{
 const m=structuredClone(base);
 m.recorrido.verificado=false;
 assert.throws(()=>compilarGeografia(m,geo),/procedencia/);
 delete m.recorrido.licencia;
 assert.throws(()=>compilarGeografia(m,geo),/procedencia/);
});
test('exporta 4 archivos de solo datos, ejecutables en Node',()=>{
 const destino=fs.mkdtempSync(path.join(os.tmpdir(),'korva-geografia-'));
 try{
  const c=exportar(base,geo,destino);
  assert.equal(c.resumen.vertices,5);
  const trazado=require(path.join(destino,'trazado.js'));
  const ruta=require(path.join(destino,'ruta3d.js'));
  const mapa=require(path.join(destino,'mapa2d.js'));
  assert.equal(trazado.fuente.licencia,'ODbL');
  assert.equal(ruta.length,5);
  assert.equal(mapa.distanciaFisica,20);
  assert.equal(JSON.parse(fs.readFileSync(path.join(destino,'reporte.json'))).checkpoints,3);
 } finally {fs.rmSync(destino,{recursive:true,force:true})}
});
