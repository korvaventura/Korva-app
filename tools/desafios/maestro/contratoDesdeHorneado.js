'use strict';
const fs=require('node:fs'),path=require('node:path');
const {generarContratoIntegracion}=require('./contratoIntegracion');
const [manifestPath,datosPath,out]=process.argv.slice(2);
if(!manifestPath||!datosPath||!out)throw Error('Uso: node contratoDesdeHorneado.js manifest.validado.json pruebaMaestroDatos.js salida.json');
const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
const d=require(path.resolve(datosPath));
const contrato=generarContratoIntegracion(manifest,{escena:d.escena,horneado:d.horneado});
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,JSON.stringify(contrato,null,2)+'\n');
console.log(JSON.stringify({clave:contrato.clave,km:contrato.distanciaVirtualKm,
 hitos:contrato.numeroHitos,mundi:contrato.integracion.mapaMundi,publicado:contrato.prohibiciones.publicado}));
