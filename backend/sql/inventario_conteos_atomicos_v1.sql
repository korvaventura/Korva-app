-- Registro de conteos verificados y actualización atómica por depósito.
BEGIN;
CREATE TABLE IF NOT EXISTS public.inventario_validaciones(
 item_id uuid NOT NULL REFERENCES public.inventario_items(id),
 deposito_id text NOT NULL REFERENCES public.inventario_depositos(id),
 confirmado_at timestamptz NOT NULL DEFAULT now(),
 confirmado_por text NOT NULL,
 PRIMARY KEY(item_id,deposito_id)
);
ALTER TABLE public.inventario_validaciones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inventario_validaciones FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.inventario_validaciones TO service_role;

CREATE OR REPLACE VIEW public.inventario_stock WITH (security_invoker=true) AS
SELECT i.id item_id,i.medal_code,i.nombre,i.stock_minimo,d.id deposito_id,d.activo deposito_activo,
 COALESCE(SUM(m.cantidad),0)::integer stock, (v.item_id IS NOT NULL) verificado
FROM public.inventario_items i CROSS JOIN public.inventario_depositos d
LEFT JOIN public.inventario_movimientos m ON m.item_id=i.id AND m.deposito_id=d.id
LEFT JOIN public.inventario_validaciones v ON v.item_id=i.id AND v.deposito_id=d.id
WHERE i.activo GROUP BY i.id,i.medal_code,i.nombre,i.stock_minimo,d.id,d.activo,v.item_id;

CREATE OR REPLACE FUNCTION public.inventario_aplicar_cambio(
 p_item uuid,p_deposito text,p_tipo text,p_valor integer,p_nota text,p_autor text
) RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE v_actual integer; v_delta integer; v_activo boolean; v_existe boolean;
BEGIN
 IF p_item IS NULL OR p_deposito IS NULL OR p_valor IS NULL THEN
  RAISE EXCEPTION 'Faltan datos del movimiento';
 END IF;
 IF p_tipo NOT IN ('ingreso','ajuste','conteo','sync_simplifica') THEN
  RAISE EXCEPTION 'Tipo de movimiento no permitido';
 END IF;
 IF NULLIF(trim(p_nota),'') IS NULL OR NULLIF(trim(p_autor),'') IS NULL THEN
  RAISE EXCEPTION 'Nota y autor son obligatorios';
 END IF;
 SELECT activo INTO v_activo FROM public.inventario_depositos WHERE id=p_deposito;
 IF NOT FOUND OR NOT v_activo THEN RAISE EXCEPTION 'Depósito no activo'; END IF;
 PERFORM 1 FROM public.inventario_items WHERE id=p_item AND activo=true;
 IF NOT FOUND THEN RAISE EXCEPTION 'Medalla no encontrada'; END IF;
 -- Lock transaccional: conteos simultáneos nunca usan un saldo obsoleto.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_item::text||':'||p_deposito,0));
 SELECT COALESCE(sum(cantidad),0)::integer INTO v_actual
 FROM public.inventario_movimientos WHERE item_id=p_item AND deposito_id=p_deposito;
 IF p_tipo='ingreso' AND p_valor<=0 THEN RAISE EXCEPTION 'Ingreso debe ser positivo'; END IF;
 IF p_tipo='ajuste' AND p_valor=0 THEN RAISE EXCEPTION 'Ajuste no puede ser cero'; END IF;
 IF p_tipo IN ('conteo','sync_simplifica') AND p_valor<0 THEN
  RAISE EXCEPTION 'Conteo no puede ser negativo';
 END IF;
 v_delta:=CASE WHEN p_tipo IN ('conteo','sync_simplifica') THEN p_valor-v_actual ELSE p_valor END;
 IF v_actual+v_delta < 0 THEN RAISE EXCEPTION 'No se permite stock negativo'; END IF;
 IF v_delta<>0 THEN
  INSERT INTO public.inventario_movimientos(item_id,deposito_id,cantidad,motivo,nota,creado_por)
  VALUES(p_item,p_deposito,v_delta,p_tipo,trim(p_nota),trim(p_autor));
 END IF;
 IF p_tipo IN ('conteo','sync_simplifica') THEN
  INSERT INTO public.inventario_validaciones(item_id,deposito_id,confirmado_por)
  VALUES(p_item,p_deposito,trim(p_autor))
  ON CONFLICT(item_id,deposito_id) DO UPDATE SET
    confirmado_at=now(),confirmado_por=excluded.confirmado_por;
 END IF;
 RETURN v_delta;
END $$;
REVOKE ALL ON FUNCTION public.inventario_aplicar_cambio(uuid,text,text,integer,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.inventario_aplicar_cambio(uuid,text,text,integer,text,text) TO service_role;
COMMIT;