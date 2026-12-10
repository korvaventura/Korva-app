'use strict';

// Solo un pedido totalmente pagado puede iniciar efectos comerciales.
// "authorized", "pending", "partially_paid", "refunded", etc. no activan.
function ordenEstaPagada(orden) {
  return !!orden && String(orden.financial_status || '').trim().toLowerCase() === 'paid';
}
module.exports = { ordenEstaPagada };
