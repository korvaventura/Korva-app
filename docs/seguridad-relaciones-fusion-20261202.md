# Vinculacion de compras anteriores: inventario de dependencias y puerta de seguridad

## Evidencia del esquema actual (solo lectura, 2026-12-02)
`public.users.id` es referenciado por estas FK en `public`:
- `activities.user_id`
- `invitations.created_by`, `invitations.used_by`
- `social_groups.creador_id`
- `social_group_members.user_id`
- `daily_movement.user_id`
- `shopify_unidades_pendientes.purchaser_user_id`
- `shopify_inscripcion_reservas.purchaser_user_id`

`user_challenges.user_id` y `user_challenges.group_id` deben ser considerados por su uso aplicativo incluso cuando no figuran entre las FK de `users`. Otras referencias sin FK pueden existir y deben auditarse antes de desarrollar la transaccion.

## Problemas del flujo actual
El POST legacy `/usuarios/perfil` puede trasladar `user_challenges` y `activities`, limpiar algunas referencias de `invitations` y borrar el usuario comprador. No valida identidad usando JWT. El registro de la app llama a este endpoint inmediatamente despues de `auth.signUp`; Auth puede devolver `session=null` mientras el correo no esta verificado.

## Lo agregado a la rama de seguridad
`backend/lib/diagnosticarVinculacionCompra.js` es una **prevalidacion pura**. Requiere identidad Auth verificada, emails coincidentes y que se haya auditado cada tabla del inventario. Si existe una referencia en otra tabla para la cual aun no hay migracion definida, bloquea. No puede autorizar por si misma una operacion de base: `PREVALIDACION_SOLAMENTE` no significa permiso de fusion.

`backend/tests/diagnosticarVinculacionCompra.test.js` prueba correo, identidad, relaciones faltantes, referencias sin tratar y preservacion de datos, sin red. Hasta ejecutarse, no se declaran aprobadas.

## Pendientes para implementar en staging
1. Auditar refs con y sin FK del esquema incluyendo triggers, Auth, `progreso_eventos`, `gps_routes`, Garmin, vinculacion de Strava, compras y certificados.
2. Diseñar una funcion SQL en esquema no expuesto, permisos solo server-side, con bloqueo por par de IDs + email normalizado. No SECURITY DEFINER callable por cliente anon.
3. Comprobar usuario Auth verificado en backend con getUser(token) y vincular exclusivamente a su ID/email (no al body).
4. Validar ambas cuentas + ausencia de conflictos + progresos y certificados completos.
5. Aplicar todos los cambios en la misma transaccion o hacer ROLLBACK. Repeticion idempotente.
6. Pruebas de concurrencia y rollback en **proyecto Supabase de staging** completamente separado.
7. Migracion progresiva de apps existentes sin cortar el POST legacy antes de contar con adopcion/compatibilidad.

**Nada implementado, aplicado ni desplegado en Supabase/Railway productivos.** Nunca ejecutar script de fusion en base live sin plan y aprobacion expresos.
