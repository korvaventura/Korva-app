'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const { validarDesafio }=require('./validar');
const { auditar }=require('./auditarExistentes');

test('desafíos históricos completos, solo lectura',()=>{
 const resultado=auditar();
 assert.equal(resultado.total,2);
 assert.equal(resultado.validos,2,JSON.stringify(resultado.desafios.filter(x=>!x.valido),null,2));
 assert.ok(resultado.solo_lectura);
 for(const item of resultado.desafios){
   assert.ok(item.checkpoints>=10);
   assert.ok(item.vertices>=10);
   assert.equal(item.errores.length,0);
 }
});
test('rechaza duplicados, puntos sin coordenadas y distancia incorrecta',()=>{
 const historia={
   distanciaKm:100, capitulos:[{hastaKm:100}],
   checkpoints:[
    {id:'a',nombre:'A',kmFisico:0,lat:10,lon:20,pista:'A',desc:'Inicio',fuentes:['https://example.org']},
    {id:'a',nombre:'B',kmFisico:102,lat:999,lon:20,pista:'B',desc:'Fin',fuentes:['https://example.org']},
   ]
 };
 const mapa={CHALLENGE_ID:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',config:{distanciaFisica:100}};
 const escena={distanciaKm:100,ruta:[{lat:1,lon:2},{lat:3,lon:4}]};
 const trazado={puntos:[[1,2],[3,4]],anclas:{a:0}};
 const resultado=validarDesafio({clave:'test',historia,mapa,escena,trazado});
 assert.equal(resultado.valido,false);
 assert.ok(resultado.errores.some(e=>e.includes('duplicado')));
 assert.ok(resultado.errores.some(e=>e.includes('coordenadas')));
 assert.ok(resultado.errores.some(e=>e.includes('distancia total')));
});
