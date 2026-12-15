# KORVA APP · handoff 14/12/2026

## Estado y prioridades
Fabricio aprobó los pilotos en líneas generales, no su acabado gráfico definitivo. No gastar más iteraciones en retoques individuales por ahora. Prioridad: reutilización y consolidación, luego integración de producción con controles. No mezclar cambios con la rama de seguridad del backend.

Repositorio: `korvaventura/Korva-app`. Base acumulada de laboratorios: `feat/brujula-piloto`, commit `3ac417a1c8e6bfed13047da8c1886e30fdc68d0b`. Rama nueva: `feat/maestro-desafios-piloto`. Ningún despliegue, merge a producción, modificación de Supabase, compra ni progreso real.

## Distancias de los pilotos (medallas de diseño anteriores no son la verdad)
| Piloto | km virtuales |
|---|---:|
| El Chaltén | 122 |
| Aconcagua | 125 |
| Salar de Uyuni | 143 |
| Medellín | 52 |
| Noruega · Lofoten | 274 |
| Finlandia | 61 |
| Dolomitas | 118 |
| Brújula | 51 (5+10+15+21) |

Brújula: 14 hitos originales, mundo ficticio, un único desafío/medalla. Versión 2 aceptada como base; visual mejorable. Dolomitas: 118 km, relieve regional y órbita 360. Finlandia/Noruega: auroras; posible permiso comercial de GPX pendiente, no publicar sin verificar. En mapas reales controlar licencia y atribución OSM/DEM y cualquier fuente de imágenes. Distancia virtual y geográfica son distintas.

Islandia: desafío gratuito existente (vuelta completa). Preparación separada `feat/islandia-etapas-medallas-preparacion`; NO mezclar ni activar en producción. A futuro migración/compra con km ya válidos, división Norte/Sur auditada, evitar duplicados y doble contabilización; mantener gratuitamente el desafío actual hasta decisión de negocio.

## Maestro v1
- Admin DEV → Maestro creador de desafíos: catálogo de 8 pilotos, editor de borrador persistido localmente, seis estilos, fuentes y licencia, checkpoints con orden/km/pista/historia, validación y compartir JSON.
- Visor genérico: `mobile/screens/MaestroVistaScreen.js` y placeholder `mobile/services/mapa3d/pruebaMaestroDatos.js`. No registrar un screen por cada futuro piloto.
- Contrato compartido: `mobile/services/desafios/maestroCore.js`.
- Compilador local de ruta real: `node tools/desafios/maestroPiloto.js manifiesto.json ruta.geojson dem.json salida/ regional.dem.json`. GPX continuo también aceptado. No descarga automáticamente fuentes, no inventa trazados ni alturas. Verifica continuidad, anclas, kilometraje. DEM debe ser válido con cobertura y procedencia; si es insuficiente, falla. Exporta `salida/pruebaMaestroDatos.js`.
- Banco reproducible: `node tools/desafios/maestroPiloto.js --banco salida/`, usa Brújula ya aceptada. CI artefacto `korva-maestro-expo-datos`. Para ficción nueva, definir una escena propia y hornearla; no hay generador artístico universal todavía.
- El manifiesto real incluye fuente/licencia, estilo, checkpoints, distancia virtual. Compartir por Share de RN, guardar en PC como JSON. El editor no ejecuta horneado ni publica ni sincroniza datos.
- Instalar paquete en `mobile/services/mapa3d`, abrir Admin → Maestro → Visor 3D, simular 0/25/50/75/100% e hitos. Si un ZIP viejo está en Descargas, renombrar o usar ruta correcta. En VS Code: `git fetch origin; git switch --detach origin/feat/maestro-desafios-piloto`; expandir el ZIP desde Descargas; reload Metro. Preservar cambios locales no relacionados.

## Próximo paso
Primero probar el Maestro en Expo y crear un desafío real nuevo pequeño con manifiesto, traza verificada y DEM. Ajustar solo lo que falle. Luego diseñar importación de activos/medallas, persistencia y roles, catálogo, compras, checkpoints bilingües, publicación idempotente y validación de kilómetros con backend seguro. Separar borrador, piloto, revisión comercial y publicación.

## Criterios aprendidos
Relieve real sin inventos, entorno más amplio sin borde gris, sin niebla que oculte hitos, cámara orbital completa con pan/zoom acotado. En zonas reales incorporar identidad local (flores, tren, arquitectura, agua), no todo verde. En ficción diferenciar sendero de elementos luminosos, crear historias etiquetadas. Checkpoints: pista antes de conquistar, historia más larga después, fuentes verificables para hechos; no inventar historia real. No añadir fotos todavía. Verificar Chrome, después Expo y recién ahí aprobación visual. Priorizar una sola pasada y una sola descarga. No afirmar que una prueba técnica certifica calidad visual.

## Actualización 15/12/2026
Fabricio **no instaló el Maestro V1**. Se decidió que el flujo creativo sigue en GPT, no en un formulario del celular. Leer primero [FLUJO-GPT-DESAFIOS-KORVA.md](FLUJO-GPT-DESAFIOS-KORVA.md). El editor existente queda opcional; la rama DEV almacena el compilador, workflow y visor genérico. Sin merge a master ni publicación.
