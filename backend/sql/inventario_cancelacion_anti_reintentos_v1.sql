BEGIN;
CREATE TABLE IF NOT EXISTS public.inventario_ordenes_canceladas(
 pedido_id text PRIMARY KEY, cancelada_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.inventario_ordenes_canceladas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inventario_ordenes_canceladas FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.inventario_ordenes_canceladas TO service_role;
-- Solo extensiones del flujo de inventario; NO altera Shopify ni user_challenges.
CREATE OR REPLACE FUNCTION public.inventario_registrar_reserva_shopify(
 p_pedido text,p_linea text,p_challenge uuid,p_cantidad integer,p_pais text,p_pagado timestamptz
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE v_item uuid;v_dep text;v_id uuid;v_actual public.inventario_reservas_compra%ROWTYPE;
BEGIN
 IF nullif(trim(p_pedido),'') IS NULL OR nullif(trim(p_linea),'') IS NULL
 OR length(p_pedido)>120 OR length(p_linea)>120 THEN
  RAISE EXCEPTION 'Identificador de compra inválido';
 END IF;
 IF p_cantidad IS NULL OR p_cantidad < 1 OR p_cantidad > 10000 THEN
  RAISE EXCEPTION 'Cantidad inválida';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('shopify_order:'||trim(p_pedido),0));
 IF EXISTS(SELECT 1 FROM public.inventario_ordenes_canceladas WHERE pedido_id=trim(p_pedido))
 THEN RETURN NULL; END IF;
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
 RETURN v_actual.id;
END $$;
REVOKE ALL ON FUNCTION public.inventario_registrar_reserva_shopify(text,text,uuid,integer,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.inventario_registrar_reserva_shopify(text,text,uuid,integer,text,timestamptz) TO service_role;
-- Cancellations receive their tombstone before releasing reserved lines.
-- Existing release function is used, then entire transaction commits together.
CREATE OR REPLACE FUNCTION public.inventario_cancelar_orden_shopify(p_pedido text)
RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE v_total integer;
BEGIN
 IF nullif(trim(coalesce(p_pedido,'')),'') IS NULL OR length(p_pedido)>120
 THEN RAISE EXCEPTION 'Pedido inválido'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('shopify_order:'||trim(p_pedido),0));
 INSERT INTO public.inventario_ordenes_canceladas(pedido_id)
 VALUES(trim(p_pedido)) ON CONFLICT(pedido_id) DO NOTHING;
 SELECT public.inventario_liberar_reservas_shopify(
 trim(p_pedido),'cancelacion:'||trim(p_pedido),'[]'::jsonb,true
 ) INTO v_total;
 RETURN v_total;
END $$;
REVOKE ALL ON FUNCTION public.inventario_cancelar_orden_shopify(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.inventario_cancelar_orden_shopify(text) TO service_role;
COMMIT;