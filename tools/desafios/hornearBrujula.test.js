const test=require('node:test'),assert=require('node:assert/strict');
const {etapas,checkpoints,estadoBrujula}=require('../../mobile/services/desafios/brujula');
const {muestrear,peso}=require('./hornearBrujula');
test('Una expedición: 5 + 10 + 15 + 21 = 51',()=>{assert.deepEqual(etapas.map(e=>e.fin-e.inicio),[5,10,15,21]);assert.deepEqual(estadoBrujula(15).map(e=>e.conquistada),[true,true,false,false]);assert.ok(estadoBrujula(51).every(e=>e.conquistada));assert.ok(estadoBrujula(0).every(e=>e.progreso===0));});
test('Hitos ordenados, únicos y anclas de cada elemento',()=>{assert.equal(new Set(checkpoints.map(c=>c.id)).size,14);assert.deepEqual(checkpoints.filter(c=>['inicio','fin_aire','fin_fuego','fin_agua','meta'].includes(c.id)).map(c=>c.km),[0,5,15,30,51]);assert.ok(checkpoints.every((c,i)=>!i||c.km>checkpoints[i-1].km));});
test('Cuatro regiones, lago y relieve propios',()=>{for(const [i,p] of [[0,[-6,-6]],[1,[6,-6]],[2,[-6,6]],[3,[6,6]]])assert.ok(peso(...p)[i]>.95);assert.equal(muestrear(-6.1,3.1).agua,150);assert.ok(muestrear(5,6).h>1000);assert.ok(muestrear(5,-4).h>muestrear(5,-5).h);});

test('Las curvas mantienen el kilometraje de cada checkpoint y el relieve tiene contraste',()=>{const escena=require('../../mobile/services/mapa3d/escenas/brujula');for(const cp of checkpoints){const wp=escena.ruta.find(p=>p.km===cp.km);assert.ok(wp);assert.equal(wp.lat,cp.lat);assert.equal(wp.lon,cp.lon);}assert.ok(escena.ruta.length>checkpoints.length*3);assert.ok(muestrear(5,-4).h>1450);assert.ok(muestrear(5,6).h>2100);});
