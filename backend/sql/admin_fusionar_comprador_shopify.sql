-- Herramienta de soporte: fusión COMPLETA y ATÓMICA de un comprador Shopify
-- en un usuario de Auth. No ejecutar sin comprobar la compra y titularidad fuera
-- de este procedimiento. No se invoca desde /usuarios/perfil (legacy público).
-- Una sola llamada PostgreSQL: cualquier fallo revierte todo.
create or replace function public.admin_fusionar_comprador_shopify(
  p_usuario_compra uuid,
  p_usuario_auth uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_compra public.users%rowtype;
  v_email_auth text;
  v_reservas integer;
  v_pendientes integer;
begin
  if p_usuario_compra is null or p_usuario_auth is null
    or p_usuario_compra = p_usuario_auth then
    raise exception 'IDs de usuario invalidos';
  end if;

  -- Aislar fusiones simultáneas y bloquear el perfil origen.
  select * into v_compra from public.users
    where id = p_usuario_compra for update;
  if not found then
    raise exception 'Perfil de compra no encontrado';
  end if;
  if exists (select 1 from public.users where id = p_usuario_auth) then
    raise exception 'El perfil destino ya existe: fusion manual especifica requerida';
  end if;

  -- Asegura que el destino sea un usuario real de Auth del mismo correo.
  -- NO prueba titularidad de la compra: eso debe verificarlo el operador.
  select lower(trim(email)) into v_email_auth
    from auth.users where id = p_usuario_auth;
  if v_email_auth is null or v_email_auth <> lower(trim(v_compra.email)) then
    raise exception 'Identidad de Auth y correo del comprador no coinciden';
  end if;

  -- Liberar UNIQUE(email) sin borrar el origen ni sus referencias.
  update public.users
    set email = 'fusionado-' || p_usuario_compra::text || '@internal.invalid'
    where id = p_usuario_compra;

  -- Preservar los campos del perfil de compra, cambiando solo ID y email.
  insert into public.users
    select * from pg_catalog.jsonb_populate_record(
      null::public.users,
      pg_catalog.to_jsonb(v_compra)
        || pg_catalog.jsonb_build_object('id', p_usuario_auth, 'email', v_email_auth)
    );

  -- Todas las referencias se mueven dentro de la misma transacción.
  update public.shopify_inscripcion_reservas
    set purchaser_user_id = p_usuario_auth
    where purchaser_user_id = p_usuario_compra;
  get diagnostics v_reservas = row_count;

  update public.shopify_unidades_pendientes
    set purchaser_user_id = p_usuario_auth
    where purchaser_user_id = p_usuario_compra;
  get diagnostics v_pendientes = row_count;

  update public.user_challenges set user_id = p_usuario_auth
    where user_id = p_usuario_compra;
  update public.user_challenges set group_id = p_usuario_auth
    where group_id = p_usuario_compra;
  update public.activities set user_id = p_usuario_auth
    where user_id = p_usuario_compra;
  update public.daily_movement set user_id = p_usuario_auth
    where user_id = p_usuario_compra;
  update public.social_group_members set user_id = p_usuario_auth
    where user_id = p_usuario_compra;
  update public.social_groups set creador_id = p_usuario_auth
    where creador_id = p_usuario_compra;
  update public.invitations set created_by = p_usuario_auth
    where created_by = p_usuario_compra;
  update public.invitations set used_by = p_usuario_auth
    where used_by = p_usuario_compra;

  delete from public.users where id = p_usuario_compra;
  if not found then raise exception 'No se pudo retirar el perfil de compra'; end if;

  return pg_catalog.jsonb_build_object(
    'resultado', 'fusionado',
    'usuario_destino', p_usuario_auth,
    'reservas_trasladadas', v_reservas,
    'pendientes_trasladados', v_pendientes
  );
end;
$$;

revoke all on function public.admin_fusionar_comprador_shopify(uuid,uuid)
  from public, anon, authenticated;
grant execute on function public.admin_fusionar_comprador_shopify(uuid,uuid)
  to service_role;

comment on function public.admin_fusionar_comprador_shopify(uuid,uuid)
  is 'OPERACION PRIVILEGIADA DE SOPORTE. Verificar titularidad de compra antes de invocar. No usar desde endpoint cliente.';
