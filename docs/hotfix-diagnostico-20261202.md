# Hotfix minimo de rutas diagnosticas — 2026-12-02

Rama: `security/hotfix-diagnostico-minimo-20261202`.
Base: main, coincidente con Railway production commit 732d687e32dfce049b5af453be77b070e2410403 al momento de preparar.

## Cambios unicos
- GET /test-db requiere requireAdmin; selecciona solo id de users y nunca devuelve data ni detalles de fallos SQL. Error de BD responde 503.
- GET /test/bib/:userId/:challengeId requiere requireAdmin antes de tocar users, dorsales o emails.
- Se añade tests/hotfixDiagnosticoHttp.test.js con controles de 401, privacidad y ausencia de efectos sin JWT.
- GET /health existente no cambia.
- El middleware requireAdmin existente depende de ADMIN_EMAILS; si no esta configurado, se deniega todo acceso, lo que es seguro para esas rutas de pruebas.

## Antes de aprobar despliegue
1. Ejecutar `node --test tests/hotfixDiagnosticoHttp.test.js tests/seguridadRutasPrueba.test.js` desde backend. El nuevo HTTP test usa Supabase y email/push simulados.
2. Ejecutar `npm test` en el mismo backend. Verificar exit code 0.
3. Comprobar si hay sistemas de monitoreo o administracion externos que usen GET /test-db o /test/bib sin token. GET /health queda como endpoint publico.
4. Revisar diff main..rama: solo backend/index.js y tests/hotfixDiagnosticoHttp.test.js.
5. No cambiar main ni desplegar sin aprobacion expresa del propietario. Confirmar backup/rollback Railway del despliegue actual.

## Fuera de alcance
- /usuarios/perfil, /usuarios/direccion, /usuarios/push-token legacy siguen abiertos. Requieren migracion compatible con clientes publicados.
- RLS users y otras tablas no cambia; problemas de seguridad pendientes.
- Ninguna migracion de cuentas ni SQL se desplego.

## Despliegue
Pendiente de validacion y consentimiento explicito. Rollback al commit anterior de Railway si surgiera incidencia.
