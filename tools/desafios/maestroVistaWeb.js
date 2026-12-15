'use strict';
const fs=require('node:fs'),path=require('node:path');
const [origen,destino,html]=process.argv.slice(2);
const datos=require(path.resolve(origen,'pruebaMaestroDatos.js'));
const esc=datos.escena,cp=datos.checkpoints;
const escHtml=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const titulo=escHtml(esc.presentacion.titulo),credito=escHtml(datos.credito);
const texto=fs.readFileSync(html,'utf8').replace(/<title>.*?<\/title>/,'<title>Korva · '+titulo+'</title>').replace(/<h1>.*?<\/h1>/,'<h1>'+titulo+'</h1>').replace(/<p class="sub">.*?<\/p>/,'<p class="sub">Piloto DEV con motor compartido · '+credito+'</p>').replace('0 / 122 km virtuales','0 / '+esc.distanciaKm+' km virtuales').replace('max="122"','max="'+esc.distanciaKm+'"').replace(/<footer>.*?<\/footer>/,'<footer>'+cp.length+' checkpoints · '+esc.distanciaKm+' km virtuales · no publicado.</footer>');
fs.mkdirSync(destino,{recursive:true});fs.writeFileSync(path.join(destino,'index.html'),texto);
