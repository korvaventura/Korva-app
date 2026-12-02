# Simulacion de compra previa y registro: estado de seguridad

Se agregaron 12 pruebas en `backend/tests/vinculacionCompraPrevia.simulacion.test.js`, con fixture en `backend/tests/helpers/simularVinculacionCompra.js`.

**Alcance**: modelo en memoria, no HTTP real, no Supabase, no Shopify live, no emails. **No representa una implementacion de migracion lista para desplegar.** Se debe correr `node --test tests/vinculacionCompraPrevia.simulacion.test.js` antes de registrar resultados.

El modelo evita fusionar si:
- el correo Auth no esta confirmado o no coincide con el comprador;
- el usuario autenticado es distinto del destino;
- existe ya el mismo desafio en la cuenta nueva;
- existe un grupo o invitacion referenciando el usuario previo;
- falta usuario comprador o destino.

El modelo conserva km, km_base, source/external_id y no muta el fixture; la repeticion es idempotente logicamente.

**Pendiente antes de cualquier integracion a backend/index.js**:
- autenticar POST nuevo por JWT con requireUser y corroborar Auth server-side;
- vincular un email de pedido a una identidad verificada;
- transaccion SQL atomica, validacion de conflictos y manejo de reintentos con idempotencia;
- conservar grupo/invitaciones y referencias de todas las tablas existentes;
- distinguir compras repetidas, estado completado y certificado generado;
- flujo de confirmacion email ausente (no perder compra ni bloquear app publicada);
- pruebas HTTP en backend de test (con mocks) y staging con DB/Auth separados;
- compatibilidad entre app publicada y la futura;
- no alterar RLS abierta sin migrar todos los endpoints.

Rama no desplegada: security/auditoria-auth-sin-deploy-20261201.
