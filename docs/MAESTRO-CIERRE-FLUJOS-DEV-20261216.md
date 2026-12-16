# Korva · Cierre de flujos para fábrica de desafíos (DEV)
**Auditoría técnica: 16 de diciembre de 2026.** Rama aislada `feat/maestro-flujos-dev`; no se modificó producción ni se insertaron desafíos de prueba en Supabase.

## Regla de la fábrica
Un desafío nuevo tiene **una sola clave estable**, un ID UUID reservado para publicación, distancia virtual/versiones, ruta validada, checkpoint narratives, escena 3D/2D, punto Mundi, preview assets, metadata de medalla, producto comercial, modalidades y lista de controles. Los datos DEV nunca habilitan pagos, compras ni puntos reales.

### Estados obligatorios
`idea → geo_validada → escena_dev → visual_aprobado → listo_integracion → comercial_pendiente → publicado`. Ningún estado anterior a `publicado` activa el reto real. La transición comercial exige aprobación humana explícita.

### Checklist técnico previo a publicación
| Flujo | Estado actual auditado | Puerta de control |
|---|---|---|
| DEM + ruta + cámara + checkpoints | Banco DEV; requiere aprobación visual | distancias, continuidad, anclas, licencias, zoom y captura móvil |
| KorvaMundi | catálogo + pines DEV; puente Maestro habilitado | pin visible solo en DEV admin; al publicar, pin de catálogo sin duplicados; centrado por ID |
| Catálogo + portada + ficha | /challenges desde backend | UUID, coordenadas, imagen, historia, modalidad, precios y visibilidad |
| Compras → inscripción | mapa product_id Shopify en backend/routes/shopify.js | solo pago confirmado; idempotencia; sin producto no activar |
| Inscripción → progreso | user_challenges + progresoServicio/Decision | pendientes 0 km; active elegibles, pausados según reglas, nunca completar doble |
| Actividades | activities, GPS, manual, Strava, Garmin, Health | deduplicación y consentimiento Health; pruebas por modalidad |
| Checkpoints | datos de escena + ficha | desbloqueos por km real del usuario; relato/fuentes; sin adelantar hitos |
| Meta → eventos | progreso_eventos | evento exactamente una vez; certificado, push, correo / replay |
| Dorsal | desafio_dorsal_contadores + numero_bib | secuencia independiente por desafío; idempotente |
| Inventario | inventario_reservas_compra | compromiso al pagar, no al despachar; evitar sobreventa; reembolsos |
| Envío y seguimiento | user_challenges.envio_estado + tracking_number | independiente de la meta y de los km |
| UX 10+ retos | Inicio ya separa en curso, completados, pendientes | vista resumida y filtros; no duplicar tarjetas |
| Medallero | derivar de completados válidos (no medallas despachadas) | no crear tabla por ahora ni confundir medalla física/digital |

## UX 10+ desafíos: solución propuesta
En Inicio, **1 tarjeta protagonista** del desafío activo priorizado por el usuario; debajo `Tus desafíos (N)` con filtros `En curso / Pausados / Completados / Pendientes`, búsqueda, y tarjetas compactas de 2 líneas con % y km. Vista extendida solo al entrar. Mantener una sección breve `Últimas conquistas` y `Ver todas`. No añadir otra tab principal.

**Medallero Korva:** sección secundaria dentro del Perfil, más un acceso desde `Conquistados` en KorvaMundi. Colección digital visual basada en inscripciones completadas, con fecha, medalla, bib y certificado opcional. Mostrar dos estados separados: `Conquistado` y `Medalla física en camino / entregada`. Sin tokens, monedas o sistemas de puntos inventados.

**Gamificación útil, no ruido:** milestones 25/50/75/100, hitos geográficos y relatos genuinos, colección por país, récords personales simples (desafíos terminados y km válidos), insignias por consistencia sin presión de tiempo; rankings voluntarios. Evitar recompensas por comprar sin actividad y evitar comparar ritmos de personas.

## Test de publicación propuesto (en entorno aislado)
1. registrar un piloto con ID y clave única e inactivo; confirmar ausencia de cliente público;
2. purchase mock con un producto y reintentos de webhook; verificar una reserva / una inscripción / un dorsal;
3. recorrer 0,25,50,75,100% con datos simulados vía motores reales; validar sumatoria de todas las fuentes y límites por modalidad;
4. completar una vez, emitir evento, replay, desbloquear álbum; cancelar/reembolsar y comprobar reservas;
5. comprobar Mundi zoom-in/zoom-out en ambos sentidos, sin doble pin;
6. abrir Inicio con 0,1,5,15,50 retos y garantizar rendimiento y navegación.

## No hecho todavía
**No** existe un producto Shopify, dorsal, reserva de inventario ni inscripción real para Capadocia/Santorini. **No** se escribieron filas en Supabase. **No** se implementó aún el UX compacto para 10+ retos ni el medallero. Esos pasos deben hacerse primero con mocks/sandbox y luego aprobación antes de aplicar a producción.
