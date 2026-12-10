'use strict';

// Compatibilidad temporal con la fusión legacy. Este helper NO autoriza
// el cambio de propietario; el endpoint llamador debe autenticar y verificar
// previamente la identidad. No elimina registros ni modifica cantidades.
async function transferirReservasDeComprador(supabase, compradorAnterior, compradorNuevo) {
  if (!compradorAnterior || !compradorNuevo || compradorAnterior === compradorNuevo) {
    throw new Error('IDs de comprador invalidos para transferencia de reservas');
  }
  for (const tabla of ['shopify_inscripcion_reservas', 'shopify_unidades_pendientes']) {
    const { error } = await supabase.from(tabla)
      .update({ purchaser_user_id: compradorNuevo })
      .eq('purchaser_user_id', compradorAnterior);
    if (error) {
      throw new Error('No se pudieron transferir reservas en ' + tabla + ': ' + error.message);
    }
  }
}
module.exports = { transferirReservasDeComprador };
