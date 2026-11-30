-- Derechos de compra adicionales: NO son inscripciones ni generan progreso/certificados.
-- Una unidad por línea de orden (cantidad total pendiente). UNIQUE permite reintentos idempotentes.
create table if not exists public.shopify_unidades_pendientes (
  id uuid primary key default gen_random_uuid(),
  order_id text not null,
  order_number text,
  line_item_key text not null,
  purchaser_user_id uuid not null references public.users(id),
  challenge_id uuid not null references public.challenges(id),
  quantity integer not null check (quantity > 0),
  estado text not null default 'pendiente_asignacion' check (estado in ('pendiente_asignacion','asignado','cancelado')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, line_item_key)
);
create index if not exists shopify_unidades_pendientes_pendientes_idx
  on public.shopify_unidades_pendientes (created_at)
  where estado = 'pendiente_asignacion';
alter table public.shopify_unidades_pendientes enable row level security;
-- Sin políticas públicas: acceso exclusivo desde backend mediante service role.
revoke all on public.shopify_unidades_pendientes from anon, authenticated;
