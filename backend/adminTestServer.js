'use strict';
// Servidor aislado de verificación del Admin HTML.
// NO carga index.js, NO crea cliente Supabase, NO importa cron ni rutas de envíos.
const express=require('express');
const {loginHandler,verifyToken}=require('./middleware/htmlAdminAccess');
const app=express();
app.disable('x-powered-by');
app.use((req,res,next)=>{
  // Solo API de pruebas. No permitir que el navegador cachee respuestas administrativas.
  res.set('Cache-Control','no-store');
  res.set('Access-Control-Allow-Origin','*');
  res.set('Access-Control-Allow-Headers','Content-Type, Authorization');
  res.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');
  if(req.method==='OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({limit:'12kb'}));
app.post('/admin/html-login',loginHandler);
app.use('/admin',(req,res,next)=>{
  const authorization=req.get('authorization')||'';
  const [scheme,token]=authorization.split(' ');
  if(scheme!=='KorvaAdmin'||!verifyToken(token)) return res.status(401).json({error:'No autorizado.'});
  next();
});
// Five GET-only reads from the existing production API. There are NO database secrets,
// NO Supabase client, and NO imports of the production backend in this test service.
// Disabled by default; explicit env enables live read-only validation.
const liveRead = process.env.ADMIN_TEST_READ_REAL === 'true';
const upstream = 'https://korva-app-production.up.railway.app';
const allowlist = new Set([
  '/admin/metricas',
  '/admin/todos-inscriptos',
  '/admin/challenges-activos',
  '/admin/registro-grupos',
  '/admin/pedidos-grupales'
]);
const sample={id:'demo-123',usuario:'Usuario de prueba',email:'demo@example.invalid',challenge:'Fin del Mundo',km_completados:12,status:'active',direccion:null};
const mock={
  '/admin/metricas':{totalUsuarios:1,activos:1,completados:0,enviados:0,kmTotales:'12.0',totalActividades:1,porChallenge:{'Fin del Mundo':{activos:1,completados:0,enviados:0,kmTotales:12}}},
  '/admin/todos-inscriptos':[sample],
  '/admin/challenges-activos':[],
  '/admin/registro-grupos':[],
  '/admin/pedidos-grupales':[]
};
app.get('/health',(_req,res)=>res.json({ok:true,mode:liveRead?'real-readonly':'fictional-demo',realData:liveRead}));
for(const path of allowlist) {
  app.get(path,async(req,res)=>{
    res.set('X-Korva-Admin-Test-Mode',liveRead?'real-readonly':'fictional-demo');
    if(!liveRead) return res.json(mock[path]);
    try {
      const response=await fetch(upstream+path,{
        method:'GET',redirect:'error',signal:AbortSignal.timeout(18000),
        headers:{'Accept':'application/json'}
      });
      if(!response.ok) return res.status(502).json({error:'La lectura de producción falló.',upstreamStatus:response.status});
      const declared=Number(response.headers.get('content-length')||0);
      if(declared>12*1024*1024) return res.status(502).json({error:'La respuesta superó el tamaño permitido.'});
      const body=await response.text();
      if(Buffer.byteLength(body,'utf8')>12*1024*1024) return res.status(502).json({error:'Respuesta demasiado grande.'});
      let data;
      try {data=JSON.parse(body);} catch {return res.status(502).json({error:'Producción no devolvió JSON válido.'});}
      if(data===null || typeof data!=='object' || (data.error && !Array.isArray(data))) {
        return res.status(502).json({error:'Producción devolvió un error de lectura.'});
      }
      if(path!=='/admin/metricas' && !Array.isArray(data)) return res.status(502).json({error:'Formato inesperado: se esperaba una lista.'});
      if(path==='/admin/metricas' && (Array.isArray(data) || !Number.isFinite(Number(data.totalUsuarios)))) {
        return res.status(502).json({error:'Formato inesperado de métricas.'});
      }
      res.json(data);
    } catch(e) {
      console.error('Error de lectura de Admin de prueba:',path,e.name);
      res.status(502).json({error:'La conexión de solo lectura falló. Los datos no están disponibles.'});
    }
  });
}
app.get('/admin/inventario',(_req,res)=>res.status(404).json({error:'Inventario todavía no instalado.'}));
app.get('/admin/inventario/movimientos',(_req,res)=>res.json([]));
app.get('/admin/export-envios',(_req,res)=>res.status(403).json({error:'Exportación deshabilitada en esta validación.'}));
app.all('/admin/*rest',(_req,res)=>res.status(403).json({error:'Modo prueba: operaciones de escritura deshabilitadas.'}));
const port=Number(process.env.PORT||3000);
if(require.main===module) app.listen(port,'0.0.0.0',()=>console.log('Admin test aislado escuchando en '+port));
module.exports=app;
