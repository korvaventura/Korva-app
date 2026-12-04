'use strict';
const express = require('express');

// Las escrituras son movimientos de stock o reservas administrativas.
// NUNCA modifica users, user_challenges, actividades, Shopify ni correos.
// requireAdmin se aplica ANTES de montar este router.
function crearInventarioRoutes({ supabase }) {
  const router = express.Router();
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const error = (res, status, mensaje) => res.status(status).json({ error: mensaje });
  const safe = fn => async (req,res) => {
    try { await fn(req,res); }
    catch (e) {
      console.error('[inventario]', req.path, e.message);
      if (!res.headersSent) error(res,500,'No se pudo completar la operación de inventario.');
    }
  };
  const revisar = async (tabla,consulta) => {
    const {data,error:err}=await consulta;
    if (err) throw new Error(tabla+': '+err.message);
    return data || [];
  };
  const esTexto = (v, max=500) => typeof v==='string' && v.trim().length>0 && v.trim().length<=max;
  const itemValido = v => typeof v==='string' && UUID.test(v);

  router.get('/', safe(async (_req,res) => {
    const [items, depositos, stocks, available, reservadas] = await Promise.all([
      revisar('items',supabase.from('inventario_items').select('id,challenge_id,medal_code,nombre,sku_simplifica,stock_minimo').eq('activo',true).order('nombre')),
      revisar('depositos',supabase.from('inventario_depositos').select('id,nombre,activo').order('id')),
      revisar('stock',supabase.from('inventario_stock').select('item_id,deposito_id,stock,verificado')),
      revisar('disponible',supabase.from('inventario_disponible_venta').select('item_id,stock_total,comprometidos,disponible_venta,stock_verificado')),
      revisar('reservas',supabase.from('inventario_reservas_nuevas').select('item_id,deposito_id,unidades_reservadas')),
    ]);
    const reservasMap=new Map();
    for(const x of reservadas) {
      if (!reservasMap.has(x.item_id)) reservasMap.set(x.item_id,{});
      reservasMap.get(x.item_id)[x.deposito_id||'sin_asignar']=(reservasMap.get(x.item_id)[x.deposito_id||'sin_asignar']||0)+x.unidades_reservadas;
    }
    const avail=new Map(available.map(x=>[x.item_id,x]));
    const byItem=new Map();
    for(const line of stocks) {
      if (!byItem.has(line.item_id)) byItem.set(line.item_id,[]);
      byItem.get(line.item_id).push(line);
    }
    const result=items.map(i=>{
      const saldo={},verificado={};
      for(const d of depositos) {
        const st=(byItem.get(i.id)||[]).find(x=>x.deposito_id===d.id);
        verificado[d.id]=Boolean(st?.verificado);
        saldo[d.id]=st ? st.stock : null; // Valor registrado, puede ser estimado: verificar siempre verificado[deposito].
      }
      const a=avail.get(i.id)||{};
      return {
        item_id:i.id,challenge_id:i.challenge_id,medal_code:i.medal_code,
        nombre:i.nombre,sku_simplifica:i.sku_simplifica,stock_minimo:i.stock_minimo,
        stock:saldo,verificado,
        reservas_nuevas:reservasMap.get(i.id)||{},
        // Disponible neto se deja sin validar hasta conciliar el histórico de pedidos.
        stock_total:a.stock_total??null,comprometidos:a.comprometidos??0,
        disponible_venta:a.disponible_venta??null,stock_verificado:Boolean(a.stock_verificado)
      };
    });
    res.set('Cache-Control','no-store');
    res.json({items:result,depositos});
  }));

  // Reservas NUEVAS por compra pagada. No confundir con el histórico previo
  // ni restarlas otra vez de la vista legacy hasta conciliar fecha de corte.
  router.get('/reservas',safe(async(req,res)=>{
    const requested=Number(req.query.limit||200);
    if(!Number.isInteger(requested)||requested<1) return error(res,400,'Límite inválido.');
    const rows=await revisar('reservas',supabase.from('inventario_reservas_compra')
      .select('id,pedido_id,linea_id,challenge_id,item_id,deposito_id,cantidad,estado,pais_envio,fecha_pago,fecha_reserva')
      .order('fecha_reserva',{ascending:false}).limit(Math.min(requested,500)));
    res.set('Cache-Control','no-store');
    res.json({items:rows,nota:'Reservas por compra desde activación. No incluye pedidos históricos.'});
  }));

  // Uso previsto: Claude da el alta normal y pasa el ID exacto de la
  // inscripción creada. Esta operación reserva 1 medalla, sin tocar progreso.
  router.post('/reserva-manual',safe(async(req,res)=>{
    const b=req.body||{};
    if(!itemValido(b.inscripcion_id)) return error(res,400,'Necesitamos el ID exacto de la inscripción.');
    if(!['stripe','cortesia','otro_pago','ajuste'].includes(b.canal)) return error(res,400,'Canal manual inválido.');
    if(!esTexto(b.referencia,120)||!/^[a-zA-Z0-9._:/#-]+$/.test(b.referencia)) return error(res,400,'Referencia estable obligatoria.');
    if(b.deposito_id!=null && b.deposito_id!=='' && !esTexto(b.deposito_id,30)) return error(res,400,'Depósito inválido.');
    if(!esTexto(b.creado_por,100)) return error(res,400,'Operador obligatorio.');
    if(b.nota!=null && typeof b.nota!=='string') return error(res,400,'Nota inválida.');
    if(b.nota?.length>500) return error(res,400,'Nota demasiado larga.');
    if(b.canal==='cortesia'&&!esTexto(b.nota||'',500)) return error(res,400,'La cortesía necesita motivo.');
    const {data, error:err}=await supabase.rpc('inventario_reservar_alta_manual',{
      p_inscripcion:b.inscripcion_id,
      p_canal:b.canal,p_referencia:b.referencia,
      p_deposito:b.deposito_id||null,p_operador:b.creado_por,
      p_nota:b.nota||null
    });
    if(err) {
      console.warn('[inventario] reserva manual rechazada:',err.message);
      return error(res,409,err.message);
    }
    res.set('Cache-Control','no-store');
    res.json({ok:true,reserva_id:data,inscripcion_id:b.inscripcion_id,
      mensaje:'Reserva registrada o previamente existente; no se creó otra inscripción.'});
  }));

  router.get('/movimientos',safe(async (req,res)=>{
    const requested=Number(req.query.limit||200);
    if(!Number.isInteger(requested) || requested<1) return error(res,400,'Límite inválido.');
    const limit=Math.min(requested,500);
    const rows=await revisar('movimientos',supabase.from('inventario_movimientos')
      .select('id,created_at,item_id,deposito_id,cantidad,motivo,nota,creado_por,inventario_items(nombre,medal_code)')
      .order('created_at',{ascending:false}).limit(limit));
    res.json(rows.map(m=>({
      id:m.id,created_at:m.created_at,item_id:m.item_id,deposito_id:m.deposito_id,
      cantidad:m.cantidad,motivo:m.motivo,nota:m.nota,creado_por:m.creado_por,
      nombre:m.inventario_items?.nombre||'',medal_code:m.inventario_items?.medal_code||null
    })));
  }));

  async function movimiento({item_id,deposito_id,motivo,valor,nota,creado_por}) {
    const {data,error:err}=await supabase.rpc('inventario_aplicar_cambio',{
      p_item:item_id,p_deposito:deposito_id,p_tipo:motivo,
      p_valor:valor,p_nota:nota,p_autor:creado_por
    });
    if(err) throw new Error(err.message);
    return data;
  }
  const validarComun=(body,res)=>{
    if(!itemValido(body.item_id)) {error(res,400,'Medalla inválida.');return false;}
    if(!esTexto(body.deposito_id,30)) {error(res,400,'Elegí un depósito.');return false;}
    if(!esTexto(body.nota)) {error(res,400,'La nota es obligatoria.');return false;}
    if(!esTexto(body.creado_por,100)) {error(res,400,'Identificá al operador.');return false;}
    return true;
  };

  router.post('/movimiento',safe(async (req,res)=>{
    const b=req.body||{};
    if(!validarComun(b,res)) return;
    if(!['ingreso','ajuste'].includes(b.motivo)) return error(res,400,'Motivo no permitido.');
    if(!Number.isSafeInteger(b.cantidad) || Math.abs(b.cantidad)>1000000 || b.cantidad===0) return error(res,400,'Cantidad inválida.');
    if(b.motivo==='ingreso' && b.cantidad<0) return error(res,400,'El ingreso debe ser positivo.');
    const diferencia=await movimiento({...b,valor:b.cantidad});
    res.json({ok:true,diferencia});
  }));

  router.post('/conteo',safe(async (req,res)=>{
    const b=req.body||{};
    if(!validarComun(b,res)) return;
    if(!Number.isSafeInteger(b.contado) || b.contado<0 || b.contado>1000000) return error(res,400,'Conteo inválido.');
    const diferencia=await movimiento({...b,motivo:'conteo',valor:b.contado});
    res.json({ok:true,diferencia});
  }));

  router.post('/importar',safe(async (req,res)=>{
    const b=req.body||{};
    if(b.deposito_id!=='argentina') return error(res,400,'Simplifica solo puede conciliar Argentina.');
    if(!esTexto(b.archivo,200)||!esTexto(b.creado_por,100)) return error(res,400,'Faltan archivo u operador.');
    if(!Array.isArray(b.filas)||!b.filas.length||b.filas.length>500) return error(res,400,'CSV inválido.');
    const vistos=new Set();
    for(const f of b.filas) {
      if(!esTexto(f?.sku,100)||!Number.isSafeInteger(f.disponible)||f.disponible<0||f.disponible>1000000) return error(res,400,'SKU o cantidad inválida.');
      const sku=f.sku.trim().toUpperCase();
      if(vistos.has(sku)) return error(res,400,'SKU duplicado en el CSV: '+sku);
      vistos.add(sku);
    }
    const items=await revisar('items',supabase.from('inventario_items')
      .select('id,sku_simplifica').eq('activo',true).not('sku_simplifica','is',null));
    const skuMap=new Map(items.map(it=>[it.sku_simplifica.toUpperCase(),it]));
    const aplicados=[],sin_match=[],fallidos=[];
    for(const f of b.filas) {
      const it=skuMap.get(f.sku.trim().toUpperCase());
      if(!it) {sin_match.push(f.sku);continue;}
      try {
        const diferencia=await movimiento({
          item_id:it.id,deposito_id:'argentina',motivo:'sync_simplifica',valor:f.disponible,
          nota:'Export Simplifica '+b.archivo,creado_por:b.creado_por
        });
        aplicados.push({sku:f.sku,diferencia});
      } catch(e) {fallidos.push({sku:f.sku,error:'No se pudo conciliar este SKU.'});}
    }
    if(fallidos.length) return res.status(207).json({ok:false,aplicados,sin_match,fallidos,
      error:'Importación parcial: algunas filas fallaron. Podés repetir el archivo; el conteo es idempotente.'});
    res.json({ok:true,aplicados,sin_match});
  }));

  return router;
}
module.exports={crearInventarioRoutes};
