'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {carruselPerfil}=require('./perfilCarruselCore');
test('0, 1 y 5 aventuras en carrusel; completados y pendientes fuera',()=>{
 assert.deepEqual(carruselPerfil([]),[]);
 const a={id:'a',status:'active',porcentaje:15};
 assert.deepEqual(carruselPerfil([a]).map(x=>x.id),['a']);
 const retos=[{id:'c',status:'completed',porcentaje:100},a,{id:'p',status:'active',pausado:true,porcentaje:60},{id:'b',status:'active',porcentaje:70},{id:'q',status:'pending'}];
 assert.deepEqual(carruselPerfil(retos).map(x=>x.id),['b','a','p']);
});
test('el orden de activos respeta avance; pausados quedan al final',()=>{
 const x=[{id:'p1',status:'active',pausado:true,porcentaje:99},{id:'a1',status:'active',porcentaje:30},{id:'p2',status:'active',pausado:true,porcentaje:10},{id:'a2',status:'active',porcentaje:61}];
 assert.deepEqual(carruselPerfil(x).map(x=>x.id),['a2','a1','p1','p2']);
});
test('no se pierde el progreso y no existe un límite rígido de 5',()=>{
 const arr=Array.from({length:12},(_,i)=>({id:'r'+i,status:'active',porcentaje:i,km_completados:i*10}));
 const result=carruselPerfil(arr);
 assert.equal(result.length,12);
 assert.deepEqual(arr.map(x=>x.km_completados),Array.from({length:12},(_,i)=>i*10));
});
