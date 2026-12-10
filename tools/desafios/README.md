# Generador Korva de desafíos — etapa 2

Este generador **no es un formulario**: la IA prepara el manifiesto completo a partir de las directrices creativas, lo corrige y ejecuta el compilador. Fabricio solo revisa el recorrido y la experiencia. El único origen de los datos de narrativa, ubicación, capítulos, avance y medalla es el manifiesto JSON.

## Piloto: Islandia Sur

- `tools/desafios/manifiestos/islandia_sur.json`: primera propuesta narrativa de diez hitos en orden oeste → este, con referencias del organismo turístico de Islandia.
- `tools/desafios/generar.js`: transforma el manifiesto en cuatro artefactos verificables, sin acceso a Shopify, Supabase o Railway.
- `tools/desafios/generar.test.js`: controla que no se active accidentalmente un desafío incompleto, que no se invente un GeoJSON y que se conserve el contenido del desafío.

Para compilar (desde la raíz del repositorio):

```bash
node tools/desafios/generar.js tools/desafios/manifiestos/islandia_sur.json /tmp/korva-islandia-sur
node --test tools/desafios/generar.test.js
```

GitHub Actions genera automáticamente el artefacto descargable `islandia-sur-borrador` con:

| Artefacto | Uso |
| --- | --- |
| `historia.js` | Narrativa y checkpoints para reutilizar en la app después de validar |
| `supabase-borrador.json` | Ficha compatible con las columnas de `public.challenges`, **siempre inactiva** |
| `preview.json` | Resumen de hitos para revisión creativa |
| `pendientes.json` | Lista de datos pendientes; `publicable=false` hasta verificar |

**Aún no genera relieve 3D ni traza geográfica real.** El formato deja explícitas las piezas faltantes y bloquea estado `validado` hasta completarlas; esto evita que un generador convierta una lista de atractivos en una ruta inventada.

### Qué se investigó y qué falta

El borrador usa lugares identificados por las fuentes de turismo de Islandia: Seljalandsfoss, Gljúfrabúi, Skógafoss, Sólheimajökull, Dyrhólaey, Reynisfjara, Vík, Fjaðrárgljúfur, Skaftafell y Jökulsárlón. La narrativa es **propuesta creativa** sujeta a revisión factual.

**Sin afirmar aún como verificadas:** coordenadas exactas, distancias entre puntos, trazado apto para mapas, ruta 3D y distancia virtual del producto. Todos son `null` o `false` deliberadamente; se investigarán y generarán como parte de la etapa siguiente, no los ingresará el usuario.

### Próxima etapa técnica

1. Buscar datos geográficos auditables (OSM/GPX/GeoJSON) para una ruta auténtica y diferenciada del desafío libre Islandia Ring Road.
2. Interpolar los **km virtuales** sobre el trazado, con checkpoints y anclas; definir distancia comercial con Fabricio.
3. Compilar el 2D, escena 3D y horneados desde manifiesto, conectar validaciones existentes y evitar ediciones manuales de registros de mapas.
4. Crear pruebas de integración con inscripción, progreso y publicación simuladas. Después, previsualizar en app y aprobar.
5. Examinar una futura entrega de assets 3D descargables. El estado actual del mapa 3D todavía depende del bundle móvil, por lo que **crear uno nuevo sin build no es una capacidad disponible hoy**.

## Seguridad

No hay cambios sobre clientes, inventario, webhooks, apps ni configuración real de Supabase. Nunca se deben ejecutar los JSON generados como mutaciones de producción automáticamente. Los archivos se generan en una carpeta aislada y la activación requiere revisión del paquete completo.
