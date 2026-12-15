// Visor AISLADO del prototipo de El Chaltén: utiliza exactamente el mismo
// construirMundo/horneado de la app. No se registra ningún desafío ni se
// altera la app móvil. Los hitos representan el itinerario auditado.
import * as THREE from 'three';
import {
  construirMundo, crearLuces, configurarCamara, actualizarAtmosfera,
  geometriaTramo, materialesRuta, posicionEnKm
} from '../../../../mobile/components/mapa3d/construirMundo';

const { vistaDolomitas } = require('../../../../mobile/services/mapa3d/vistaDolomitasCore');
const escena = vistaDolomitas(require('./previewData/escena3d.js'));
const horneado = require('./previewData/horneado3d.js');
const destino = document.querySelector('#visor');
const info = document.querySelector('#info');
const progreso = document.querySelector('#progreso');
const avance = document.querySelector('#avance');
const foco = document.querySelector('#foco');
const buttons = document.querySelector('#hitos');
const error = document.querySelector('#error');
const kmMax = escena.distanciaKm;

const renderer = new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=escena.exposicion ?? 1.15;
renderer.setClearColor(0x0b1c2d,1);
destino.appendChild(renderer.domElement);
const scene=new THREE.Scene();
const mundo=construirMundo(escena,horneado);
scene.add(mundo.cielo,mundo.grupo);
crearLuces(escena).forEach(light=>scene.add(light));
// La ventana DEM es finita. Una niebla leve del mismo tono que el horizonte
// tapa su borde lejano; nunca extiende ni falsifica el terreno geográfico.
scene.fog=mundo.niebla;
const camera=new THREE.PerspectiveCamera(escena.camara.fov,1,0.05,200);
// El target general debe mirar al terreno REAL: un objetivo y=.1 quedaba
// enterrado entre cumbres de más de 2.000 m y ocultaba todo el diorama.
// Composición más cenital para el banco: no cambia el estilo de la app.


const centroM=mundo.datos.campo.muestrear(0,0);
const objetivoGeneral=escena.atmosfera.aurora?[...escena.camara.objetivo]:[0,mundo.conv.y(centroM)+.15,0];
escena.elevacionRutaUnidades=.11; // Resalte exclusivo del banco, no de la app.

