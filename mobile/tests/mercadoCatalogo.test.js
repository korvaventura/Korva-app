const test=require('node:test');
const assert=require('node:assert/strict');
const {MERCADO_AR,MERCADO_INT,mercadoPorLocale,precioPorMercado,enlacePorMercado}=require('../utils/mercadoCatalogo');
test('idioma argentino propone AR pero permite selección manual posterior',()=>{
 assert.equal(mercadoPorLocale('es-AR'),MERCADO_AR);
 assert.equal(mercadoPorLocale('es-ES'),MERCADO_INT);
 assert.equal(mercadoPorLocale('en-AU'),MERCADO_INT);
 assert.equal(mercadoPorLocale('pt-BR'),MERCADO_INT);
});
test('nunca convierte USD a ARS ni inventa valores',()=>{
 assert.equal(precioPorMercado({price_usd:29.90,price_ars:null},MERCADO_AR),null);
 assert.equal(precioPorMercado({price_usd:29.90,price_ars:null},MERCADO_INT),'USD 29,90');
 assert.equal(precioPorMercado({price_usd:29.90,price_ars:45000},MERCADO_AR),'ARS $45.000');
});
test('la opción Argentina exige URL propia y no deriva al checkout internacional',()=>{
 const c={link_shopify:'https://korva.run/products/reto',link_shopify_ar:null};
 assert.equal(enlacePorMercado(c,MERCADO_AR),null);
 assert.equal(enlacePorMercado(c,MERCADO_INT),c.link_shopify);
 assert.equal(enlacePorMercado({...c,link_shopify_ar:'https://pjdyjk-b0.myshopify.com/products/reto'},MERCADO_AR),'https://pjdyjk-b0.myshopify.com/products/reto');
});
test('rechaza URLs no seguras',()=>{
 assert.equal(enlacePorMercado({link_shopify_ar:'javascript:alert(1)'},MERCADO_AR),null);
 assert.equal(enlacePorMercado({link_shopify_ar:'http://ejemplo.com'},MERCADO_AR),null);
});
