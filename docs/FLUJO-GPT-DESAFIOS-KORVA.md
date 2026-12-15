# KORVA · Maestro GPT — procedimiento operativo
**15/12/2026.** Este protocolo es para ChatGPT/Codex, no un formulario que Fabricio deba completar. El usuario no instaló el Maestro V1 ni lo aplicó a master. El repositorio conserva la rama DEV `feat/maestro-desafios-piloto`. No se necesita descargar ni ejecutar nada hasta probar un piloto nuevo.

## Principio
Fabricio comparte una medalla y explica su idea en lenguaje natural. GPT interpreta, investiga, propone y ejecuta. El Maestro es el compilador técnico reutilizable, no la fuente creativa. Hacer una pasada de investigación, otra de construcción y una de verificación; no pedir aprobaciones de cada microdecisión ni crear una pantalla nueva por reto. Preguntar solo si la decisión cambia la identidad, distancia comercial, seguridad o viabilidad.

## 1. Brief creativo → propuesta
- Leer imagen/idea y referencias; localizar país/región, elementos icónicos, tono, distancia objetivo (provisional), tipo de desafío, si es real o ficción.
- Para ruta real: buscar trazado continuo de fuente oficial, OSM o GPX público permitido; registrar URL exacta, licencia y restricciones. Preferir alternativas si falla una fuente. No inventar coordenadas, enlaces, tramos o elevación. No confundir permiso de descarga con redistribución comercial.
- Calcular longitud sobre el trazado completo mediante Haversine. Elegir distancia virtual redondeada coherente, separar km geográficos y km de medalla. Inicio y meta con sentido narrativo. Evitar ida y vuelta arbitraria, repetición o teletransporte.
- Si ya hay autorización para decidir la distancia y recorrido, hacerlo sin pedir confirmaciones innecesarias. Si falta información crítica, pedir solo esa.
- Seleccionar plantilla (montana, urbano, salar, boreal, costa, fantasia) y especificar rasgos propios del destino, no mapearlo como una masa uniforme de verde. En ficción se diseña la escena original: no simular que existe DEM real.

## 2. Checkpoints y relato
- Aproximadamente 8–16 hitos según duración e identidad, sin fijarse obsesivamente en una cifra; reusar la progresión existente.
- IDs únicos, inicio km 0 y meta exactamente al total; coordenadas sobre la ruta en orden; kilómetros acumulados crecientes.
- Para cada hito: nombre, pista breve mientras está bloqueado, historia interesante desbloqueable (mínimo técnico 45 caracteres; preferir 2–4 frases), fuente verificable para hechos; si hay leyenda/ficción original, marcarla explícitamente. Evitar repetir información. No añadir imágenes hasta que se acuerde.
- GPT escribe todos los campos, no delega la carga manual al usuario.

## 3. Construcción técnica
Base: rama `feat/maestro-desafios-piloto` (consultar HEAD actual), crear rama aislada `feat/maestro-<clave>`. No modificar master, producción, Supabase ni progreso de usuarios. No combinar con preparación de Islandia.
- Reusar `mobile/services/desafios/maestroCore.js`: `exportarManifiesto(borrador)` convierte los datos a manifiesto v1. El borrador tiene clave, nombre, país, distancia virtual, plantilla, URL, licencia, trazaRevisada y checkpoints con id/nombre/km/lat/lon/pista/desc/fuente/ficcion; no marcar verificado si no se comprobó.
- Guardar dos archivos en un solo commit: `tools/desafios/maestro/entrada/manifest.json` (exportado por maestroCore) y `tools/desafios/maestro/entrada/recorrido.geojson` (LineString WGS84 lon/lat, Feature o geometría; GPX continuo se puede convertir con gpxPuntos de compilarGeografia.js). Guardar evidencia de fuente/licencia y decisiones en docs del piloto.
- GitHub Actions `.github/workflows/maestro-piloto.yml` corre por push a feat/maestro-*. Primero valida contratos, planifica DEM fino/regional con `maestroPlanDEM.js`, descarga DEM real con `descargarDEM.py`, hornea con `maestroPiloto.js` y empaqueta. Sin entrada corre Brújula como banco, no un desafío nuevo.
- Si la fuente DEM no cubre la región o la ruta es demasiado extensa, detenerse y usar fuente/recorte adecuado o plan por etapas; no rellenar con montañas inventadas ni reducir cobertura a ciegas. Para ruta real ya horneada se puede reutilizar un DEM documentado local, pasando los archivos al CLI directamente.
- Personalización visual adicional solo cuando necesaria: usar el motor existente, props de escena y un módulo de objetos específico si el lugar lo merece. No tocar renderer de otros retos sin necesidad. El workflow estándar no genera arquitectura ni arte específico automáticamente; incorporarlos antes de la prueba si son centrales. No inventar un generador de ficción universal: usar Brújula como referencia y hornear escena propia, empaquetar mediante `empaquetar`.
- No se requiere la pantalla de editor de Admin: solo el visor genérico DEV para probar un ZIP. El usuario no necesita construir/manipular manifest ni ejecutar el compilador.

