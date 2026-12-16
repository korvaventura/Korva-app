import { crearAmbienteBrujula } from './ambienteBrujula';
import { crearLaponia } from './ambienteLaponia';
import { crearLofoten } from './ambienteLofoten';
import { crearCapadocia } from './ambienteCapadocia';
import { crearSantorini } from './ambienteSantorini';
import { colorearMedellin, crearMedellin } from './ambienteMedellin';
import { crearObjetosCamino } from './objetosCamino';
import { crearObjetosAppia } from './objetosAppia';
// Motor de mundo 3D de Korva Journey (genérico: no conoce ninguna escena).
//
// Concepto: no es un diorama ni una isla. Es una ventana sobre un territorio
// continuo que se extiende cientos de km más allá del encuadre. El terreno lejano
// se funde con el horizonte por perspectiva aérea (niebla del color del cielo) y
// la niebla siempre termina antes que la malla: el borde nunca es visible.
//
// La geometría se arma desde datos puros (terrenoCore / horneadoCore); React
// Three Fiber solo la monta, y el banco de pruebas web usa exactamente lo mismo.

import * as THREE from 'three';
import { construirModeloMeshy } from './modeloMeshy';
import { crearAmbienteIslandia } from './ambienteIslandia';
import { crearRutaVisualModelo } from '../../services/mapa3d/modeloMeshyCore';
import { construirDatosDiorama, puntoEnKm, indiceCercano } from '../../services/mapa3d/terrenoCore';
import { deserializarDiorama } from '../../services/mapa3d/horneadoCore';

const cacheDatos = new Map();

// Con `horneado` (producción) solo decodifica; sin él genera en vivo (banco de pruebas).
export function datosDeEscena(escena, horneado) {
  if (!cacheDatos.has(escena.id)) {
    cacheDatos.set(escena.id, horneado ? deserializarDiorama(escena, horneado) : construirDatosDiorama(escena));
  }
  return cacheDatos.get(escena.id);
}

// km/m -> unidades de escena
export function crearConversor(escena) {
  const u = 1 / escena.kmPorUnidad;
  const v = (escena.exageracion / 1000) * u;
  return {
    elevacionRutaUnidades: escena.elevacionRutaUnidades,
    pos: (x, h, z) => new THREE.Vector3(x * u, h * v, z * u),
    x: (x) => x * u,
    z: (z) => z * u,
    y: (h) => h * v,
    aKm: (unidades) => unidades / u,
  };
}

// sRGB 8 bits -> lineal, por tabla (evita miles de objetos Color en Hermes).
const LUT_LINEAL = (() => {
  const t = new Float32Array(256);
  const c = new THREE.Color();
  for (let i = 0; i < 256; i += 1) {
    c.setRGB(i / 255, 0, 0, THREE.SRGBColorSpace);
    t[i] = c.r;
  }
  return t;
})();

// Máscara local del puerto: idéntica para el recorte de tierra y su agua.
function mascaraPuerto(datos, escena) {
  return mascaraPoligono(datos, escena.arquitectura?.puerto?.contorno);
}
function mascaraCiudad(datos, escena) {
  const muros = escena.arquitectura?.murallas;
  return mascaraPoligono(datos, muros?.flatMap(m => m.eje.map(([lat, lon]) => [lat, lon])));
}
function mascaraPoligono(datos, contorno) {
  const puntos = contorno?.map(([lat, lon]) => datos.campo.geo.proy.aKm(lat, lon));
  if (!puntos) return () => false;
  return (x, z) => {
    let dentro = false;
    for (let i = 0, j = puntos.length - 1; i < puntos.length; j = i++) {
      const a = puntos[i]; const b = puntos[j];
      if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) dentro = !dentro;
    }
    return dentro;
  };
}

