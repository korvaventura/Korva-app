'use strict';
const crypto = require('node:crypto');
const requireAdmin = require('./requireAdmin');

// Únicamente para enlaces individuales de bib/certificado; no usar en /admin
// ni en herramientas masivas. El header conserva el middleware preexistente.
function createRequireAdminOLink(adminMiddleware = requireAdmin, getKey = () => process.env.ADMIN_LINK_KEY) {
  return (req, res, next) => {
    const configured = getKey();
    const candidate = req.query?.k;
    if (typeof configured === 'string' && configured.length >= 24 &&
        typeof candidate === 'string') {
      // Comparar hashes de longitud constante, no los secretos directamente.
      const expected = crypto.createHash('sha256').update(configured, 'utf8').digest();
      const received = crypto.createHash('sha256').update(candidate, 'utf8').digest();
      if (crypto.timingSafeEqual(expected, received)) {
        req.adminEmail = 'admin-link';
        return next();
      }
    }
    // Sin clave válida: comportamiento idéntico al middleware de Admin.
    return adminMiddleware(req, res, next);
  };
}

module.exports = createRequireAdminOLink();
module.exports.createRequireAdminOLink = createRequireAdminOLink;
