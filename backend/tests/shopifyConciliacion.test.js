'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {vincularInscripcionArgentina,revisarEventoArgentina}=require('../lib/shopifyConciliacion');
const AR='pjdyjk-b0.myshopify.com';
function db(){
 const links=[],events=[],operations=[];
 return {links,events,operations,client:{from(table){
  assert.ok(['shopify_inscripciones_origen','shopify_eventos_revision'].includes(table));
  return {
   async insert(row){
    operations.push({table,op:'insert',row});
    const previous=links.find(x=>x.order_id===row.order_id&&x.challenge_id===row.challenge_id);
    if(previous||links.some(x=>x.user_challenge_id===row.user_challenge_id))return {error:{code:'23505'}};
    links.push(row);return {error:null};
   },
   select(){return {eq(k1,v1){return {eq(k2,v2){return {async maybeSingle(){const row=links.find(x=>x[k1]===v1&&x[k2]===v2);return {data:row||null,error:null}}}}}}},
   async upsert(row,opts){
    operations.push({table,op:'upsert',row,opts});
    if(!events.find(x=>x.shop_domain===row.shop_domain&&x.tipo===row.tipo&&x.evento_id===row.evento_id))events.push(row);
    return {error:null};
   }
  };
 }}};
}
test('alta argentina vincula pedido y user_challenge sin actualizar usuario ni inventario',async()=>{
 const t=db();const x={orderId:AR+':123',challengeId:'c1',userChallengeId:'uc1'};
 assert.deepEqual(await vincularInscripcionArgentina(t.client,x),{existente:false});
 assert.deepEqual(await vincularInscripcionArgentina(t.client,x),{existente:true});
 assert.equal(t.links.length,1);
 assert.equal(t.links[0].shop_domain,AR);
 assert.ok(t.operations.every(x=>x.table==='shopify_inscripciones_origen'));
});
test('el mismo desafío de otra compra NO puede apropiarse de la inscripción',async()=>{
 const t=db();
 await vincularInscripcionArgentina(t.client,{orderId:AR+':100',challengeId:'c1',userChallengeId:'uc1'});
 await assert.rejects(()=>vincularInscripcionArgentina(t.client,{orderId:AR+':101',challengeId:'c1',userChallengeId:'uc1'}),/Conflicto/);
 assert.equal(t.links.length,1);
});
test('cancelación y reembolso se registran por ID exacto y solo para revisión, de manera idempotente',async()=>{
 const t=db();
 const cancel={tipo:'cancelled',orderId:AR+':123',eventoId:AR+':123'};
 const refund={tipo:'refund',orderId:AR+':123',eventoId:AR+':77'};
 await revisarEventoArgentina(t.client,cancel);
 await revisarEventoArgentina(t.client,cancel);
 await revisarEventoArgentina(t.client,refund);
 assert.equal(t.events.length,2);
 assert.ok(t.events.every(x=>x.estado==='pendiente'&&x.shop_domain===AR));
 assert.equal(t.operations.filter(x=>x.op==='upsert').length,3);
 assert.ok(t.operations.every(x=>x.table==='shopify_eventos_revision'));
});
test('rechaza solicitud de revisión sin identificador de orden o evento',async()=>{
 await assert.rejects(()=>revisarEventoArgentina(db().client,{tipo:'refund',orderId:null,eventoId:'1'}),/incompleto/);
});
