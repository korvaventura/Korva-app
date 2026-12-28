# Segunda tienda Shopify — revisión antes de despliegue
La tienda global `rbbe00-bh.myshopify.com` permanece intacta: sus order.id históricos continúan como cadenas numéricas.
La segunda tienda `pjdyjk-b0.myshopify.com` usa `pjdyjk-b0.myshopify.com:<order.id>` para la persistencia.
**Nunca utilizar order.name (#1001) como clave.**

## Orden de activación (sin activar aún)
1. Revisar que `SHOPIFY_WEBHOOK_SECRET_AR` esté configurado en el servicio Railway correspondiente, sin publicar el valor.
2. Hacer respaldo y auditar esquema SQL en entorno de prueba. Aplicar manualmente `backend/migrations/20261227_shopify_tienda_argentina.sql` en entorno de prueba primero. Esta migración es aditiva, no migra registros antiguos.
3. Probar HMAC de ambos dominios para `order`, `paid`, `cancelled`, `refund`; HMAC de tienda equivocada y dominio desconocido deben dar 401.
4. Comprobar que la reserva AR vaya SIEMPRE a `argentina`, aunque la dirección de entrega sea de otro país. El país del destinatario se conserva.
5. Probar dos órdenes con igual `order.id` numérico de tiendas distintas, reintentos, pagos pendientes, múltiples unidades, múltiples desafíos y reembolsos parciales.
6. Comprobar claves de la tienda original en todas las tablas de deduplicación, sin mutarlas. Validar con correos de pruebas desactivados.
7. Revisar consumo externo de `order_id` en Admin, Google Sheets, compras adicionales y automatizaciones; los IDs AR persisten con prefijo.
8. Solo después del test de extremo a extremo considerar merge y despliegue con aprobación explícita.

## Riesgo pendiente — NO HABILITAR webhook de cancelación AR todavía
El código histórico cancela una inscripción por `email + challenge_id`, **sin vincularla a la orden originaria**. Esto es peligroso con dos tiendas. El borrador AR libera la reserva de inventario identificada por pedido, pero NO borra inscripciones AR automáticamente: requiere conciliación por compra original. Para producción hay que completar la trazabilidad de inscripción ↔ order.id sin alterar inscripciones anteriores.

## API de Admin Shopify
El código inspeccionado `backend/routes/shopify.js`, `generador_bib.js`, `inventarioReservasShopify.js`, `inventarioLiberacionesShopify.js` no realiza solicitudes a Shopify Admin API: consume webhooks firmados y Supabase. Faltan auditar otras rutas/automatizaciones del repositorio y Railway antes de afirmar que ninguna usa token.

## Dorsales y plantillas
`generador_bib.js` selecciona plantillas por `challenge_id`, no por `product_id`. Los seis UUID son los mismos en las dos tiendas: no necesita cambios ni duplicar plantillas.
