'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { montarConfirmacionFusion, enviarSolicitudFusion } = require('../lib/fusionShopifyEmail');
const uuid1='de0e7000-0000-4000-8000-000000000041';
const uuid2='de0e7000-0000-4000-8000-000000000042';

function mockRes(){
  return {statusCode:200,headers:{},payload:'',
    status(x){this.statusCode=x;return this;},
    set(a,b){this.headers[a]=b;return this;},
    type(x){this.mime=x;return this;},
    send(x){this.payload=x;return this;},
  };
}
function routes(db) {
 const map={get:{},post:{}};
 const app={get(p,h){map.get[p]=h;},post(p,...handlers){map.post[p]=handlers.at(-1);}};
 montarConfirmacionFusion(app,db);
 return map;
}

test('GET nunca ejecuta transacciones ni fusiona sin POST explícito',()=>{
 let attempts=0;
 const map=routes({rpc(){attempts++;}});
 const res=mockRes();
 map.get['/usuarios/fusion/confirmar']({query:{token:'a'.repeat(64)}},res);
 assert.equal(res.statusCode,200);
 assert.match(res.payload,/method="post"/);
 assert.equal(attempts,0);
 assert.equal(res.headers['Referrer-Policy'],'no-referrer');
});

test('POST con token inválido no llama RPC',async()=>{
 let attempts=0;
 const map=routes({rpc(){attempts++;}});
 const res=mockRes();
 await map.post['/usuarios/fusion/confirmar']({body:{token:'incorrecto'}},res);
 assert.equal(res.statusCode,400);
 assert.equal(attempts,0);
});

test('POST válida confirma con hash en RPC y no pasa el token raw a la base',async()=>{
 const inputs=[];
 const db={async rpc(name,args){inputs.push({name,args});return {data:{resultado:'fusionado'},error:null};}};
 const map=routes(db);const res=mockRes();
 await map.post['/usuarios/fusion/confirmar']({body:{token:'a'.repeat(64)}},res);
 assert.equal(res.statusCode,200);
 assert.equal(inputs.length,1);
 assert.equal(inputs[0].name,'confirmar_fusion_shopify_email');
 assert.match(inputs[0].args.p_token_hash,/^[0-9a-f]{64}$/);
 assert.notEqual(inputs[0].args.p_token_hash,'a'.repeat(64));
 assert.match(res.payload,/vinculados/);
});

test('error RPC no anuncia vinculación exitosa',async()=>{
 const map=routes({async rpc(){return {data:null,error:{message:'caducado'}};}});
 const res=mockRes();
 await map.post['/usuarios/fusion/confirmar']({body:{token:'b'.repeat(64)}},res);
 assert.equal(res.statusCode,409);
 assert.doesNotMatch(res.payload,/ya están vinculados/);
});

test('solicitud sin identidad Auth válida no produce ni correo ni RPC',async()=>{
 let rpc=0;
 const db={auth:{admin:{async getUserById(){return {data:{user:{id:uuid2,email:'otro@example.invalid'}},error:null};}}},rpc(){rpc++;}};
 const r=await enviarSolicitudFusion({supabase:db,compradorId:uuid1,authId:uuid2,email:'comprador@example.invalid'});
 assert.equal(r,false); assert.equal(rpc,0);
});
