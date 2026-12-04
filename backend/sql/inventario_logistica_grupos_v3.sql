BEGIN;
CREATE OR REPLACE FUNCTION public.inventario_registrar_grupo_logistica(
 p_inscripciones uuid[],p_tracking text,p_operador text DEFAULT 'admin-grupo'
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
 SET search_path=public,pg_temp AS $$
DECLARE v_id uuid;v_ids uuid[];v_uc public.user_challenges%ROWTYPE;v_result jsonb;v_items jsonb:='[]'::jsonb;
BEGIN
 IF p_inscripciones IS NULL OR array_length(p_inscripciones,1) IS NULL OR array_length(p_inscripciones,1)>100
 THEN RAISE EXCEPTION 'Grupo inválido'; END IF;
 SELECT array_agg(id ORDER BY id) INTO v_ids FROM (SELECT DISTINCT unnest(p_inscripciones) id) x;
 IF array_length(v_ids,1)<>array_length(p_inscripciones,1)
 THEN RAISE EXCEPTION 'Inscripciones duplicadas'; END IF;
 IF nullif(trim(coalesce(p_tracking,'')),'') IS NULL THEN RAISE EXCEPTION 'Tracking obligatorio'; END IF;
 -- La transacción completa revierte si falla UNA inscripción.
 FOREACH v_id IN ARRAY v_ids LOOP
  SELECT * INTO v_uc FROM public.user_challenges WHERE id=v_id;
  IF NOT FOUND OR v_uc.status NOT IN ('active','completed','cargado')
    OR v_uc.envio_estado='despachado'
  THEN RAISE EXCEPTION 'Inscripción % no disponible para marcar envío',v_id; END IF;
  SELECT public.inventario_registrar_carga_logistica(v_id,'despachado',p_tracking,p_operador,NULL,NULL)
   INTO v_result;
  v_items:=v_items||jsonb_build_array(v_result);
 END LOOP;
 RETURN jsonb_build_object('cantidad',array_length(v_ids,1),'items',v_items);
END $$;
REVOKE ALL ON FUNCTION public.inventario_registrar_grupo_logistica(uuid[],text,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.inventario_registrar_grupo_logistica(uuid[],text,text) TO service_role;
COMMIT;