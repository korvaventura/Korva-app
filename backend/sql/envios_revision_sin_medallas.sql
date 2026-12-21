-- ============================================================
-- KORVA — Revisión de envíos importados que quedaron SIN medallas vinculadas
-- SOLO LECTURA: no modifica nada. Correr en Supabase → SQL Editor.
-- Contexto: de los 571 envíos importados de la hoja el 19 dic, 109 no tienen fila en envio_medallas.
-- ============================================================

-- 1) Resumen por motivo (una fila por categoría)
with sin as (
  select e.*
  from envios e
  where e.origen = 'sheet'
    and not exists (select 1 from envio_medallas m where m.envio_id = e.id)
),
por_persona as (
  select s.id,
    s.user_id,
    (select count(*) from envios e2 where e2.user_id = s.user_id) as paquetes_de_la_persona,
    (select count(*) from user_challenges uc where uc.user_id = s.user_id) as desafios,
    (select count(*) from user_challenges uc where uc.user_id = s.user_id
       and not exists (select 1 from envio_medallas m where m.user_challenge_id = uc.id)
       and uc.status in ('completed','cargado')) as listos_sin_paquete,
    (select count(*) from user_challenges uc where uc.user_id = s.user_id
       and uc.status = 'cargado' and uc.completed_at >= timestamptz '2026-12-19' - interval '14 days') as cargados_recientes
  from sin s
)
select motivo, count(*) as envios
from (
  select case
    when user_id is null                          then '1. Email que no existe en la app (sin usuario)'
    when desafios = 0                             then '2. Usuario sin desafíos en la app'
    when cargados_recientes > 0                   then '3. Tiene medallas completadas hace poco (excluidas a propósito)'
    when listos_sin_paquete = 0                   then '4. Todas sus medallas ya están en otros paquetes (¿reenvío o duplicado?)'
    else                                               '5. Tiene medallas sin paquete: revisar a mano'
  end as motivo
  from por_persona
) x
group by motivo
order by motivo;

-- 2) Detalle para revisar caso por caso (una fila por envío)
select e.sheet_fila as fila_hoja, e.nombre, e.email, e.pais, e.estado, e.deposito_id, e.tracking_number, e.nota,
       (select count(*) from envios e2 where e2.user_id = e.user_id) as paquetes_de_la_persona,
       (select string_agg(c.title || ' (' || uc.status
                         || case when exists (select 1 from envio_medallas m2 where m2.user_challenge_id = uc.id)
                                 then ', ya en un paquete' else '' end || ')', ' · ' order by uc.completed_at)
          from user_challenges uc
          join challenges c on c.id = uc.challenge_id
         where uc.user_id = e.user_id) as desafios_de_la_persona
from envios e
where e.origen = 'sheet'
  and not exists (select 1 from envio_medallas m where m.envio_id = e.id)
order by e.user_id is null, e.email, e.sheet_fila;

-- 3) Envíos sin usuario: ¿hay alguna cuenta con nombre parecido? (por si usó otro email)
select e.sheet_fila as fila_hoja, e.nombre as nombre_en_hoja, e.email as email_en_hoja,
       u.name as posible_usuario, u.email as email_en_app
from envios e
join users u on lower(u.name) = lower(e.nombre)
where e.origen = 'sheet' and e.user_id is null
order by e.sheet_fila;
