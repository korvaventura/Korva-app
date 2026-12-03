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
app.get('/health',(_req,res)=>res.json({ok:true,mode:'admin-test-only',realData:false}));
app.post('/admin/html-login',loginHandler);
app.use('/admin',(req,res,next)=>{
  const authorization=req.get('authorization')||'';
  const [scheme,token]=authorization.split(' ');
  if(scheme!=='KorvaAdmin'||!verifyToken(token)) return res.status(401).json({error:'No autorizado.'});
  next();
});
const sample={id:'demo-123',usuario:'Usuario de prueba',email:'demo@example.invalid',challenge:'Fin del Mundo',km_completados:12,status:'active',direccion:null};
app.get('/admin/metricas',(_req,res)=>res.json({
  totalUsuarios:1,activos:1,completados:0,enviados:0,kmTotales:'12.0',totalActividades:1,
  porChallenge:{'Fin del Mundo':{activos:1,completados:0,enviados:0,kmTotales:12}}
}));
app.get('/admin/todos-inscriptos',(_req,res)=>res.json([sample]));
app.get('/admin/challenges-activos',(_req,res)=>res.json([]));
app.get('/admin/registro-grupos',(_req,res)=>res.json([]));
app.get('/admin/pedidos-grupales',(_req,res)=>res.json([]));
app.get('/admin/inventario',(_req,res)=>res.status(404).json({error:'Inventario todavía no instalado.'}));
app.get('/admin/inventario/movimientos',(_req,res)=>res.json([]));
app.get('/admin/export-envios',(_req,res)=>res.type('text/csv').send('Name,Units,Status\\n'));
app.all('/admin/*rest',(_req,res)=>res.status(403).json({error:'Modo prueba: operaciones de escritura deshabilitadas.'}));
const port=Number(process.env.PORT||3000);
if(require.main===module) app.listen(port,'0.0.0.0',()=>console.log('Admin test aislado escuchando en '+port));
module.exports=app;
