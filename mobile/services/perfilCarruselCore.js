'use strict';
// Proyección pura del carrusel del Perfil: no limita la cantidad de inscripciones
// y no altera estados, kilómetros ni datos de backend.
const {organizarRetos}=require('./coleccionKorvaCore');
function carruselPerfil(inscripciones=[]){
 const {enCurso,pausados}=organizarRetos(inscripciones);
 return [...enCurso,...pausados];
}
module.exports={carruselPerfil};