// ── Terreno: una sola malla continua sobre la grilla graduada ──────────────
function geometriaTerreno(datos, conv, escena) {
  const { campo, colores } = datos;
  const { nx, nz, xs, zs, alturas } = campo;
  const suelo = escena.arquitectura?.suelo;
  const puerto = mascaraPuerto(datos, escena);
  const ciudad = mascaraCiudad(datos, escena);
  const a = suelo ? campo.geo.proy.aKm(suelo.latMin, suelo.lonMin) : null;
  const b = suelo ? campo.geo.proy.aKm(suelo.latMax, suelo.lonMax) : null;
  const tramos = (escena.arquitectura?.murallas || []).flatMap(m => m.eje.slice(1).map((p,i) => [campo.geo.proy.aKm(...m.eje[i]),campo.geo.proy.aKm(...p)]));
  const cercaMuralla = (x,z) => tramos.some(([a,b]) => {
    const dx=b.x-a.x,dz=b.z-a.z;const t=THREE.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz || 1),0,1);
    return Math.hypot(x-a.x-dx*t,z-a.z-dz*t)<0.026;
  });
  const fuertes = (escena.arquitectura?.torres || []).filter((t) => t.id === 'fuerte_lovrijenac').map((t) => campo.geo.proy.aKm(t.eje[0][0], t.eje[0][1]));
  const pos = new Float32Array(nx * nz * 3);
  const col = new Float32Array(nx * nz * 3);
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i;
      pos[k * 3] = conv.x(xs[i]);
      let h = alturas[k];
      if (suelo && xs[i] >= a.x && xs[i] <= b.x && zs[j] >= b.z && zs[j] <= a.z) h = Math.min(h, suelo.alturaM);
      // El fuerte se monta sobre su roca, no sobre una torre de terreno.
      for (const t of fuertes) {
        if (Math.hypot(xs[i] - t.x, zs[j] - t.z) < 0.03) h = Math.min(h, 37);
      }
      if (cercaMuralla(xs[i],zs[j]) && h > 16) h = 16;
      if (ciudad(xs[i], zs[j])) h = Math.max(2, Math.min(h, suelo?.alturaM ?? h));
      else if (puerto(xs[i], zs[j])) h = -5;
      pos[k * 3 + 1] = conv.y(h);
      pos[k * 3 + 2] = conv.z(zs[j]);
    }
  }
  for (let k = 0; k < nx * nz * 3; k += 1) col[k] = LUT_LINEAL[Math.round(colores[k] * 255)];
  if (escena.id === 'medellin') colorearMedellin(datos,col);
  // Suavizar sólo el color, conservando todas las alturas del MDT.
  // Mezcla leve: conserva el mosaico agrícola y el relieve cromático.
  // Opcional por escena (`suavizadoColor`, p. ej. 0.12 en Camino y Appia).
  if (escena.suavizadoColor) {
    const peso = escena.suavizadoColor;
    const original = col.slice();
    for (let j = 0; j < nz; j += 1) for (let i = 0; i < nx; i += 1) {
      const k = (j * nx + i) * 3;
      const suma = [0, 0, 0]; let n = 0;
      for (let dj = -1; dj <= 1; dj += 1) for (let di = -1; di <= 1; di += 1) {
        const x = i + di, z = j + dj;
        if (x < 0 || x >= nx || z < 0 || z >= nz) continue;
        const q = (z * nx + x) * 3;
        for (let c = 0; c < 3; c += 1) suma[c] += original[q + c];
        n += 1;
      }
      for (let c = 0; c < 3; c += 1) col[k + c] = (1 - peso) * original[k + c] + peso * suma[c] / n;
    }
  }
  const piedraInterior = new THREE.Color('#A49E8C');
  for (let j = 0; j < nz; j += 1) for (let i = 0; i < nx; i += 1) {
    const k = j * nx + i;
    if (ciudad(xs[i], zs[j]) || cercaMuralla(xs[i],zs[j])) {
      col[k*3] = piedraInterior.r; col[k*3+1] = piedraInterior.g; col[k*3+2] = piedraInterior.b;
    }
  }

  const Indices = nx * nz > 65535 ? Uint32Array : Uint16Array;
  const idx = new Indices((nx - 1) * (nz - 1) * 6);
  let p = 0;
  for (let j = 0; j < nz - 1; j += 1) {
    for (let i = 0; i < nx - 1; i += 1) {
      const a = j * nx + i;
      const b = a + 1;
      const c = a + nx;
      const d = c + 1;
      // Diagonal (i+1,j)-(i,j+1): idéntica a muestrearBilineal.
      idx[p++] = a; idx[p++] = c; idx[p++] = b;
      idx[p++] = b; idx[p++] = c; idx[p++] = d;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// ── Agua: superficies por cuerpo, solo sobre las celdas que son agua ───────
// La línea de costa la dibuja la intersección (depth test) entre el plano de
// agua y el terreno que sube: orillas suaves sin polígonos de contorno.
function crearAguas(datos, conv, escena) {
  const grupo = new THREE.Group();
  const { nx, nz, xs, zs, agua, alturas } = datos.campo;
  const estilo = escena.agua || {};
  const puerto = mascaraPuerto(datos, escena);
  const ciudad = mascaraCiudad(datos, escena);
  // Niveles declarados por la escena y, al final, los que sólo vienen en el
  // horneado (agua de un relieve real, p. ej. un embalse del IGN). En los
  // mapas que ya existían ambos conjuntos coinciden: nada cambia.
  const declarados = [...(escena.aguas || []).map((a) => a.nivelM), ...(escena.mar ? [escena.mar.nivelM] : [])];
  const horneados = new Set();
  for (let k = 0; k < agua.length; k += 1) if (agua[k] > -Infinity) horneados.add(agua[k]);
  const niveles = [...new Set([...declarados, ...[...horneados].sort((a, b) => a - b)])];
  // Color por profundidad (opcional): laguna turquesa -> azul profundo.
  const porProfundidad = !!(estilo.somero && estilo.profundo);
  const somero = porProfundidad ? new THREE.Color(estilo.somero) : null;
  const medio = porProfundidad ? new THREE.Color(estilo.medio || estilo.somero) : null;
  const profundo = porProfundidad ? new THREE.Color(estilo.profundo) : null;
  const escalaM = estilo.profundidadColorM ?? 40;
  const espuma = estilo.espuma ? new THREE.Color(estilo.espuma) : null;
  const c = new THREE.Color();

  niveles.forEach((nivel) => {
    if (estilo.oceanoContinuo && nivel === 0) {
      // El océano no termina con la grilla: el terreno emerge de este plano.
      // Evita rectángulos de agua y elimina miles de triángulos submarinos.
      const materialMar = escena.id==='noruega' && escena.atmosfera.aurora ? new THREE.ShaderMaterial({
        uniforms:{ cerca:{value:new THREE.Color('#164968')}, horizonte:{value:new THREE.Color('#102940')} },
        vertexShader:`varying vec3 vWorld; void main(){vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec3 vWorld; uniform vec3 cerca,horizonte; void main(){float d=length(vWorld-cameraPosition);gl_FragColor=vec4(mix(cerca,horizonte,smoothstep(17.,85.,d)),1.);\n#include <colorspace_fragment>\n}`,
        depthWrite:true,toneMapped:false,
      }) : new THREE.MeshStandardMaterial({
        color: estilo.color || '#2B6079', roughness: Math.max(.38, estilo.rugosidad ?? .32),
        metalness: 0, transparent: escena.id !== 'noruega', opacity: estilo.opacidad ?? .88, depthWrite: escena.id === 'noruega',
      });
      const mar = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), materialMar);
      mar.rotation.x = -Math.PI / 2;
      mar.position.y = conv.y(nivel + (estilo.elevacionM ?? 1.5));
      mar.renderOrder = escena.id === 'noruega' ? -1 : 2;
      grupo.add(mar);
      return;
    }
    // Indexada: comparte vértices de grilla (un mar puede cubrir casi todo el mundo).
    const pos = [];
    const col = [];
    const indices = [];
    const mapa = new Int32Array(nx * nz).fill(-1);
    const pertenece = (k) => !ciudad(xs[k % nx], zs[Math.floor(k / nx)]) && ((agua[k] > -Infinity && Math.abs(agua[k] - nivel) < 0.01) || (nivel === 0 && puerto(xs[k % nx], zs[Math.floor(k / nx)])));
    const vert = (i, j) => {
      const k = j * nx + i;
      if (mapa[k] >= 0) return mapa[k];
      mapa[k] = pos.length / 3;
      pos.push(conv.x(xs[i]), conv.y(nivel + (estilo.elevacionM ?? 1.5)), conv.z(zs[j]));
      if (porProfundidad) {
        const prof = puerto(xs[i], zs[j]) ? 5 : nivel - alturas[k];
        const t = Math.min(1, Math.max(0, prof / escalaM));
        if (t < 0.35) c.copy(somero).lerp(medio, t / 0.35);
        else c.copy(medio).lerp(profundo, (t - 0.35) / 0.65);
        // Rompiente: espuma sobre crestas casi a flor de agua (arrecifes, bajíos).
        if (espuma && prof > 0 && prof < (estilo.espumaHastaM ?? 1.2)) c.lerp(espuma, 0.55 * (1 - prof / (estilo.espumaHastaM ?? 1.2)));
        col.push(c.r, c.g, c.b);
      }
      return mapa[k];
    };
    for (let j = 0; j < nz - 1; j += 1) {
      for (let i = 0; i < nx - 1; i += 1) {
        const a = j * nx + i;
        if (!(pertenece(a) || pertenece(a + 1) || pertenece(a + nx) || pertenece(a + nx + 1))) continue;
        const va = vert(i, j); const vb = vert(i + 1, j); const vc = vert(i, j + 1); const vd = vert(i + 1, j + 1);
        indices.push(va, vc, vb, vb, vc, vd);
      }
    }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (porProfundidad) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(indices, 1) : new THREE.Uint16BufferAttribute(indices, 1));
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({
      color: porProfundidad ? '#FFFFFF' : (estilo.color || '#2B6079'),
      vertexColors: porProfundidad,
      roughness: Math.max(0.38, estilo.rugosidad ?? 0.32),
      metalness: 0,
      transparent: true,
      opacity: estilo.opacidad ?? 0.88,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 2;
    grupo.add(mesh);
  });
  return grupo;
}

// ── Cielo: cúpula que acompaña a la cámara ──────────────────────────────────
// Su horizonte tiene exactamente el color de la niebla: terreno lejano y cielo
// se funden en una sola línea de horizonte atmosférica.
// Esfera procedimental de noche polar: cintas con pliegues, halo y cortina vertical.
// Sin texturas externas ni animación continua: compatible con el render bajo demanda.
function crearCieloBoreal(escena) {
  const atm=escena.atmosfera;
  const g=new THREE.SphereGeometry(90,48,24);
  const m=new THREE.ShaderMaterial({
    uniforms:{horizonte:{value:new THREE.Color('#102940')},medio:{value:new THREE.Color('#102a46')},cenit:{value:new THREE.Color(atm.cenit)},fase:{value:escena.id==='noruega'?1.2:0.0}},
    vertexShader:`varying vec3 vDir;
      void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`varying vec3 vDir;
      uniform vec3 horizonte,medio,cenit;
      uniform float fase;
      float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
      vec3 curtain(float az,float y,float off,vec3 green,vec3 violet){
        float b=.006+off+.018*sin(az*3.0+fase)+.009*sin(az*8.0+fase)+.005*sin(az*17.0);
        float h=y-b;
        float fade=smoothstep(-.012,.006,h)*(1.0-smoothstep(.060,.15,h));
        float folds=.50+.50*sin(az*41.0+6.0*sin(az*11.0)+fase);
        float light=(.38+.62*folds)*(.7+.3*sin(az*5.0+fase));
        float beam=exp(-abs(h-.012)*20.0);
        vec3 c=mix(green,violet,smoothstep(.045,.16,h));
        return c*fade*(.27+.75*beam)*light;
      }
      void main(){
        vec3 dir=normalize(vDir); float y=dir.y,az=atan(dir.z,dir.x);
        vec3 col=mix(horizonte,medio,smoothstep(-.14,.10,y));
        col=mix(col,cenit,smoothstep(.0,.65,-y)*.45);
        col=mix(col,cenit,smoothstep(.14,.65,y));
        if(y>0.0){
          vec3 green=vec3(.025,.82,.36); vec3 blue=vec3(.10,.35,.84); vec3 magenta=vec3(.32,.045,.60);
          col+=curtain(az,y,0.0,green,blue)*.94;
          col+=curtain(az+1.3,y,.032,vec3(.025,.62,.49),magenta)*.60;
          vec2 grid=vec2((az+3.14159)*180.0,y*460.0);
          float star=step(.994,hash(floor(grid)))*(1.0-smoothstep(.05,.33,length(fract(grid)-.5)));
          col+=vec3(.45,.57,.78)*star*smoothstep(.05,.18,y);
        }
        gl_FragColor=vec4(col,1.0);
        #include <colorspace_fragment>
      }`,
    side:THREE.BackSide,depthWrite:false,depthTest:false,toneMapped:false,
  });
  const mesh=new THREE.Mesh(g,m);mesh.renderOrder=-10;mesh.frustumCulled=false;return mesh;
}

function crearCielo(escena) {
  if (escena.atmosfera.aurora) return crearCieloBoreal(escena);
  const atm = escena.atmosfera;
  const R = escena.id === 'islandia' || escena.id === 'san_andres' ? 150 : 90;
  const g = new THREE.SphereGeometry(R, 48, 24);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const horizonte = new THREE.Color(atm.horizonte);
  const medio = new THREE.Color(atm.medio);
  const cenit = new THREE.Color(atm.cenit);
  const resplandor = new THREE.Color(atm.resplandor);
  const sol = new THREE.Vector3(...escena.luz.solDir).setY(0).normalize();
  const dir = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 1) {
    const y = p.getY(i) / R;
    let c;
    if (y <= 0) c = horizonte.clone();
    else if (y < 0.18) c = horizonte.clone().lerp(medio, y / 0.18);
    else c = medio.clone().lerp(cenit, Math.min(1, (y - 0.18) / 0.55));
    dir.set(p.getX(i), 0, p.getZ(i)).normalize();
    const haciaSol = Math.max(0, dir.dot(sol));
    const banda = Math.max(0, 1 - Math.abs(y - 0.03) / 0.16);
    if (!atm.fusionBordeKm || y > 0) c.lerp(resplandor, Math.pow(haciaSol, 2.5) * banda * 0.6);
    if(['noruega','finlandia'].includes(escena.id) && y>0){const az=Math.atan2(p.getZ(i),p.getX(i));const banda=.24+.065*Math.sin(az*3)+.035*Math.sin(az*7);const luz=Math.exp(-Math.pow((y-banda)/.055,2))*.8; c.lerp(new THREE.Color('#48d6ad'),luz);}
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: !atm.fusionBordeKm });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

// Arquitectura opcional: un único mesh de fachadas y cubiertas con color por
// vértice. Los edificios usan el terreno horneado y no agregan cientos de draws.
function crearArquitectura(datos, conv, escena) {
  const config = escena.arquitectura;
  if (!config) return null;
  const posiciones = []; const colores = [];
  const pared = new THREE.Color(config.colorPared); const tejado = new THREE.Color(config.colorTejado);
  const proy = datos.campo.geo.proy;
  const incluir = (geo, color, x, y, z, alturaSombra = 0) => {
    const plano = geo.index ? geo.toNonIndexed() : geo;
    const a = plano.attributes.position;
    for (let i = 0; i < a.count; i += 1) {
      posiciones.push(a.getX(i) + x, a.getY(i) + y, a.getZ(i) + z);
      const sombra = alturaSombra ? 0.76 + 0.24 * THREE.MathUtils.clamp((a.getY(i) + alturaSombra / 2) / alturaSombra, 0, 1) : 1;
      colores.push(color.r * sombra, color.g * sombra, color.b * sombra);
    }
    if (plano !== geo) plano.dispose();
    geo.dispose();
  };
  // Superficies urbanas pegadas al relieve, con subdivisiones cortas para no
  // atravesar la ladera. Se combinan con los edificios en el mismo draw.
  const superficie = (puntos, color, elevarM = 0.45) => {
    const v = [];
    for (const [x, z] of puntos) v.push(conv.x(x), conv.y(datos.campo.muestrear(x, z) + elevarM), conv.z(z));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    // Los puntos tienen orden horario visto desde arriba.
    incluir(g, color, 0, 0, 0);
  };
  const asfalto = new THREE.Color('#777D78');
  for (const calle of config.calles || []) {
    const eje = calle.eje.map(([lat, lon]) => proy.aKm(lat, lon));
    for (let j = 1; j < eje.length; j += 1) {
      const a = eje[j - 1]; const b = eje[j];
      const dx = b.x - a.x; const dz = b.z - a.z; const largo = Math.hypot(dx, dz);
      if (!largo) continue;
      const ox = -dz / largo * calle.anchoM / 2000; const oz = dx / largo * calle.anchoM / 2000;
      const n = Math.max(1, Math.ceil(largo / 0.003));
      for (let k = 0; k < n; k += 1) {
        const p = { x: a.x + dx * k / n, z: a.z + dz * k / n };
        const q = { x: a.x + dx * (k + 1) / n, z: a.z + dz * (k + 1) / n };
        if (datos.campo.muestrear(p.x, p.z) < 2 || datos.campo.muestrear(q.x, q.z) < 2) continue;
        superficie([[p.x + ox, p.z + oz], [q.x + ox, q.z + oz], [q.x - ox, q.z - oz], [p.x + ox, p.z + oz], [q.x - ox, q.z - oz], [p.x - ox, p.z - oz]], asfalto);
      }
    }
  }
  for (const t of config.arboles || []) {
    const p = proy.aKm(t.lat, t.lon); const h = datos.campo.muestrear(p.x, p.z);
    if (h < 2 || h > 330) continue;
    incluir(new THREE.CylinderGeometry(conv.x(0.0004), conv.x(0.0006), conv.y(t.alturaM * 0.55), 5), new THREE.Color('#665D45'), conv.x(p.x), conv.y(h + t.alturaM * 0.275), conv.z(p.z));
    const copa = new THREE.SphereGeometry(conv.x(0.003), 7, 5);
    copa.scale(1, 1.3, 1);
    incluir(copa, new THREE.Color('#385C43'), conv.x(p.x), conv.y(h + t.alturaM * 0.65), conv.z(p.z));
  }
  const puerto = mascaraPuerto(datos, escena);
  const ciudad = mascaraCiudad(datos, escena);
  const bordesCiudad = (config.murallas || []).flatMap(m => m.eje.slice(1).map((p,i)=>[proy.aKm(...m.eje[i]),proy.aKm(...p)]));
  const despejado = (x,z,radio) => !bordesCiudad.some(([a,b])=> {
    const dx=b.x-a.x,dz=b.z-a.z;const t=THREE.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz || 1),0,1);
    return Math.hypot(x-a.x-dx*t,z-a.z-dz*t)<radio;
  }) && !(config.torres || []).some(t=>{const p=proy.aKm(...t.eje[0]);return Math.hypot(x-p.x,z-p.z)<t.eje[0][2]+radio;});
  for (const e of config.edificios) {
    const { x, z } = proy.aKm(e.lat, e.lon);
    const h = datos.campo.muestrear(x, z);
    // Las murallas y fortalezas conservan su silueta, sin casas encima.
    if (puerto(x, z)) continue;
    // El horneado incluye la altura de murallas y del relieve original.
    // En el casco usamos su suelo visual, no ese umbral de 34 m que borraba
    // manzanas completas al norte. Contorno y separación evitan invadir muros.
    if (e.exterior) { if (!(h >= 2 && h < 330)) continue; }
    else if (!e.monumento && (!ciudad(x,z) || !despejado(x,z,Math.max(e.anchoM,e.largoM)/2000+0.005))) continue;
    else if (e.monumento && h < 2) continue;
    const w = conv.x(e.anchoM / 1000); const d = conv.z(e.largoM / 1000);
    const alto = conv.y(e.alturaM); const base = conv.y(e.exterior ? h : e.monumento ? (config.suelo?.alturaM ?? h) : Math.max(2, Math.min(h, config.suelo?.alturaM ?? h)));
    const px = conv.x(x); const pz = conv.z(z);
    if (e.exterior) {
      // Zócalo hasta la cota más baja de las esquinas: evita casas suspendidas.
      const ang = e.orientacion || 0;
      let minimo = h;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const dx = sx * e.anchoM / 2000; const dz = sz * e.largoM / 2000;
        minimo = Math.min(minimo, datos.campo.muestrear(x + dx * Math.cos(ang) + dz * Math.sin(ang), z - dx * Math.sin(ang) + dz * Math.cos(ang)));
      }
      const cimentacion = conv.y(Math.max(0.5, h - minimo));
      const zocalo = new THREE.BoxGeometry(w, cimentacion, d);
      zocalo.rotateY(ang);
      incluir(zocalo, pared.clone().multiplyScalar(0.82), px, base - cimentacion / 2, pz);
    }
    if (e.parcela) {
      // Patio mineral, extendido hasta la calle, en lugar de pasto bajo cada casa.
      const ancho = e.anchoM / 2000 + 0.002; const fondo = e.largoM / 2000 + 0.003;
      const paso = 0.006;
      for (let u = -ancho; u < ancho; u += paso) for (let v = -fondo; v < fondo; v += paso) {
        const r = Math.min(u + paso, ancho); const t = Math.min(v + paso, fondo);
        superficie([[x + u, z + v], [x + u, z + t], [x + r, z + t], [x + u, z + v], [x + r, z + t], [x + r, z + v]], new THREE.Color('#A9A492'), 0.25);
      }
    }
    const fachada = new THREE.BoxGeometry(w, alto, d);
    fachada.rotateY(e.orientacion || 0);
    incluir(fachada, pared.clone().multiplyScalar(0.90 + (e.tono ?? 2) * 0.035), px, base + alto / 2, pz, alto);
    // Huecos de fachada: quads combinados en el mismo mesh, sin texturas
    // ni nuevos materiales/draw calls. La orientación sigue al edificio.
    const ventana = new THREE.Color('#52605B'); const puerta = new THREE.Color('#655044');
    const angulo = e.orientacion || 0;
    const abrirHueco = (ancho, altura, ox, oy, oz, atras, color) => {
      const geo = new THREE.PlaneGeometry(ancho, altura);
      if (atras) geo.rotateY(Math.PI);
      geo.translate(ox, oy, oz);
      geo.rotateY(angulo);
      incluir(geo, color, px, base, pz);
    };
    if (!e.lejano) for (const lado of [-1, 1]) {
      for (const nivel of [0.38, 0.72]) {
        for (const columna of [-0.25, 0.25]) abrirHueco(w * 0.12, alto * 0.15, w * columna, alto * nivel, lado * (d / 2 + 0.0008), lado < 0, ventana);
      }
    }
    abrirHueco(w * 0.14, alto * 0.26, 0, alto * 0.13, d / 2 + 0.0008, false, puerta);
    const cubierta = new THREE.BufferGeometry();
    const k = conv.y(e.alturaTejadoM ?? config.alturaTejadoM ?? 3); const v = [
      -w/2,0,-d/2, w/2,0,-d/2, 0,k,-d/2,
      -w/2,0,d/2, 0,k,d/2, w/2,0,d/2,
      -w/2,0,-d/2, 0,k,-d/2, 0,k,d/2, -w/2,0,-d/2, 0,k,d/2, -w/2,0,d/2,
      w/2,0,-d/2, w/2,0,d/2, 0,k,d/2, w/2,0,-d/2, 0,k,d/2, 0,k,-d/2,
    ];
    // Caras exteriores: la cubierta se ve desde arriba sin doble cara.
    for (let i = 0; i < v.length; i += 9) {
      for (let j = 0; j < 3; j += 1) [v[i + 3 + j], v[i + 6 + j]] = [v[i + 6 + j], v[i + 3 + j]];
    }
    cubierta.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    cubierta.rotateY(e.orientacion || 0);
    const colorCubierta = tejado.clone().multiplyScalar(0.86 + (e.tono ?? 2) * 0.07);
    incluir(cubierta, colorCubierta, px, base + alto, pz);
    // Juntas sobre las dos pendientes: detalle real de cubierta, también
    // combinado. Desaparecen naturalmente a distancia sin texturas grandes.
    const juntas = []; const separacion = conv.z(0.0025); const espesor = conv.z(0.00018);
    const encima = conv.y(0.12);
    for (let z = e.lejano ? d : -d / 2 + separacion; z < d / 2; z += separacion) {
      for (const lado of [-1, 1]) {
        const x = lado * w / 2;
        if (lado < 0) juntas.push(x, encima, z, 0, k + encima, z, 0, k + encima, z + espesor, x, encima, z, 0, k + encima, z + espesor, x, encima, z + espesor);
        else juntas.push(0, k + encima, z, x, encima, z, x, encima, z + espesor, 0, k + encima, z, x, encima, z + espesor, 0, k + encima, z + espesor);
      }
    }
    for (let i = 0; i < juntas.length; i += 9) {
      for (let j = 0; j < 3; j += 1) [juntas[i + 3 + j], juntas[i + 6 + j]] = [juntas[i + 6 + j], juntas[i + 3 + j]];
    }
    const lineasTeja = new THREE.BufferGeometry();
    lineasTeja.setAttribute('position', new THREE.Float32BufferAttribute(juntas, 3));
    lineasTeja.rotateY(angulo);
    incluir(lineasTeja, colorCubierta.clone().multiplyScalar(0.72), px, base + alto, pz);
    if (e.chimenea) {
      const chimenea = new THREE.BoxGeometry(conv.x(0.0015), conv.y(2.2), conv.z(0.0015));
      incluir(chimenea, pared, px + w * 0.2, base + alto + k * 0.6 + conv.y(1.1), pz);
    }
    if (e.monumento) {
      // Orden de fachada: zócalo, cornisa y pilastras. Misma orientación
      // que la cubierta y los huecos; todos se combinan en la malla.
      for (const altura of [alto*0.06, alto*0.96]) {
        const cornisa = new THREE.BoxGeometry(w*1.06,conv.y(0.5),d*1.06);
        cornisa.rotateY(angulo);
        incluir(cornisa,pared.clone().multiplyScalar(1.08),px,base+altura,pz);
      }
      for (const lado of [-1,1]) for (const columna of [-0.44,-0.15,0.15,0.44]) {
        const pilastra=new THREE.BoxGeometry(w*0.035,alto*0.88,conv.z(0.0007));
        pilastra.translate(w*columna,alto*0.48,lado*d*0.51);pilastra.rotateY(angulo);
        incluir(pilastra,pared.clone().multiplyScalar(1.05),px,base,pz);
      }
    }
    if (e.tipo === 'arsenal') {
      // Lonja portuaria: arcadas profundas y tejado longitudinal.
      for (const columna of [-0.35,0,0.35]) {
        const radio=w*0.10; const arco=new THREE.Shape();
        arco.moveTo(-radio,0);arco.lineTo(radio,0);arco.lineTo(radio,conv.y(3));
        arco.absarc(0,conv.y(3),radio,0,Math.PI,false);arco.lineTo(-radio,0);
        const hueco=new THREE.ShapeGeometry(arco,12);
        hueco.translate(w*columna,conv.y(0.7),d/2+0.001);hueco.rotateY(angulo);
        incluir(hueco,new THREE.Color('#4D524D'),px,base,pz);
      }
    }
    if (e.tipo === 'cupula') {
      const radio = Math.min(w, d) * 0.32;
      incluir(new THREE.CylinderGeometry(radio, radio, conv.y(4), 12), pared, px, base + alto + conv.y(2), pz);
      const cupula = new THREE.SphereGeometry(radio, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      incluir(cupula, new THREE.Color('#87998A'), px, base + alto + conv.y(4), pz);
      // Costillas de la cúpula y linterna superior.
      for(let j=0;j<8;j++) {
        const puntos=[];
        for(let i=0;i<=8;i++) {const t=i*Math.PI/16;const a=j*Math.PI/4;puntos.push(new THREE.Vector3(Math.cos(a)*radio*Math.cos(t),radio*Math.sin(t),Math.sin(a)*radio*Math.cos(t)))}
        incluir(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(puntos),8,conv.x(0.00022),4,false),pared,px,base+alto+conv.y(4),pz);
      }
      incluir(new THREE.CylinderGeometry(radio*0.13,radio*0.13,conv.y(2.5),12),pared,px,base+alto+conv.y(4)+radio+conv.y(1.25),pz);
      incluir(new THREE.SphereGeometry(radio*0.17,12,6,0,Math.PI*2,0,Math.PI/2),new THREE.Color('#647F75'),px,base+alto+conv.y(6.5)+radio,pz);
    }
    if (e.tipo === 'campanario') {
      const reloj = new THREE.CircleGeometry(w * 0.27, 12);
      reloj.translate(0, alto * 0.79, d / 2 + 0.001);
      incluir(reloj, new THREE.Color('#EDE2C5'), px, base, pz);
      const aguja = new THREE.BoxGeometry(w * 0.04, alto * 0.09, conv.z(0.0002));
      incluir(aguja, puerta, px, base + alto * 0.81, pz + d / 2 + 0.0012);
    }
  }
  const piedra = new THREE.Color(config.colorMuralla || config.colorPared);
  const baseM = config.suelo?.alturaM ?? 0;
  for (const muro of config.murallas || []) {
    const puntos = muro.eje.map(([lat, lon]) => proy.aKm(lat, lon));
    for (let i = 1; i < puntos.length; i += 1) {
      const a = puntos[i - 1]; const b = puntos[i];
      const dx = conv.x(b.x - a.x); const dz = conv.z(b.z - a.z);
      const largo = Math.hypot(dx, dz); const alto = conv.y(muro.alturaM - baseM);
      const angulo = -Math.atan2(dz, dx);
      const px = conv.x((a.x + b.x) / 2); const pz = conv.z((a.z + b.z) / 2);
      const pared = new THREE.BoxGeometry(largo, alto, conv.x(0.008));
      pared.rotateY(angulo);
      incluir(pared, piedra, px, conv.y(baseM) + alto / 2, pz);
      // Juntas de hiladas visibles al acercarse, en ambas caras del muro.
      const junta = piedra.clone().multiplyScalar(0.85);
      for (const lado of [-1,1]) for(let nivel=4;nivel<muro.alturaM-baseM;nivel+=4) {
        const hilada=new THREE.PlaneGeometry(largo,conv.y(0.10));
        if(lado<0) hilada.rotateY(Math.PI);
        hilada.translate(0,conv.y(baseM+nivel),lado*conv.x(0.0041));hilada.rotateY(angulo);
        incluir(hilada,junta,px,0,pz);
      }
      // Almenas a lo largo del paseo de ronda, sin objetos/draws adicionales.
      const n = Math.max(1, Math.floor(largo / conv.x(0.012)));
      for (let j = 0; j <= n; j += 1) {
        const t = j / n;
        const almena = new THREE.BoxGeometry(conv.x(0.004), conv.y(2.5), conv.x(0.009));
        almena.rotateY(angulo);
        incluir(almena, piedra, conv.x(a.x) + dx * t, conv.y(muro.alturaM + 1.25), conv.z(a.z) + dz * t);
      }
    }
  }
  for (const torre of config.torres || []) {
    const [lat, lon, radioKm] = torre.eje[0]; const p = proy.aKm(lat, lon);
    const base = torre.id === 'fuerte_lovrijenac' ? 37 : baseM;
    const radio = conv.x(radioKm); const alto = conv.y(torre.alturaM - base);
    const rectangular = ['revelin', 'fuerte_lovrijenac'].includes(torre.id);
    const cuerpo = rectangular ? new THREE.BoxGeometry(radio * 1.9, alto, radio * 1.5) : new THREE.CylinderGeometry(radio, radio * 1.08, alto, 20);
    incluir(cuerpo, piedra, conv.x(p.x), conv.y(base) + alto / 2, conv.z(p.z), alto);
    if (torre.id === 'minceta') {
      incluir(new THREE.CylinderGeometry(radio * 1.15, radio * 1.15, conv.y(4), 20), piedra, conv.x(p.x), conv.y(torre.alturaM - 2), conv.z(p.z));
    }
    for (let j = 0; j < 12; j += 1) {
      const ang = j * Math.PI / 6;
      const almena = new THREE.BoxGeometry(conv.x(0.004), conv.y(3), conv.x(0.005));
      almena.rotateY(-ang);
      incluir(almena, piedra, conv.x(p.x) + (rectangular ? Math.cos(ang) / Math.max(Math.abs(Math.cos(ang)), Math.abs(Math.sin(ang))) * radio * 0.9 : Math.cos(ang) * radio * 0.92), conv.y(torre.alturaM + 1.5), conv.z(p.z) + (rectangular ? Math.sin(ang) / Math.max(Math.abs(Math.cos(ang)), Math.abs(Math.sin(ang))) * radio * 0.7 : Math.sin(ang) * radio * 0.92));
    }
  }
  // Dos brazos de piedra y rompeolas rodean el puerto; queda una boca
  // abierta al Adriático. Las juntas no agregan objetos al árbol de escena.
  for (const borde of config.puerto?.bordes || []) {
    for (let i = 1; i < borde.eje.length; i += 1) {
      const a = proy.aKm(...borde.eje[i - 1]); const b = proy.aKm(...borde.eje[i]);
      const dx = conv.x(b.x-a.x); const dz = conv.z(b.z-a.z); const ang = -Math.atan2(dz,dx);
      const g = new THREE.BoxGeometry(Math.hypot(dx,dz), conv.y(borde.alturaM + 4), conv.x(borde.anchoM/1000));
      g.rotateY(ang);
      incluir(g, piedra, conv.x((a.x+b.x)/2), conv.y((borde.alturaM-4)/2), conv.z((a.z+b.z)/2));
      const corona = new THREE.BoxGeometry(Math.hypot(dx,dz), conv.y(0.45), conv.x((borde.anchoM + 0.6)/1000));
      corona.rotateY(ang);
      incluir(corona, piedra.clone().multiplyScalar(1.06), conv.x((a.x+b.x)/2), conv.y(borde.alturaM+0.22), conv.z((a.z+b.z)/2));
    }
  }
  for (const muelle of config.puerto?.muelles || []) {
    const a = proy.aKm(...muelle.eje[0]); const b = proy.aKm(...muelle.eje[1]);
    const dx = conv.x(b.x - a.x); const dz = conv.z(b.z - a.z);
    const g = new THREE.BoxGeometry(Math.hypot(dx, dz), conv.y(2), conv.x(muelle.anchoM / 1000));
    g.rotateY(-Math.atan2(dz, dx));
    incluir(g, piedra, conv.x((a.x+b.x)/2), conv.y(0.8), conv.z((a.z+b.z)/2));
  }
  // Bolardos del paseo portuario, a escala de los barcos.
  for (const muelle of config.puerto?.muelles || []) {
    const a=proy.aKm(...muelle.eje[0]);const b=proy.aKm(...muelle.eje[1]);
    const n=Math.max(2,Math.floor(Math.hypot(b.x-a.x,b.z-a.z)/0.015));
    for(let i=0;i<=n;i++) {
      const t=i/n;
      incluir(new THREE.CylinderGeometry(conv.x(0.00018),conv.x(0.00023),conv.y(0.65),8),new THREE.Color('#656A67'),conv.x(a.x+(b.x-a.x)*t),conv.y(2.13),conv.z(a.z+(b.z-a.z)*t));
    }
  }
  for (const bote of config.puerto?.botes || []) {
    const p = proy.aKm(bote.lat, bote.lon);
    if (!puerto(p.x, p.z)) continue;
    const w = conv.x(bote.anchoM / 1000); const d = conv.z(bote.largoM / 1000);
    const blanco = new THREE.Color('#F1F0E7'); const azul = new THREE.Color('#31596B');
    const forma = new THREE.Shape();
    forma.moveTo(-w * 0.40, -d * 0.48); forma.lineTo(w * 0.40, -d * 0.48);
    forma.quadraticCurveTo(w * 0.58, d * 0.08, 0, d * 0.52);
    forma.quadraticCurveTo(-w * 0.58, d * 0.08, -w * 0.40, -d * 0.48);
    const casco = new THREE.ExtrudeGeometry(forma, {depth:conv.y(0.8), bevelEnabled:true, bevelSegments:2, steps:1, bevelSize:w*0.07, bevelThickness:conv.y(0.16), curveSegments:8});
    casco.rotateX(Math.PI / 2);
    incluir(casco, blanco, conv.x(p.x), conv.y(0.9), conv.z(p.z));
    incluir(new THREE.BoxGeometry(w*0.62,conv.y(0.65),d*0.36), blanco, conv.x(p.x),conv.y(1.2),conv.z(p.z));
    // Cristales sobre ambos costados de la cabina.
    for (const lado of [-1,1]) incluir(new THREE.BoxGeometry(w*0.025,conv.y(0.25),d*0.27), azul,conv.x(p.x)+lado*w*0.32,conv.y(1.3),conv.z(p.z));
    incluir(new THREE.BoxGeometry(w*0.47,conv.y(0.12),d*0.19), new THREE.Color('#B59164'),conv.x(p.x),conv.y(1.04),conv.z(p.z)-d*0.31);
    if (bote.mastil) {
      incluir(new THREE.CylinderGeometry(conv.x(0.000065),conv.x(0.00009),conv.y(8),8),new THREE.Color('#CFD4D1'),conv.x(p.x),conv.y(4.9),conv.z(p.z)+d*0.08);
      const botavara = new THREE.BoxGeometry(conv.x(0.0001),conv.y(0.1),d*0.42);
      incluir(botavara,blanco,conv.x(p.x),conv.y(2.1),conv.z(p.z)-d*0.10);
      if (bote.vela) {
        // Unos pocos barcos con vela izada; la mayoría queda amarrada.
        const v=[0,conv.y(2),-d*0.32, 0,conv.y(8.5),d*0.08, 0,conv.y(2),d*0.08];
        const vela=new THREE.BufferGeometry();
        vela.setAttribute('position',new THREE.Float32BufferAttribute([...v,...v.slice(6),...v.slice(3,6),...v.slice(0,3)],3));
        incluir(vela,blanco,conv.x(p.x),conv.y(0.9),conv.z(p.z));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(posiciones, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colores, 3));
  g.computeVertexNormals(); g.computeBoundingSphere();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true }));
}

export function construirMundo(escena, horneado) {
  const datos = datosDeEscena(escena, horneado);
  const conv = crearConversor(escena);
  if (escena.modeloMeshy) {
    const modelo = construirModeloMeshy(datos, conv, escena.id);
    if (escena.id === 'islandia') modelo.grupo.add(crearAmbienteIslandia());
    // Route and surface heights are calibrated to the active unified source.
    modelo.datos.ruta = modelo.modeloMeshy.meta.visualSurfaceRoute || crearRutaVisualModelo(modelo.modeloMeshy.meta.visualRoute, modelo.datos.campo.muestrear, conv);
    modelo.datos.visualModeloMeshy = true;
    modelo.datos.largoKm = modelo.datos.ruta.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - modelo.datos.ruta[i].x, p.z - modelo.datos.ruta[i].z), 0);
    return { ...modelo, conv, cielo: crearCielo(escena), niebla: new THREE.Fog(escena.atmosfera.horizonte, 5, 30) };
  }
  const grupo = new THREE.Group();
  const terrenoMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 });
  if (escena.atmosfera.fusionBordeKm) {
    const fundir = escena.atmosfera.sinNiebla || ['noruega','finlandia'].includes(escena.id);
    if (fundir) { terrenoMaterial.transparent = true; terrenoMaterial.depthWrite = true; }
    // Niebla espacial: deja intacto el corredor y oculta el perímetro incluso
    // mirando desde arriba, independientemente de la profundidad de cámara.
    const c = datos.campo;
    terrenoMaterial.onBeforeCompile = shader => {
      shader.uniforms.korvaLimites = { value: new THREE.Vector4(conv.x(c.minX),conv.x(c.maxX),conv.z(c.minZ),conv.z(c.maxZ)) };
      shader.uniforms.korvaBruma = { value: conv.x(escena.atmosfera.fusionBordeKm) };
      shader.vertexShader = 'varying vec2 korvaXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nkorvaXZ = position.xz;');
      shader.fragmentShader = 'varying vec2 korvaXZ;\nuniform vec4 korvaLimites;\nuniform float korvaBruma;\n'+shader.fragmentShader.replace('#include <fog_fragment>',`#include <fog_fragment>
        #ifdef USE_FOG
        float margen = min(min(korvaXZ.x-korvaLimites.x,korvaLimites.y-korvaXZ.x),min(korvaXZ.y-korvaLimites.z,korvaLimites.w-korvaXZ.y));
        ${fundir ? 'gl_FragColor.a *= smoothstep(0.0,korvaBruma,margen);' : 'gl_FragColor.rgb = mix(fogColor,gl_FragColor.rgb,smoothstep(0.0,korvaBruma,margen));'}
        #endif`);
    };
    terrenoMaterial.customProgramCacheKey = () => fundir ? 'korva-bruma-alpha-v4' : 'korva-bruma-perimetral-v1';
  }
  grupo.add(new THREE.Mesh(geometriaTerreno(datos, conv, escena), terrenoMaterial));
  grupo.add(crearAguas(datos, conv, escena));
  if (escena.id === 'brujula') grupo.add(crearAmbienteBrujula(datos,conv));
  if (escena.id === 'medellin') grupo.add(crearMedellin(datos,conv));
  if (escena.id === 'noruega') grupo.add(crearLofoten(datos,conv));
  if (escena.id === 'maestro_capadocia') grupo.add(crearCapadocia(datos,conv));
  if (escena.id === 'maestro_santorini') grupo.add(crearSantorini(datos,conv));
  if (escena.id === 'finlandia') grupo.add(crearLaponia(datos,conv,escena));
  const arquitectura = crearArquitectura(datos, conv, escena);
  if (arquitectura) grupo.add(arquitectura);
  const objetos = escena.id === 'camino_santiago' ? crearObjetosCamino(km => posicionEnKm(datos, conv, km, 0))
    : escena.id === 'via_appia' ? crearObjetosAppia(escena, km => posicionEnKm(datos, conv, km, 0),
      (x, z) => conv.y(datos.campo.muestrear(conv.aKm(x), conv.aKm(z)))) : null;
  if (objetos) grupo.add(objetos.grupo);
  const cielo = crearCielo(escena);
  const niebla = new THREE.Fog(escena.atmosfera.horizonte, 5, 30);
  const limites = {
    minX: conv.x(datos.campo.minX), maxX: conv.x(datos.campo.maxX),
    minZ: conv.z(datos.campo.minZ), maxZ: conv.z(datos.campo.maxZ),
  };
  return { grupo, cielo, niebla, datos, conv, limites, ...(objetos ? { modeloMeshy: objetos.modeloMeshy, monumentos: objetos.monumentos } : {}) };
}

// Distancia horizontal desde un punto hasta el borde del mundo en una dirección.
function distanciaAlBorde(limites, ox, oz, dx, dz) {
  let t = Infinity;
  if (dx > 1e-6) t = Math.min(t, (limites.maxX - ox) / dx);
  if (dx < -1e-6) t = Math.min(t, (limites.minX - ox) / dx);
  if (dz > 1e-6) t = Math.min(t, (limites.maxZ - oz) / dz);
  if (dz < -1e-6) t = Math.min(t, (limites.minZ - oz) / dz);
  return Math.max(0, t);
}

// Profundidad de los bordes que entran en el frustum (Fog usa -viewPosition.z).
// Recorta segmentos en coordenadas homogéneas para incluir también los cruces
// con el cuadro, aunque sus esquinas estén fuera de pantalla.
export function profundidadBordeVisible(mundo, camara) {
  const l = mundo.limites;
  const vp = new THREE.Matrix4().multiplyMatrices(camara.projectionMatrix, camara.matrixWorldInverse);
  const esquinas = [[l.minX, l.minZ], [l.maxX, l.minZ], [l.maxX, l.maxZ], [l.minX, l.maxZ]];
  const planos = [v => v.w + v.x, v => v.w - v.x, v => v.w + v.y, v => v.w - v.y, v => v.w + v.z, v => v.w - v.z];
  let minimo = Infinity;
  for (const y of [0, mundo.conv?.y(6000) || .4]) for (let i = 0; i < 4; i++) {
    const a = new THREE.Vector3(esquinas[i][0], y, esquinas[i][1]);
    const b = new THREE.Vector3(esquinas[(i + 1) % 4][0], y, esquinas[(i + 1) % 4][1]);
    const ca = new THREE.Vector4(a.x, a.y, a.z, 1).applyMatrix4(vp);
    const cb = new THREE.Vector4(b.x, b.y, b.z, 1).applyMatrix4(vp);
    let inicio = 0, fin = 1, visible = true;
    for (const plano of planos) {
      const fa = plano(ca), fb = plano(cb);
      if (fa < 0 && fb < 0) { visible = false; break; }
      if (fa < 0) inicio = Math.max(inicio, fa / (fa - fb));
      if (fb < 0) fin = Math.min(fin, fa / (fa - fb));
    }
    if (!visible || inicio > fin) continue;
    const da = -a.applyMatrix4(camara.matrixWorldInverse).z, db = -b.applyMatrix4(camara.matrixWorldInverse).z;
    minimo = Math.min(minimo, da + (db - da) * inicio, da + (db - da) * fin);
  }
  return minimo;
}

// Niebla relativa a la cámara, con una garantía: termina antes que la malla en
// todo el campo visual. Así el mundo nunca muestra su borde, con cualquier
// órbita o zoom, sin recortar la geografía cercana.
export function actualizarAtmosfera(mundo, escena, camara) {
  const atm = escena.atmosfera;
  mundo.cielo.position.copy(camara.position);
  if (atm.sinNiebla || (atm.aurora && ['noruega','finlandia'].includes(escena.id))) {
    // No se cubre el recorrido con niebla de cámara. Solo fundido espacial
    // en la periferia de la malla, fuera de la zona útil del desafío.
    mundo.niebla.near=1000; mundo.niebla.far=1100; return;
  }
  const d = camara.userData.distanciaObjetivo || 10;
  const adelante = new THREE.Vector3();
  camara.getWorldDirection(adelante);
  const base = Math.atan2(adelante.z, adelante.x);
  const medioAncho = Math.atan(Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)) * camara.aspect) + 0.08;
  let borde = Infinity;
  for (const desvio of [-medioAncho, 0, medioAncho]) {
    const ang = base + desvio;
    borde = Math.min(borde, distanciaAlBorde(mundo.limites, camara.position.x, camara.position.z, Math.cos(ang), Math.sin(ang)));
  }
  // Camino y Appia protegen el borde con la misma profundidad que usa el
  // shader (`bordePorProfundidad`). Las otras escenas conservan su cálculo.
  const camino = !!atm.bordePorProfundidad;
  const alcanceBorde = camino ? profundidadBordeVisible(mundo, camara) : borde;
  const lejos = Math.min(d * (atm.lejos ?? 2.4), camino
    ? Math.max(.1, alcanceBorde - .3) * .98
    : alcanceBorde * .94);
  const far = escena.camara.protegerTerreno ? Math.max(lejos,d*1.45) : lejos;
  mundo.niebla.far = far;
  mundo.niebla.near = Math.min(d * (atm.cerca ?? 0.85), far * (camino ? 0.82 : 0.55));
}

