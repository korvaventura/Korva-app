'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const route=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8');
const begin=route.indexOf("app.post('/usuarios/perfil', async (req, res) => {");
const end=route.indexOf("app.post('/usuarios/direccion'",begin);
const profile=route.slice(begin,end);

test('mantiene mismo endpoint y el contrato de la app publicada',()=>{
  assert.ok(begin>0&&end>begin);
  assert.match(profile,/mensaje: 'Perfil fusionado con compra existente'/);
  assert.match(profile,/mensaje: 'Perfil creado'/);
  assert.doesNotMatch(profile,/fusionShopifyEmail|solicitar_fusion_shopify_email|fusion\/confirmar/);
});

test('la fusión es una sola llamada transaccional, no mueve tablas separadas',()=>{
  assert.match(profile,/fusionarCompradorVerificado\(supabase, existente\.id, user_id\)/);
  assert.doesNotMatch(profile,/\.from\('invitations'\)/);
  assert.doesNotMatch(profile,/\.from\('activities'\)/);
  assert.doesNotMatch(profile,/\.from\('user_challenges'\)/);
  assert.doesNotMatch(profile,/\.from\('users'\)\.delete/);
});

test('valida identidad Auth y no fusiona otro usuario de Auth',()=>{
  assert.match(profile,/supabase\.auth\.admin\.getUserById\(user_id\)/);
  assert.match(profile,/authUser\.id !== user_id/);
  assert.ok(profile.includes("(authUser.email || '').trim().toLowerCase() !== correo"));
  assert.match(profile,/supabase\.auth\.admin\.getUserById\(existente\.id\)/);
  assert.match(profile,/if \(authOrigen\?\.user\)/);
});

test('fallo de fusión mantiene datos y notifica, nunca crea perfil sustituto',()=>{
  const fromCatch=profile.slice(profile.indexOf('catch (fusionError)'),profile.indexOf("if (existente?.id === user_id)"));
  assert.match(fromCatch,/fusion_fallida_notificada/);
  assert.match(fromCatch,/fusion_fallida_sin_notificar/);
  assert.doesNotMatch(fromCatch,/\.from\('users'\)\s*\.upsert\(\{ id: user_id, email: correo, name: nombre \}/);
});
