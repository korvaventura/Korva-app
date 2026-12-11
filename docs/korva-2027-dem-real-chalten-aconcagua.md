# Korva 2027 — primer horneado 3D con elevaciones reales

## Estado verificado (CI GitHub Actions, 10 dic 2026; UTC ya 11 dic)

**El Chaltén — Laguna de los Tres (prototipo técnico)**
- Traza OSM relación [4485261](https://www.openstreetmap.org/relation/4485261): 83 ways, 819 vértices, 11,25 km reales; © OpenStreetMap contributors, ODbL 1.0.
- Seis teselas de elevación reales del [Mapzen Terrain Tiles / AWS Open Data](https://registry.opendata.aws/terrain-tiles/), huellas SHA256 registradas.
- DEM recortado: 66 × 60 celdas, elevaciones muestreadas 288 a 2.743 m. No son mediciones de campo.
- Se generó y **horneó un diorama usando el motor de Korva**: grilla 32 × 28, ruta 3D de 114 puntos con 127 km virtuales de prueba y serialización v2 compatible con el core actual. Se deserializó y verificó que la meta coincidiera en 127 km.
- También se creó **vista-relieve-chalten.jpg** desde el DEM y la traza OSM. Es una vista técnica 2D sombreada, **no screenshot de la app**.
- Los cinco marcadores son técnicos: no corresponden aún a los ocho checkpoints narrativos ni se ha probado el look final en dispositivo.

**Aconcagua — muestra DEM sin trazado**
- 14 ubicaciones de referencia de la Ruta Normal publicadas en [7summits](https://7summits.com/aconcagua/normal-route), solo como puntos independientes `MultiPoint`: **no representan un GPX** ni se han unido para fingir que lo son.
- Terreno real de 20 teselas Mapzen a zoom 12, elevaciones muestreadas entre **2.628 y 6.851 m**. La altitud máxima de esta muestra es inferior a la cumbre verdadera: tiene límites de resolución y no constituye validación altimétrica de cumbre.
- Vista técnica **vista-relieve-aconcagua.jpg** con puntos de referencia, sin trazado de ascenso.
- Sin horneado definitivo de Aconcagua: falta un track autorizado y verificado.

## Archivos desarrollados

- `tools/desafios/descargarDEM.py`: descarga Terrarium, decodifica alturas, guarda recorte DEM y sha256 de cada tesela. Admite LineString (ruta) y MultiPoint (solo terreno).
- `tools/desafios/leerDEM.js`: muestreador DEM para motor Korva. Rechaza alturas inválidas y consultas fuera de cobertura (no extrapola montañas).
- `tools/desafios/hornearDEMPiloto.js`: conecta la traza, DEM y motor actual; genera horneado v2 y reporte fuera del directorio de la app.
- `tools/desafios/renderizarDEM.py`: produce vistas técnicas sombreadas desde datos DEM auténticos con overlay OSM o puntos sin ruta.
- `tools/desafios/datos/aconcagua_puntos_dem.geojson`: referencias geográficas públicas, NO track.
- `.github/workflows/korva-2027-dem-chalten.yml`: tests + descarga OSM + DEM + bake + vistas; conserva artefactos descargables:
  - `korva-el-chalten-dem-real-preview`
  - `korva-aconcagua-dem-sin-trazado`

## Derechos y precisión

- Mapzen Terrain Tiles combina fuentes públicas y necesita cumplir condiciones y atribuciones de datos subyacentes: ver [atribución](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). **Revisar licencias antes del uso comercial definitivo**.
- El DEM es una representación del relieve, no una fuente fiable para navegación ni para decidir rutas de alta montaña.
- Se ha renderizado un modelo 3D de prueba compatible con el motor, **NO** un mapa 3D visualmente revisado en iPhone/Android ni integrado en una build.
- No se modificó producción, inventario, Shopify, Supabase, Railway ni usuarios.

## Próximo incremento técnico

1. Seleccionar un GPX/OSM de Aconcagua con licencia reutilizable que represente el camino real sin incorporar Plaza Francia como paso obligado. Si no, continuar Aconcagua solo como terreno.
2. Resolver los desvíos y checkpoints narrativos de El Chaltén: los atractivos de distintos senderos no deben forzarse a una traza simple.
3. Llevar escena y horneado de prueba al sandbox de la app, enlazar pin/historias y comprobar visualmente con el motor real en Android e iOS.
4. Diseñar catálogo de assets para descargar escenas remotas por challenge ID y luego evitar builds en cada nuevo desafío.
5. Hacer pruebas de inscripción, progreso, finalización y stock en entorno aislado antes de activar nada.
