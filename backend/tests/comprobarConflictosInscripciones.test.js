'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { comprobarConflictosInscripciones: revisar } = require('../lib/comprobarConflictosInscripciones');
const desafio = (id, challenge_id, extra = {}) => ({ id, challenge_id, ...extra });
test('desafios distintos: sin conflictos, aun con progreso historico', () => {
 const origen = [desafio('compra-1','fin-del-mundo', {km_completed: 54.5, certificado_serial: 'SERIAL-FICTICIO'})];
 const destino = [desafio('auth-1','monte-fuji',{km_completed:12})];
 const copia = structuredClone({origen,destino});
 assert.deepEqual(revisar({origen,destino}), {sinConflictos:true, razones:[]});
 assert.deepEqual({origen,destino},copia);
});
test('mismo desafio en ambas cuentas: no se fusionan automaticamente', () => {
 const resultado = revisar({origen:[desafio('o1','fin-del-mundo')], destino:[desafio('d1','fin-del-mundo')]});
 assert.equal(resultado.sinConflictos,false);
 assert.ok(resultado.razones.includes('DESAFIO_YA_EXISTE_EN_DESTINO'));
});
test('compras repetidas del mismo desafio en origen: requieren revision', () => {
 const resultado = revisar({origen:[desafio('o1','fuji'),desafio('o2','fuji')],destino:[]});
 assert.ok(resultado.razones.includes('DESAFIO_REPETIDO_ORIGEN'));
});
test('la presencia de un grupo impide fusion automatica', () => {
 const resultado = revisar({origen:[desafio('o1','fuji',{group_id:'grupo-1'})],destino:[]});
 assert.ok(resultado.razones.includes('GRUPO_REQUIERE_REVISION'));
});
test('listas ausentes son inseguras, no equivalen a listas vacias', () => {
 assert.deepEqual(revisar({origen:null,destino:[]}), {
   sinConflictos:false, razones:['INSCRIPCIONES_INCOMPLETAS']
 });
});
test('filas sin identidad o desafio: se bloquean', () => {
 const resultado = revisar({origen:[{id:'o1'}],destino:[]});
 assert.ok(resultado.razones.includes('FILA_INVALIDA_ORIGEN'));
});
test('ids duplicados en destino: se bloquean', () => {
 const resultado = revisar({origen:[],destino:[desafio('d1','fuji'),desafio('d1','appia')]});
 assert.ok(resultado.razones.includes('ID_REPETIDO_DESTINO'));
});
test('ids duplicados en origen: se bloquean', () => {
 const resultado = revisar({origen:[desafio('o1','fuji'),desafio('o1','appia')],destino:[]});
 assert.ok(resultado.razones.includes('ID_REPETIDO_ORIGEN'));
});
test('la cuenta sin compras previas no tiene nada que transferir', () => {
 assert.deepEqual(revisar({origen:[],destino:[]}), {sinConflictos:true, razones:[]});
});
test('múltiples conflictos aparecen juntos y no se silencian', () => {
 const resultado = revisar({
   origen:[desafio('o1','fuji',{group_id:'g'}),desafio('o2','fuji')],
   destino:[desafio('d1','fuji')]
 });
 assert.deepEqual(new Set(resultado.razones),
    new Set(['DESAFIO_YA_EXISTE_EN_DESTINO','GRUPO_REQUIERE_REVISION','DESAFIO_REPETIDO_ORIGEN']));
});
