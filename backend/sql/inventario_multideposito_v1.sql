-- KORVA · Inventario multidepósito v1: cero stock inventado, sin descuentos automáticos.
BEGIN;
CREATE TABLE IF NOT EXISTS public.inventario_depositos (
 id text PRIMARY KEY, nombre text NOT NULL, operador text,
 activo boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.inventario_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 medal_code text, challenge_id uuid NOT NULL UNIQUE REFERENCES public.challenges(id),
 nombre text NOT NULL, sku_simplifica text UNIQUE,
 stock_minimo integer NOT NULL DEFAULT 50 CHECK(stock_minimo>=0),
 activo boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS inventario_items_medal_code_uq ON public.inventario_items(lower(medal_code)) WHERE medal_code IS NOT NULL;
CREATE TABLE IF NOT EXISTS public.inventario_movimientos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), item_id uuid NOT NULL REFERENCES public.inventario_items(id),
 deposito_id text NOT NULL REFERENCES public.inventario_depositos(id),
 cantidad integer NOT NULL CHECK(cantidad <> 0),
 motivo text NOT NULL CHECK(motivo IN ('stock_inicial','ingreso','envio','ajuste','conteo','sync_simplifica')),
 user_challenge_id uuid REFERENCES public.user_challenges(id),
 nota text, creado_por text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(motivo <> 'envio' OR (cantidad < 0 AND user_challenge_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS inventario_movimientos_item_dep_idx ON public.inventario_movimientos(item_id,deposito_id);
CREATE UNIQUE INDEX IF NOT EXISTS inventario_movimientos_envio_uq
 ON public.inventario_movimientos(user_challenge_id,item_id) WHERE motivo='envio';
ALTER TABLE public.inventario_depositos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventario_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventario_movimientos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inventario_depositos,public.inventario_items,public.inventario_movimientos FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.inventario_depositos,public.inventario_items,public.inventario_movimientos TO service_role;
INSERT INTO public.inventario_depositos(id,nombre,operador,activo) VALUES
 ('argentina','Argentina','Simplifica / Andreani',true),
 ('china','China','Depósito internacional',true),
 ('colombia','Colombia','Por definir',false)
ON CONFLICT(id) DO NOTHING;
INSERT INTO public.inventario_items(challenge_id,nombre,medal_code,sku_simplifica) VALUES
 ('ae54af78-dc6f-4cf5-af31-2c077ba58048','Fin del Mundo','1001-y','MED-KORVA'),
 ('64442b1d-12b8-4a58-a951-50ea10cb2131','Dubrovnik','1001-ry-002',NULL),
 ('85a362a5-eee7-456d-9027-358d44446004','San Andrés','1001-ry-003',NULL),
 ('881936a8-2282-4b7d-a94d-24a7c796d789','Monte Fuji','1001-ry-004','1001-RY-004'),
 ('54865c93-6b1b-4d2b-8324-71d705133998','Vía Appia',NULL,NULL),
 ('e6424df6-3949-4503-8af0-69408b4b34a2','Camino de Santiago',NULL,NULL)
ON CONFLICT(challenge_id) DO NOTHING;
CREATE OR REPLACE VIEW public.inventario_stock WITH (security_invoker=true) AS
SELECT i.id item_id,i.medal_code,i.nombre,i.stock_minimo,d.id deposito_id,d.activo deposito_activo,
 COALESCE(SUM(m.cantidad),0)::integer stock,
 COALESCE(BOOL_OR(m.motivo IN ('stock_inicial','conteo','sync_simplifica')),false) verificado
FROM public.inventario_items i CROSS JOIN public.inventario_depositos d
LEFT JOIN public.inventario_movimientos m ON m.item_id=i.id AND m.deposito_id=d.id
WHERE i.activo GROUP BY i.id,i.medal_code,i.nombre,i.stock_minimo,d.id,d.activo;
CREATE OR REPLACE VIEW public.inventario_disponible_venta WITH (security_invoker=true) AS
SELECT i.id item_id,i.challenge_id,i.medal_code,i.nombre,i.stock_minimo,
 CASE WHEN bool_and((NOT s.deposito_activo) OR s.verificado)
      THEN COALESCE(sum(s.stock) FILTER (WHERE s.deposito_activo),0)::integer ELSE NULL END stock_total,
 COALESCE(c.comprometidos,0)::integer comprometidos,
 CASE WHEN bool_and((NOT s.deposito_activo) OR s.verificado)
      THEN (COALESCE(sum(s.stock) FILTER (WHERE s.deposito_activo),0)-COALESCE(c.comprometidos,0))::integer ELSE NULL END disponible_venta,
 bool_and((NOT s.deposito_activo) OR s.verificado) stock_verificado
FROM public.inventario_items i JOIN public.inventario_stock s ON s.item_id=i.id
LEFT JOIN (
 SELECT challenge_id,count(*)::integer comprometidos FROM public.user_challenges
 WHERE status IN ('pending','active','paused','completed','cargado') GROUP BY challenge_id
) c ON c.challenge_id=i.challenge_id
WHERE i.activo GROUP BY i.id,i.challenge_id,i.medal_code,i.nombre,i.stock_minimo,c.comprometidos;
REVOKE ALL ON public.inventario_stock,public.inventario_disponible_venta FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.inventario_stock,public.inventario_disponible_venta TO service_role;
COMMIT;