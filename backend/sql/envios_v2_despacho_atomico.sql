-- ============================================================
-- KORVA — Despacho atómico de un paquete (envios v2)
-- Correr UNA vez en Supabase → SQL Editor, después de envios_v1.sql.
-- No modifica datos existentes: solo crea una función.
--
-- envios_registrar_despacho hace TODO o NADA en una sola transacción:
--   1. valida las inscripciones y el destinatario (bloqueándolas con FOR UPDATE)
--   2. (opcional) registra el despacho en inventario con inventario_registrar_grupo_logistica
--   3. pasa a 'shipped' las inscripciones terminadas
--   4. crea la fila en envios con la dirección del destinatario y las filas en envio_medallas
-- Si cualquier paso falla, Postgres revierte todo: no quedan envíos a medias.
--
-- p_registrar_inventario = false se usa desde /admin/medalla-enviada y /admin/grupo-enviado,
-- que ya registraron el inventario con su propio RPC: ahí solo se agrega el paquete a envios.
-- ============================================================
BEGIN;

CREATE OR REPLACE FUNCTION public.envios_registrar_despacho(
  p_inscripciones uuid[],
  p_destinatario uuid,
  p_tracking text,
  p_deposito text DEFAULT NULL,
  p_transportista text DEFAULT NULL,
  p_tracking_ultima_milla text DEFAULT NULL,
  p_fecha_despacho date DEFAULT NULL,
  p_nota text DEFAULT NULL,
  p_operador text DEFAULT 'admin-envios',
  p_registrar_inventario boolean DEFAULT true
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER
  SET search_path = public, pg_temp AS $$
DECLARE
  v_ids uuid[];
  v_cantidad integer;
  v_usuario public.users%ROWTYPE;
  v_dir jsonb;
  v_pais text;
  v_envio uuid;
  v_tracking text := nullif(btrim(coalesce(p_tracking, '')), '');
BEGIN
  -- Validaciones de entrada
  IF p_inscripciones IS NULL OR coalesce(array_length(p_inscripciones, 1), 0) = 0
     OR array_length(p_inscripciones, 1) > 20 THEN
    RAISE EXCEPTION 'Elegí entre 1 y 20 medallas';
  END IF;
  SELECT array_agg(DISTINCT x ORDER BY x) INTO v_ids FROM unnest(p_inscripciones) x;
  IF array_length(v_ids, 1) <> array_length(p_inscripciones, 1) THEN
    RAISE EXCEPTION 'Medallas duplicadas';
  END IF;
  IF v_tracking IS NULL THEN RAISE EXCEPTION 'Falta el número de seguimiento'; END IF;
  IF length(v_tracking) > 150 OR length(coalesce(p_tracking_ultima_milla, '')) > 150
     OR length(coalesce(p_nota, '')) > 500 OR length(coalesce(p_transportista, '')) > 80 THEN
    RAISE EXCEPTION 'Texto demasiado largo';
  END IF;
  IF p_deposito IS NOT NULL AND p_deposito NOT IN ('china', 'argentina', 'colombia') THEN
    RAISE EXCEPTION 'Depósito inválido';
  END IF;
  IF p_destinatario IS NULL THEN RAISE EXCEPTION 'Falta indicar quién recibe el paquete'; END IF;

  -- Bloquear las inscripciones (orden fijo para no generar bloqueos cruzados)
  PERFORM 1 FROM public.user_challenges WHERE id = ANY(v_ids) ORDER BY id FOR UPDATE;
  SELECT count(*) INTO v_cantidad FROM public.user_challenges WHERE id = ANY(v_ids);
  IF v_cantidad <> array_length(v_ids, 1) THEN RAISE EXCEPTION 'Alguna medalla no existe'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.user_challenges WHERE id = ANY(v_ids) AND user_id = p_destinatario) THEN
    RAISE EXCEPTION 'El destinatario tiene que ser una de las personas del paquete';
  END IF;
  IF EXISTS (SELECT 1 FROM public.envio_medallas WHERE user_challenge_id = ANY(v_ids)) THEN
    RAISE EXCEPTION 'Alguna medalla ya está en otro envío';
  END IF;

  IF p_registrar_inventario THEN
    -- Mismo RPC que /admin/grupo-enviado. Falla si alguna ya fue despachada o no está lista.
    PERFORM public.inventario_registrar_grupo_logistica(v_ids, v_tracking, p_operador);
    UPDATE public.user_challenges SET status = 'shipped'
      WHERE id = ANY(v_ids) AND status IN ('completed', 'cargado');
  ELSE
    -- Flujo viejo: el despacho ya se registró antes; solo se aceptan medallas ya despachadas.
    IF EXISTS (SELECT 1 FROM public.user_challenges WHERE id = ANY(v_ids)
               AND coalesce(envio_estado, '') <> 'despachado') THEN
      RAISE EXCEPTION 'Alguna medalla todavía no figura como despachada';
    END IF;
  END IF;

  -- Copia de la dirección del destinatario al momento del envío
  SELECT * INTO v_usuario FROM public.users WHERE id = p_destinatario;
  SELECT jsonb_object_agg(k, v) INTO v_dir
    FROM jsonb_each(coalesce(v_usuario.shipping_address, '{}'::jsonb)) AS e(k, v)
    WHERE k IN ('nombre', 'direccion', 'ciudad', 'codigo_postal', 'pais', 'telefono', 'referencia')
      AND nullif(btrim(v #>> '{}'), '') IS NOT NULL;
  v_pais := nullif(btrim(regexp_replace(coalesce(v_dir ->> 'pais', ''), '\s*\([^)]*\)', '', 'g')), '');

  INSERT INTO public.envios (
    user_id, email, nombre, direccion, pais, ciudad, estado, deposito_id, transportista,
    tracking_number, tracking_ultima_milla, fecha_despacho, nota, origen
  ) VALUES (
    p_destinatario,
    lower(nullif(btrim(coalesce(v_usuario.email, '')), '')),
    coalesce(nullif(btrim(coalesce(v_dir ->> 'nombre', '')), ''), v_usuario.name),
    v_dir,
    v_pais,
    v_dir ->> 'ciudad',
    CASE WHEN p_deposito = 'argentina' AND lower(coalesce(v_pais, '')) = 'argentina'
         THEN 'enviado_local' ELSE 'enviado_int' END,
    p_deposito,
    nullif(btrim(coalesce(p_transportista, '')), ''),
    v_tracking,
    nullif(btrim(coalesce(p_tracking_ultima_milla, '')), ''),
    coalesce(p_fecha_despacho, (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date),
    nullif(btrim(coalesce(p_nota, '')), ''),
    'admin'
  ) RETURNING id INTO v_envio;

  INSERT INTO public.envio_medallas (envio_id, user_challenge_id)
    SELECT v_envio, x FROM unnest(v_ids) x;

  RETURN v_envio;
END $$;

REVOKE ALL ON FUNCTION public.envios_registrar_despacho(uuid[], uuid, text, text, text, text, date, text, text, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.envios_registrar_despacho(uuid[], uuid, text, text, text, text, date, text, text, boolean)
  TO service_role;

COMMIT;

-- Verificación (solo lectura): tiene que devolver una fila.
-- select proname from pg_proc where proname = 'envios_registrar_despacho';
