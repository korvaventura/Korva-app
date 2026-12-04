-- Reservas por unidad de compra Shopify, SIN contabilizar historial anterior.
-- El inventario físico se mantiene en inventario_movimientos; este registro NO descuenta stock.
BEGIN;
CREATE TABLE IF NOT EXISTS public.inventario_reservas_compra(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 origen text NOT NULL DEFAULT 'shopify' CHECK (origen IN ('shopify','manual')),
 pedido_id text NOT NULL,
 linea_id text NOT NULL,
 challenge_id uuid NOT NULL REFERENCES public.challenges(id),
 item_id uuid NOT NULL REFERENCES public.inventario_items(id),
 deposito_id text REFERENCES public.inventario_depositos(id),
 cantidad integer NOT NULL CHECK (cantidad > 0 AND cantidad <= 10000),
 estado text NOT NULL DEFAULT 'reservada'
   CHECK(estado IN ('reservada','liberada','despachada')),
 pais_envio text,
 fecha_pago timestamptz,
 fecha_reserva timestamptz NOT NULL DEFAULT now(),
 actualizada_at timestamptz NOT NULL DEFAULT now(),
 nota text,
 UNIQUE(origen,pedido_id,linea_id)
);
CREATE INDEX IF NOT EXISTS inventario_reservas_compra_estado_idx
 ON public.inventario_reservas_compra(item_id,deposito_id,estado);
ALTER TABLE public.inventario_reservas_compra ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inventario_reservas_compra FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.inventario_reservas_compra TO service_role;
CREATE OR REPLACE FUNCTION public.inventario_registrar_reserva_shopify(
 p_pedido text,p_linea text,p_challenge uuid,p_cantidad integer,p_pais text,p_pagado timestamptz
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE v_item uuid; v_dep text; v_id uuid; v_actual public.inventario_reservas_compra%ROWTYPE;
BEGIN
 IF nullif(trim(p_pedido),'') IS NULL OR nullif(trim(p_linea),'') IS NULL
 OR length(p_pedido)>120 OR length(p_linea)>120 THEN
  RAISE EXCEPTION 'Identificador de compra inválido';
 END IF;
 IF p_cantidad IS NULL OR p_cantidad < 1 OR p_cantidad > 10000 THEN
  RAISE EXCEPTION 'Cantidad inválida';
 END IF;
 SELECT id INTO STRICT v_item FROM public.inventario_items
   WHERE challenge_id=p_challenge AND activo=true;
 v_dep:=CASE WHEN upper(trim(coalesce(p_pais,''))) IN ('AR','ARGENTINA') THEN 'argentina'
             WHEN nullif(trim(p_pais),'') IS NOT NULL THEN 'china'
             ELSE NULL END;
 INSERT INTO public.inventario_reservas_compra
   (pedido_id,linea_id,challenge_id,item_id,deposito_id,cantidad,pais_envio,fecha_pago)
 VALUES(trim(p_pedido),trim(p_linea),p_challenge,v_item,v_dep,p_cantidad,upper(trim(coalesce(p_pais,''))),p_pagado)
 ON CONFLICT(origen,pedido_id,linea_id) DO NOTHING RETURNING id INTO v_id;
 IF v_id IS NOT NULL THEN RETURN v_id; END IF;
 SELECT * INTO STRICT v_actual FROM public.inventario_reservas_compra
  WHERE origen='shopify' AND pedido_id=trim(p_pedido) AND linea_id=trim(p_linea);
 IF v_actual.challenge_id<>p_challenge OR v_actual.cantidad<>p_cantidad THEN
   RAISE EXCEPTION 'Conflicto: orden Shopify registrada con otra cantidad o desafío';
 END IF;
 -- No reabrir reservas canceladas ni despachadas ante reintentos de Shopify.
 RETURN v_actual.id;
END $$;
REVOKE ALL ON FUNCTION public.inventario_registrar_reserva_shopify(text,text,uuid,integer,text,timestamptz)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.inventario_registrar_reserva_shopify(text,text,uuid,integer,text,timestamptz)
 TO service_role;

CREATE OR REPLACE VIEW public.inventario_reservas_nuevas WITH (security_invoker=true) AS
 SELECT i.id item_id,i.challenge_id,i.nombre,r.deposito_id,
 SUM(r.cantidad)::integer unidades_reservadas,COUNT(*)::integer lineas_compradas
 FROM public.inventario_reservas_compra r
 JOIN public.inventario_items i ON i.id=r.item_id
 WHERE r.estado='reservada'
 GROUP BY i.id,i.challenge_id,i.nombre,r.deposito_id;
REVOKE ALL ON public.inventario_reservas_nuevas FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.inventario_reservas_nuevas TO service_role;
COMMIT;