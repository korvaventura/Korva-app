'use strict';

// Validacion previa a la vinculacion de una compra hecha antes del registro.
// Solo toma datos de Auth verificados por el servidor, NUNCA email/user_id del body.
// NO mueve inscripciones, NO borra usuarios ni modifica datos.
function normalizarEmail(valor) {
  return typeof valor === 'string' ? valor.trim().toLowerCase() : '';
}

function evaluarReclamoCompra({ authUser, compradorEmail, cuentaDestinoId }) {
  if (!authUser?.id || !cuentaDestinoId || authUser.id !== cuentaDestinoId) {
    return { permitido: false, motivo: 'IDENTIDAD_NO_COINCIDE' };
  }
  // No alcanza conocer el email: se exige confirmacion del proveedor de Auth.
  if (!authUser.email_confirmed_at) {
    return { permitido: false, motivo: 'CORREO_NO_VERIFICADO' };
  }
  const emailAuth = normalizarEmail(authUser.email);
  const emailCompra = normalizarEmail(compradorEmail);
  if (!emailAuth || !emailCompra || emailAuth !== emailCompra) {
    return { permitido: false, motivo: 'CORREO_NO_COINCIDE' };
  }
  return { permitido: true, motivo: 'IDENTIDAD_VERIFICADA' };
}

module.exports = { normalizarEmail, evaluarReclamoCompra };
