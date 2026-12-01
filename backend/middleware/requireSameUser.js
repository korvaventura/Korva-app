'use strict';

// Guard de propiedad para futuras rutas autenticadas.
// IMPORTANTE: modulo aislado; no esta conectado a ninguna ruta de produccion.
// Requiere que requireUser autentique el JWT antes de usar el middleware.
function coincideUsuarioAutenticado(usuarioAutenticado, usuarioSolicitado) {
  if (typeof usuarioAutenticado !== 'string' || !usuarioAutenticado.trim()) return false;
  if (typeof usuarioSolicitado !== 'string' || !usuarioSolicitado.trim()) return false;
  return usuarioAutenticado === usuarioSolicitado;
}

function requireSameUser(obtenerIdSolicitado) {
  if (typeof obtenerIdSolicitado !== 'function') {
    throw new TypeError('requireSameUser necesita una funcion para obtener el ID solicitado');
  }
  return (req, res, next) => {
    const requestedId = obtenerIdSolicitado(req);
    if (!req.userId) {
      return res.status(401).json({ error: 'Sesion no autenticada.' });
    }
    if (!coincideUsuarioAutenticado(req.userId, requestedId)) {
      return res.status(403).json({ error: 'No tenes permiso para acceder a esta cuenta.' });
    }
    return next();
  };
}

module.exports = { coincideUsuarioAutenticado, requireSameUser };
