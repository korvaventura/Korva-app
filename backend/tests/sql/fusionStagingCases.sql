-- Ejecutar UNICAMENTE en PostgreSQL de test aislado. Sin datos reales.
\set ON_ERROR_STOP on
create or replace function pg_temp.cargar_fixture()
returns void language plpgsql as $$
begin
  truncate table public.users cascade;
  truncate table auth.users;
  insert into auth.users(id,email,email_confirmed_at) values
   ('22222222-2222-4222-8222-222222222222','CORREDOR@example.invalid',now());
  insert into public.users(id,email,name,bib_number,shipping_address) values
   ('11111111-1111-4111-8111-111111111111','corredor@example.invalid','Comprador Shopify',42,'{"ciudad":"Test"}'::jsonb);
  insert into public.user_challenges(id,user_id,challenge_id,status,km_completed,km_base,certificado_serial) values
   ('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','44444444-4444-4444-8444-444444444444','active',58.5,10.0,'SERIAL-FICTICIO');
  insert into public.activities(id,user_id,external_id,distance_km) values
   ('55555555-5555-4555-8555-555555555555','11111111-1111-4111-8111-111111111111','strava-ficticio-1',48.5);
end;
$$;
-- Caso 1: transaccion completa preserva km, serial, bib, activity external_id.
select pg_temp.cargar_fixture();
do $$
declare r jsonb;
begin
 r := korva_private.vincular_compra_previa_staging(
   '11111111-1111-4111-8111-111111111111',
   '22222222-2222-4222-8222-222222222222');
 if r->>'estado' <> 'VINCULADO' or (r->>'inscripciones')::int <> 1
    or (r->>'actividades')::int <> 1 then raise exception 'CASO_1_RESULTADO'; end if;
 if exists(select 1 from public.users where id='11111111-1111-4111-8111-111111111111') then
   raise exception 'CASO_1_USUARIO_ANTIGUO_SOBREVIVE'; end if;
 if not exists(select 1 from public.users where id='22222222-2222-4222-8222-222222222222'
   and email='corredor@example.invalid' and bib_number=42) then
   raise exception 'CASO_1_PERFIL_NUEVO'; end if;
 if not exists(select 1 from public.user_challenges
   where id='33333333-3333-4333-8333-333333333333' and user_id='22222222-2222-4222-8222-222222222222'
   and km_completed=58.5 and km_base=10 and certificado_serial='SERIAL-FICTICIO') then
   raise exception 'CASO_1_KM_O_CERTIFICADO_PERDIDO'; end if;
 if not exists(select 1 from public.activities
   where id='55555555-5555-4555-8555-555555555555' and user_id='22222222-2222-4222-8222-222222222222'
   and external_id='strava-ficticio-1' and distance_km=48.5) then
   raise exception 'CASO_1_ACTIVIDAD_PERDIDA'; end if;
 raise notice 'OK caso 1: traslado atomico y progreso conservado';
end $$;

-- Caso 2: fallo a mitad en update activities fuerza ROLLBACK completo.
select pg_temp.cargar_fixture();
create or replace function public.rechazar_actividad_test()
returns trigger language plpgsql as $$ begin
 if new.user_id is distinct from old.user_id then
   raise exception 'FALLO_INYECTADO';
 end if;
 return new;
end $$;
create trigger rechazar_actividad_test
before update on public.activities for each row
execute function public.rechazar_actividad_test();
do $$
begin
 begin
   perform korva_private.vincular_compra_previa_staging(
     '11111111-1111-4111-8111-111111111111',
     '22222222-2222-4222-8222-222222222222');
   raise exception 'CASO_2_DEBIO_FALLAR';
 exception when others then
   if SQLERRM <> 'FALLO_INYECTADO' then raise; end if;
 end;
 if (select count(*) from public.users where id='11111111-1111-4111-8111-111111111111'
   and email='corredor@example.invalid') <> 1 then
   raise exception 'CASO_2_ROLLBACK_EMAIL'; end if;
 if exists(select 1 from public.users where id='22222222-2222-4222-8222-222222222222') then
   raise exception 'CASO_2_PERFIL_PARCIAL'; end if;
 if not exists(select 1 from public.user_challenges
   where user_id='11111111-1111-4111-8111-111111111111'
   and km_completed=58.5 and certificado_serial='SERIAL-FICTICIO') then
   raise exception 'CASO_2_ROLLBACK_KM'; end if;
 if not exists(select 1 from public.activities
   where user_id='11111111-1111-4111-8111-111111111111' and distance_km=48.5) then
   raise exception 'CASO_2_ROLLBACK_ACTIVIDAD'; end if;
 raise notice 'OK caso 2: fallo a mitad revierte todos los cambios';
end $$;
drop trigger rechazar_actividad_test on public.activities;
drop function public.rechazar_actividad_test();

-- Caso 3: referencia externa (daily_movement) bloquea sin cambios.
select pg_temp.cargar_fixture();
insert into public.daily_movement(user_id)
values ('11111111-1111-4111-8111-111111111111');
do $$
begin
 begin
   perform korva_private.vincular_compra_previa_staging(
     '11111111-1111-4111-8111-111111111111',
     '22222222-2222-4222-8222-222222222222');
   raise exception 'CASO_3_DEBIO_BLOQUEAR';
 exception when others then
   if SQLERRM not like 'REFERENCIA_SIN_MIGRAR:%' then raise; end if;
 end;
 if exists(select 1 from public.users where id='22222222-2222-4222-8222-222222222222') then
    raise exception 'CASO_3_DESTINO_APARECIO'; end if;
 if (select count(*) from public.daily_movement) <> 1
    or (select count(*) from public.user_challenges where user_id='11111111-1111-4111-8111-111111111111') <> 1 then
    raise exception 'CASO_3_DATOS_ALTERADOS'; end if;
 raise notice 'OK caso 3: referencia no migrada bloqueada';
end $$;

-- Caso 4: Auth sin verificar bloquea sin mutaciones.
select pg_temp.cargar_fixture();
update auth.users set email_confirmed_at=null;
do $$
begin
 begin
   perform korva_private.vincular_compra_previa_staging(
     '11111111-1111-4111-8111-111111111111',
     '22222222-2222-4222-8222-222222222222');
   raise exception 'CASO_4_DEBIO_BLOQUEAR';
 exception when others then
   if SQLERRM <> 'AUTH_NO_VERIFICADA' then raise; end if;
 end;
 if exists(select 1 from public.users where id='22222222-2222-4222-8222-222222222222') then
   raise exception 'CASO_4_DESTINO_APARECIO'; end if;
 if (select count(*) from public.user_challenges where km_completed=58.5) <> 1 then
   raise exception 'CASO_4_PROGRESO_ALTERADO'; end if;
 raise notice 'OK caso 4: correo sin confirmar bloqueado';
end $$;
