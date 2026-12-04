BEGIN;
CREATE OR REPLACE VIEW public.inventario_reservas_nuevas WITH (security_invoker=true) AS
 SELECT i.id item_id,i.challenge_id,i.nombre,r.deposito_id,
 COALESCE(SUM(r.cantidad-r.cantidad_liberada),0)::integer unidades_reservadas,
 COUNT(*)::integer lineas_compradas
 FROM public.inventario_reservas_compra r
 JOIN public.inventario_items i ON i.id=r.item_id
 WHERE r.estado='reservada' AND r.cantidad>r.cantidad_liberada
 GROUP BY i.id,i.challenge_id,i.nombre,r.deposito_id;
REVOKE ALL ON public.inventario_reservas_nuevas FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.inventario_reservas_nuevas TO service_role;
COMMIT;