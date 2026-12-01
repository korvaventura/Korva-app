# Auditoria de autenticacion y RLS — 2026-12-01

ESTADO: SOLO PREPARACION. No aplicar a Railway ni Supabase sin pruebas de compatibilidad y revision del despliegue real.

## Evidencias (rama main inspeccionada)

- Backend usa `process.env.SUPABASE_SECRET` para el cliente administrativo de Supabase (`backend/index.js`).
- App movil usa la clave publicable de Supabase (`mobile/supabase.js`).
- El cliente actual NO envia Authorization a:
  - `GET /perfil/:userId` desde `mobile/screens/PerfilScreen.js`.
  - `POST /usuarios/direccion` desde `mobile/screens/PerfilScreen.js`.
  - `POST /usuarios/perfil` desde `mobile/screens/LoginScreen.js`.
  - `POST /usuarios/push-token` desde `mobile/App.js`.
- Las rutas anteriores no aplican `requireUser` en el archivo `backend/index.js` inspeccionado.
- `POST /usuarios/perfil` puede fusionar perfiles y migrar actividades y desafios.
- `GET /test-db` hace `select('*')` de un registro de users y devuelve `data` sin autenticacion visible.
- `GET /test/bib/:userId/:challengeId` carece de `requireAdmin` en el archivo inspeccionado; revisar impacto de generacion.
- `mobile/screens/LoginScreen.js` guarda `saved_password` mediante AsyncStorage: requiere tratamiento separado (eliminar almacenamiento persistente de contrasenas con migracion segura).
- Supabase `public.users` tiene RLS activo y policy `service_role_all` FOR ALL TO PUBLIC USING(true), mas `usuarios_propios_select` y `usuarios_propios_update`. Los roles anon y authenticated tienen grants amplios. NO modificar hasta planificar compatibilidad.

## Camino de migracion SIN dejar afuera versiones instaladas

1. Comparar `main` con codigo desplegado en Railway y con la rama movil realmente publicada.
2. Auditar todos los call sites, incluidos clientes viejos, web y posibles integraciones.
3. Preparar cliente que incluya JWT del usuario; comprobar registro con sesion real y el caso de email sin confirmar.
4. Preparar middleware servidor con validacion de JWT y propiedad; validar que `req.userId` sea igual al ID solicitado.
5. Resolver rutas publicas necesarias (shopify webhooks mediante firma verificada; alta de perfil con vinculacion de compra mediante prueba de control de email; no confiar solo en user_id/email del body).
6. Preparar politica de coexistencia de clientes viejos sin permitir acceso arbitrario a otros perfiles; si no se puede, planificar actualizacion obligatoria y comunicacion.
7. Pruebas negativas: token ausente, invalido, expirado, ID de otro usuario, sesion de otra cuenta, registros precompra, fusion legitima, grupos y direcciones.
8. Pruebas de no regresion: compra, login, perfil, registro, kilometros, Strava, Garmin, GPS, certificado, email, push.
9. Respaldar definiciones de RLS; solo con validacion completa y plan de rollback reemplazar `service_role_all`, sin crear nuevas policies permisivas.
10. Despliegue controlado, monitoreo y rollback verificado.

## Este cambio aislado

`backend/middleware/requireSameUser.js` contiene solamente una funcion guard de autorizacion y su helper puro, SIN integracion a rutas.
`backend/tests/requireSameUser.test.js` prueba autorizacion / denegacion sin credenciales, red ni Supabase.

Comando: `node --test backend/tests/requireSameUser.test.js` desde la raiz del repo.

## No tocar sin autorizacion expresa

No cambiar variables Railway, no hacer deploy, no modificar Supabase, no ejecutar endpoints ni crear datos de produccion. No editar kilometros, actividades, inscripciones, certificados, Shopify, integraciones ni emails.