## 4. Calidad antes de entregar
- Validar continuidad, orden de hitos, inicio/meta, km geográficos y virtuales, procedencia y cobertura DEM. No navegación real.
- Paleta y relieve coherentes, agua/vegetación reconocible, referentes locales distintivos; no sombras opresivas ni plástico uniforme. Extender contexto y limitar pan/zoom sin limitar giro horizontal 360°. Sin banda gris, cuadrados visibles, niebla sobre el recorrido ni terreno que desaparece al inclinar cámara. Si hay auroras, distinguirlas del mapa.
- Chrome: inicio, 50%, final, zoom exterior, órbita, móvil y ausencia de errores. Revisar capturas del artefacto si se pueden abrir; tests técnicos NO equivalen a aprobación visual. Mantener etiquetas compactas, legibles, no superponer todas. Validar en Expo con usuario una vez.
- Si algo falla, diagnosticar causa concreta y agrupar correcciones. Reutilizar datos horneados cuando el problema sea solo cámara/objetos/textos. No crear iteraciones por perfeccionismo.

## 5. Entrega
Con CI exitosa, devolver link exacto del artefacto `korva-maestro-expo-datos` (no inventar run/artifact ID), resumen de distancia y hitos, y un único bloque PowerShell:
```powershell
cd "$HOME\Documents\Korva-camino-integracion"
git fetch origin
git switch --detach origin/feat/maestro-<clave>
Expand-Archive -Path "$HOME\Downloads\korva-maestro-expo-datos.zip" -DestinationPath ".\mobile\services\mapa3d" -Force
```
No ejecutar si hay cambios locales no relacionados que Git advierte. Reload Expo → Admin → Maestro → Visor 3D. La primera vez el usuario deberá instalar esta rama al probar un piloto nuevo; hoy no hace falta. Si el navegador renombra el ZIP, ajustar su ruta. Mantener el ZIP de pruebas fuera del commit.

## Límites y siguiente paso
El banco Brújula valida la infraestructura existente. El flujo automático de descarga DEM para una nueva ruta deberá validarse con el próximo desafío real y con su fuente efectiva; no afirmar que todos los destinos salen bien sin probarlos. La publicación, compra, medalla, traducción, progreso y migración de Islandia siguen separados y requieren revisión. Ver `HANDOFF-KORVA-MAESTRO-2026-12-14.md` para estado histórico y distancias aprobadas.

## Prompt para el chat nuevo
"Continuá KORVA APP desde la rama feat/maestro-desafios-piloto. Leé docs/FLUJO-GPT-DESAFIOS-KORVA.md y docs/HANDOFF-KORVA-MAESTRO-2026-12-14.md. Yo te paso la idea y medalla; vos verificás, decidís, generás y probás el desafío usando el Maestro técnico. No crear desde un formulario de la app, no publicar, no rehacer el motor; máxima eficacia y ZIP listo en una pasada cuando sea viable."