// ── Ruta ──────────────────────────────────────────────────────────────────
// La escena puede indicar separación en unidades; sin ella conserva los 22 m
// del recorrido original, incluida su exageración vertical.
const ALTURA_RUTA_M = 22;

function sobreTerreno(conv, x, h, z) {
  const elevacion = conv.elevacionRutaUnidades;
  const v = conv.pos(x, h + (elevacion == null ? ALTURA_RUTA_M : 0), z);
  if (elevacion != null) v.y += elevacion;
  return v;
}

function puntosRuta(datos, conv, kmDesde, kmHasta) {
  const pts = [];
  const ruta = datos.ruta;
  pts.push(puntoEnKm(ruta, kmDesde));
  ruta.forEach((p) => { if (p.km > kmDesde && p.km < kmHasta) pts.push(p); });
  pts.push(puntoEnKm(ruta, kmHasta));
  return pts.map((p) => sobreTerreno(conv, p.x, p.h, p.z));
}

// Cinta tubular sobre el terreno entre dos km del desafío.
export function geometriaTramo(datos, conv, kmDesde, kmHasta, radio) {
  if (kmHasta - kmDesde < 0.05) return null;
  const pts = puntosRuta(datos, conv, kmDesde, kmHasta);
  if (pts.length < 2) return null;
  const curva = datos.visualModeloMeshy ? new THREE.Curve() : new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
  if (datos.visualModeloMeshy) {
    // Arc-length polyline with binary lookup: no Catmull overshoot at roofs,
    // and no linear scan of hundreds of segments on every playback frame.
    const largos = [0];
    for (let i = 1; i < pts.length; i += 1) largos.push(largos[i - 1] + pts[i].distanceTo(pts[i - 1]));
    curva.getPoint = (t, target = new THREE.Vector3()) => {
      const distancia = THREE.MathUtils.clamp(t, 0, 1) * largos[largos.length - 1];
      let lo = 1; let hi = largos.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (largos[mid] < distancia) lo = mid + 1; else hi = mid; }
      const f = (distancia - largos[lo - 1]) / Math.max(1e-9, largos[lo] - largos[lo - 1]);
      return target.copy(pts[lo - 1]).lerp(pts[lo], f);
    };
    curva.getPointAt = curva.getPoint;
  }
  const segmentos = Math.min(700, Math.max(8, Math.round(pts.length * 1.2)));
  return new THREE.TubeGeometry(curva, segmentos, radio, 6, false);
}

