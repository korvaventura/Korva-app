'use strict';
/**
 * Genera un paquete de desafío desde un único manifiesto JSON.
 * No realiza requests, no escribe Supabase, no toca la app.
 * Artefactos: historia.js, supabase-borrador.json, preview.json, pendientes.json.
 * Por seguridad se niega a declarar publicable una ruta sin datos verificados.
 */
const fs=require('node:fs');
const path=require('node:path');

const esNumero=n=>typeof n==='number'&&Number.isFinite(n);
const slugValido=s=>typeof s==='string'&&/^[a-z][a-z0-9_]{2,60}$/.test(s);
const limpiar=(x)=>JSON.parse(JSON.stringify(x));
function preparar(manifest){
 const m=limpiar(manifest);
 const errores=[],pendientes=[],avisos=[];
 if(m.schemaVersion!==1) errores.push('schemaVersion debe ser 1');
 if(!slugValido(m.clave)) errores.push('clave inválida (snake_case, sin guiones)');
 if(!m.nombre || typeof m.nombre!=='string') errores.push('nombre requerido');
 if(!m.pais || typeof m.pais!=='string') errores.push('país requerido');
 if(!['borrador','validado'].includes(m.estado)) errores.push('estado debe ser borrador o validado');
 if(m.challengeId!=null && !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(m.challengeId)) errores.push('challengeId inválido');
 if(!esNumero(m.distanciaKm)||m.distanciaKm<=0) pendientes.push('Definir distancia virtual definitiva (>0 km)');
 if(m.distanciaProvisional===true) pendientes.push('Aprobar distancia comercial definitiva');
 if(m.narrativaPorRevisar===true) pendientes.push('Revisar textos heredados antes de publicación');
 if(!Array.isArray(m.checkpoints)||m.checkpoints.length<2) errores.push('Mínimo 2 checkpoints');
 if(!Array.isArray(m.capitulos)||!m.capitulos.length) pendientes.push('Definir capítulos y km de cierre');
 const ids=new Set();
 let kmAnterior=-Infinity;
 for(const [i,cp] of (m.checkpoints||[]).entries()){
   if(!cp || !slugValido(cp.id)) {errores.push('Checkpoint '+i+' necesita id snake_case');continue}
   if(ids.has(cp.id)) errores.push('ID repetido '+cp.id);
   ids.add(cp.id);
   if(!cp.nombre || !cp.desc || !cp.pista) pendientes.push('Completar narrativa: '+cp.id);
   if(!Array.isArray(cp.fuentes)||!cp.fuentes.some(u=>/^https:\/\//.test(u))) pendientes.push('Fuente verificable: '+cp.id);
   if(!esNumero(cp.lat)||Math.abs(cp.lat)>90||!esNumero(cp.lon)||Math.abs(cp.lon)>180) pendientes.push('Coordenadas WGS84 validadas: '+cp.id);
   if(!esNumero(cp.kmFisico)) pendientes.push('Asignar km virtual: '+cp.id);
   else if(cp.kmFisico<=kmAnterior) errores.push('Km no creciente: '+cp.id);
   if(esNumero(cp.kmFisico)) kmAnterior=cp.kmFisico;
 }
 if(esNumero(m.distanciaKm)&&m.checkpoints?.length){
   if(m.checkpoints[0].kmFisico!==0) pendientes.push('Primer hito debe comenzar en km 0');
   if(m.checkpoints.at(-1).kmFisico!==m.distanciaKm) pendientes.push('Último hito debe terminar en distancia total');
 }
 if(!m.recorrido?.fuenteGpxGeojson || m.recorrido?.verificado!==true)
    pendientes.push('Aportar recorrido geográfico real trazado/verificado en GPX o GeoJSON');
 if(!m.mapa3d?.escenaVerificada) pendientes.push('Generar y validar escena/relieve 3D');
 if(!m.mapa3d?.recursosHorneados) pendientes.push('Generar y comprobar recursos horneados 3D');
 if(!m.comercial?.medalCode) pendientes.push('Código real de medalla');
 if(!m.comercial?.productoShopifyId) pendientes.push('Vincular producto Shopify');
 if(!m.comercial?.inventarioVerificado) pendientes.push('Verificar stock y asignación de inventario');
 if(!m.challengeId) pendientes.push('Asignar UUID real del desafío antes de publicar');
 if(m.estado==='validado'&&pendientes.length) errores.push('Estado validado prohibido con pendientes');
 return {manifest:m,errores,pendientes,avisos,publicable:errores.length===0&&pendientes.length===0};
}
function compilar(manifest){
 const analisis=preparar(manifest),m=analisis.manifest;
 if(analisis.errores.length) throw new Error('Manifiesto inválido: '+analisis.errores.join('; '));
 const historia={distanciaKm:m.distanciaKm||null,capitulos:m.capitulos||[],checkpoints:m.checkpoints,estadoMapa:m.mapa3d?.escenaVerificada?'escena_3d':'pendiente'};
 const ficha={id:m.challengeId||null,title:m.nombre,description:m.descripcion||null,
   total_distance_km:m.distanciaKm||null,sport_type:'multi',is_active:false,
   medal_code:m.comercial?.medalCode||null,link_shopify:m.comercial?.urlShopify||null,
   checkpoints:m.checkpoints,route_geojson:null,
   /* La ruta no se inventa ni se deduce de una lista de hitos. */
 };
 const preview={clave:m.clave,nombre:m.nombre,pais:m.pais,distanciaKm:m.distanciaKm||null,
   estado:m.estado,checkpoints:m.checkpoints.map(cp=>({id:cp.id,nombre:cp.nombre,
   km:cp.kmFisico??null,lat:cp.lat??null,lon:cp.lon??null})),publicable:analisis.publicable};
 return {analisis,archivos:{
   'historia.js':'// GENERADO: no editar a mano. Fuente: manifest.json\nmodule.exports = '+JSON.stringify(historia,null,2)+';\n',
   'supabase-borrador.json':JSON.stringify(ficha,null,2)+'\n',
   'preview.json':JSON.stringify(preview,null,2)+'\n',
   'pendientes.json':JSON.stringify({publicable:analisis.publicable,
      pendientes:analisis.pendientes,avisos:analisis.avisos},null,2)+'\n',
 }};
}
function generarArchivo(input,out){
 const origen=path.resolve(input),destino=path.resolve(out),m=JSON.parse(fs.readFileSync(origen,'utf8'));
 const result=compilar(m);
 fs.mkdirSync(destino,{recursive:true});
 for(const [nombre,contenido] of Object.entries(result.archivos)){
  fs.writeFileSync(path.join(destino,nombre),contenido);
 }
 return result;
}
if(require.main===module){
 const args=process.argv.slice(2),input=args[0],out=args[1];
 if(!input||!out) {console.error('Uso: node tools/desafios/generar.js manifest.json carpeta-salida');process.exit(2)}
 try {
   const result=generarArchivo(input,out);
   console.log(JSON.stringify({nombre:result.analisis.manifest.nombre,
     publicable:result.analisis.publicable,
     pendientes:result.analisis.pendientes,archivos:Object.keys(result.archivos)},null,2));
 } catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={preparar,compilar,generarArchivo};
