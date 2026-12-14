'use strict';
// Validador de histórico gratuito, sin efectos. No confiar en el km del cliente.
const {ISLANDIA}=require('./rutasLibres');
const {calcularProgresoChallenge,instanteUTC}=require('./progresoDesafio');
const {calcularResidualesHealth}=require('./progresoHealth');
const {filtrarResidualesAutorizados}=require('./consentimientoHealth');
const {evaluarElegibilidadDia}=require('./progresoHealthSombra');
const {metrosDeKm,conciliarEtapas,TOTAL}=require('./islandiaMedallas');
function obtenerHistoricoGratis({participacion:p,actividades=[],userId,corteMs,health=null}){
 if(!Number.isFinite(corteMs)||!userId)throw Error('Corte o usuario inválido');
 if(!p)return {movimientos:[],requiereRevision:false};
 if(p.user_id!==userId||p.route_id!==ISLANDIA.id||instanteUTC(p.accepted_at)===null)throw Error('Participación inválida');
 const validas=actividades.filter(a=>a.user_id===userId&&a.excluida===false&&a.id&&Number.isFinite(Number(a.distance_km))&&Number(a.distance_km)>0&&instanteUTC(a.recorded_at)!==null&&instanteUTC(a.recorded_at)<corteMs);
 const ids=new Set();for(const a of validas){if(ids.has(a.id))throw Error('Actividad repetida');ids.add(a.id);}
 const uc={id:p.id,user_id:userId,challenge_id:ISLANDIA.id,status:'active',started_at:p.accepted_at,pausado:p.paused_at!=null,pausado_at:p.paused_at,periodos_pausados:p.pause_periods||[],km_base:0,km_completed:0,version:'estandar'};
 const calculo=calcularProgresoChallenge({uc,challenge:{id:ISLANDIA.id,title:ISLANDIA.titulo,total_distance_km:1400},actividades:validas,incluirDetalle:true});
 const porId=new Map(validas.map(a=>[a.id,a]));
 const movimiento=(id,fecha,km)=>({id,fecha,metros:metrosDeKm(km),libre:true,etapasElegibles:[]});
 const movimientos=calculo.detalle_actividades.filter(a=>a.motivo==='cuenta').map(a=>movimiento('actividad:'+a.id,a.recorded_at_utc,Number(porId.get(a.id).distance_km)));
 if(health){
   const residuales=filtrarResidualesAutorizados({userId,tipo:'libre',participacionId:p.id,ventanas:health.ventanas||[],residuales:calcularResidualesHealth({dailyMovement:(health.dias||[]).filter(d=>d.user_id===userId),actividades:actividades.filter(a=>a.user_id===userId&&instanteUTC(a.recorded_at)!==null&&instanteUTC(a.recorded_at)<corteMs),ahoraMs:corteMs})});
   for(const r of residuales){
     // Solo Health estable para no congelar en una medalla un día provisional.
     if(r.hipotesis_cierre?.se_cerraria!==true||!evaluarElegibilidadDia(uc,r).elegible||Date.parse(r.ventana_utc.fin)>=corteMs)continue;
     const km=Number(r.residual.total_crudo_km);
     if(km>0)movimientos.push(movimiento('health:'+r.fecha+':'+r.ventana_utc.inicio,r.ventana_utc.fin,km));
   }
 }
 const limpios=movimientos.filter(m=>m.metros>0);
 // Un cierre histórico ya congelado por Health es legítimo, pero si no podemos
 // reproducirlo en el ledger no inventamos movimientos: revisión explícita.
 const requiereRevision=!!p.health_completed_at&&Date.parse(p.health_completed_at)<corteMs&&limpios.reduce((s,m)=>s+m.metros,0)<TOTAL;
 return {movimientos:limpios,requiereRevision};
}
function simularCanjeHistorico(args){
 for(const c of args.compras||[])if(c.estado==='paid'&&Date.parse(c.fecha)!==args.corteMs)throw Error('La simulación inicial exige un corte común; para compras posteriores usar el ledger completo');
 const h=obtenerHistoricoGratis(args);
 return {...conciliarEtapas({movimientos:h.movimientos,compras:args.compras||[]}),requiereRevision:h.requiereRevision,publicable:false};
}
module.exports={obtenerHistoricoGratis,simularCanjeHistorico};
