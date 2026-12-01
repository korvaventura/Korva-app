# Seguridad — avance de auditoria, 2026-12-01

## Despliegue observado (solo lectura)

Proyecto Railway: Korva Aventuras. Ambiente: production. Servicio: Korva-app.
Deployment exitoso de 2026-11-30 18:47 UTC:
- rama: `main`
- commit: `732d687e32dfce049b5af453be77b070e2410403`
- rollback disponible segun metadatos de Railway
- rama `security/auditoria-auth-sin-deploy-20261201`: NO desplegada

Se relevo el codigo de ese commit y no solo el main actual.

## Preparado exclusivamente en la rama de seguridad

1. `backend/routes/usuariosSeguros.js` contiene endpoints V2 no montados:
   - `GET /perfil/:userId` valida JWT mediante `requireUser`, comprueba propiedad con `requireSameUser` y devuelve solo columnas permitidas.
   - `POST /push-token` valida JWT y actualiza el token UNICAMENTE del usuario autenticado.
   - No fusiona cuentas, no borra datos y no genera certificados.
2. `backend/tests/usuariosSegurosRoutes.test.js`: simulacion de casos propios, ajenos, sin login y token push, sin red.
3. `backend/index.js` en esta rama (NO en main): la ruta de prueba `/test/bib/:userId/:challengeId` exige `requireAdmin`; `/test-db` ya no expone una fila completa de usuarios.
4. `backend/tests/auditoriaRutasDiagnostico.test.js`: regresion estatica para las dos correcciones del punto 3.
5. `mobile/services/obtenerHeadersSesion.cjs` y sus tests preparan llamadas autenticas de manera aislada.

## Validaciones todavia pendientes

- Ejecutar tests del branch en checkout limpio con Node.
- Verificar que el guard administrador tiene acceso a la ruta de bib prevista.
- Comparar otras rutas legacy y clientes reales, incluso instalaciones antiguas.
- Confirmar transicion de cuentas de compradores previos y email confirmation.
- Probar extremo a extremo con usuarios de PRUEBA de entorno de staging, nunca con usuarios reales.
- No realizar merge ni deploy hasta completar lo anterior y aprobar cambio por separado.

## Obstaculo de seguridad ya identificado

`LoginScreen.js` registra usuario con `signUp`, despues llama al backend `POST /usuarios/perfil` sin JWT. Algunas configuraciones de Supabase exigen verificar email y entonces `signUp` devuelve usuario sin sesion; hay que diseñar camino seguro de vinculacion de compras sin perderlas.

## Regla de proteccion

NO tocar RLS `service_role_all`, Railway variables, motor de progreso, certificados, inscripciones, webhooks, ni envios durante estos trabajos.
