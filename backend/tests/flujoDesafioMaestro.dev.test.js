'use strict';
// Contrato E2E sin red: usa el motor de kilometraje real, la decisión y el Journey
// de la app; simula solamente el repositorio de Supabase con CAS atómico.
const test=require('node:test');
const assert=require('node:assert/strict');
const {recalcularProgresoUsuario,MODOS}=require('../lib/progresoServicio');
const {estadoJourney}=require('../../mobile/services/mapa3d/journeyCore');
const {organizarRetos,medalleroDesdeRetos}=require('../../mobile/services/coleccionKorvaCore');
const CHALLENGES=[
 {id:'fuji',title:'Monte Fuji',total_distance_km:68,modalidades:[{tipo:'run',distancia_km:68}]},
 {id:'santiago',title:'Camino de Santiago',total_distance_km:775,modalidades:[{tipo:'run',distancia_km:775}]},
 {id:'pendiente',title:'Santorini',total_distance_km:11,modalidades:[{tipo:'run',distancia_km:11}]},
];
const checkpoints=[
 {id:'inicio',kmFisico:0},{id:'hito_1',kmFisico:15},
 {id:'hito_2',kmFisico:34},{id:'meta',kmFisico:68},
];
const insc=(id,challenge_id,status)=>({
 id,user_id:'u1',challenge_id,status,started_at:'2026-12-01T00:00:00Z',
 km_completed:0,km_base:0,periodos_pausados:[],pausado:false,pausado_at:null,modalidad:'run'
});
const act=(id,km,fecha='2026-12-03T12:00:00Z')=>({id,user_id:'u1',distance_km:km,recorded_at:fecha,excluida:false});
function simularBase(){
 const db={
  users:[{id:'u1'}],
  userChallenges:[insc('uc-fuji','fuji','pending'),insc('uc-santiago','santiago','active'),insc('uc-pendiente','pendiente','pending')],
  actividades:[],eventos:[],writes:[],
 };
 const repo={
  async leerEstadoUsuario(userId){
   return {
    userChallenges:db.userChallenges.filter(x=>x.user_id===userId).map(x=>({...x,periodos_pausados:[...x.periodos_pausados]})),
    challenges:new Map(CHALLENGES.map(x=>[x.id,x])),
    actividades:db.actividades.filter(x=>x.user_id===userId).map(x=>({...x})),
   };
  },
  async actualizarKmCAS({id,kmLeido,kmNuevo}){
   const uc=db.userChallenges.find(x=>x.id===id);
   if(!uc||uc.status!=='active'||uc.km_completed!==kmLeido)return false;
   uc.km_completed=kmNuevo;db.writes.push('km:'+id);return true;
  },
  async completarCAS({id,kmLeido,kmNuevo,completedAtIso}){
   const uc=db.userChallenges.find(x=>x.id===id);
   if(!uc||uc.status!=='active'||uc.km_completed!==kmLeido)return {gano:false};
   uc.status='completed';uc.km_completed=kmNuevo;uc.completed_at=completedAtIso;
   const tipo='completado';let ev=db.eventos.find(x=>x.user_challenge_id===id&&x.tipo===tipo);
   const nuevo=!ev;
   if(!ev){ev={id:'ev'+(db.eventos.length+1),user_challenge_id:id,tipo};db.eventos.push(ev);}
   db.writes.push('complete:'+id);
   return {gano:true,eventoId:ev.id,eventoNuevo:nuevo};
  },
  async registrarEvento({userChallengeId,tipo}){
   const existe=db.eventos.find(x=>x.user_challenge_id===userChallengeId&&x.tipo===tipo);
   if(existe)return {creado:false,id:existe.id};
   const ev={id:'ev'+(db.eventos.length+1),tipo,user_challenge_id:userChallengeId};
   db.eventos.push(ev);
   return {creado:true,id:ev.id};
  },
 };
 const recalcular=(modo=MODOS.ESCRIBIR)=>recalcularProgresoUsuario({
  repo,userId:'u1',motivo:'e2e_flujos_dev',modo,ahoraMs:Date.parse('2026-12-16T12:00:00Z')
 });
 const filas=()=>db.userChallenges.map(x=>{
  const ch=CHALLENGES.find(c=>c.id===x.challenge_id);
  return {...x,challenge:ch.title,porcentaje:Math.min(100,100*x.km_completed/ch.total_distance_km)};
 });
 return {db,recalcular,filas};
}
test('flujo completo: pending no registra; pago simulado activa; actividad actualiza dos activos; hito; CAS completa; medallero',async()=>{
 const {db,recalcular,filas}=simularBase();
 // Sin pago, Fuji y Santorini nunca se activan aunque existan actividades.
 db.actividades.push(act('a1',20));
 const simul=await recalcular(MODOS.SIMULAR);
 assert.equal(simul.escrituras,0);
 assert.equal(db.writes.length,0);
 assert.deepEqual(db.userChallenges.map(x=>x.km_completed),[0,0,0]);
 await recalcular();
 assert.deepEqual(db.userChallenges.map(x=>x.km_completed),[0,20,0]);
 assert.deepEqual(organizarRetos(filas()).pendientes.map(x=>x.challenge_id),['fuji','pendiente']);
 assert.equal(medalleroDesdeRetos(filas()).length,0);
 // Evento de pago autenticado real no se emula ni se toca Shopify; esta
 // transición representa el resultado de un pedido confirmado en entorno aislado.
 const fuji=db.userChallenges[0];
 fuji.status='active';fuji.started_at='2026-12-04T00:00:00Z';
 db.actividades.push(act('a2',30,'2026-12-05T12:00:00Z'));
 await recalcular();
 assert.equal(fuji.km_completed,30,'Fuji no hereda salida anterior al alta');
 assert.equal(db.userChallenges[1].km_completed,50,'la misma actividad suma a otros retos activos');
 const journey=estadoJourney({checkpoints,kmProgreso:fuji.km_completed,distanciaKm:68});
 assert.equal(journey.checkpoints.find(x=>x.id==='hito_1').estadoJourney,'conquistado');
 assert.equal(journey.checkpoints.find(x=>x.id==='hito_2').estadoJourney,'proximo');
 // Inscripción pending Santorini jamás se activa por sumar km.
 assert.equal(db.userChallenges[2].km_completed,0);
 db.actividades.push(act('a3',40,'2026-12-06T12:00:00Z'));
 const fin=await recalcular();
 assert.deepEqual(fin.completados,['uc-fuji']);
 assert.equal(fuji.status,'completed');
 assert.equal(db.eventos.filter(x=>x.user_challenge_id==='uc-fuji'&&x.tipo==='completado').length,1);
 const final=estadoJourney({checkpoints,kmProgreso:fuji.km_completed,distanciaKm:68,completado:true});
 assert.equal(final.checkpoints.find(x=>x.id==='meta').estadoJourney,'conquistado');
 assert.deepEqual(medalleroDesdeRetos(filas()).map(x=>x.nombre),['Monte Fuji']);
 assert.equal(organizarRetos(filas()).pendientes.length,1);
 const writes=db.writes.length;const again=await recalcular();
 assert.equal(again.completados.length,0,'el terminal no completa por segunda vez');
 assert.equal(db.writes.length,writes,'no hay escrituras duplicadas');
 assert.equal(db.eventos.filter(x=>x.tipo==='completado').length,1);
});
test('medallero no otorga conquista por 100% visual, tracking ni inscripción pendiente',()=>{
 const base=[
 {id:'p',status:'pending',porcentaje:100,envio_estado:'shipped'},
 {id:'a',status:'active',porcentaje:100,envio_estado:'shipped'},
 {id:'c',status:'completed',porcentaje:50,envio_estado:'pendiente'},
 ];
 assert.deepEqual(medalleroDesdeRetos(base).map(x=>x.key),['c']);
 assert.deepEqual(organizarRetos(base).enCurso.map(x=>x.id),['a']);
});
test('pausas y actividad excluida no otorgan hitos o medallas',async()=>{
 const {db,recalcular,filas}=simularBase();
 const s=db.userChallenges[1];s.pausado=true;s.pausado_at='2026-12-07T00:00:00Z';
 db.actividades.push(act('antes',8,'2026-12-05T00:00:00Z'));
 db.actividades.push(act('pausa',800,'2026-12-08T00:00:00Z'));
 db.actividades.push({...act('excluida',900,'2026-12-05T00:00:00Z'),excluida:true});
 await recalcular();
 assert.equal(s.km_completed,8);
 assert.equal(medalleroDesdeRetos(filas()).length,0);
 assert.equal(db.eventos.filter(x=>x.tipo==='completado').length,0);
});
