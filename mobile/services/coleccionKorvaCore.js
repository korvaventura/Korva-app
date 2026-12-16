'use strict';
// Proyección pura para interfaz: no escribe ningún progreso, no convierte compra en conquista.
const TERMINALES=new Set(['completed','shipped','cargado']);
const num=v=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
const pct=x=>Math.min(100,Math.max(0,num(x)));
const fecha=x=>{const ms=x?new Date(x).getTime():0;return Number.isFinite(ms)?ms:0;};
function organizarRetos(retos=[]){
 const b={enCurso:[],pausados:[],pendientes:[],completados:[]};
 for(const r of Array.isArray(retos)?retos:[]){
  if(!r||typeof r!=='object')continue;
  const porcent=pct(r.porcentaje),estado=String(r.status||'').toLowerCase();
  const pending=r.pending===true||estado==='pending';
  if(pending){b.pendientes.push(r);continue;}
  // 100 % visual no confirma la transición atómica del backend.
  const completed=TERMINALES.has(estado);
  if(completed){b.completados.push(r);continue;}
  if(r.pausado){b.pausados.push(r);continue;}
  b.enCurso.push(r);
 }
 b.enCurso.sort((a,b)=>pct(b.porcentaje)-pct(a.porcentaje));
 b.completados.sort((a,b)=>fecha(b.completed_at)-fecha(a.completed_at));
 const hero=b.enCurso[0]||null;
 return {...b,hero,total:Object.values(b).reduce((acc,items)=>acc+(Array.isArray(items)?items.length:0),0)};
}
function medalleroDesdeRetos(retos=[]){
 const {completados}=organizarRetos(retos);
 return completados.map((r,index)=>({
  key:String(r.id||r.user_challenge_id||r.challenge_id||index),
  nombre:String(r.challenge||r.challenge_title||r.challenges?.title||r.title||'Desafío conquistado'),
  fecha:r.completed_at||null,
  bib:r.numero_bib??null,
  certificado:r.certificado_serial??null,
  imagen:r.medal_image_url||r.challenges?.medal_image_url||null,
  // El envío de la medalla física nunca altera la conquista deportiva.
  estadoFisico:r.envio_estado||'sin_informacion'
 }));
}
module.exports={organizarRetos,medalleroDesdeRetos};
