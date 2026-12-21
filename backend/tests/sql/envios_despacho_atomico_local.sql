-- Prueba local (NO correr en Supabase) de envios_registrar_despacho.
-- Se ejecutó sobre un Postgres local con los SQL de inventario del repo cargados en orden
-- (multideposito, reservas_compra, liberaciones, cancelacion, logistica_independiente, provisionales_v2,
--  grupos_v3, reembolsos_v4, vista_reservas_v2, altas_manuales, conteos) + envios_v1 + envios_v2.
-- Casos: destinatario ajeno (falla), falla al crear el paquete (no queda NADA despachado),
-- grupo de 2 personas, medalla repetida (falla), flujo viejo con y sin despacho previo.
\set ON_ERROR_STOP 0
\pset footer off
insert into users(id,name,email,shipping_address) values
 ('aaaaaaaa-0000-4000-8000-000000000001','Prueba Compradora','PRUEBA1@ejemplo.invalid','{"nombre":"Compradora Ficticia","direccion":"Calle Falsa 123","ciudad":"Lima","pais":"Perú (+51)","telefono":"000","x":"ignorar"}'),
 ('aaaaaaaa-0000-4000-8000-000000000002','Prueba Invitada','prueba2@ejemplo.invalid',null);
insert into user_challenges(id,user_id,challenge_id,status) values
 ('bbbbbbbb-0000-4000-8000-000000000001','aaaaaaaa-0000-4000-8000-000000000001','ae54af78-dc6f-4cf5-af31-2c077ba58048','cargado'),
 ('bbbbbbbb-0000-4000-8000-000000000002','aaaaaaaa-0000-4000-8000-000000000002','ae54af78-dc6f-4cf5-af31-2c077ba58048','completed'),
 ('bbbbbbbb-0000-4000-8000-000000000003','aaaaaaaa-0000-4000-8000-000000000001','ae54af78-dc6f-4cf5-af31-2c077ba58048','cargado');

\echo '--- D) destinatario que no está en el paquete: falla'
select envios_registrar_despacho(array['bbbbbbbb-0000-4000-8000-000000000002']::uuid[],'aaaaaaaa-0000-4000-8000-000000000001','T-D');

\echo '--- B) falla al crear el paquete (trigger que rompe) → no debe quedar NADA despachado'
create function romper() returns trigger language plpgsql as $$ begin raise exception 'falla simulada'; end $$;
create trigger romper before insert on envios for each row execute function romper();
select envios_registrar_despacho(array['bbbbbbbb-0000-4000-8000-000000000003']::uuid[],'aaaaaaaa-0000-4000-8000-000000000001','T-B','china');
drop trigger romper on envios;
select 'B check' as caso, status, envio_estado, tracking_number from user_challenges where id='bbbbbbbb-0000-4000-8000-000000000003';
select 'B envios' as caso, count(*) from envios;

\echo '--- A) grupo de 2 personas, recibe la compradora'
select envios_registrar_despacho(array['bbbbbbbb-0000-4000-8000-000000000001','bbbbbbbb-0000-4000-8000-000000000002']::uuid[],
  'aaaaaaaa-0000-4000-8000-000000000001',' YT-A ','china','YunExpress',null,'2026-12-22','prueba','test') as envio;
select 'A ucs' caso, id, status, envio_estado, tracking_number from user_challenges where id in ('bbbbbbbb-0000-4000-8000-000000000001','bbbbbbbb-0000-4000-8000-000000000002') order by id;
select 'A envio' caso, email, nombre, pais, ciudad, estado, deposito_id, tracking_number, fecha_despacho, direccion from envios;
select 'A medallas' caso, count(*) from envio_medallas;

\echo '--- C) repetir la misma medalla: falla y no cambia nada'
select envios_registrar_despacho(array['bbbbbbbb-0000-4000-8000-000000000001']::uuid[],'aaaaaaaa-0000-4000-8000-000000000001','T-C');
select 'C envios' caso, count(*) from envios;

\echo '--- E) flujo viejo: medalla ya despachada por su propio RPC, solo agrega el paquete'
select inventario_registrar_grupo_logistica(array['bbbbbbbb-0000-4000-8000-000000000003']::uuid[],'T-E','viejo');
update user_challenges set status='shipped' where id='bbbbbbbb-0000-4000-8000-000000000003';
select envios_registrar_despacho(array['bbbbbbbb-0000-4000-8000-000000000003']::uuid[],'aaaaaaaa-0000-4000-8000-000000000001','T-E',p_registrar_inventario=>false) is not null as e_ok;
select 'E envios' caso, count(*) from envios;
\echo '--- E2) flujo viejo con medalla NO despachada: falla'
insert into user_challenges(id,user_id,challenge_id,status) values ('bbbbbbbb-0000-4000-8000-000000000004','aaaaaaaa-0000-4000-8000-000000000002','ae54af78-dc6f-4cf5-af31-2c077ba58048','completed');
select envios_registrar_despacho(array['bbbbbbbb-0000-4000-8000-000000000004']::uuid[],'aaaaaaaa-0000-4000-8000-000000000002','T-E2',p_registrar_inventario=>false);