const rutaGrupo=new THREE.Group();
scene.add(rutaGrupo);
let kmActual=0;
let seleccionado=null;
let control={zoom:escena.camara.zoomGeneral ?? 1,azimut:0,elevacion:0,objetivo:[...objetivoGeneral]};
const fijar=(geometry,material)=>{
  if(!geometry)return;
  // Superponer la línea solo en la PREVISUALIZACIÓN para detectar saltos
  // y que el terreno tosco no oculte el recorrido durante revisión.
  if(escena.atmosfera.aurora || escena.atmosfera.sinNiebla) material.transparent=true;
  material.depthTest=false;
  material.depthWrite=false;
  const mesh=new THREE.Mesh(geometry,material);
  mesh.renderOrder=20;
  rutaGrupo.add(mesh);
};
const pines=[];
const puntos=horneado.ruta;
const hitos=require('./previewData/manifest.json').checkpoints;
for(const h of hitos){
  const pos=posicionEnKm(mundo.datos,mundo.conv,h.km,12);
  const marker=new THREE.Mesh(
    new THREE.SphereGeometry(.085,12,8),
    new THREE.MeshBasicMaterial({color:'#ff812e',toneMapped:false})
  );
  marker.position.copy(pos);
  scene.add(marker);pines.push(marker);
  const button=document.createElement('button');
  button.textContent=h.nombre;
  button.type='button';
  button.addEventListener('click',()=>{seleccionado=h;kmActual=h.km;foco.value='hito';actualizar();});
  buttons.appendChild(button);
}
function actualizarRuta(){
  while(rutaGrupo.children.length){
    const obj=rutaGrupo.children[0];
    rutaGrupo.remove(obj);obj.geometry?.dispose();obj.material?.dispose();
  }
  fijar(geometriaTramo(mundo.datos,mundo.conv,0,kmMax,.018),materialesRuta.pendiente());
  fijar(geometriaTramo(mundo.datos,mundo.conv,0,kmActual,.044),materialesRuta.hecho('#ff6826'));
}
function encuadrar(){
  if(foco.value==='hito'){
    const p=posicionEnKm(mundo.datos,mundo.conv,kmActual,0);
    control.objetivo=p.toArray();
    control.zoom=.65;
  }else{
    control.objetivo=[...objetivoGeneral];
    control.zoom=escena.camara.zoomGeneral ?? 1;
  }
}
function pintar(){
  const rect=destino.getBoundingClientRect();
  const w=Math.max(280,Math.floor(rect.width)),h=Math.max(300,Math.floor(rect.height));
  renderer.setSize(w,h,false);
  configurarCamara(camera,escena,w/h,control,mundo);
  actualizarAtmosfera(mundo,escena,camera);
  // El motor sirve para mundo abierto; este DEM solo cubre una zona acotada.
  // Controlamos la niebla desde el banco (sin alterar el motor ni la app).
  // Con el contexto geográfico ampliado, respetar el cálculo de profundidad
  // del motor: no imponer distancias fijas que destapan el límite de la malla.
  renderer.render(scene,camera);
}
function actualizar(){
  progreso.value=String(kmActual);
  avance.textContent=kmActual.toFixed(1)+' / '+kmMax+' km virtuales';
  info.textContent=escena.id.startsWith('maestro_')?'Trazado auditado · '+kmMax+' km virtuales · DEM Mapzen / Tilezen':escena.id==='brujula'?'Mundo ficticio original de Korva · 51 km virtuales':(escena.id==='finlandia'?'GPX Bikeland: trazado auditado':escena.id==='noruega'?'GPX Statens vegvesen: trazado auditado':'OSM: trazado auditado')+' · '+kmMax+' km virtuales de prueba · Terreno Mapzen';
  encuadrar();actualizarRuta();pintar();
  window.KORVA_PREVIEW_METRICAS={
    listo:true,km:kmActual,kmMax,
    triangulos:renderer.info.render.triangles,
    llamadas:renderer.info.render.calls,
    verticesRuta:puntos.length,
    totalHitos:hitos.length,
    modoCamara:foco.value,
    niebla:{near:mundo.niebla.near,far:mundo.niebla.far},
    publicado:false,
  };
}
progreso.min='0';progreso.max=String(kmMax);progreso.step='any';
progreso.addEventListener('input',()=>{
  kmActual=Number(progreso.value);
  seleccionado=null;actualizar();
});
foco.addEventListener('change',actualizar);
document.querySelector('#reset').addEventListener('click',()=>{
  kmActual=0;seleccionado=null;foco.value='general';control.azimut=0;control.elevacion=0;
  actualizar();
});
let down=null;
renderer.domElement.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
renderer.domElement.addEventListener('pointermove',e=>{
  if(!down||!(e.buttons&1))return;
  control.azimut+=(e.clientX-down[0])*.008;
  control.elevacion=THREE.MathUtils.clamp(control.elevacion+(e.clientY-down[1])*.005,-.6,.65);
  down=[e.clientX,e.clientY];pintar();
});
for(const evt of ['pointerup','pointerleave','pointercancel'])renderer.domElement.addEventListener(evt,()=>{down=null});
renderer.domElement.addEventListener('wheel',e=>{e.preventDefault();control.zoom=THREE.MathUtils.clamp(control.zoom+Math.sign(e.deltaY)*.08,escena.camara.zoomMin??.55,escena.camara.zoomMax??1.6);pintar();},{passive:false});
window.addEventListener('resize',pintar);
try{
  actualizar();
  if(escena.atmosfera.aurora || escena.atmosfera.sinNiebla){
    if(escena.id==='dolomitas')window.KORVA_PRUEBA_ORBITA=(angulo)=>{control.objetivo=[...objetivoGeneral];control.zoom=1.12;control.azimut=angulo;control.elevacion=-.45;pintar();};
    window.KORVA_PRUEBA_LIMITES=()=>{
      const fuera={zoom:12,azimut:10,elevacion:0,objetivo:[1000,0,-1000]};
      const cam=new THREE.PerspectiveCamera();
      configurarCamara(cam,escena,.65,fuera,mundo);
      const min=Math.min(Math.hypot(fuera.objetivo[0]-escena.camara.objetivo[0],fuera.objetivo[2]-escena.camara.objetivo[2]),...mundo.datos.ruta.map(p=>Math.hypot(fuera.objetivo[0]-mundo.conv.x(p.x),fuera.objetivo[2]-mundo.conv.z(p.z))));
      let margen=null;
      if(escena.id==='dolomitas'){
        margen=Infinity;
        const ray=new THREE.Raycaster(), plano=new THREE.Plane(new THREE.Vector3(0,1,0),0);
        const {minX,maxX,minZ,maxZ}=mundo.limites;
        const pts=[escena.camara.objetivo,...[0,escena.distanciaKm/2,escena.distanciaKm].map(k=>posicionEnKm(mundo.datos,mundo.conv,k,0).toArray())];
        for(const objetivo of pts)for(let i=0;i<8;i++){
          const c={zoom:1.12,azimut:i*Math.PI/4,elevacion:-1,objetivo:[...objetivo]};
          configurarCamara(cam,escena,.65,c,mundo);
          for(const x of [-1,1])for(const y of [-1,1]){
            ray.setFromCamera({x,y},cam);
            const pt=ray.ray.intersectPlane(plano,new THREE.Vector3());
            if(!pt){margen=-1000;continue;}
            margen=Math.min(margen,pt.x-minX,maxX-pt.x,pt.z-minZ,maxZ-pt.z);
          }
        }
      }
      return {zoom:fuera.zoom,distanciaAlCorredor:min,nieblaNear:mundo.niebla.near,giro:fuera.azimut,margen};
    };
  }
  document.body.dataset.ready='true';
}catch(err){
  error.textContent=err.stack||String(err);error.hidden=false;
  document.body.dataset.ready='error';
  throw err;
}
