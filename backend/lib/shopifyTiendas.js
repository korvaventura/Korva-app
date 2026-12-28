'use strict';
const crypto=require('crypto');
const TIENDA_GLOBAL='rbbe00-bh.myshopify.com';
const TIENDA_ARGENTINA='pjdyjk-b0.myshopify.com';
const TIENDAS=Object.freeze([TIENDA_GLOBAL,TIENDA_ARGENTINA]);
const PRODUCTOS_GLOBAL=Object.freeze({
 '15473077780658':'54865c93-6b1b-4d2b-8324-71d705133998',
 '15473077878962':'e6424df6-3949-4503-8af0-69408b4b34a2',
 '8780043288754':'ae54af78-dc6f-4cf5-af31-2c077ba58048',
 '8908019957938':'85a362a5-eee7-456d-9027-358d44446004',
 '8908019466418':'64442b1d-12b8-4a58-a951-50ea10cb2131',
 '8999917191346':'881936a8-2282-4b7d-a94d-24a7c796d789'
});
const PRODUCTOS_AR=Object.freeze({
 '8205117391024':'ae54af78-dc6f-4cf5-af31-2c077ba58048',
 '8205117423792':'64442b1d-12b8-4a58-a951-50ea10cb2131',
 '8205117456560':'85a362a5-eee7-456d-9027-358d44446004',
 '8205117849776':'881936a8-2282-4b7d-a94d-24a7c796d789',
 '8205117882544':'54865c93-6b1b-4d2b-8324-71d705133998',
 '8205117915312':'e6424df6-3949-4503-8af0-69408b4b34a2'
});
function tiendaValida(header){
 const domain=typeof header==='string'?header.trim().toLowerCase():'';
 return TIENDAS.includes(domain)?domain:null;
}
function secretoDeTienda(domain,env=process.env){
 if(domain===TIENDA_GLOBAL)return env.SHOPIFY_WEBHOOK_SECRET||null;
 if(domain===TIENDA_ARGENTINA)return env.SHOPIFY_WEBHOOK_SECRET_AR||null;
 return null;
}
function verificarFirma(rawBody,hmacHeader,domain,env=process.env){
 const secreto=secretoDeTienda(domain,env);
 if(!secreto||!Buffer.isBuffer(rawBody)||typeof hmacHeader!=='string')return false;
 const actual=crypto.createHmac('sha256',secreto).update(rawBody).digest();
 const recibido=Buffer.from(hmacHeader.trim(),'base64');
 return recibido.length===actual.length&&crypto.timingSafeEqual(actual,recibido);
}
function challengeDeProducto(domain,productId){
 const productos=domain===TIENDA_GLOBAL?PRODUCTOS_GLOBAL:domain===TIENDA_ARGENTINA?PRODUCTOS_AR:null;
 return productos?.[String(productId??'')]||null;
}
// Mantener IDs históricos intactos; la clave de AR incorpora el dominio,
// de manera que nunca colisionen números de distintas tiendas.
function idPersistido(domain,id){
 if(!tiendaValida(domain)||id===null||id===undefined||!/^\d+$/.test(String(id)))throw Error('ID Shopify o tienda inválidos');
 return domain===TIENDA_GLOBAL?String(id):domain+':'+String(id);
}
function ordenParaPersistencia(order,domain){
 return {...order,id:idPersistido(domain,order?.id)};
}
function refundParaPersistencia(refund,domain){
 return {...refund,order_id:idPersistido(domain,refund?.order_id)};
}
function ordenElegibleParaActivacion(domain,order){
 if(domain===TIENDA_ARGENTINA)return String(order?.financial_status||'').toLowerCase()==='paid';
 return domain===TIENDA_GLOBAL;
}
module.exports={ordenElegibleParaActivacion,TIENDA_GLOBAL,TIENDA_ARGENTINA,PRODUCTOS_GLOBAL,PRODUCTOS_AR,tiendaValida,secretoDeTienda,verificarFirma,challengeDeProducto,idPersistido,ordenParaPersistencia,refundParaPersistencia};
