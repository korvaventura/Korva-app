-- SEGUNDA TIENDA SHOPIFY · PREPARACIÓN (no ejecutar en producción sin revisión).
-- No reescribe filas históricas. La tienda global preserva sus claves numéricas;
-- la tienda AR usa <dominio>:<order.id> en todas las tablas de idempotencia.
BEGIN;
ALTER TABLE public.shopify_orders_procesadas
 ADD COLUMN IF NOT EXISTS shop_domain text;
ALTER TABLE public.shopify_unidades_pendientes
 ADD COLUMN IF NOT EXISTS shop_domain text;
ALTER TABLE public.shopify_inscripcion_reservas
 ADD COLUMN IF NOT EXISTS shop_domain text;
ALTER TABLE public.inventario_reservas_compra
 ADD COLUMN IF NOT EXISTS shop_domain text;

-- Enlaces de origen de inscripciones nuevas: NO migra ni atribuye compras antiguas.
CREATE TABLE IF NOT EXISTS public.shopify_inscripciones_origen (
 order_id text NOT NULL,
 shop_domain text NOT NULL CHECK (shop_domain IN ('rbbe00-bh.myshopify.com','pjdyjk-b0.myshopify.com')),
 challenge_id uuid NOT NULL REFERENCES public.challenges(id),
 user_challenge_id uuid NOT NULL REFERENCES public.user_challenges(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (order_id,challenge_id),
 UNIQUE (user_challenge_id)
);
ALTER TABLE public.shopify_inscripciones_origen ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shopify_inscripciones_origen FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.shopify_inscripciones_origen TO service_role;

-- Una cancelación/reembolso AR queda pendiente de conciliación; nunca se
-- borra por email una inscripción que quizá nació de otra compra.
CREATE TABLE IF NOT EXISTS public.shopify_eventos_revision (
 shop_domain text NOT NULL CHECK (shop_domain IN ('rbbe00-bh.myshopify.com','pjdyjk-b0.myshopify.com')),
 order_id text NOT NULL,
 tipo text NOT NULL CHECK (tipo IN ('cancelled','refund')),
 evento_id text NOT NULL,
 estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','revisado')),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (shop_domain,tipo,evento_id)
);
ALTER TABLE public.shopify_eventos_revision ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shopify_eventos_revision FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.shopify_eventos_revision TO service_role;

-- Nueva RPC con parámetros explícitos para depósito y tienda.
-- Se preserva la firma de 6 argumentos existente para compatibilidad.
CREATE OR REPLACE FUNCTION public.inventario_registrar_reserva_shopify(
 p_pedido text,p_linea text,p_challenge uuid,p_cantidad integer,p_pais text,p_pagado timestamptz,
 p_deposito text,p_tienda text
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE v_item uuid;v_dep text;v_id uuid;v_actual public.inventario_reservas_compra%ROWTYPE;
BEGIN
 IF nullif(trim(coalesce(p_pedido,'')),'') IS NULL
 OR nullif(trim(coalesce(p_linea,'')),'') IS NULL
 OR length(p_pedido)>120 OR length(p_linea)>120 THEN
  RAISE EXCEPTION 'Identificador de compra inválido';
 END IF;
 IF p_cantidad IS NULL OR p_cantidad<1 OR p_cantidad>10000 THEN
  RAISE EXCEPTION 'Cantidad inválida';
 END IF;
 IF p_tienda NOT IN ('rbbe00-bh.myshopify.com','pjdyjk-b0.myshopify.com')
 OR p_tienda IS NULL THEN
  RAISE EXCEPTION 'Tienda no autorizada';
 END IF;
 IF p_tienda='pjdyjk-b0.myshopify.com' AND
    (p_deposito IS DISTINCT FROM 'argentina'
      OR p_pedido NOT LIKE 'pjdyjk-b0.myshopify.com:%') THEN
  RAISE EXCEPTION 'La tienda Argentina requiere depósito argentina y pedido namespaced';
 END IF;
 IF p_tienda='rbbe00-bh.myshopify.com' AND p_deposito IS NOT NULL THEN
  RAISE EXCEPTION 'La tienda global usa selección histórica por país';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('shopify_order:'||trim(p_pedido),0));
 IF EXISTS(SELECT 1 FROM public.inventario_ordenes_canceladas WHERE pedido_id=trim(p_pedido))
 THEN RETURN NULL; END IF;
 SELECT id INTO STRICT v_item FROM public.inventario_items
  WHERE challenge_id=p_challenge AND activo=true;
 v_dep:=CASE
  WHEN p_tienda='pjdyjk-b0.myshopify.com' THEN 'argentina'
  WHEN upper(trim(coalesce(p_pais,''))) IN ('AR','ARGENTINA') THEN 'argentina'
  WHEN nullif(trim(p_pais),'') IS NOT NULL THEN 'china'
  ELSE NULL END;
 INSERT INTO public.inventario_reservas_compra
  (pedido_id,linea_id,challenge_id,item_id,deposito_id,cantidad,pais_envio,fecha_pago,shop_domain)
 VALUES(trim(p_pedido),trim(p_linea),p_challenge,v_item,v_dep,p_cantidad,
        upper(trim(coalesce(p_pais,''))),p_pagado,p_tienda)
 ON CONFLICT(origen,pedido_id,linea_id) DO NOTHING RETURNING id INTO v_id;
 IF v_id IS NOT NULL THEN RETURN v_id; END IF;
 SELECT * INTO STRICT v_actual FROM public.inventario_reservas_compra
 WHERE origen='shopify' AND pedido_id=trim(p_pedido) AND linea_id=trim(p_linea);
 IF v_actual.challenge_id<>p_challenge OR v_actual.cantidad<>p_cantidad
 OR v_actual.deposito_id IS DISTINCT FROM v_dep
 OR (v_actual.shop_domain IS NOT NULL AND v_actual.shop_domain<>p_tienda)
 THEN RAISE EXCEPTION 'Conflicto: reserva distinta para la misma orden y línea';
 END IF;
 RETURN v_actual.id;
END $$;
REVOKE ALL ON FUNCTION public.inventario_registrar_reserva_shopify(text,text,uuid,integer,text,timestamptz,text,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.inventario_registrar_reserva_shopify(text,text,uuid,integer,text,timestamptz,text,text)
 TO service_role;
COMMIT;
