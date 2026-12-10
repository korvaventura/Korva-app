# Korva 2027 — canal de producción de desafíos (etapa 1)

**Meta operativa:** vos definís destino, distancia aproximada y estilo; la IA investiga, propone recorrido e hitos, prepara datos, valida y presenta para aprobación. Nadie debería escribir checkpoints ni copiar coordenadas manualmente.

## Auditoría realizada (10 dic 2026)

**Fuentes inspeccionadas:** `mobile/services/desafios/{caminoSantiago,viaAppia}.js`, trazados/escenas de `mobile/services/mapa3d/escenas/`, mapas de respaldo en `mobile/services/desafios/*Mapa.js`, `mobile/screens/MapaRecorrido.js`, registro de escenas y `mobile/scripts/hornearMapa3D.js`. Se leyó la estructura actual de `public.challenges` en Supabase (solo lectura).

**Confirmado:**
- El motor de mapa 3D es compartido. Las escenas, trazados, imágenes y horneados son módulos específicos incluidos en la build móvil.
- Santiago y Appia tienen **13 checkpoints** cada uno, tanto en la base de datos como en las definiciones locales. Hay capas 2D, 3D y contenido que deben permanecer coherentes.
- `public.challenges` ya incluye `checkpoints`, `route_geojson`, `galeria`, `medal_code`, `link_shopify`, `is_active` y distancias. En los desafíos actuales consultados **route_geojson está NULL**: las rutas 3D no provienen actualmente de esa columna.
- `mobile/screens/MapaRecorrido.js` mantiene `CONFIGS` y selección por ID/título; `mobile/services/mapa3d/escenas/index.js` mantiene el registro de escenas; `mobile/scripts/hornearMapa3D.js` mantiene lista de escenas horneables. Son varios puntos de cambio para una ruta nueva.
- En Supabase, Santiago y Appia están `is_active=false` al momento de la auditoría; eso no implica necesariamente que las compras estén bloqueadas, pues el alta comercial puede estar desacoplada del catálogo.
- El sistema ya distingue **km virtuales** de **km geográficos** y usa anclas sobre un trazado. No deben confundirse al generar nuevos mapas.

## Automatización implementada en esta etapa

Desde la raíz del repositorio:

```bash
node tools/desafios/auditarExistentes.js
node tools/desafios/auditarExistentes.js --json
node --test tools/desafios/validar.test.js
```

El auditor valida para cada recorrido: distancias consistentes (historia/escena/2D), checkpoints ordenados y únicos, coordenadas WGS84, anclas presentes en la ruta, capítulos, textos, fuentes y registros de las escenas. **No escribe ni modifica producción.**

## Próximas etapas de ingeniería

1. **Definición única:** un formato de desafío versionado y validado que contenga narrativa, hitos, metadata de medalla, vínculo comercial, ID y referencias geográficas. Separar contenido editable de motores 3D.
2. **Generación por IA:** a partir de una directriz, generar propuesta de itinerario, checkpoints con fuentes, coordenadas y borrador de contenido. Validar hechos, anclas y distancias; solicitar aprobación de narrativa y medalla, no trabajo de copiado.
3. **Compilador:** producir artefactos compatibles con app actual (si aún se requieren), JSON de Supabase y assets, más un diff claro del cambio. Añadir controles de idempotencia y rollback.
4. **Pruebas automáticas:** registrar/inscribir ficticios, calcular progreso, desbloquear hitos, completar, dorsal, inventario y Shopify con mocks o ambiente aislado. Nunca tocar clientes como pruebas.
5. **Publicación controlada:** despliegue por fases (borrador, previsualización, publicación) con aprobación final. Evolucionar a datos remotos verificados si queremos agregar mapas sin nueva build; el 3D y sus recursos locales NO están listos hoy para eso.

## Decisiones de producto para 2027

- Los ocho destinos recordados son Islandia Sur, Islandia Norte, Aconcagua, El Chaltén/Fitz Roy, Medellín, Camino del Inca, Noruega y Finlandia. **No están configurados aún** por este trabajo.
- Para el primer piloto creativo, Islandia Sur. No reutilizar el proyecto existente de *Islandia ruta libre* como si fuese Islandia Sur: son propuestas distintas.
- Mantener Shopify/webhooks, inventario, registro y GPS fuera de esta primera etapa. El proceso de publicación requerirá verificaciones específicas y permiso para modificar datos reales.

**Estado de etapa 1:** auditor de lectura y tests, sin integración productiva.