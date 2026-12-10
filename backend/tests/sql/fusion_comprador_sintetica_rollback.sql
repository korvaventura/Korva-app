-- Prueba sintética de fusión completa con ROLLBACK obligatorio.
-- No ejecutar aislando el DO sin BEGIN/ROLLBACK.
BEGIN;
DO $$
DECLARE
  oldid uuid := 'de0e7000-0000-4000-8000-000000000001';
  newid uuid := 'de0e7000-0000-4000-8000-000000000002';
  challengeid uuid;
  rid uuid;
  result jsonb;
BEGIN
  SELECT id INTO challengeid FROM public.challenges ORDER BY id LIMIT 1;
  IF challengeid IS NULL THEN RAISE EXCEPTION 'Se requiere un challenge para la prueba'; END IF;
  INSERT INTO auth.users(id,email,aud,role,instance_id,created_at,updated_at,encrypted_password)
  VALUES(newid,'test-fusion-rollback@example.invalid','authenticated','authenticated','00000000-0000-0000-0000-000000000000',now(),now(),'!');
  INSERT INTO public.users(id,email,name,bib_number,shipping_address)
  VALUES(oldid,'test-fusion-rollback@example.invalid','Comprador ficticio',77,'{"pais":"Argentina","direccion":"Calle de prueba"}'::jsonb);
  INSERT INTO public.user_challenges(user_id,challenge_id,version,status,km_completed,group_id)
  VALUES(oldid,challengeid,'estandar','active',12.3,oldid)
  RETURNING id INTO rid;
  INSERT INTO public.shopify_inscripcion_reservas(purchaser_user_id,challenge_id,order_id)
  VALUES(oldid,challengeid,'TEST-ROLLBACK-001');
  INSERT INTO public.shopify_unidades_pendientes(order_id,line_item_key,purchaser_user_id,challenge_id,quantity,estado)
  VALUES('TEST-ROLLBACK-001','TEST-LINE-001',oldid,challengeid,2,'pendiente_asignacion');

  SELECT public.admin_fusionar_comprador_shopify(oldid,newid) INTO result;
  IF result->>'resultado' <> 'fusionado'
    OR (result->>'reservas_trasladadas')::int <> 1
    OR (result->>'pendientes_trasladados')::int <> 1
    OR NOT EXISTS(SELECT 1 FROM public.users WHERE id=newid AND bib_number=77 AND shipping_address->>'pais'='Argentina')
    OR EXISTS(SELECT 1 FROM public.users WHERE id=oldid)
    OR NOT EXISTS(SELECT 1 FROM public.user_challenges WHERE id=rid AND user_id=newid AND group_id=newid AND km_completed=12.3)
    OR NOT EXISTS(SELECT 1 FROM public.shopify_inscripcion_reservas WHERE purchaser_user_id=newid AND order_id='TEST-ROLLBACK-001')
    OR NOT EXISTS(SELECT 1 FROM public.shopify_unidades_pendientes WHERE purchaser_user_id=newid AND order_id='TEST-ROLLBACK-001')
  THEN RAISE EXCEPTION 'Verificación de fusión fallida: %',result; END IF;
END $$;
ROLLBACK;
