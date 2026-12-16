'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {organizarRetos,medalleroDesdeRetos}=require('./coleccionKorvaCore');
test('escalabilidad: 0, 1, 5, 15 y 50 retos sin pérdidas',()=>{
 for(const n of [0,1,5,15,50]){
  const a=Array.from({length:n},(_,i)=>({id:'u'+i,challenge_id:'c'+i,challenge:'Desafío '+i,status:i%6===0?'completed':'active',porcentaje:i%6===0?100:i*3%92,pausado:i%9===0&&i%6!==0}));
  const b=organizarRetos(a);
  assert.equal(b.total,n);
  assert.equal(b.enCurso.length+b.pausados.length+b.pendientes.length+b.completados.length,n);
  assert.equal(medalleroDesdeRetos(a).length,b.completados.length);
 }
});
test('pending con 100% no muestra medalla ni consume progreso',()=>{
 const r=[{id:'1',status:'pending',pending:true,porcentaje:100},{id:'2',status:'active',porcentaje:50},{id:'3',status:'completed',porcentaje:0}];
 const b=organizarRetos(r);assert.equal(b.pendientes.length,1);assert.equal(b.completados.length,1);
 assert.equal(b.hero.id,'2');assert.deepEqual(medalleroDesdeRetos(r).map(x=>x.key),['3']);
});
test('medalla digital depende de conquista, no de despacho',()=>{
 const r=[{id:'1',challenge:'Fuji',status:'completed',completed_at:'2026-12-10T11:00:00Z',envio_estado:'pendiente',numero_bib:12},
 {id:'2',challenge:'Santorini',status:'active',porcentaje:27,envio_estado:'despachado'}];
 const m=medalleroDesdeRetos(r);assert.equal(m.length,1);assert.equal(m[0].estadoFisico,'pendiente');assert.equal(m[0].bib,12);
});
test('lista completados más reciente primero y activos por progreso',()=>{
 const b=organizarRetos([{id:'1',status:'completed',completed_at:'2026-03-12'},{id:'2',status:'completed',completed_at:'2026-08-12'},
 {id:'3',status:'active',porcentaje:12},{id:'4',status:'active',porcentaje:75}]);
 assert.deepEqual(b.completados.map(x=>x.id),['2','1']);assert.deepEqual(b.enCurso.map(x=>x.id),['4','3']);
});

test('perfil real: nombre e imagen de medalla pueden estar en el desafío relacionado',()=>{
 const a=[{id:'uc-1',status:'completed',challenges:{title:'Camino de Santiago',medal_image_url:'https://example.test/santiago.png'}}];
 const m=medalleroDesdeRetos(a);
 assert.equal(m[0].nombre,'Camino de Santiago');
 assert.equal(m[0].imagen,'https://example.test/santiago.png');
});
test('100% provisional no desbloquea medalla hasta que el backend confirme estado terminal',()=>{
 const a=[{id:'uc-pend',status:'pending',porcentaje:100},
 {id:'uc-active',status:'active',porcentaje:100},
 {id:'uc-finished',status:'completed',porcentaje:100}];
 const grupos=organizarRetos(a);
 assert.deepEqual(grupos.completados.map(x=>x.id),['uc-finished']);
 assert.deepEqual(medalleroDesdeRetos(a).map(x=>x.key),['uc-finished']);
});
