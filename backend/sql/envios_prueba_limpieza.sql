-- ============================================================
-- KORVA — Borra los datos FICTICIOS de envios_prueba_datos_ficticios.sql
-- Solo toca filas con ids 'e9e90000-…' o emails prueba.envios.*@ejemplo.invalid.
-- Paso 1: correr solo el SELECT y mirar los conteos. Paso 2: correr el bloque BEGIN…COMMIT.
-- ============================================================

-- Paso 1 — qué se va a borrar
select
  (select count(*) from users where id::text like 'e9e90000-%') as usuarios,
  (select count(*) from user_challenges where id::text like 'e9e90000-%') as inscripciones,
  (select count(*) from envios where user_id::text like 'e9e90000-%' or email like 'prueba.envios.%@ejemplo.invalid') as envios,
  (select count(*) from inventario_movimientos where user_challenge_id::text like 'e9e90000-%') as movimientos_inventario_deberia_ser_0;

-- Paso 2 — borrar
BEGIN;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.inventario_movimientos WHERE user_challenge_id::text LIKE 'e9e90000-%') THEN
    RAISE EXCEPTION 'Hay movimientos de inventario de las pruebas: revisarlos a mano antes de borrar';
  END IF;
END $$;
DELETE FROM envios WHERE user_id::text LIKE 'e9e90000-%' OR email LIKE 'prueba.envios.%@ejemplo.invalid'; -- envio_medallas se borra en cascada
DELETE FROM user_challenges WHERE id::text LIKE 'e9e90000-%';
DELETE FROM users WHERE id::text LIKE 'e9e90000-%';
COMMIT;
