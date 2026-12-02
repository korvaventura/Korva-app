-- BORRADOR STAGING ONLY — NO EJECUTAR EN PRODUCCION.
-- No es una migracion activa. No esta conectado al backend.
-- Requiere auditoria de triggers/funciones y pruebas de rollback/concurrencia en staging.
--
-- La llamada completa a esta funcion es UNA transaccion Postgres.
-- Si hay RAISE EXCEPTION, ninguna de sus escrituras se confirma.
-- Solo usar desde conexion SQL privilegiada despues de validar JWT en backend.
-- NO exponer este esquema en Supabase Data API; NO invocar via RPC publico.

create schema if not exists korva_private;
revoke all on schema korva_private from public, anon, authenticated, service_role;

create or replace function korva_private.vincular_compra_previa_staging(
  p_comprador_id uuid,
  p_auth_user_id uuid
) returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog
as $func$
declare
  v_email text;
  v_auth_email text;
  v_auth_confirmado timestamptz;
  v_comprador public.users%rowtype;
  v_destino public.users%rowtype;
  v_ref record;
  v_encontrado boolean;
  v_inscripciones integer;
  v_actividades integer;
begin
  if p_comprador_id is null or p_auth_user_id is null then
    raise exception 'IDENTIDAD_FALTANTE';
  end if;

  -- Proteccion frente a fusiones concurrentes de la misma pareja de IDs.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'korva:compra:' || least(p_comprador_id::text, p_auth_user_id::text)
      || ':' || greatest(p_comprador_id::text, p_auth_user_id::text), 0
  ));

  -- Corroborar el propietario en Auth, no confiar en email/user_id del body.
  -- El backend DEBE haber autenticado el JWT y haber pasado exclusivamente user.id.
  select lower(btrim(email)), email_confirmed_at
    into v_auth_email, v_auth_confirmado
  from auth.users where id = p_auth_user_id
  for share;
  if v_auth_confirmado is null or v_auth_email is null or v_auth_email = '' then
    raise exception 'AUTH_NO_VERIFICADA';
  end if;

  -- Ambas filas quedan bloqueadas durante la transaccion.
  -- Si la nueva aun no existe en public.users, solo se bloquea la antigua.
  select * into v_comprador from public.users
  where id = p_comprador_id for update;
  select * into v_destino from public.users
  where id = p_auth_user_id for update;

  -- Repeticion segura: la cuenta ya existe y el perfil antiguo fue retirado.
  if not found and p_comprador_id = p_auth_user_id then
    raise exception 'PERFIL_NO_ENCONTRADO';
  end if;
  if p_comprador_id = p_auth_user_id then
    if v_destino.id is null or lower(btrim(v_destino.email)) <> v_auth_email then
      raise exception 'PERFIL_Y_AUTH_NO_COINCIDEN';
    end if;
    return jsonb_build_object('estado', 'YA_VINCULADO', 'inscripciones', 0, 'actividades', 0);
  end if;
  if v_comprador.id is null then
    if v_destino.id is not null and lower(btrim(v_destino.email)) = v_auth_email then
      return jsonb_build_object('estado', 'YA_VINCULADO', 'inscripciones', 0, 'actividades', 0);
    end if;
    raise exception 'COMPRADOR_NO_EXISTE';
  end if;
  if v_destino.id is not null then
    raise exception 'CUENTA_DESTINO_EXISTE_REQUIERE_REVISION';
  end if;
  if lower(btrim(v_comprador.email)) <> v_auth_email then
    raise exception 'EMAIL_COMPRADOR_NO_COINCIDE';
  end if;
  if exists(select 1 from auth.users where id = p_comprador_id) then
    raise exception 'COMPRADOR_ES_OTRA_CUENTA_AUTH';
  end if;

  -- Fail closed: si hay cualquier referencia a ID anterior fuera de las
  -- dos tablas expresamente soportadas, no se hace NINGUNA transferencia.
  -- Incluye Health, Garmin, Strava, GPS, eventos, Shopify, grupos, backups.
  for v_ref in
    select table_name, column_name
    from information_schema.columns
    where table_schema = 'public'
      and data_type = 'uuid'
      and column_name in ('user_id','purchaser_user_id','created_by',
        'used_by','creador_id','group_id')
      and not (table_name = 'activities' and column_name = 'user_id')
      and not (table_name = 'user_challenges' and column_name = 'user_id')
  loop
    execute format('select exists(select 1 from public.%I where %I = $1)',
      v_ref.table_name, v_ref.column_name)
      into v_encontrado using p_comprador_id;
    if v_encontrado then
      raise exception 'REFERENCIA_SIN_MIGRAR: %.%', v_ref.table_name, v_ref.column_name;
    end if;
  end loop;

  -- Evitar semanticas grupales y doble compra que requieran decision humana.
  if exists(select 1 from public.user_challenges
      where user_id = p_comprador_id and group_id is not null) then
    raise exception 'GRUPOS_REQUIEREN_REVISION';
  end if;
  if exists(
    select 1 from public.user_challenges
    where user_id = p_comprador_id and challenge_id is not null
    group by challenge_id having count(*) > 1
  ) then
    raise exception 'COMPRAS_REPETIDAS_REQUIEREN_REVISION';
  end if;

  -- Email UNIQUE es NOT NULL: mover temporalmente el email antiguo en la
  -- misma transaccion antes de insertar destino, evitando colision unica.
  -- Nunca queda visible como estado confirmado a otras transacciones.
  v_email := v_comprador.email;
  update public.users
  set email = 'mergehold+' || p_comprador_id::text || '@korva.invalid'
  where id = p_comprador_id;

  -- Copiar TODOS los campos actuales de perfil sensibles y no sensibles.
  -- La transaccion falla si el esquema cambia incompatiblemente.
  insert into public.users (
    id, email, name, avatar_url, shipping_address, strava_token,
    garmin_token, created_at, strava_refresh_token,
    strava_token_expires_at, strava_athlete_id, push_token,
    bib_number, strava_habilitado, dorsal_url, postal_url, pais
  ) values (
    p_auth_user_id, v_email, v_comprador.name, v_comprador.avatar_url,
    v_comprador.shipping_address, v_comprador.strava_token,
    v_comprador.garmin_token, v_comprador.created_at,
    v_comprador.strava_refresh_token, v_comprador.strava_token_expires_at,
    v_comprador.strava_athlete_id, v_comprador.push_token,
    v_comprador.bib_number, v_comprador.strava_habilitado,
    v_comprador.dorsal_url, v_comprador.postal_url, v_comprador.pais
  );

  update public.user_challenges
  set user_id = p_auth_user_id where user_id = p_comprador_id;
  get diagnostics v_inscripciones = row_count;

  update public.activities
  set user_id = p_auth_user_id where user_id = p_comprador_id;
  get diagnostics v_actividades = row_count;

  -- Los contadores y km de inscripciones se preservan; no se recalculan.
  -- Nunca borrar si queda una referencia sin migrar (p. ej. FK nueva).
  delete from public.users where id = p_comprador_id;
  if not found then
    raise exception 'NO_SE_PUDO_ELIMINAR_PERFIL_ANTERIOR';
  end if;

  return jsonb_build_object('estado','VINCULADO',
    'inscripciones', v_inscripciones, 'actividades',v_actividades);
end;
$func$;

revoke all on function korva_private.vincular_compra_previa_staging(uuid, uuid)
from public, anon, authenticated, service_role;

-- FIN BORRADOR. NO HAY LLAMADA A LA FUNCION.
-- El ejecutor futuro tiene que comprobar acceso al esquema y su rol,
-- habilitarlo solamente para la conexion SQL privada autorizada.
