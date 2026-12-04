BEGIN;
-- No altera ningún registro histórico. Estado deportivo y logística separados.
ALTER TABLE public.user_challenges
 ADD COLUMN IF NOT EXISTS envio_estado text,
 ADD COLUMN IF NOT EXISTS envio_generado_at timestamptz,
 ADD COLUMN IF NOT EXISTS envio_despachado_at timestamptz,
 ADD COLUMN IF NOT EXISTS envio_registrado_por text,
 ADD COLUMN IF NOT EXISTS envio_nota text;
ALTER TABLE public.user_challenges DROP CONSTRAINT IF EXISTS user_challenges_envio_estado_check;
ALTER TABLE public.user_challenges ADD CONSTRAINT user_challenges_envio_estado_check
 CHECK(envio_estado IS NULL OR envio_estado IN ('generado','despachado'));

-- Una compra Shopify puede contener varias unidades que se despachan por separado.
ALTER TABLE public.inventario_reservas_compra
 ADD COLUMN IF NOT EXISTS cantidad_despachada integer NOT NULL DEFAULT 0;
ALTER TABLE public.inventario_reservas_compra DROP CONSTRAINT IF EXISTS inventario_reserva_saldos_validos;
ALTER TABLE public.inventario_reservas_compra ADD CONSTRAINT inventario_reserva_saldos_validos
 CHECK(cantidad_despachada>=0 AND cantidad_despachada+cantidad_liberada<=cantidad);
-- Una inscripción despacha como máximo una unidad del stock en flujo ordinario.
-- Los reenvíos especiales requieren un ajuste de stock nuevo y explícito.
CREATE UNIQUE INDEX IF NOT EXISTS inventario_envio_unico_por_inscripcion
 ON public.inventario_movimientos(user_challenge_id)
 WHERE motivo='envio' AND user_challenge_id IS NOT NULL;

CREATE OR REPLACE VIEW public.inventario_reservas_nuevas WITH (security_invoker=true) AS
 SELECT i.id item_id,i.challenge_id,i.nombre,r.deposito_id,
 COALESCE(SUM(r.cantidad-r.cantidad_liberada-r.cantidad_despachada),0)::integer unidades_reservadas,
 COUNT(*)::integer lineas_compradas
 FROM public.inventario_reservas_compra r JOIN public.inventario_items i ON i.id=r.item_id
 WHERE r.estado='reservada' AND r.cantidad>r.cantidad_liberada+r.cantidad_despachada
 GROUP BY i.id,i.challenge_id,i.nombre,r.deposito_id;
REVOKE ALL ON public.inventario_reservas_nuevas FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.inventario_reservas_nuevas TO service_role;

