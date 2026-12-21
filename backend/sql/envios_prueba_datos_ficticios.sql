-- ============================================================
-- KORVA — Datos FICTICIOS para probar /admin/envios (crear)
-- Crea 2 personas de prueba (emails @ejemplo.invalid, que no existen) y 3 inscripciones
-- de Fin del Mundo listas para enviar: una persona sola y un grupo de dos.
-- Después de probar, correr envios_prueba_limpieza.sql.
--
-- Mientras existan:
--  * aparecen en Pendientes / Inscriptos / Dashboard con el nombre "PRUEBA ENVIOS".
--  * suman 3 a "Sin enviar" del inventario de Fin del Mundo (se van al limpiar).
--  * NO descuentan stock al despacharlas: no tienen reserva vinculada.
--  * NO usar "Marcar cargado" con ellas: ese botón manda el certificado por correo.
-- Correr con ENVIOS_CORREO_MODO=desactivado o prueba (nunca real).
-- ============================================================
BEGIN;
INSERT INTO users (id, email, name, shipping_address) VALUES
 ('e9e90000-0000-4000-8000-000000000001', 'prueba.envios.1@ejemplo.invalid', 'PRUEBA ENVIOS Compradora',
  '{"nombre":"PRUEBA ENVIOS Compradora","direccion":"Calle Ficticia 123","ciudad":"Rosario","codigo_postal":"2000","pais":"Argentina","telefono":"000"}'),
 ('e9e90000-0000-4000-8000-000000000002', 'prueba.envios.2@ejemplo.invalid', 'PRUEBA ENVIOS Invitada',
  '{"nombre":"PRUEBA ENVIOS Invitada","direccion":"Av. Inventada 45","ciudad":"Lima","pais":"Perú (+51)","telefono":"000"}');

-- Fin del Mundo: ae54af78-dc6f-4cf5-af31-2c077ba58048
INSERT INTO user_challenges (id, user_id, challenge_id, modalidad, version, status, km_completed, started_at, completed_at, group_id) VALUES
 ('e9e90000-0000-4000-8000-0000000000a1', 'e9e90000-0000-4000-8000-000000000001', 'ae54af78-dc6f-4cf5-af31-2c077ba58048', 'run', 'estandar', 'cargado',   103, now() - interval '30 days', now() - interval '20 days', 'e9e90000-0000-4000-8000-000000000001'),
 ('e9e90000-0000-4000-8000-0000000000a2', 'e9e90000-0000-4000-8000-000000000002', 'ae54af78-dc6f-4cf5-af31-2c077ba58048', 'run', 'estandar', 'completed', 103, now() - interval '30 days', now() - interval '20 days', 'e9e90000-0000-4000-8000-000000000001'),
 ('e9e90000-0000-4000-8000-0000000000a3', 'e9e90000-0000-4000-8000-000000000001', 'ae54af78-dc6f-4cf5-af31-2c077ba58048', 'ride', 'estandar', 'completed', 309, now() - interval '30 days', now() - interval '20 days', 'e9e90000-0000-4000-8000-000000000001');
COMMIT;

-- Verificación: 3 filas
-- select id, status, envio_estado from user_challenges where user_id::text like 'e9e90000-%';
