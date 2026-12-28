'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {TIENDA_GLOBAL,TIENDA_ARGENTINA,PRODUCTOS_GLOBAL,PRODUCTOS_AR,challengeDeProducto}=require('../lib/shopifyTiendas');
const {plantillasPorChallenge}=require('../generador_bib');

test('las seis compras AR usan el mismo par de archivos que su desafío global',()=>{
 assert.equal(Object.keys(PRODUCTOS_AR).length,6);
 const pares=new Set();
 for(const [productId,challengeId] of Object.entries(PRODUCTOS_AR)){
  assert.equal(challengeDeProducto(TIENDA_ARGENTINA,productId),challengeId);
  const globalProduct=Object.entries(PRODUCTOS_GLOBAL).find(([,id])=>id===challengeId);
  assert.ok(globalProduct,'Debe existir desafío en tienda original: '+challengeId);
  assert.equal(challengeDeProducto(TIENDA_GLOBAL,globalProduct[0]),challengeId);
  const tpl=plantillasPorChallenge(challengeId);
  assert.ok(tpl.dorsal.endsWith('.pptx')&&tpl.postal.endsWith('.pptx'));
  pares.add(tpl.dorsal+'|'+tpl.postal);
 }
 assert.equal(pares.size,6,'Cada desafío debe mantener su propio par de plantillas');
});
test('nombres físicos de las doce plantillas registradas en Supabase',()=>{
 const esperadas={
  'ae54af78-dc6f-4cf5-af31-2c077ba58048':['Dorsales.pptx','Postales.pptx'],
  '64442b1d-12b8-4a58-a951-50ea10cb2131':['Dorsales_Dubrovnik.pptx','Postales_Dubrovnik.pptx'],
  '85a362a5-eee7-456d-9027-358d44446004':['Dorsales_SanAndres.pptx','Postales_SanAndres.pptx'],
  '881936a8-2282-4b7d-a94d-24a7c796d789':['Dorsales_MonteFuji.pptx','Postales_MonteFuji.pptx'],
  '54865c93-6b1b-4d2b-8324-71d705133998':['Dorsales_ViaAppia.pptx','Postales_ViaAppia.pptx'],
  'e6424df6-3949-4503-8af0-69408b4b34a2':['Dorsales_CaminoSantiago.pptx','Postales_CaminoSantiago.pptx']
 };
 for(const [id,files] of Object.entries(esperadas)){
  const actual=plantillasPorChallenge(id);
  assert.deepEqual([actual.dorsal,actual.postal],files);
 }
});
