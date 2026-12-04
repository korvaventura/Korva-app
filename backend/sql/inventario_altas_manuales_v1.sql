BEGIN;
-- Alta manual de medalla: asociada a la INSCRIPCIÓN exacta, no solo al email.
-- No modifica ni crea inscripciones ni progreso; se aplica como reserva atómica.
ALTER TABLE public.inventario_reservas_compra
 ADD COLUMN IF NOT EXISTS inscripcion_id uuid REFERENCES public.user_challenges(id),
 ADD COLUMN IF NOT EXISTS canal_manual text,
 ADD COLUMN IF NOT EXISTS registrado_por text;
CREATE UNIQUE INDEX IF NOT EXISTS inventario_reservas_una_por_inscripcion_manual
 ON public.inventario_reservas_compra(inscripcion_id)
 WHERE origen='manual' AND inscripcion_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.inventario_reservar_alta_manual(
 p_inscripcion uuid, p_canal text, p_referencia text,
 p_deposito text, p_operador text, p_nota text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE v_uc record; v_item uuid; v_existing public.inventario_reservas_compra%ROWTYPE;
 v_id uuid; v_canal text; v_referencia text; v_deposito text;
BEGIN
 IF p_inscripcion IS NULL THEN RAISE EXCEPTION 'Inscripción obligatoria'; END IF;
 v_canal:=lower(trim(coalesce(p_canal,'')));
 v_referencia:=trim(coalesce(p_referencia,''));
 v_deposito:=nullif(trim(coalesce(p_deposito,'')),'');
 IF v_canal NOT IN ('stripe','cortesia','otro_pago','ajuste') THEN
   RAISE EXCEPTION 'Canal manual inválido';
 END IF;
 IF v_referencia='' OR length(v_referencia)>120 OR v_referencia !~ '^[a-zA-Z0-9._:/#-]+$' THEN
   RAISE EXCEPTION 'Referencia obligatoria: identificador estable de pago o gestión';
 END IF;
 IF nullif(trim(coalesce(p_operador,'')),'') IS NULL OR length(p_operador)>100 THEN
   RAISE EXCEPTION 'Operador obligatorio';
 END IF;
 IF length(coalesce(p_nota,''))>500 THEN RAISE EXCEPTION 'Nota demasiado larga'; END IF;
 IF v_canal='cortesia' AND nullif(trim(coalesce(p_nota,'')),'') IS NULL THEN
   RAISE EXCEPTION 'Motivo obligatorio para cortesía';
 END IF;
 IF v_deposito IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM public.inventario_depositos WHERE id=v_deposito AND activo=true
 ) THEN RAISE EXCEPTION 'Depósito inválido o inactivo'; END IF;

 -- Una inscripción solo puede tener UNA reserva manual; un reintento es seguro.
 PERFORM pg_advisory_xact_lock(hashtextextended('inventario_manual:'||p_inscripcion::text,0));
 SELECT id,challenge_id,status,tracking_number INTO v_uc
 FROM public.user_challenges WHERE id=p_inscripcion FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inscripción inexistente'; END IF;
 IF v_uc.status NOT IN ('active','pending','cargado','completed')
    OR v_uc.tracking_number IS NOT NULL THEN
   RAISE EXCEPTION 'Inscripción ya despachada o con estado no reservable';
 END IF;
 SELECT id INTO STRICT v_item FROM public.inventario_items
  WHERE challenge_id=v_uc.challenge_id AND activo=true;
 SELECT * INTO v_existing FROM public.inventario_reservas_compra
  WHERE origen='manual' AND inscripcion_id=p_inscripcion FOR UPDATE;
 IF FOUND THEN
  IF v_existing.challenge_id<>v_uc.challenge_id OR
     v_existing.pedido_id<>v_canal||':'||v_referencia OR
     v_existing.deposito_id IS DISTINCT FROM v_deposito OR
     v_existing.cantidad<>1 THEN
    RAISE EXCEPTION 'Conflicto: esta inscripción ya tiene una reserva manual diferente';
  END IF;
  RETURN v_existing.id;
 END IF;
 INSERT INTO public.inventario_reservas_compra(
  origen,pedido_id,linea_id,challenge_id,item_id,deposito_id,cantidad,
  inscripcion_id,canal_manual,registrado_por,nota
 ) VALUES(
  'manual',v_canal||':'||v_referencia,p_inscripcion::text,v_uc.challenge_id,v_item,
  v_deposito,1,p_inscripcion,v_canal,trim(p_operador),
  nullif(trim(coalesce(p_nota,'')),'')
 ) RETURNING id INTO v_id;
 RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION public.inventario_reservar_alta_manual(uuid,text,text,text,text,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.inventario_reservar_alta_manual(uuid,text,text,text,text,text)
 TO service_role;
COMMIT;