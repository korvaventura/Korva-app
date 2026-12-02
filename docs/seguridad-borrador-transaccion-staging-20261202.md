# Borrador SQL para staging: vincular compra previa sin perder registros

Estado: **BORRADOR NO EJECUTADO / NO APTO PARA DESPLIEGUE**.
Archivo: `docs/sql/vincular_compra_previa_STAGING_ONLY.sql`.

## Comprobaciones realizadas
- Inspeccion del esquema de Supabase de Korva por metadatos solamente; cero cambios ni lectura de clientes.
- Hay referencias `users.id` con ON DELETE CASCADE (actividades, movimiento diario, miembros sociales), NO ACTION (invitaciones, compras adicionales) y SET NULL (creador de grupo).
- Hay referencias `user_id` sin FK desde Garmin, Strava, GPS, rutas libres, Salud, progreso y backups. Ignorarlas podria dejar registros asociados al usuario viejo.
- El SQL bloquea cualquier referencia fuera de `activities.user_id` y `user_challenges.user_id` y no admite grupos, compras repetidas, perfil destino existente ni comprador que tenga su propio Auth.
- La comprobacion contra `auth.users` es una defensa adicional, no reemplaza validacion JWT en backend.

## Limites del borrador
- Su invocacion solo podria hacerse mediante conexion SQL privilegiada del servidor, NO por supabase-js RPC publica.
- No hay entorno staging ni servidor PostgreSQL local en este turno; no se ha compilado ni ejecutado SQL, ni comprobado triggers, permisos, race conditions ni rollback reales.
- El esquema privado y REVOKE son parte del diseño, pero antes de cualquier aplicacion se deben inspeccionar grants por defecto, roles, search_path y superficies de exposicion.
- La comprobacion dinamica considera columnas UUID de nombre user_id, purchaser_user_id, created_by, used_by, creador_id, group_id. Aun falta auditar triggers, conexiones de otros esquemas, JSON y columnas con otros nombres.
- La funcion conserva los campos actuales de perfil y solo permite caso simple sin perfil en public.users para el Auth destino. No sustituye flujos legacy.
- **NUNCA ejecutar en produccion sin un plan de rollback, pruebas y autorizacion expresa.**

## Pruebas pendientes para staging
1. Crear proyecto separado con datos 100% sinteticos y Auth de prueba.
2. Auditar tablas triggers y funciones, especialmente inserciones/updates/deletes en users, activities, user_challenges y correos.
3. Verificar SQL en transaccion con fallo inyectado a mitad; confirmar rollback perfecto (incluye tokens, progresos y certificados).
4. Verificar caso valido y casos bloqueados, dos llamadas concurrentes, reintento idempotente, grupos, compras repetidas, invitaciones, publicaciones de GPS y certificados.
5. Verificar backend valida JWT con Supabase Auth y no permite ID arbitrario.
6. Repetir la suite completa del backend y app instalada antes de dar acceso a usuarios.

No montado en backend/index.js; no desplegado en Railway. La migracion no se ha aplicado.
