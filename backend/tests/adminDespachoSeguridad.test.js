'use strict';
// Regresiones del flujo de despacho: extrae los handlers REALES de index.js
// y ejecuta sus callbacks con un Supabase falso. Nunca abre conexiones externas.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
function route(name, nextName, mocks) {
  const start = source.indexOf("app.post('/admin/" + name + "'");
  const end = source.indexOf(nextName, start);
  assert.ok(start >= 0 && end > start, 'No se encontró el handler ' + name);
  const handlers = {};
  const context = {
    app: { post(_path, _auth, handler) { handlers[name] = handler; } },
    requireAdmin(_req, _res, next) { next(); },
    console: { log() {}, error() {} },
    ...mocks,
  };
  vm.runInNewContext(source.slice(start, end), context, { filename: name + '.js' });
  return handlers[name];
}
function response() {
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.value = value; return this; },
  };
}

test('marcar cargado: actualización de cero filas NO informa éxito ni envía certificado', async () => {
  let certificados = 0;
  const supabase = {
    from() {
      return {
        select() { return { eq() { return { maybeSingle: async () => ({ data: { id:'abc',status:'completed',certificado_serial:null } }) }; } }; },
        update() { return { eq() { return { in() { return { select: async () => ({ data: [] }) }; } }; } }; },
      };
    },
  };
  const handler = route('marcar-cargado', "app.post('/admin/medalla-enviada'", {
    supabase, enviarCertificadoFinisher: async () => { certificados++; },
  });
  const res=response();
  await handler({body:{user_challenge_id:'abc'}},res);
  assert.equal(res.statusCode,409);
  assert.equal(certificados,0);
  assert.match(res.value.error,/cambió/i);
});

test('marcar cargado: id vacío se rechaza sin consultar Supabase', async () => {
  const handler=route('marcar-cargado',"app.post('/admin/medalla-enviada'", {
    supabase:{from(){throw new Error('Nunca debió consultar');}},
  });
  const res=response();
  await handler({body:{}},res);
  assert.equal(res.statusCode,400);
});

test('marcar cargado: confirma una fila y nunca dice cero', async () => {
  let updates=0;
  const supabase={
    from() { return {
      select() { return { eq() { return { maybeSingle: async()=>({data:{id:'abc',status:'completed',certificado_serial:'CERT-1'}}) }; } }; },
      update() { updates++; return { eq() { return { in() { return { select:async()=>({data:[{id:'abc'}]}) }; } }; } }; },
    }; },
  };
  const handler=route('marcar-cargado',"app.post('/admin/medalla-enviada'",{supabase});
  const res=response();
  await handler({body:{user_challenge_id:'abc'}},res);
  assert.equal(res.statusCode,200);
  assert.equal(updates,1);
  assert.match(res.value.mensaje,/cargado/i);
});

test('grupo enviado: permite completed y cargado, nunca shipped, y requiere tracking', async () => {
  let estados=null, envios=0, trackingGuardado=null;
  const supabase={
    from() { return {
      update(data) {
        trackingGuardado=data.tracking_number;
        return {
          in(field,arg) {
            if(field==='status') estados=arg;
            return this;
          },
          select:async()=>({data:[{id:'id1',user_id:'u1',challenge_id:'c1'},{id:'id2',user_id:'u2',challenge_id:'c1'}]}),
        };
      },
    }; },
  };
  const handler=route('grupo-enviado',"const traducirDireccion",{
    supabase,
    getUsersByIds:async()=>({u1:{email:'test1@example.invalid'},u2:{email:'test2@example.invalid'}}),
    getChallengesByIds:async()=>({c1:{title:'Demo'}}),
    enviarEmailMedallaEnCamino:async()=>{envios++;},
    enviarPushNotification:async()=>{},
  });
  const res=response();
  await handler({body:{user_challenge_ids:['id1','id2'],tracking_number:' TRACK123 '}},res);
  assert.equal(res.statusCode,200);
  assert.equal(JSON.stringify(estados),JSON.stringify(['completed','cargado']));
  assert.equal(trackingGuardado,'TRACK123');
  assert.equal(envios,2);
  const invalid=response();
  await handler({body:{user_challenge_ids:['id1'],tracking_number:''}},invalid);
  assert.equal(invalid.statusCode,400);
});

test('grupo enviado: cero filas no envía mails ni informa éxito falso', async () => {
  let emails=0;
  const supabase={from(){return {update(){return {in(){return this;},select:async()=>({data:[]})};}};}};
  const handler=route('grupo-enviado',"const traducirDireccion",{
    supabase,getUsersByIds:async()=>({}),getChallengesByIds:async()=>({}),
    enviarEmailMedallaEnCamino:async()=>{emails++;},
  });
  const res=response();
  await handler({body:{user_challenge_ids:['id1'],tracking_number:'TRACK'}},res);
  assert.equal(res.statusCode,409);
  assert.equal(emails,0);
});
