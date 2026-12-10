# Korva 2027 — pilotos de montaña y división de Islandia (etapa 3)

Este trabajo **no modifica los desafíos activos, la app publicada, Supabase ni Shopify**. Son borradores compilables y verificables. Nadie tiene que escribir checkpoints a mano: los manifiestos, división, km virtuales y entregables son generados y testeados por código.

## Islandia: reutilizar lo existente

`mobile/services/desafios/islandia.js` define un recorrido gratuito de **1.400 km** y 26 checkpoints, desde Reykjavík a Reykjavík. `Egilsstaðir` corresponde al km virtual **633** y separa el sur del norte. El archivo original NO se modifica.

`node tools/desafios/dividirIslandia.js carpeta_salida` crea dos manifiestos a partir de esa fuente:
- **Islandia Sur** 700 km virtuales propuestos: Reykjavík → Egilsstaðir; 14 checkpoints.
- **Islandia Norte** 655 km virtuales propuestos: Egilsstaðir → Reykjavík; 13 checkpoints.

Egilsstaðir pertenece a ambos extremos. Los 45 km de diferencia respecto de 1.400 km se explican por la redefinición de metas virtuales para las medallas. No significan que exista una nueva ruta geográfica GPS medida. El algoritmo recalcula el km virtual proporcionalmente a cada mitad de la ruta original, sin mover coordenadas.

Las narrativas existentes hablan de la vuelta completa y de 1.400 km: `narrativaPorRevisar:true` asegura que **no puedan aprobarse** sin reescribirlas para los desafíos individuales.

El 3D de Islandia que ya existe es una escena `modeloMeshy` dentro del bundle; compartir o separar esa escena visual para dos desafíos comerciales necesita integración explícita. El script **NO crea dos mapas 3D publicados**.

## Pilotos originales

| Desafío | Meta virtual propuesta | Checkpoints borrador |
| --- | ---: | ---: |
| Aconcagua | 133 km | 9 |
| El Chaltén / Fitz Roy | 127 km | 8 |

- `tools/desafios/manifiestos/aconcagua.json`: concepto de progresión simbólica por Horcones, Confluencia, Plaza de Mulas y altura; Plaza Francia es un desvío y no una etapa obligatoria de Ruta Normal. **No es un sendero GPS para ascender**.
- `tools/desafios/manifiestos/el_chalten_fitz_roy.json`: recorrido conceptual con miradores y senderos reales de El Chaltén, cuyo orden y unión física requieren validación. La meta es Laguna de los Tres, no una escalada técnica a Fitz Roy.
- Fuentes de partida: Gobierno de Mendoza ([parque](https://informacionoficial.mendoza.gob.ar/energiayambiente/aconcagua/)), ruta normal ([7summits](https://7summits.com/es/aconcagua/ruta-normal)); mapa turístico de El Chaltén ([PDF](https://elchalten.tur.ar/wp-content/uploads/2026/01/MAPA-TURISMO-DIGITAL.pdf)) y [sendero a Laguna de los Tres](https://elchalten.com/v4/es/laguna-de-los-tres-el-chalten.php). La información de hitos es un **primer borrador**, todavía sin revisión individual exhaustiva.
- Coordenadas y kilómetros exactos de checkpoints: `null` deliberadamente. No afirmamos haber descargado ni generado todavía un trazado GPS.
- El compilador produce solo `is_active:false`, `publicable:false`, `route_geojson:null`; no es apto para subir a Supabase.

## CI y entregables

`.github/workflows/korva-2027-pilotos.yml` ejecuta las pruebas existentes y genera automáticamente **cuatro carpetas de piloto** más los manifiestos de Islandia como artefacto `korva-2027-cuatro-pilotos-borrador`. Para ejecutarlo localmente:

```bash
node --test tools/desafios/pilotos2027.test.js
node tools/desafios/dividirIslandia.js /tmp/islandia
node tools/desafios/generar.js tools/desafios/manifiestos/aconcagua.json /tmp/aconcagua
node tools/desafios/generar.js tools/desafios/manifiestos/el_chalten_fitz_roy.json /tmp/el_chalten
```

## Qué falta para llegar a la «fábrica» completa

1. Obtener GPX/GeoJSON de recorridos auténticos y verificables para Aconcagua y El Chaltén; cotejar POI, orden y accesibilidad. **No se puede sustituir esto dibujando líneas rectas entre atractivos.**
2. Construir anclas de ruta y asignar km virtuales automáticamente, con datos de origen, capítulos y fuentes. Revisar el carácter provisional de las distancias comerciales.
3. Compilar mapas 2D y escenas/terreno 3D compatibles con la app, sin duplicar la lógica del motor. Cargar cada paquete en app de pruebas; las escenas 3D aún están incluidas en builds.
4. Pruebas con usuarios ficticios y flujos completos (inscripción, avance, checkpoints, dorsal, medalla e inventario) en entorno aislado.
5. Aprobación creativa y comercial, luego publicación controlada.

**No crear registros activos, hacer despliegues ni alterar ventas desde los scripts de generación.**
