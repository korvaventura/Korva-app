'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {compilar,preparar}=require('./generar');
const {dividirIslandia}=require('./dividirIslandia');
const original=require('../../mobile/services/desafios/islandia');
const aconcagua=require('./manifiestos/aconcagua.json');
const chalten=require('./manifiestos/el_chalten_fitz_roy.json');
test('Islandia permanece intacta y las dos etapas comparten Egilsstaðir',()=>{
 const before=JSON.stringify(original),result=dividirIslandia();
 assert.equal(JSON.stringify(original),before);
 assert.equal(original.distanciaKm,1400);
 assert.deepEqual(result.map(r=>r.distanciaKm),[700,655]);
 assert.equal(result[0].checkpoints.at(-1).id,'egilsstadir');
 assert.equal(result[1].checkpoints[0].id,'egilsstadir');
 assert.deepEqual(result[0].checkpoints.at(-1).kmFisico,700);
 assert.deepEqual(result[1].checkpoints[0].kmFisico,0);
 assert.equal(result[1].checkpoints.at(-1).kmFisico,655);
 assert.equal(result[0].checkpoints.length+result[1].checkpoints.length,original.checkpoints.length+1);
 for(const p of result){
  const a=compilar(p);assert.equal(a.analisis.publicable,false);
  assert.equal(p.estado,'borrador');
  assert.ok(a.analisis.pendientes.some(e=>e.includes('distancia comercial definitiva')));
  assert.ok(a.analisis.pendientes.some(e=>e.includes('textos heredados')));
  assert.equal(JSON.parse(a.archivos['supabase-borrador.json']).is_active,false);
  for(let i=1;i<p.checkpoints.length;i++)assert.ok(p.checkpoints[i].kmFisico>p.checkpoints[i-1].kmFisico);
 }
});
for(const [label,m] of [['Aconcagua',aconcagua],['El Chaltén',chalten]]){
 test(label+' genera borrador independiente, con datos reales pendientes de verificar',()=>{
  const a=compilar(m);
  assert.equal(a.analisis.publicable,false);
  assert.equal(a.analisis.errores.length,0);
  assert.ok(a.analisis.pendientes.some(p=>p.includes('GPX o GeoJSON')));
  assert.ok(a.analisis.pendientes.some(p=>p.includes('Aprobar distancia comercial definitiva')));
  assert.equal(a.analisis.manifest.checkpoints.length>=8,true);
  const ficha=JSON.parse(a.archivos['supabase-borrador.json']);
  assert.equal(ficha.is_active,false);
  assert.equal(ficha.route_geojson,null);
  assert.equal(ficha.id,null);
  assert.equal(ficha.total_distance_km,m.distanciaKm);
 });
}
test('un piloto provisional no puede declararse validado sin revisión',()=>{
 const m=structuredClone(aconcagua);m.estado='validado';
 assert.match(preparar(m).errores.join(' '),/validado prohibido/);
 assert.throws(()=>compilar(m),/Manifiesto inválido/);
});
