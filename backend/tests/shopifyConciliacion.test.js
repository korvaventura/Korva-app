'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {vincularInscripcionArgentina,revisarEventoArgentina}=require('../lib/shopifyConciliacion');
const AR='pjdyjk-b0.myshopify.com';
function db(){
 const links=[],events=[],operations=[];
 const client={
  from(table){
   assert.ok(['shopify_inscripciones_origen','shopify_eventos_revision'].includes(table));
   return {
    async insert(row){
     operations.push({table,op:'insert',row});
     if(links.some(x=>(x.order_id===row.order_id && x.challenge_id===row.challenge_id) || x.user_challenge_id===row.user_challenge_id)){
      return {error:{code:'23505'}};
     }
     links.push(row);
     return {error:null};
    },
    select(){
     return {
      eq(k1,v1){
       return {
        eq(k2,v2){
         return {
          async maybeSingle(){
           const found=links.find(x=>x[k1]===v1 && x[k2]===v2);
           return {data:found||null,error:null};
          }
         };
        }
       };
      }
     };
    },
    async upsert(row,opts){
     operations.push({table,op:'upsert',row,opts});
     if(!events.some(x=>x.shop_domain===row.shop_domain&&x.tipo===row.tipo&&x.evento_id===row.evento_id))events.push(row);
     return {error:null};
    }
   };
  }
 };
 return {links,events,operations,client};
}
test('alta argentina vincula pedido e inscripción sin tocar datos de usuario',async()=>{
 const t=db(),x={orderId:AR+':123',challengeId:'c1',userChallengeId:'uc1'};
 assert.deepEqual(await vincularInscripcionArgentina(t.client,x),{existente:false});
 assert.deepEqual(await vincularInscripcionArgentina(t.client,x),{existente:true});
 assert.equal(t.links.length,1);
 assert.equal(t.links[0].shop_domain,AR);
 assert.ok(t.operations.every(o=>o.table==='shopify_inscripciones_origen'));
});
test('otra compra no puede apropiarse de la inscripción anterior',async()=>{
 const t=db();
 await vincularInscripcionArgentina(t.client,{orderId:AR+':100',challengeId:'c1',userChallengeId:'uc1'});
 await assert.rejects(()=>vincularInscripcionArgentina(t.client,{orderId:AR+':101',challengeId:'c1',userChallengeId:'uc1'}),/Conflicto/);
 assert.equal(t.links.length,1);
});
test('cancelaciones y reembolsos generan revisión idempotente sin borrar inscripciones',async()=>{
 const t=db();
 const cancel={tipo:'cancelled',orderId:AR+':123',eventoId:AR+':123'};
 const refund={tipo:'refund',orderId:AR+':123',eventoId:AR+':77'};
 await revisarEventoArgentina(t.client,cancel);
 await revisarEventoArgentina(t.client,cancel);
 await revisarEventoArgentina(t.client,refund);
 assert.equal(t.events.length,2);
 assert.ok(t.events.every(x=>x.estado==='pendiente'&&x.shop_domain===AR));
 assert.ok(t.operations.every(x=>x.table==='shopify_eventos_revision'));
});
test('rechaza solicitudes sin orden o evento',async()=>{
 await assert.rejects(()=>revisarEventoArgentina(db().client,{tipo:'refund',orderId:null,eventoId:'1'}),/incompleto/);
});
