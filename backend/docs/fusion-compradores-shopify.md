# Fusión de compradores Shopify — procedimiento seguro de soporte

## Hallazgo 09/12/2026

Las FK de `shopify_inscripcion_reservas` y `shopify_unidades_pendientes`
apuntan a `public.users(id)` con `ON DELETE NO ACTION`. Además
`public.users.email` es UNIQUE: no se puede actualizar el comprador a un
usuario Auth nuevo antes de que exista su fila de perfil.

**No ejecutar los updates secuenciales de la PR inicial**. La RPC
`admin_fusionar_comprador_shopify` crea primero el destino y transfiere
todas las relaciones en una transacción; ante cualquier error hay rollback.

## Seguridad

**Solo operador de soporte, con comprobación independiente de titularidad de compra.**
La coincidencia de correos, el `email_confirmed_at` de Auth y el
`user_id` enviado por el móvil NO son pruebas suficientes. Esta base
parece autoconfirmar correos en el alta. Comprobar el pedido en Shopify y
verificar al titular por un canal confiable antes de fusionar.

La función rechaza IDs nulos/iguales, destino preexistente y correo Auth
diferente; tiene EXECUTE revocado a PUBLIC, anon y authenticated, y concedido
solo a service_role. No incorporarla a `/usuarios/perfil` legacy.
No agregar ningún token `service_role` al frontend.

## Uso de soporte (solo casos verificados)

1. Identificar y comprobar la compra y el usuario de Auth correcto.
2. Verificar que el perfil destino no existe; si existe, no usar esta función:
   se necesita un procedimiento de combinación específico.
3. Tomar nota de reservas, actividades, progreso, dorsal y dirección iniciales.
4. Ejecutar desde el entorno administrativo con permisos privilegiados:

```sql
select public.admin_fusionar_comprador_shopify(
  'UUID_DEL_PERFIL_COMPRADOR'::uuid,
  'UUID_DEL_USUARIO_AUTH'::uuid
);
```

5. Comprobar el JSON de retorno, los desafíos del destino, ambas tablas de
   inventario, domicilio y que el origen no exista.
6. Pedir al cliente cerrar y volver a iniciar sesión.

**No llamar desde un endpoint de usuario sin autenticación y prueba de compra.**

## Auditoría de posibles fusiones pendientes (para el informe semanal)

```sql
select a.id as auth_id, a.email, a.created_at,
       comprador.id as perfil_comprador_id
from auth.users a
join public.users comprador
  on lower(trim(comprador.email)) = lower(trim(a.email))
 and comprador.id <> a.id
left join public.users perfil_real on perfil_real.id = a.id
where a.created_at >= now() - interval '14 days'
  and perfil_real.id is null
order by a.created_at desc;
```

Es una detección parcial (no identifica todos los posibles fallos). Revisar
también las alertas de `fusion_fallida` y los usuarios sin perfil, sin
asumir que cada coincidencia de email autoriza una transferencia.

## Pendiente antes de automatizar

Desarrollar prueba de control del email/pedido en el registro y migrar el alta
de móvil a un endpoint con identidad autenticada. Esto se programa junto con
la próxima build, no requiere cambiar la UX hoy.
