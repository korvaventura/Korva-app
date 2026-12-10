'use strict';
// Etapa 1: audita los dos desafíos de referencia y emite JSON legible por IA/CI.
// Solo lectura: no escribe a Supabase, Shopify, Railway ni a la app.
const path=require('node:path');
const fs=require('node:fs');
const { validarDesafio }=require('./validar');
const mobile=path.resolve(__dirname,'../../mobile');
const load=(relative)=>require(path.join(mobile,relative));
const definiciones=[
 {clave:'camino_santiago',historia:'services/desafios/caminoSantiago',
  mapa:'services/desafios/caminoSantiagoMapa',
  escena:'services/mapa3d/escenas/caminoSantiago',
  trazado:'services/mapa3d/escenas/caminoSantiago.trazado'},
 {clave:'via_appia',historia:'services/desafios/viaAppia',
  mapa:'services/desafios/viaAppiaMapa',
  escena:'services/mapa3d/escenas/viaAppia',
  trazado:'services/mapa3d/escenas/viaAppia.recorrido'},
];
function auditar(){
 const registro=fs.readFileSync(path.join(mobile,'services/mapa3d/escenas/index.js'),'utf8');
 const configs=fs.readFileSync(path.join(mobile,'screens/MapaRecorrido.js'),'utf8');
 const hornear=fs.readFileSync(path.join(mobile,'scripts/hornearMapa3D.js'),'utf8');
 const results=definiciones.map(d=>{
   const result=validarDesafio({clave:d.clave,historia:load(d.historia),mapa:load(d.mapa),
     escena:load(d.escena),trazado:load(d.trazado)});
   const files={historia:d.historia,mapa:d.mapa,escena:d.escena,trazado:d.trazado};
   if (!registro.includes(d.clave+':')) result.errores.push('no registrado en escenas/index.js');
   if (!configs.includes('CONFIGS.'+d.clave)) result.errores.push('no registrado en MapaRecorrido.js');
   const nombreEscena=d.escena.split('/').at(-1);
   if (!hornear.includes("'"+nombreEscena+"'")) result.errores.push('no habilitado en hornearMapa3D.js');
   result.valido=result.errores.length===0;
   return {...result,archivos:files};
 });
 return {sistema:'korva-desafios',version:1,solo_lectura:true,
  generado_en:new Date().toISOString(),total:results.length,
  validos:results.filter(x=>x.valido).length,desafios:results};
}
if(require.main===module){
 const resultado=auditar();
 if(process.argv.includes('--json')) console.log(JSON.stringify(resultado,null,2));
 else {
   for(const d of resultado.desafios){
     console.log((d.valido?'OK':'ERROR')+' '+d.clave+' | '+d.kilometros+' km | '+d.checkpoints+
       ' checkpoints | '+d.vertices+' vértices');
     for(const e of d.errores) console.error('  ERROR: '+e);
     for(const w of d.avisos) console.warn('  AVISO: '+w);
   }
   console.log('Aprobados: '+resultado.validos+'/'+resultado.total);
 }
 if(resultado.validos!==resultado.total) process.exitCode=1;
}
module.exports={auditar};
