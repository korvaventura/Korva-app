# Korva 2027 — visor web interactivo de El Chaltén

## Qué quedó construido

Vista previa **web, aislada de producción**, que carga un horneado 3D auténtico de `Sendero Laguna de los Tres` y usa directamente `mobile/components/mapa3d/construirMundo.js`. Se construye en GitHub Actions desde el sendero OSM y DEM Mapzen, sin editar archivos de la app publicada.

- `tools/mapa3d/banco/piloto.html`: interfaz negra/naranja para revisión de prueba.
- `tools/mapa3d/banco/src/previewPiloto.js`: compone el mismo motor 3D y permite mover cámara con mouse, acercar/alejar, alternar vista general/seguir progreso, navegar 5 pines técnicos, simular km 0–127 y resetear.
- `tools/mapa3d/banco/capturaPiloto.py`: prueba real con Google Chrome en CI: valida arranque y WebGL, renderizado (>100 triángulos), 5 marcadores, 127 km virtuales, scrub a 63,5, cámara de seguimiento, selección de meta y retorno a inicio. Genera tres capturas y métricas JSON. Fallan las pruebas ante errores JavaScript.
- `.github/workflows/korva-2027-visor-piloto.yml`: descarga datos, hornea, compila HTML/JS y adjunta paquete descargable `korva-2027-chalten-visor-web`.

## Cómo abrir el artefacto (sin programar)

Descargar el ZIP del workflow `Korva 2027 - visor 3D de piloto` y abrir `index.html` en un navegador moderno con WebGL. Si el navegador bloquea recursos locales, alojar la carpeta en un servidor web estático, por ejemplo `python3 -m http.server`; NO publicar el paquete como producción.

Las capturas `capturas/inicio.png`, `mitad.png` y `llegada.png` ya están dentro del mismo paquete. El marcador de meta y los otros cuatro son **técnicos**, no checkpoints definitivos.

## Distancias, licencias y límites

- Línea OSM 4485261: 11,25 km geográficos, 819 vértices, © colaboradores de OSM, ODbL 1.0.
- Kilómetros de progreso: 127, distancia deportiva **virtual y provisional**.
- Relieve: Mapzen Terrain Tiles desde AWS Open Data; cumplimiento de atribuciones/condiciones comerciales pendiente de revisión.
- **La composición visual aún necesita revisión de calidad artística y ajustes de cámara y altura; los tests garantizan funcionamiento técnico, no acabado visual premium.**
- La vista 3D usa datos horneados reales, pero **NO es una pantalla de Expo ni ha sido probada en iOS/Android**; no sustituye los tests de app.
- No hay medalla o inventario vinculado; no se han tocado Supabase, Railway, Shopify ni la app publicada.

## Próximo trabajo técnico

1. Mejorar calidad de cámaras, capas y rotulación basadas en relieve real.
2. Sustituir los cinco marcadores de prueba por checkpoints narrativos cuyas coordenadas caigan sobre la traza o replantear el recorrido que abarque más atractivos.
3. Integrar en una **build de pruebas** sin afectar la versión pública.
4. Reutilizar el mismo visor para Aconcagua cuando dispongamos de ruta verificada; hoy solo hay un DEM real con puntos sueltos.
5. Preparar entrega de escenas remotas por desafío con validación e integridad de recursos, para evitar actualizaciones de app por cada lanzamiento.
