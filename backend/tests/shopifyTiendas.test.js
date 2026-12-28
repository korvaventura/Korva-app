'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('crypto');
const m=require('../lib/shopifyTiendas');
const env={SHOPIFY_WEBHOOK_SECRET:'secret-global',SHOPIFY_WEBHOOK_SECRET_AR:'secret-ar'};
const body=Buffer.from('{"id":1234567}');
const firmar=secret=>crypto.createHmac('sha256',secret).update(body).digest('base64');
test('valida exactamente los dos dominios y rechaza desconocidos',()=>{
 assert.equal(m.tiendaValida('PJdYJK-B0.MyShopify.Com'),m.TIENDA_ARGENTINA);
 for(const host of ['evil.myshopify.com','pjdyjk-b0.myshopify.com.evil.com','',null])assert.equal(m.tiendaValida(host),null);
});
test('HMAC aislado por tienda; sin secreto configurado no acepta',()=>{
 assert.equal(m.verificarFirma(body,firmar(env.SHOPIFY_WEBHOOK_SECRET),m.TIENDA_GLOBAL,env),true);
 assert.equal(m.verificarFirma(body,firmar(env.SHOPIFY_WEBHOOK_SECRET_AR),m.TIENDA_ARGENTINA,env),true);
 assert.equal(m.verificarFirma(body,firmar(env.SHOPIFY_WEBHOOK_SECRET),m.TIENDA_ARGENTINA,env),false);
 assert.equal(m.verificarFirma(body,firmar(env.SHOPIFY_WEBHOOK_SECRET_AR),m.TIENDA_GLOBAL,env),false);
 assert.equal(m.verificarFirma(body,firmar(env.SHOPIFY_WEBHOOK_SECRET_AR),'garbage',m.TIENDA_ARGENTINA,env),false);
 assert.equal(m.verificarFirma(body,firmar(env.SHOPIFY_WEBHOOK_SECRET_AR),m.TIENDA_ARGENTINA,{}),false);
 assert.equal(m.verificarFirma(body,firmar(env.SHOPIFY_WEBHOOK_SECRET_AR),'unknown',env),false);
});
test('productos de Argentina correctos y aislados de global',()=>{
 assert.equal(Object.keys(m.PRODUCTOS_AR).length,6);
 assert.equal(m.challengeDeProducto(m.TIENDA_ARGENTINA,'8205117391024'),'ae54af78-dc6f-4cf5-af31-2c077ba58048');
 assert.equal(m.challengeDeProducto(m.TIENDA_ARGENTINA,'8205117915312'),'e6424df6-3949-4503-8af0-69408b4b34a2');
 assert.equal(m.challengeDeProducto(m.TIENDA_GLOBAL,'8205117391024'),null);
 assert.equal(m.challengeDeProducto(m.TIENDA_ARGENTINA,'8780043288754'),null);
});
test('claves históricas iguales; AR namespaced; name #1001 no interviene',()=>{
 const a=m.idPersistido(m.TIENDA_GLOBAL,'123'),b=m.idPersistido(m.TIENDA_ARGENTINA,'123');
 assert.equal(a,'123');assert.equal(b,'pjdyjk-b0.myshopify.com:123');assert.notEqual(a,b);
 assert.equal(m.ordenParaPersistencia({id:123,name:'#1001'},m.TIENDA_ARGENTINA).id,b);
 assert.equal(m.refundParaPersistencia({id:66,order_id:123},m.TIENDA_ARGENTINA).order_id,b);
 assert.throws(()=>m.idPersistido(m.TIENDA_ARGENTINA,'#1001'),/inválidos/);
});

test('la tienda AR nunca activa desafíos de pedidos sin pago; la tienda global queda sin cambios',()=>{
 assert.equal(m.ordenElegibleParaActivacion(m.TIENDA_ARGENTINA,{financial_status:'pending'}),false);
 assert.equal(m.ordenElegibleParaActivacion(m.TIENDA_ARGENTINA,{financial_status:'paid'}),true);
 assert.equal(m.ordenElegibleParaActivacion(m.TIENDA_GLOBAL,{financial_status:'pending'}),true);
});
