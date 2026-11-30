-- Reserva única del flujo inicial de inscripción por usuario/desafío.
-- Impide dos inscripciones simultáneas cuando llegan dos pedidos Shopify diferentes.
-- No crea ni cambia user_challenges, km, certificados ni pedidos anteriores.
create table if not exists public.shopify_inscripcion_reservas (
  purchaser_user_id uuid not null references public.users(id),
  challenge_id uuid not null references public.challenges(id),
  order_id text not null,
  created_at timestamptz not null default now(),
  primary key (purchaser_user_id, challenge_id)
);
alter table public.shopify_inscripcion_reservas enable row level security;
revoke all on public.shopify_inscripcion_reservas from anon, authenticated;
