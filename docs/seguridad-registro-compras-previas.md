# Pruebas de compras previas y registro — preparacion

## Observado en codigo main
- `mobile/screens/LoginScreen.js` llama a `auth.signUp` y despues `POST /usuarios/perfil` enviando user_id, email y nombre sin Bearer.
- `backend/index.js` busca un perfil antiguo por email; puede reasignar `user_challenges`, `activities`, `invitations` y borrar el usuario viejo.
- `backend/routes/shopify.js` crea usuarios a partir del email del pedido, antes de que tengan una cuenta Auth.

## Verificacion pura nueva
- `backend/lib/evaluarReclamoCompra.js`: solo decide si identidad verificada y correo coinciden.
- `backend/tests/evaluarReclamoCompra.test.js`: siete casos simulados sin crear usuarios, comprar, borrar ni hacer HTTP.
- Ninguna de estas funciones modifica el flujo activo.

## Requisitos antes de integrar
1. Cliente recibe JWT del usuario; endpoint usa `requireUser` y no confia en email/user_id del body.
2. Servidor consulta usuario de Supabase Auth y verifica email confirmado.
3. Resolver registro con confirmacion pendiente: NO vincular compra automaticamente antes de verificar correo; mantener compra preexistente hasta que se valide la titularidad.
4. Evitar traslados parciales: planificar transaccion SQL atomica y bloqueo/idempotencia para fusiones simultaneas.
5. Respetar grupos, compras repetidas, cuenta vieja con progreso y relaciones FK.
6. Pruebas de integracion REALES en una base de staging aislada, no se completan con mocks unitarios.
7. Compatibilidad con versiones publicadas; no quitar rutas legacy sin migracion o actualizacion forzada cuidadosamente validada.

**No apto para desplegar** hasta cumplir los puntos anteriores.
