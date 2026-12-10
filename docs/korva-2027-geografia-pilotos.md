# Korva 2027 — motor de geografía para desafíos nuevos (etapa 4)

## Resultado comprobado

Primer test con fuente geográfica **real**: relación [OpenStreetMap 4485261 — Sendero Laguna de los Tres](https://www.openstreetmap.org/relation/4485261), © colaboradores de OSM, licencia ODbL 1.0.

La CI descargó y ensambló **83 ways OSM**, **819 vértices**, **11,25 km** calculados sobre el sendero. Produjo 2D, trazado geográfico, ruta con anclas para progreso virtual y configuración preliminar de escena 3D. Los números provienen de la ejecución real de la CI; no son distancias comerciales.

**Importante:** la relación OSM NO equivale al desafío comercial de 127 km. Esa distancia sigue siendo virtual y provisional. Los cinco marcadores generados por el test son puntos técnicos, **no** los ocho checkpoints narrativos del borrador ni una ruta lista para publicar. La traza OSM puede representar solo parte del desafío. No está aprobado el recorrido final.

## Qué se implementó

- `tools/desafios/compilarGeografia.js`: GPX/GeoJSON LineString -> validación de continuidad, localización de checkpoints sobre la ruta, anclas por km, distancia geográfica, mapa 2D y ruta geográfica para 3D. Dos distancias separadas: `kmGeograficos` y `kmVirtuales`.
- `tools/desafios/prepararEscena3D.js`: metadata compatible con el motor 3D de Korva. El campo `relieve.requiereReal=true` obliga a contar con DEM de elevaciones para el horneado; **no se inventa topografía patagónica**.
- `tools/desafios/extraerRelacionOSM.py`: descarga una relación OSM `route=hiking|foot`, ordena los ways, rechaza ramales, segmentos desconectados y geometrías ambiguas. No traza líneas inventadas.
- `tools/desafios/probarTrazaOSM.js`: ejecuta la integración con la relación OSM de Laguna de los Tres, creando marcadores de prueba en vértices reales, y emite un paquete de revisión en CI.
- Tests Node/Python para geometrías continuas, GPX, checkpoints fuera de traza, fuentes y licencia, horneado que se niega sin DEM y compatibilidad del motor 3D con un DEM **sintético únicamente en tests**.
- GitHub Actions: `korva-2027-geografia.yml` adjunta `osmmuestra-laguna-de-los-tres` con trazado e informe de integración.

## Comandos del equipo (no necesita ejecutarlos Fabricio)

```bash
node --test tools/desafios/compilarGeografia.test.js
node --test tools/desafios/prepararEscena3D.test.js
python3 -m unittest discover -s tools/desafios -p test_extraerRelacionOSM.py
python3 tools/desafios/extraerRelacionOSM.py 4485261 /tmp/laguna-de-los-tres.geojson
node tools/desafios/probarTrazaOSM.js /tmp/laguna-de-los-tres.geojson /tmp/chalten-piloto
```

## Próximos pasos reales

1. Revisar sentido, cobertura y acceso del sendero OSM respecto al recorrido conceptual de El Chaltén. Reconstruir el desafío con un recorrido coherente, o dividirlo en circuitos con continuidad explícita; **no forzar los miradores del pueblo ni otros atractivos fuera de la ruta**.
2. Obtener ruta documentada para **Aconcagua** con procedencia y permiso de uso claros. En el borrador Plaza Francia es un desvío de aclimatación, no una etapa directa hacia Plaza de Mulas. Corregir antes de compilar.
3. Incorporar DEM real (p. ej. Copernicus GLO-30 bajo sus condiciones de uso), adaptar alturas y realizar horneado en el motor de Korva. Recién ahí validar el mapa 3D en teléfono.
4. Automatizar generación de checkpoints narrativos verificables y asignación de km deportivos dentro del generador.
5. Tras pruebas, aprobar y publicar por separado. El 3D aún se incluye en el bundle móvil: sin nuevo sistema de assets remotos, los mapas nuevos necesitarán una build.

Ninguna parte de esta etapa escribe sobre Supabase, Shopify, Railway ni modifica la app publicada. Los datos y mapas de producción siguen intactos.

**Criterio de éxito de etapa:** reutilizar motor existente y datos geográficos auténticos para producir 2D y configuración 3D automáticamente. **No** implica mapa 3D definitivo con terreno real listo en la app.
