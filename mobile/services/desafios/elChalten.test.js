'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {checkpoints,distanciaKm}=require('./elChalten');
const {estadoJourney}=require('../mapa3d/journeyCore');
const manifest=require('../../../tools/desafios/chalten/manifest.json');
test('14 hitos conservan anclas reales y no utilizan fotos',()=>{assert.equal(distanciaKm,122);assert.equal(checkpoints.length,14);assert.deepEqual(checkpoints.map(({id,lat,lon,indice,kmFisico,km})=>({id,lat,lon,indice,kmFisico,km})),manifest.checkpoints.map(({id,lat,lon,indice,kmFisico,km})=>({id,lat,lon,indice,kmFisico,km})));for(const cp of checkpoints){assert.ok(cp.pista&&cp.desc&&cp.datoRaro&&cp.fuentes.length);assert.equal(cp.fotoUrl,undefined)}});
test('desbloqueo progresivo con motor Journey existente',()=>{for(let i=0;i<checkpoints.length;i++){const s=estadoJourney({checkpoints,kmProgreso:checkpoints[i].kmFisico,distanciaKm});assert.equal(s.checkpoints.filter(cp=>cp.estadoJourney==='conquistado').length,i+1);assert.equal(s.siguiente?.id,checkpoints[i+1]?.id)}});
test('finalización y reinicio',()=>{assert.equal(estadoJourney({checkpoints,kmProgreso:122,distanciaKm,completado:true}).siguiente,null);assert.equal(estadoJourney({checkpoints,kmProgreso:0,distanciaKm}).siguiente.id,'condores')});
