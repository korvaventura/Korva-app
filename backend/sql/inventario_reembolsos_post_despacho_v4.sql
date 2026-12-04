BEGIN;
-- No devolver al disponible unidades despachadas ante cancelaciones/reembolsos.
CREATE OR REPLACE FUNCTION public.inventario_liberar_reservas_shopify(p_pedido text, p_evento text, p_lineas jsonb, p_cancelar boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE r record; v_linea record; v_evento text; v_id text;
 v_cantidad integer; v_liberar integer; v_total integer:=0;
BEGIN
 IF NULLIF(trim(coalesce(p_pedido,'')),'') IS NULL
 OR NULLIF(trim(coalesce(p_evento,'')),'') IS NULL
 OR length(p_pedido)>120 OR length(p_evento)>120 THEN RAISE EXCEPTION 'Pedido o evento inválido'; END IF;
 IF p_cancelar THEN
  FOR r IN SELECT id,linea_id,cantidad,cantidad_liberada,cantidad_despachada,estado
    FROM public.inventario_reservas_compra
    WHERE origen='shopify' AND pedido_id=p_pedido
    ORDER BY linea_id FOR UPDATE LOOP
    v_liberar:=CASE WHEN r.estado='reservada' THEN r.cantidad-r.cantidad_liberada-r.cantidad_despachada ELSE 0 END;
    IF v_liberar>0 THEN
      UPDATE public.inventario_reservas_compra
       SET cantidad_liberada=cantidad-cantidad_despachada,estado=CASE WHEN cantidad_despachada>0 THEN 'despachada' ELSE 'liberada' END,actualizada_at=now()
       WHERE id=r.id;
      v_total:=v_total+v_liberar;
    END IF;
  END LOOP;
 ELSE
  IF p_lineas IS NULL OR jsonb_typeof(p_lineas)<>'array' THEN
    RAISE EXCEPTION 'Líneas de reembolso inválidas'; END IF;
  FOR r IN SELECT value FROM jsonb_array_elements(p_lineas) LOOP
    IF nullif(trim(coalesce(r.value->>'linea_id','')),'') IS NULL THEN
      RAISE EXCEPTION 'Línea de reembolso sin ID'; END IF;
    IF coalesce(r.value->>'cantidad','') !~ '^[0-9]{1,5}$' THEN
      RAISE EXCEPTION 'Cantidad de reembolso inválida'; END IF;
    v_cantidad:=(r.value->>'cantidad')::integer;
    IF v_cantidad<1 THEN RAISE EXCEPTION 'Cantidad de reembolso debe ser positiva'; END IF;

    SELECT id,linea_id,cantidad,cantidad_liberada,cantidad_despachada,estado INTO v_linea
      FROM public.inventario_reservas_compra
      WHERE origen='shopify' AND pedido_id=p_pedido AND linea_id=r.value->>'linea_id'
      FOR UPDATE;
    IF NOT FOUND THEN CONTINUE; END IF;

    -- Idempotencia por ID real de reembolso y línea comprada.
    INSERT INTO public.inventario_eventos_liberacion(evento_id,pedido_id,linea_id,cantidad)
     VALUES(p_evento,p_pedido,v_linea.linea_id,v_cantidad)
     ON CONFLICT DO NOTHING RETURNING linea_id INTO v_id;
    IF NOT FOUND THEN CONTINUE; END IF;

    v_liberar:=CASE WHEN v_linea.estado='reservada'
      THEN LEAST(v_cantidad,v_linea.cantidad-v_linea.cantidad_liberada-v_linea.cantidad_despachada) ELSE 0 END;
    IF v_liberar>0 THEN
      UPDATE public.inventario_reservas_compra SET
        cantidad_liberada=cantidad_liberada+v_liberar,
        estado=CASE WHEN cantidad_liberada+v_liberar+cantidad_despachada>=cantidad THEN CASE WHEN cantidad_despachada>0 THEN 'despachada' ELSE 'liberada' END ELSE 'reservada' END,
        actualizada_at=now()
      WHERE id=v_linea.id;
      v_total:=v_total+v_liberar;
    END IF;
  END LOOP;
 END IF;
 RETURN v_total;
END $function$
;
COMMIT;