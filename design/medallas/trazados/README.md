# Korva · trazas vectoriales de medallas (DEV · NO APROBADO PARA FÁBRICA)
Extracción directa del GeoJSON de cada piloto en `tools/desafios/...`, no generada con IA.
- `*-referencia.svg`: mapa georreferenciado simplificado, puntos numerados y listado de checkpoints, para revisión con diseñador.
- `*-grabado.svg`: línea simplificada y puntos prioritarios, útil como capa de vector; **no es el reverso completo**.
- Proyección equirectangular local, norte arriba; simplificación Ramer–Douglas–Peucker aprox. 35 metros, sin alterar los anclajes de los checkpoints.
- Los SVG no certifican continuidad transitable; ambas fuentes marcan `no_navigation: true`.
- Diferencias pendientes: Aconcagua **medalla 133 km** vs **GeoJSON DEV 125 km** (geográfico 124.987); El Chaltén **medalla 127 km** vs **GeoJSON DEV 122 km** (geográfico 121.273).
- Pasos de aprobación obligatorios antes de fabricación: validar con fotos originales de medallas, confirmar los km virtuales y actualizar la app, aprobar tamaño mínimo de línea/textos con fábrica, y confirmar derechos de fuente/atribución OpenStreetMap.
- **No** se alteraron productos, progreso, retos de producción ni mapas de la app.
