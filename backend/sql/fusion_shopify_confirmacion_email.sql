-- Confirmación por correo: la app publicada no necesita cambiar.
-- Correo comprador debe autorizar explícitamente pasar su pedido al usuario Auth.
CREATE TABLE IF NOT EXISTS public.shopify_fusiones_email (
  comprador_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  auth_user_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
ALTER TABLE public.shopify_fusiones_email ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shopify_fusiones_email FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.shopify_fusiones_email TO service_role;

CREATE OR REPLACE FUNCTION public.solicitar_fusion_shopify_email(
  p_comprador uuid,
  p_usuario_auth uuid,
  p_token_hash text
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  v_email text;
  v_auth_email text;
  v_auth_created timestamptz;
  v_rows integer;
BEGIN
  IF p_comprador IS NULL OR p_usuario_auth IS NULL OR
     p_comprador = p_usuario_auth OR length(coalesce(p_token_hash,'')) <> 64 THEN
    RETURN false;
  END IF;
  SELECT lower(trim(email)) INTO v_email FROM public.users WHERE id=p_comprador FOR UPDATE;
  SELECT lower(trim(email)),created_at INTO v_auth_email,v_auth_created
  FROM auth.users WHERE id=p_usuario_auth;
  IF v_email IS NULL OR v_email<>v_auth_email OR
    v_auth_created < now() - interval '2 hours' OR
    EXISTS (SELECT 1 FROM public.users WHERE id=p_usuario_auth) THEN
    RETURN false;
  END IF;
  INSERT INTO public.shopify_fusiones_email(comprador_id,auth_user_id,token_hash,expires_at)
  VALUES (p_comprador,p_usuario_auth,p_token_hash,now() + interval '30 minutes')
  ON CONFLICT (comprador_id) DO UPDATE
    SET auth_user_id=excluded.auth_user_id,
        token_hash=excluded.token_hash,
        created_at=now(),expires_at=excluded.expires_at
  WHERE public.shopify_fusiones_email.created_at < now() - interval '20 minutes';
  GET DIAGNOSTICS v_rows=ROW_COUNT;
  RETURN v_rows=1;
END;
$$;

CREATE OR REPLACE FUNCTION public.confirmar_fusion_shopify_email(
  p_token_hash text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  v_pendiente public.shopify_fusiones_email%rowtype;
  v_resultado jsonb;
BEGIN
  SELECT * INTO v_pendiente FROM public.shopify_fusiones_email
    WHERE token_hash=p_token_hash FOR UPDATE;
  IF NOT FOUND OR v_pendiente.expires_at < now() THEN
    RAISE EXCEPTION 'Enlace inválido o vencido';
  END IF;
  -- Función administrativa transaccional ya instalada y probada.
  v_resultado := public.admin_fusionar_comprador_shopify(
    v_pendiente.comprador_id,v_pendiente.auth_user_id);
  -- Se borra en cascada al eliminar comprador original.
  RETURN v_resultado;
END;
$$;

REVOKE ALL ON FUNCTION public.solicitar_fusion_shopify_email(uuid,uuid,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.solicitar_fusion_shopify_email(uuid,uuid,text)
  TO service_role;
REVOKE ALL ON FUNCTION public.confirmar_fusion_shopify_email(text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.confirmar_fusion_shopify_email(text)
  TO service_role;
