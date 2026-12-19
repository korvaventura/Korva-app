-- Aplicado a mano en Supabase el 19 dic 2026 (SQL Editor). Se guarda acá como referencia.
-- ============================================================
-- KORVA — Tabla de envíos (reemplaza la hoja "Logistica Envios")
-- Correr una sola vez en Supabase → SQL Editor.
-- ============================================================

create table if not exists envios (
  id                      uuid primary key default gen_random_uuid(),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),

  -- Cliente
  user_id                 uuid references users(id) on delete set null,  -- se completa cruzando por email
  email                   text,       -- algunos envíos viejos de la hoja no tienen email
  nombre                  text,
  -- Copia de la dirección usada en ESE envío (si el cliente la cambia después, acá queda la original)
  direccion               jsonb,      -- { direccion, ciudad, codigo_postal, pais, telefono, referencia }
  pais                    text,
  ciudad                  text,

  -- Envío
  estado                  text not null default 'pendiente'
                          check (estado in ('pendiente','cargado','enviado_local','enviado_int','entregado','problema')),
  deposito_id             text check (deposito_id in ('china','argentina','colombia')),
  transportista           text,       -- 'YunExpress', 'Simplifica', etc. Null si no se sabe
  tracking_number         text,       -- solo el número, sin el link de 17track
  tracking_ultima_milla   text,

  -- Fechas
  fecha_despacho          date,         -- cuando salió del depósito (los envíos viejos no la tienen)
  fecha_entrega           date,

  mail_enviado            boolean not null default false,
  nota                    text,

  -- Trazabilidad de la importación
  origen                  text not null default 'admin' check (origen in ('admin','sheet')),
  sheet_fila              integer unique   -- número de fila en la hoja; permite reimportar sin duplicar
);

-- Qué medallas (user_challenges) van en cada paquete
create table if not exists envio_medallas (
  envio_id           uuid not null references envios(id) on delete cascade,
  user_challenge_id  uuid not null references user_challenges(id) on delete cascade,
  primary key (envio_id, user_challenge_id),
  unique (user_challenge_id)   -- una medalla no puede estar en dos envíos
);

create index if not exists envios_email_idx    on envios (lower(email));
create index if not exists envios_estado_idx   on envios (estado);
create index if not exists envios_tracking_idx on envios (tracking_number);
create index if not exists envios_user_idx     on envios (user_id);

-- updated_at automático
create or replace function envios_touch() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists envios_touch on envios;
create trigger envios_touch before update on envios for each row execute function envios_touch();

-- Solo el backend (service role) accede. Sin políticas = nadie más puede leer ni escribir.
alter table envios enable row level security;
alter table envio_medallas enable row level security;
