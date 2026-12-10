# Migración Shopify: activar únicamente con pago confirmado

## Cambio aislado (no desplegar sin webhook paid)

- `POST /shopify/webhook/order` verifica HMAC y responde 200 sin crear usuarios,
  activar desafíos, asignar dorsales, enviar emails, marcar orden procesada ni
  comprometer inventario, incluso si `financial_status=paid`.
- `POST /shopify/webhook/paid` verifica HMAC y `financial_status=paid`,
  reserva inventario ANTES de comprobar duplicados y procesa la inscripción,
  el dorsal y el correo con el flujo legado existente.
- Errores de alta procesada producen 503 y liberan marca para reintento.
- No se modifican las rutas móviles ni la UX.

## Bloqueador verificado

Logs HTTP de Railway, 04–10/12/2026: **22 solicitudes** a
`/shopify/webhook/order` y **0 solicitudes** a `/shopify/webhook/paid`
en el filtro consultado. Eso NO demuestra que no exista una suscripción;
sí significa que aún no vimos ninguna entrega real a la ruta nueva.

**NO FUSIONAR ESTA PR EN main NI DESPLEGAR ANTES DE VERIFICAR PAID.**
Si la ruta de pago no está conectada, el cambio dejaría ventas pagadas sin activación.

## Secuencia segura de publicación

1. Verificar Shopify Settings > Notifications > Webhooks (o el panel de la
   aplicación que registró el webhook) y su entrega HTTPS de `orders/paid` a
   `https://korva-app-production.up.railway.app/shopify/webhook/paid`.
   Confirmar el secreto HMAC correspondiente al backend.
2. Con código actual en producción, comprobar al menos UNA entrega auténtica
   de `orders/paid` en Railway sin disparar ventas de prueba artificiales
   que comprometan stock. La ruta existente solo reserva inventario y no
   activa la inscripción.
3. Desplegar esta PR tras esa confirmación y pruebas.
4. Monitorear una compra real: `orders/create` devuelve 200 sin efecto,
   `orders/paid` activa una sola vez, con una única reserva.
5. Validar el escenario de orden sin pagar que se paga después.
6. Monitorear errores 503 y los pedidos pagados sin inscripción.

**Nota:** El problema de las fusiones de perfiles por FKs Shopify es una
corrección separada; esta PR no lo resuelve por sí sola.
