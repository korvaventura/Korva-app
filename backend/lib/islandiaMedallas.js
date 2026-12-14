'use strict';
// Planificador PURO: no consulta ni escribe pagos, inscripciones ni kilómetros.
// Toda entrada debe provenir del servidor: compras confirmadas y movimientos ya validados.
// Metros enteros, un mismo tramo de actividad no puede acreditarse dos veces.
const ETAPAS=Object.freeze({sur:633000,norte:767000});
const TOTAL=ETAPAS.sur+ETAPAS.norte;
const claves=Object.keys(ETAPAS);
const fecha=v=>{const n=Date.parse(v);if(!Number.isFinite(n))throw Error('Fecha inválida');return n;};
const metrosDeKm=km=>{if(typeof km!=='number'||!Number.isFinite(km)||km<0)throw Error('Distancia inválida');return Math.floor(km*1000+1e-8);};
function proyectarGratis(metros){
 if(!Number.isSafeInteger(metros)||metros<0)throw Error('Metros inválidos');
 return {sur:Math.min(metros,ETAPAS.sur),norte:Math.max(0,Math.min(metros-ETAPAS.sur,ETAPAS.norte))};
}
function conciliarEtapas({movimientos=[],compras=[]}={}){
 const saldo={sur:0,norte:0},pendientes={sur:[],norte:[]},orden=[],activadas={},asignaciones=[],vistos=new Map(),eventos=[];
 let libre=0;
 for(const m of movimientos){
   if(!m.id||!Number.isSafeInteger(m.metros)||m.metros<=0||typeof m.libre!=='boolean'||!Array.isArray(m.etapasElegibles)||m.etapasElegibles.some(e=>!claves.includes(e)))throw Error('Movimiento no validado');
   const ms=fecha(m.fecha),firma=JSON.stringify([ms,m.metros,m.libre,[...new Set(m.etapasElegibles)].sort()]);
   if(vistos.has(m.id)){if(vistos.get(m.id)!==firma)throw Error('Movimiento duplicado con datos distintos');continue;}
   vistos.set(m.id,firma);eventos.push({tipo:'mov',ms,m});
 }
 for(const c of compras){
   if(c.estado!=='paid')continue;
   if(!c.ordenId||!claves.includes(c.etapa))throw Error('Compra inválida');
   eventos.push({tipo:'compra',ms:fecha(c.fecha),c});
 }
 eventos.sort((a,b)=>a.ms-b.ms||(a.tipo!==b.tipo?(a.tipo==='compra'?-1:1):a.tipo==='compra'?claves.indexOf(a.c.etapa)-claves.indexOf(b.c.etapa)||String(a.c.ordenId).localeCompare(String(b.c.ordenId)):String(a.m.id).localeCompare(String(b.m.id))));
 function aplicar(etapa,pieza,motivo){
   const n=Math.min(pieza.hasta-pieza.desde,ETAPAS[etapa]-saldo[etapa]);
   if(n<=0)return 0;
   asignaciones.push({etapa,movimientoId:pieza.id,desdeMetro:pieza.desde,hastaMetro:pieza.desde+n,metros:n,motivo});
   saldo[etapa]+=n;return n;
 }
 for(const e of eventos){
   if(e.tipo==='compra'){
     const {etapa,ordenId}=e.c;
     if(activadas[etapa])continue;
     activadas[etapa]={ordenId,fecha:new Date(e.ms).toISOString()};
     orden.push(etapa);
     for(const pieza of pendientes[etapa])aplicar(etapa,pieza,'canje_gratis');
     pendientes[etapa]=[];
     continue;
   }
   const m=e.m;
   let offset=0;
   // Una sola expedición: si ambas están abiertas, termina la primera activada.
   // En la misma compra, Sur precede a Norte. Solo Norte comprado puede empezar de inmediato.
   for(const etapa of orden){
     if(!m.etapasElegibles.includes(etapa)||offset>=m.metros)continue;
     offset+=aplicar(etapa,{id:m.id,desde:offset,hasta:m.metros},'movimiento_pago');
   }
   if(m.libre){
     const inicio=libre;
     const fin=Math.min(TOTAL,libre+m.metros);
     // Solo los metros no gastados en una etapa paga se guardan para un futuro canje.
     for(const etapa of claves){
       const a=etapa==='sur'?0:ETAPAS.sur,b=etapa==='sur'?ETAPAS.sur:TOTAL;
       const desde=Math.max(offset,a-inicio,0),hasta=Math.min(m.metros,b-inicio,fin-inicio);
       if(hasta>desde&&!activadas[etapa])pendientes[etapa].push({id:m.id,desde,hasta});
     }
     libre=fin;
   }
 }
 return {version:'islandia-etapas-v1',libreMetros:libre,etapas:Object.fromEntries(claves.map(etapa=>[etapa,{objetivoMetros:ETAPAS[etapa],acreditadosMetros:saldo[etapa],disponiblesParaCanjeMetros:Math.min(ETAPAS[etapa]-saldo[etapa],pendientes[etapa].reduce((s,p)=>s+p.hasta-p.desde,0)),comprada:!!activadas[etapa],completada:!!activadas[etapa]&&saldo[etapa]===ETAPAS[etapa]}])),asignaciones};
}
module.exports={ETAPAS,TOTAL,metrosDeKm,proyectarGratis,conciliarEtapas};
