'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const original=require('../services/desafios/islandia'),meta=require('../assets/mapa3d/islandia-unificado/meta');
const {crearHistoriaEtapa,recortarTrazaEtapa}=require('../services/desafios/islandiaEtapas');
const {escenaParaConfig}=require('../services/mapa3d/escenas');
const {ETAPAS}=require('../../backend/lib/islandiaMedallas');
test('dos tramos contiguos y equivalencia exacta de las metas comerciales propuestas',()=>{
 const before=JSON.stringify(original),sur=crearHistoriaEtapa('sur'),norte=crearHistoriaEtapa('norte');
 assert.equal(sur.distanciaKm*1000,ETAPAS.sur);assert.equal(norte.distanciaKm*1000,ETAPAS.norte);
 assert.equal(sur.checkpoints.at(-1).id,norte.checkpoints[0].id);
 assert.deepEqual([sur.checkpoints.length,norte.checkpoints.length],[14,13]);
 assert.deepEqual([sur.capitulos.length,norte.capitulos.length],[3,2]);
 for(const [h,lado,offset] of [[sur,'sur',0],[norte,'norte',633]]){
   const traza=recortarTrazaEtapa(meta.visualSurfaceRoute,lado);
   assert.equal(traza[0].km,0);assert.equal(traza.at(-1).km,h.distanciaKm);
   for(const cp of h.checkpoints){assert(traza.some(p=>p.km===cp.kmFisico));assert.equal(original.checkpoints.find(p=>p.id===cp.id).kmFisico,cp.kmFisico+offset);}
 }
 const t=recortarTrazaEtapa(meta.visualSurfaceRoute,'sur').at(-1);
 const n=recortarTrazaEtapa(meta.visualSurfaceRoute,'norte')[0];
 assert.deepEqual({...t,km:0},n);
 assert.equal(JSON.stringify(original),before);assert.equal(meta.visualSurfaceRoute.at(-1).km,1400);
});
test('reutiliza un mismo horneado y modelo sin cambiar la escena gratuita',()=>{
 const gratuita=escenaParaConfig('islandia'),sur=escenaParaConfig('islandia_sur'),norte=escenaParaConfig('islandia_norte');
 assert.equal(gratuita.escena.distanciaKm,1400);assert.equal(gratuita.escena.modeloMeshyId,undefined);
 assert.equal(sur.horneado,gratuita.horneado);assert.equal(norte.horneado,gratuita.horneado);
 assert.equal(sur.escena.modeloMeshyId,'islandia');assert.equal(norte.escena.modeloMeshyId,'islandia');
 assert.notEqual(sur.escena.id,norte.escena.id);
});
