-- Comprobar rechazo de identidad no coincidente. Toda la prueba se revierte.
BEGIN;
DO $$
DECLARE
 oldid uuid := 'de0e7000-0000-4000-8000-000000000011';
 newid uuid := 'de0e7000-0000-4000-8000-000000000012';
 failed bool := false;
BEGIN
 IF has_function_privilege('anon','public.admin_fusionar_comprador_shopify(uuid,uuid)','EXECUTE')
 OR has_function_privilege('authenticated','public.admin_fusionar_comprador_shopify(uuid,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'RPC accesible para clientes'; END IF;
 INSERT INTO auth.users(id,email,aud,role,instance_id,created_at,updated_at,encrypted_password)
 VALUES(newid,'intruso-test-rollback@example.invalid','authenticated','authenticated','00000000-0000-0000-0000-000000000000',now(),now(),'!');
 INSERT INTO public.users(id,email,name)
 VALUES(oldid,'comprador-test-rollback@example.invalid','Comprador prueba');
 BEGIN
  PERFORM public.admin_fusionar_comprador_shopify(oldid,newid);
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM LIKE '%no coinciden%' THEN failed:=true; ELSE RAISE; END IF;
 END;
 IF NOT failed THEN RAISE EXCEPTION 'Debe rechazar correo diferente'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.users WHERE id=oldid AND email='comprador-test-rollback@example.invalid')
 OR EXISTS(SELECT 1 FROM public.users WHERE id=newid)
 THEN RAISE EXCEPTION 'La operación modificó cuentas ajenas'; END IF;
END $$;
ROLLBACK;
