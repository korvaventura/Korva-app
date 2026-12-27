'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {obtenerLineasReservables,reservarOrdenPagada}=require('../lib/inventarioReservasShopify');

const orden=(extras={})=>({id:123,financial_status:'paid',shipping_address:{country_code:'AR'},
  line_items:[{id:789,product_id:15473077780658,quantity:3},
              {id:790,product_id:8908019466418,quantity:1}],...extras});

test('reserva todas las unidades por línea, no una por desafío',async()=>{
  const calls=[];
  const db={rpc:async(fn,args)=>{calls.push({fn,args});return {data:'uuid',error:null}}};
  const result=await reservarOrdenPagada(db,orden());
  assert.deepEqual(result,{lineas:2,unidades:4});
  assert.equal(calls.length,2);
  assert.equal(calls[0].args.p_cantidad,3);
  assert.equal(calls[0].args.p_pais,'AR');
});
test('no reserva compras sin pago confirmado',async()=>{
  const db={rpc:()=>{throw Error('NO DEBE LLAMAR')}};
  assert.deepEqual(await reservarOrdenPagada(db,orden({financial_status:'pending'})),{lineas:0,unidades:0});
});
test('SKU/producto desconocido no registra reserva falsa',()=>{
  const lineas=obtenerLineasReservables(orden({line_items:[{id:8,product_id:111111,quantity:4}]}));
  assert.deepEqual(lineas,[]);
});
test('rechaza pedido sin identificador de línea, cantidad inválida o duplicada',()=>{
  assert.throws(()=>obtenerLineasReservables(orden({line_items:[{id:null,product_id:15473077780658,quantity:1}]})),/Línea Shopify sin ID/);
  assert.throws(()=>obtenerLineasReservables(orden({line_items:[{id:8,product_id:15473077780658,quantity:0}]})),/Cantidad inválida/);
  assert.throws(()=>obtenerLineasReservables(orden({line_items:[{id:8,product_id:15473077780658,quantity:1},{id:8,product_id:15473077780658,quantity:1}]})),/duplicada/);
});
test('propaga error de base para que Shopify reintente',async()=>{
  await assert.rejects(()=>reservarOrdenPagada({rpc:async()=>({error:{message:'timeout'}})},orden()),/timeout/);
});
test('tienda AR reserva exclusivamente en depósito Argentina incluso para destinatarios extranjeros',async()=>{
 const {TIENDA_ARGENTINA}=require('../lib/shopifyTiendas');
 const calls=[];const db={rpc:async(fn,args)=>{calls.push({fn,args});return {data:'uuid',error:null}}};
 const order={id:'pjdyjk-b0.myshopify.com:999',financial_status:'paid',shipping_address:{country_code:'CL'},
 line_items:[{id:88,product_id:'8205117391024',quantity:2}]};
 const result=await reservarOrdenPagada(db,order,TIENDA_ARGENTINA);
 assert.equal(result.unidades,2);
 assert.equal(calls[0].args.p_deposito,'argentina');
 assert.equal(calls[0].args.p_pais,'CL');
 assert.equal(calls[0].args.p_pedido,order.id);
 assert.equal(calls[0].args.p_tienda,TIENDA_ARGENTINA);
});
test('producto AR nunca se reserva como producto de la tienda global',()=>{
 const {TIENDA_GLOBAL}=require('../lib/shopifyTiendas');
 const order={id:25,financial_status:'paid',line_items:[{id:4,product_id:'8205117391024',quantity:1}]};
 assert.deepEqual(obtenerLineasReservables(order,TIENDA_GLOBAL),[]);
});
