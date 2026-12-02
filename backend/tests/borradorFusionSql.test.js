'use strict';
// Contratos estaticos: NO ejecutan SQL ni consultan Supabase.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sql = fs.readFileSync(path.join(__dirname,'../../docs/sql/vincular_compra_previa_STAGING_ONLY.sql'),'utf8');
test('funcion en esquema privado, sin montaje en API', () => {
 assert.match(sql,/create schema if not exists korva_private/i);
 assert.match(sql,/function korva_private\.vincular_compra_previa_staging/i);
 assert.match(sql,/revoke all on function[\s\S]*from public, anon, authenticated, service_role/i);
});
test('exige identidad real verificada en auth.users', () => {
 assert.match(sql,/from auth\.users where id = p_auth_user_id/i);
 assert.match(sql,/email_confirmed_at/i);
 assert.match(sql,/AUTH_NO_VERIFICADA/);
});
test('tiene bloqueo transaccional y bloqueo de perfiles', () => {
 assert.match(sql,/pg_advisory_xact_lock/i);
 assert.match(sql,/for update/i);
});
test('falla cerrado sobre referencias adicionales del esquema', () => {
 assert.match(sql,/information_schema\.columns/i);
 assert.match(sql,/REFERENCIA_SIN_MIGRAR/);
 assert.match(sql,/shopify/i);
});
test('no elimina progresos ni actividades al transferir propiedad', () => {
 assert.match(sql,/update public\.user_challenges[\s\S]*set user_id = p_auth_user_id/i);
 assert.match(sql,/update public\.activities[\s\S]*set user_id = p_auth_user_id/i);
 assert.doesNotMatch(sql,/delete from public\.(activities|user_challenges)/i);
});
test('no llama a la funcion ni se ejecuta ninguna fusion automaticamente', () => {
 assert.doesNotMatch(sql,/\bselect\s+korva_private\.vincular_compra_previa_staging\s*\(/i);
 assert.doesNotMatch(sql,/\bcall\s+korva_private\.vincular_compra_previa_staging\s*\(/i);
});
test('falla si existen grupos o compras repetidas', () => {
 assert.match(sql,/GRUPOS_REQUIEREN_REVISION/i);
 assert.match(sql,/COMPRAS_REPETIDAS_REQUIEREN_REVISION/i);
});
test('el borrador no es una migracion activa', () => {
 assert.match(sql,/STAGING ONLY/i);
 assert.match(sql,/NO EJECUTAR EN PRODUCCION/i);
});

test('si el comprador anterior no existe, no inventa un exito de vinculacion', () => {
 assert.match(sql,/COMPRADOR_NO_EXISTE_NO_SE_PUEDE_PROBAR_VINCULACION_PREVIA/);
 assert.doesNotMatch(sql,/if v_comprador\.id is null then[\s\S]*?return jsonb_build_object\('estado', 'YA_VINCULADO'/i);
});
