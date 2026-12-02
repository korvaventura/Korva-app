-- SOLO POSTGRES DESCARTABLE. Esquema reducido para probar atomismo,
-- NO representa el conjunto de triggers, policies ni FKs de produccion.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create table auth.users (
  id uuid primary key,
  email text not null,
  email_confirmed_at timestamptz
);
create table public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text,
  avatar_url text,
  shipping_address jsonb,
  strava_token text,
  garmin_token text,
  created_at timestamp default now(),
  strava_refresh_token text,
  strava_token_expires_at bigint,
  strava_athlete_id bigint,
  push_token text,
  bib_number integer,
  strava_habilitado boolean default false,
  dorsal_url text,
  postal_url text,
  pais varchar
);
create table public.user_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  challenge_id uuid,
  status text,
  km_completed double precision,
  km_base double precision,
  group_id uuid,
  certificado_serial text
);
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  external_id text unique,
  distance_km double precision
);
create table public.invitations (
 id uuid primary key default gen_random_uuid(),
 created_by uuid references public.users(id),
 used_by uuid references public.users(id)
);
create table public.daily_movement (
 id uuid primary key default gen_random_uuid(),
 user_id uuid references public.users(id) on delete cascade
);
create table public.progreso_eventos (
 id uuid primary key default gen_random_uuid(),
 user_id uuid,
 user_challenge_id uuid references public.user_challenges(id) on delete cascade
);