export function posicionEnKm(datos, conv, km, elevacionExtraM = 0) {
  const p = puntoEnKm(datos.ruta, km);
  return sobreTerreno(conv, p.x, p.h + elevacionExtraM, p.z);
}

export function posicionGeo(datos, conv, lat, lon, alturaM) {
  const { x, z } = datos.campo.geo.proy.aKm(lat, lon);
  const h = alturaM ?? datos.campo.muestrear(x, z);
  return conv.pos(x, h, z);
}

export const materialesRuta = {
  pendiente: () => new THREE.MeshBasicMaterial({ color: '#F4F8FB', transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false, fog: false }),
  hecho: (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false }),
  brillo: (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false, fog: false, blending: THREE.AdditiveBlending }),
};

// Cámara orbital alrededor de un objetivo. `control` agrega órbita, zoom y foco
// (gestos y playback del Journey) sobre la composición base de la escena.
export function configurarCamara(camara, escena, aspecto, control = {}, mundo = null) {
  const c = escena.camara;
  const el = THREE.MathUtils.clamp(THREE.MathUtils.degToRad(c.elevacionGrados) + (control.elevacion || 0), c.elevacionMinGrados==null?-Infinity:THREE.MathUtils.degToRad(c.elevacionMinGrados), c.elevacionMaxGrados==null?Infinity:THREE.MathUtils.degToRad(c.elevacionMaxGrados));
  const limiteAz = c.azimutMaxGrados == null ? Infinity : THREE.MathUtils.degToRad(c.azimutMaxGrados);
  const giro = THREE.MathUtils.clamp(control.azimut || 0,-limiteAz,limiteAz);
  if (c.azimutMaxGrados != null) control.azimut = giro;
  const az = THREE.MathUtils.degToRad(c.azimutGrados) + giro;
  const ajuste = Math.max(1, (c.aspectoReferencia || 1.0) / Math.max(0.3, aspecto));
  const limitarCorredor=!!escena.atmosfera?.sinNiebla || (!!escena.atmosfera?.aurora && ['noruega','finlandia'].includes(escena.id));
  const zoom=THREE.MathUtils.clamp(control.zoom || 1,c.zoomMin ?? .5,limitarCorredor?Math.min(c.zoomMax??1.7,1.12):(c.zoomMax??1.7));
  const d = c.distancia * ajuste * zoom;
  let [tx, ty, tz] = control.objetivo || c.objetivo;
  if(limitarCorredor && mundo){
    // El centro puede desplazarse por todo el itinerario, nunca escapar al océano.
    // Incluir el centro general conserva el encuadre inicial incluso en una ruta curva.
    const candidatos=[{x:c.objetivo[0],z:c.objetivo[2]},...mundo.datos.ruta.map(p=>({x:mundo.conv.x(p.x),z:mundo.conv.z(p.z)}))];
    let cercano=candidatos[0],min=Infinity;
    for(const p of candidatos){const delta=(tx-p.x)**2+(tz-p.z)**2;if(delta<min){min=delta;cercano=p;}}
    const distancia=Math.sqrt(min),radio=c.radioPan ?? (escena.id==='noruega'?1.15:1.45);
    if(distancia>radio){const t=radio/distancia;tx=cercano.x+(tx-cercano.x)*t;tz=cercano.z+(tz-cercano.z)*t;}
    // Sin acumulación invisible de gestos al alcanzar el límite.
    control.objetivo=[tx,ty,tz];control.zoom=zoom;
  }
  camara.position.set(tx + Math.sin(az) * Math.cos(el) * d, ty + Math.sin(el) * d, tz - Math.cos(az) * Math.cos(el) * d);
  if (mundo) {
    const { campo } = mundo.datos; const { conv } = mundo;
    let piso = -Infinity;
    // Incluye el área del plano cercano: en una ladera no basta con probar
    // sólo el centro de la cámara. También respeta la superficie del agua.
    for (const [dx, dz] of [[0, 0], [-0.08, 0], [0.08, 0], [0, -0.08], [0, 0.08]]) {
      const x = conv.aKm(camara.position.x + dx); const z = conv.aKm(camara.position.z + dz);
      const h = campo.muestrear(x, z);
      const agua = campo.agua[indiceCercano(campo, x, z)];
      if (Number.isFinite(h)) piso = Math.max(piso, conv.y(Math.max(h, Number.isFinite(agua) ? agua : h)));
    }
    camara.position.y = Math.max(camara.position.y, piso + Math.max(0.15, conv.y(25)));
  }
  camara.fov = c.fov;
  camara.near = 0.05;
  camara.far = 200;
  camara.aspect = aspecto;
  camara.lookAt(tx, ty, tz);
  camara.userData.distanciaObjetivo = d;
  camara.updateProjectionMatrix();
  camara.updateMatrixWorld(true);
}

export function crearLuces(escena) {
  const l = escena.luz;
  const s = new THREE.Vector3(...l.solDir).normalize();
  const sol = new THREE.DirectionalLight(l.colorSol || '#FFE0B8', l.intensidadSol ?? 2.6);
  sol.position.copy(s.multiplyScalar(20));
  const hemi = new THREE.HemisphereLight(l.colorCielo || '#9EC3E6', l.colorSuelo || '#2B2A22', l.intensidadHemi ?? 0.9);
  const relleno = new THREE.DirectionalLight(l.colorRelleno || '#7FA6D8', l.intensidadRelleno ?? 0.35);
  relleno.position.set(6, 5, -8);
  return [sol, hemi, relleno];
}
