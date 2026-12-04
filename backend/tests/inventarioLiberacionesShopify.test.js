'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {liberarCancelacion,liberarReembolso}=require('../lib/inventarioLiberacionesShopify');

test('cancelación usa ID de orden y es ajena al email',async()=>{
 const calls=[];
 const db={rpc:async(fn,args)=>{calls.push({fn,args});return {data:3,error:null}}};
 assert.equal(await liberarCancelacion(db,{id:101}),3);
 assert.equal(calls[0].fn,'inventario_cancelar_orden_shopify');
 assert.equal(calls[0].args.p_pedido,'101');
});

test('reembolso parcial libera solo las unidades de líneas concretas',async()=>{
 const calls=[];
 const db={rpc:async(fn,args)=>{calls.push({fn,args});return {data:2,error:null}}};
 assert.equal(await liberarReembolso(db,{id:555,order_id:101,refund_line_items:[
  {line_item_id:222,quantity:2}
 ]}),2);
 assert.equal(calls[0].fn,'inventario_liberar_reservas_shopify');
 assert.deepEqual(calls[0].args.p_lineas,[{linea_id:'222',cantidad:2}]);
 assert.equal(calls[0].args.p_evento,'reembolso:555');
});

test('reembolso de envío sin medallas no libera stock',async()=>{
 const db={rpc(){throw Error('NO ESPERADO')}};
 assert.equal(await liberarReembolso(db,{id:555,order_id:101,refund_line_items:[]}),0);
});

test('errores al guardar liberación hacen fallar el webhook para reintento',async()=>{
 const db={rpc:async()=>({error:{message:'Fallo temporal'}})};
 await assert.rejects(()=>liberarCancelacion(db,{id:101}),/Fallo temporal/);
 await assert.rejects(()=>liberarReembolso(db,{id:555,order_id:101,refund_line_items:[{line_item_id:2,quantity:1}]}),/Fallo temporal/);
});