-- Función atómica: marca logística siempre, toca stock SOLO si una reserva
-- coincide con el desafío, tiene depósito y aún posee unidades sin despachar.
-- p_reserva sirve para compras grupales Shopify: debe proporcionarse explícitamente.
CREATE OR REPLACE FUNCTION public.inventario_registrar_carga_logistica(
 p_inscripcion uuid,p_etapa text,p_tracking text,p_operador text,
 p_nota text DEFAULT NULL,p_reserva uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
 SET search_path=public,pg_temp AS $$
DECLARE v_uc public.user_challenges%ROWTYPE;
 v_res public.inventario_reservas_compra%ROWTYPE;
 v_stock integer;v_mov uuid;v_antes text;v_estado text;v_nuevo boolean;
 v_item uuid;v_deposito text;v_contabilizado boolean:=false;v_resultado text:='sin_reserva_vinculada';
BEGIN
 IF p_inscripcion IS NULL THEN RAISE EXCEPTION 'Inscripción obligatoria'; END IF;
 IF p_etapa NOT IN ('generado','despachado') THEN RAISE EXCEPTION 'Etapa inválida'; END IF;
 IF NULLIF(btrim(coalesce(p_operador,'')),'') IS NULL OR length(p_operador)>100
 THEN RAISE EXCEPTION 'Operador obligatorio'; END IF;
 IF length(coalesce(p_nota,''))>500 OR length(coalesce(p_tracking,''))>150
 THEN RAISE EXCEPTION 'Texto demasiado largo'; END IF;
 IF p_etapa='despachado' AND nullif(btrim(coalesce(p_tracking,'')),'') IS NULL
 THEN RAISE EXCEPTION 'Tracking obligatorio al marcar despachado'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('logistica:'||p_inscripcion::text,0));
 SELECT * INTO v_uc FROM public.user_challenges WHERE id=p_inscripcion FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inscripción inexistente'; END IF;
 v_antes:=v_uc.envio_estado;
 IF v_antes='despachado' AND p_etapa='generado' THEN
  v_estado:='despachado'; -- jamás retroceder
 ELSE v_estado:=p_etapa; END IF;
 IF v_uc.tracking_number IS NOT NULL AND nullif(btrim(v_uc.tracking_number),'') IS NOT NULL
 AND nullif(btrim(coalesce(p_tracking,'')),'') IS NOT NULL
 AND btrim(v_uc.tracking_number)<>btrim(p_tracking)
 THEN RAISE EXCEPTION 'Tracking diferente: requiere revisión manual, no sobrescribir'; END IF;
 v_nuevo:=v_antes IS DISTINCT FROM v_estado;
 UPDATE public.user_challenges SET
  envio_estado=v_estado,
  envio_generado_at=coalesce(envio_generado_at,now()),
  envio_despachado_at=CASE WHEN v_estado='despachado' THEN coalesce(envio_despachado_at,now()) ELSE envio_despachado_at END,
  envio_registrado_por=coalesce(envio_registrado_por,btrim(p_operador)),
  envio_nota=coalesce(envio_nota,nullif(btrim(coalesce(p_nota,'')),'')),
  tracking_number=coalesce(tracking_number,nullif(btrim(coalesce(p_tracking,'')),''))
 WHERE id=p_inscripcion;

 SELECT id INTO v_mov FROM public.inventario_movimientos
 WHERE user_challenge_id=p_inscripcion AND motivo='envio' LIMIT 1;
 IF v_mov IS NOT NULL THEN v_contabilizado:=true;v_resultado:='ya_contabilizado';
 ELSE
  IF p_reserva IS NOT NULL THEN
    SELECT * INTO v_res FROM public.inventario_reservas_compra
      WHERE id=p_reserva FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Reserva seleccionada inexistente'; END IF;
  ELSE
    -- Sólo la reserva manual vinculada exactamente a esta inscripción.
    SELECT * INTO v_res FROM public.inventario_reservas_compra
      WHERE origen='manual' AND inscripcion_id=p_inscripcion FOR UPDATE;
  END IF;
  IF v_res.id IS NOT NULL THEN
   IF v_res.challenge_id IS DISTINCT FROM v_uc.challenge_id THEN
    RAISE EXCEPTION 'El desafío de la reserva no coincide con la inscripción'; END IF;
   IF v_res.estado<>'reservada' OR
      v_res.cantidad-v_res.cantidad_liberada-v_res.cantidad_despachada<1
   THEN RAISE EXCEPTION 'Reserva sin unidades disponibles: revisar manualmente'; END IF;
   v_item:=v_res.item_id;v_deposito:=v_res.deposito_id;
   IF v_deposito IS NULL THEN v_resultado:='reserva_sin_deposito';
   ELSE
    PERFORM pg_advisory_xact_lock(hashtextextended(v_item::text||':'||v_deposito,0));
    SELECT coalesce(sum(cantidad),0)::integer INTO v_stock
      FROM public.inventario_movimientos
      WHERE item_id=v_item AND deposito_id=v_deposito;
    IF v_stock<1 THEN
      v_resultado:='stock_sin_verificar_o_insuficiente';
    ELSE
      INSERT INTO public.inventario_movimientos
       (item_id,deposito_id,cantidad,motivo,user_challenge_id,nota,creado_por)
      VALUES(v_item,v_deposito,-1,'envio',p_inscripcion,
       'Carga logística #'||p_inscripcion::text,btrim(p_operador))
      RETURNING id INTO v_mov;
      UPDATE public.inventario_reservas_compra
      SET cantidad_despachada=cantidad_despachada+1,
          estado=CASE WHEN cantidad_despachada+1+cantidad_liberada=cantidad THEN 'despachada' ELSE 'reservada' END,
          actualizada_at=now()
      WHERE id=v_res.id;
      v_contabilizado:=true;v_resultado:='descontado';
    END IF;
   END IF;
  END IF;
 END IF;
 RETURN jsonb_build_object('inscripcion_id',p_inscripcion,'envio_estado',v_estado,
  'nuevo_estado',v_nuevo,'stock_descontado',v_contabilizado,
  'inventario_resultado',v_resultado);
END $$;
REVOKE ALL ON FUNCTION public.inventario_registrar_carga_logistica(uuid,text,text,text,text,uuid)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.inventario_registrar_carga_logistica(uuid,text,text,text,text,uuid)
 TO service_role;
COMMIT;