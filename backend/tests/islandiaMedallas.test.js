'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {conciliarEtapas,proyectarGratis}=require('../lib/islandiaMedallas');
const {simularCanjeHistorico}=require('../lib/islandiaCanjeValidacion');
const {ISLANDIA}=require('../lib/rutasLibres');
const f=d=>new Date(Date.UTC(2026,9,d,12)).toISOString();
const compra=(etapa,d,estado='paid',ordenId='orden')=>({etapa,fecha:f(d),estado,ordenId});
const mov=(id,km,d,libre=true,etapasElegibles=['sur','norte'])=>({id,metros:km*1000,fecha:f(d),libre,etapasElegibles});
const result=(r)=>[r.etapas.sur.acreditadosMetros/1000,r.etapas.norte.acreditadosMetros/1000];
const sinDuplicar=r=>{for(const a of r.asignaciones)for(const b of r.asignaciones)if(a!==b&&a.movimientoId===b.movimientoId)assert(a.hastaMetro<=b.desdeMetro||b.hastaMetro<=a.desdeMetro);};
test('850 km: Sur finalizada, Norte 217; sin doble crédito ni adelantar compra pendiente',()=>{
 const m=[mov('a',850,1)],c=[compra('sur',2),compra('norte',2),compra('norte',2),compra('sur',3)];
 const r=conciliarEtapas({movimientos:m,compras:c});assert.deepEqual(result(r),[633,217]);assert.equal(r.etapas.sur.completada,true);sinDuplicar(r);
 const p=conciliarEtapas({movimientos:m,compras:[compra('sur',2,'pending')]});assert.deepEqual(result(p),[0,0]);assert.equal(p.etapas.sur.disponiblesParaCanjeMetros,633000);
});
test('ambas compradas: un movimiento cruza la frontera una sola vez',()=>{
 const r=conciliarEtapas({movimientos:[mov('a',600,1),mov('b',70,3)],compras:[compra('norte',2),compra('sur',2)]});
 assert.deepEqual(result(r),[633,37]);sinDuplicar(r);
});
test('Norte sola empieza directo; los kilómetros usados no se regalan otra vez al comprar Sur',()=>{
 const r=conciliarEtapas({movimientos:[mov('a',300,1),mov('b',100,3),mov('c',100,5)],compras:[compra('norte',2),compra('sur',4)]});
 assert.deepEqual(result(r),[300,200]);sinDuplicar(r);assert.equal(r.libreMetros,500000);
});
test('compra posterior reclama solo histórico libre no consumido y no supera 1400',()=>{
 const r=conciliarEtapas({movimientos:[mov('a',500,1),mov('b',950,3)],compras:[compra('sur',2),compra('norte',4)]});
 assert.deepEqual(result(r),[633,767]);sinDuplicar(r);assert.equal(r.libreMetros,1400000);
 assert.deepEqual(proyectarGratis(1400001),{sur:633000,norte:767000});
});
test('un duplicado exacto no cuenta otra vez; uno conflictivo exige revisión',()=>{
 const a=mov('a',100,1);
 assert.deepEqual(result(conciliarEtapas({movimientos:[a,a],compras:[compra('sur',2)]})),[100,0]);
 assert.throws(()=>conciliarEtapas({movimientos:[a,mov('a',101,1)]}),/duplicado/);
});
test('validador servidor: excluidas, ajenas, previas, en pausa y futuras no se acreditan',()=>{
 const p={id:'p',user_id:'u',route_id:ISLANDIA.id,accepted_at:f(2),paused_at:null,pause_periods:[{desde:f(4),hasta:f(5)}]};
 const a=(id,km,d,extra={})=>({id,user_id:'u',distance_km:km,recorded_at:f(d),excluida:false,...extra});
 const actividades=[a('previa',50,1),a('valida',600,3),a('pausa',100,4),a('valida2',250,6),a('excluida',90,6,{excluida:true}),a('otro',90,6,{user_id:'otro'}),a('corte',90,7),a('futura',90,8)];
 const args={participacion:p,userId:'u',actividades,corteMs:Date.parse(f(7)),compras:[compra('sur',7),compra('norte',7)]};
 const r=simularCanjeHistorico(args);assert.deepEqual(result(r),[633,217]);assert.equal(r.publicable,false);
 assert.equal(simularCanjeHistorico({...args,participacion:{...p,health_completed_at:f(6)}}).requiereRevision,true);
 assert.throws(()=>simularCanjeHistorico({...args,userId:'otra'}),/Participación inválida/);
});
