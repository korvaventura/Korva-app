// Diagnóstico administrativo, exclusivamente de lectura.
// El modo de ejecución automática no se habilita hasta validar la reconciliación
// con Health, pauses, eventos y escritura CAS.
const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const requireAdmin = require('../middleware/requireAdmin');
const { reporteSombraActivos } = require('../lib/progresoSombra');
const { generarDiagnostico } = require('../lib/diagnosticoCompletados');
const router = express.Router();

router.get('/', requireAdmin, async (req, res) => {
  if (req.query.dry_run !== '1') {
    return res.status(400).json({
      error: 'Solo se permite dry_run=1. No se realiza ninguna corrección automática.',
    });
  }
  try {
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET);
    const datos = await reporteSombraActivos(supabase);
    const diagnostico = generarDiagnostico(datos.desafios);
    return res.json({
      modo: 'diagnostico',
      dry_run: true,
      solo_lectura: true,
      datos_fuente: 'progreso_4a_sombra',
      advertencias: [
        'No incluye residuales Health ni modifica datos.',
        'Los casos señalados NO deben completarse sin verificar el motor y eventos existentes.',
      ],
      ...diagnostico,
    });
  } catch (err) {
    console.error('Error en diagnóstico de completados:', err);
    return res.status(500).json({ error: 'No se pudo generar el diagnóstico.' });
  }
});
module.exports = router;
