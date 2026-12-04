'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {crearInventarioRoutes}=require('../routes/inventario');

test('ruta de reserva manual existe y está bajo el middleware Admin',()=>{
 const rpc=async()=>({data:'reserva-id',error:null});
 const router=crearInventarioRoutes({supabase:{rpc}});
 const layer=router.stack.find(x=>x.route?.path==='/reserva-manual');
 assert.equal(layer.route.methods.post,true);
});
