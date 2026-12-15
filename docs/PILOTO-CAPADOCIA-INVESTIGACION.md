# KORVA · Capadocia — investigación del piloto (DEV)

Estado: **traza pendiente, no compilable, no publicado**. Creado 2026-12-15. Base: `feat/maestro-desafios-piloto`.

## Identidad aprobada como dirección creativa
Nombre provisorio: **Capadocia — Entre valles y gigantes**. Tipo: travesía virtual inspirada en senderos reales (no navegación). Plantilla inicial: `montana`, a personalizar con roca volcánica/ocre/rosa y bajo verdor. La medalla: metal envejecido, relieve de formaciones de toba, un solo globo como acento de esmalte; estructura deportiva limpia, distancia protagonista. Sin imágenes en checkpoints.

## Fuentes reales verificadas
1. Agencia de Desarrollo de Ahiler, Discover Cappadocia: circuito Göreme → Swords Valley → Rose/Red Valley → Love Valley → Zemi Valley → Göreme. Página con enlaces GPX/KML: https://www.discovercappadocia.com/bisiklet/goreme-swords-valley-rose-red-valleys-love-valley-zemi-valley-goreme/51
   - GPX anunciado: https://www.discovercappadocia.com/assets/upload/bisiklet/mtb-20-goreme-kiliclar-kizilcukur-cavusin-goreme.gpx
   - La descripción indica terreno **ciclista técnico**, no debe promocionarse como sendero de carrera apto para todo público.
   - Aviso «All Rights Reserved» del sitio: **NO está acreditado permiso para redistribuir/comercializar este GPX**. Usar solo como referencia, no copiar la traza al producto sin licencia.
2. Misma agencia: catálogo oficial de rutas de senderismo https://www.discovercappadocia.com/enjoy-in-cappadocia/activities/hiking-trekking .
3. OpenStreetMap: candidato a generar trazado propio sobre caminos mapeados, bajo ODbL con atribución y revisión de condiciones: https://www.openstreetmap.org/copyright .

## Decisiones y bloqueos concretos
- **No fijar** distancia ni checkpoints en kilómetros hasta tener una LineString continua, trazada sobre vías reales, revisada y medible por Haversine.
- No marcar `trazaRevisada: true` por haber visto una página que ofrece GPX. No fabricamos coordenadas.
- Crear el `manifest.json` mediante `maestroCore.exportarManifiesto` solo después de resolver ruta y licencias.
- No generar DEM ni ejecutar horneado del nuevo desafío con datos ficticios.
- Una vez obtenida traza apropiada, verificar inicio/meta, anclas, km geográficos y virtuales y cobertura DEM; recién entonces construir, verificar en Chrome y entregar ZIP.
- Esta rama **no modifica** `master`, Supabase, pagos, progreso de usuarios o preparación de Islandia.

## Historia base (pendiente de orden definitivo de puntos)
«Mucho antes de que los globos llenaran el cielo, el viento y la erosión esculpían Capadocia. El recorrido atraviesa valles de toba, espacios excavados en la roca y miradores donde el color de la piedra cambia con la luz.»
Los relatos factuales de hitos deben citar su propia fuente. El orden de valles y los checkpoints no están validados todavía.

## Criterio de eficiencia
No lanzar CI de compilación de una nueva ruta mientras falta el dato geográfico básico. Una sola ejecución integrada cuando entrada, atribución, DEM e hitos estén comprobados. El workflow actual, sin `entrada/manifest.json` y `entrada/recorrido.geojson`, ejecuta el banco Brújula; **no** produce Capadocia.
