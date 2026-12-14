'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {vistaDolomitas,idsEtiquetasCompactas}=require('./vistaDolomitasCore');
const {ubicarEtiquetas}=require('./etiquetasCore');
test('configura vista Dolomitas, sin mutar fuente ni afectar otros mapas',()=>{
 const e={id:'dolomitas',distanciaKm:118,camara:{objetivo:[0,1,0]},atmosfera:{horizonte:'gris'},ruta:[1]};
 const v=vistaDolomitas(e);
 assert.equal(v.distanciaKm,118);assert.equal(v.ruta,e.ruta);assert.equal(v.camara.objetivo,e.camara.objetivo);
 assert.equal(e.atmosfera.horizonte,'gris');assert.equal(v.atmosfera.sinNiebla,true);assert.equal(v.camara.azimutMaxGrados,null);assert.equal(v.camara.elevacionMinGrados,42);
 const n={id:'noruega'};assert.equal(vistaDolomitas(n),n);
});
test('al 100% solo quedan inicio, meta y selección, sin perder hitos',()=>{
 const cps=Array.from({length:15},(_,i)=>({id:String(i),estadoJourney:'conquistado'}));
 assert.deepEqual([...idsEtiquetasCompactas(cps,'7')],['0','14','7']);
 assert.equal(cps.length,15);
 cps[3].estadoJourney='proximo'; cps.slice(4).forEach(cp=>cp.estadoJourney='bloqueado');
 assert.deepEqual([...idsEtiquetasCompactas(cps,null)],['0','14','3','2']);
});
test('oculta nombres en lugar de desplazarlos a un espacio lejano',()=>{
 const etiquetas=ubicarEtiquetas([{id:'pin',x:150,y:150,texto:'FORCELLA NUVOLAU'}],400,400,{ocupados:[{x:0,y:100,w:400,h:100}],ocultarSiNoCabe:true,distanciaMaxima:34});
 assert.deepEqual(etiquetas,{});
});
