'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {preparar,compilar,generarArchivo}=require('./generar');
const piloto=require('./manifiestos/islandia_sur.json');
const mobile=require('../../mobile/services/desafios/viaAppia');

test('Islandia Sur genera el paquete completo en borrador, no publicable',()=>{
 const r=compilar(piloto);
 assert.deepEqual(Object.keys(r.archivos).sort(),['historia.js','pendientes.json','preview.json','supabase-borrador.json']);
 assert.equal(r.analisis.publicable,false);
 assert.equal(r.analisis.manifest.checkpoints.length,10);
 const ficha=JSON.parse(r.archivos['supabase-borrador.json']);
 assert.equal(ficha.is_active,false);
 assert.equal(ficha.route_geojson,null);
 assert.equal(ficha.total_distance_km,null);
 assert.equal(ficha.id,null);
 assert.equal(ficha.checkpoints.length,10);
 assert.ok(r.analisis.pendientes.some(s=>s.includes('distancia virtual')));
 assert.ok(r.analisis.pendientes.some(s=>s.includes('GPX o GeoJSON')));
});
test('produce archivo JavaScript consumible por Node, sin tocar mobile',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'korva-desafio-'));
 try {
  const r=generarArchivo(path.join(__dirname,'manifiestos/islandia_sur.json'),tmp);
  assert.equal(r.analisis.publicable,false);
  const historia=require(path.join(tmp,'historia.js'));
  assert.equal(historia.checkpoints[0].nombre,'Seljalandsfoss');
  assert.equal(historia.checkpoints.at(-1).nombre,'Jökulsárlón');
  assert.equal(historia.estadoMapa,'pendiente');
  assert.equal(JSON.parse(fs.readFileSync(path.join(tmp,'pendientes.json'),'utf8')).publicable,false);
 } finally { fs.rmSync(tmp,{recursive:true,force:true}); }
});
test('el contenido histórico de Vía Appia se puede expresar con el mismo formato',()=>{
 const m={...piloto,clave:'via_appia',nombre:'Vía Appia 611K',pais:'Italia',estado:'borrador',distanciaKm:mobile.distanciaKm,capitulos:mobile.capitulos,checkpoints:mobile.checkpoints};
 const r=compilar(m);
 const generated=JSON.parse(r.archivos['supabase-borrador.json']);
 assert.deepEqual(generated.checkpoints,mobile.checkpoints);
 assert.equal(generated.total_distance_km,611);
 assert.equal(generated.is_active,false);
});
test('rechaza coordenadas inválidas y kilómetros no crecientes',()=>{
 const m=structuredClone(piloto);
 m.distanciaKm=150;
 m.checkpoints[0].kmFisico=20;
 m.checkpoints[1].kmFisico=10;
 const a=preparar(m);
 assert.equal(a.publicable,false);
 assert.match(a.errores.join(' '),/no creciente/);
 assert.throws(()=>compilar(m),/Manifiesto inválido/);
});
test('rechaza intento de publicar borradores con huecos',()=>{
 const m=structuredClone(piloto);
 m.estado='validado';
 assert.throws(()=>compilar(m),/Estado validado prohibido/);
});
