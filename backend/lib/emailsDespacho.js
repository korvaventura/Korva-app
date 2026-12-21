'use strict';
// Correos de despacho de medalla. Salen desde la cuenta de Gmail de Korva (GMAIL_USER),
// con los mismos textos que usaba el Apps Script de la hoja "Logistica Envios".
// Resend no sirve acá: solo envía desde dominios propios y estos correos salen de @gmail.com.
// Variables en Railway: GMAIL_USER, GMAIL_APP_PASSWORD (contraseña de aplicación de Google).
// La misma plantilla está copiada en el index.html del Admin para la vista previa:
// si cambiás un texto acá, cambialo también allá (buscar "PLANTILLAS DE CORREO").
const REMITENTE_NOMBRE = 'Korva Aventuras';   // mismo nombre que usaba el Apps Script

// Pie igual al del Apps Script
const FOOTER_KORVA =
  '<div style="background:#060f1e;padding:28px 40px;border-top:1px solid #1e3254;text-align:center;font-family:Georgia,serif;">' +
    '<p style="font-size:14px;color:#f2ede6;margin:0 0 4px 0;">Korva Aventuras · <a href="https://korva.run" style="color:#c8893a;text-decoration:none;">korva.run</a></p>' +
    '<p style="font-size:13px;color:#9fa8b0;margin:0 0 14px 0;font-style:italic;">Desafíos virtuales. Medallas reales.</p>' +
    '<p style="font-size:13px;margin:0 0 14px 0;"><a href="mailto:korvaventura@gmail.com" style="color:#d9d2c5;text-decoration:none;">korvaventura@gmail.com</a></p>' +
    '<p style="font-size:11px;color:#6b7785;margin:0;">© 2026 Korva Adventures LLC.</p>' +
  '</div>';

const URL_SIMPLIFICA = 'https://seguimiento.simplificafulfillment.com.ar/seguimiento';
const ASUNTO = '¡Tu medalla ya fue despachada! 🏔 - Korva Aventuras';

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Acepta el número solo o cualquier link de 17track (?nums= / #nums=)
function extraerNumeroTracking(valor) {
  const s = String(valor || '').trim();
  const m = s.match(/nums=([A-Za-z0-9-]+)/);
  return m ? m[1] : s;
}

// Local (Simplifica) solo si sale de Argentina y va a Argentina. Todo lo demás es internacional,
// incluidos los envíos desde China a clientes en Argentina.
function tipoDePlantilla(envio) {
  const pais = String(envio.pais || '').replace(/\s*\([^)]*\)/g, '').trim().toLowerCase();
  return envio.deposito_id === 'argentina' && (pais === '' || pais === 'argentina') ? 'argentina' : 'internacional';
}

function cabecera(titulo) {
  return '<div style="background:#0a1628;padding:40px 20px;font-family:Georgia,serif;">' +
    '<div style="max-width:600px;margin:0 auto;background:#0d1f3c;border:1px solid #1e3254;border-radius:4px;overflow:hidden;">' +
      '<div style="background:#0a1628;padding:32px 40px;border-bottom:2px solid #c8893a;">' +
        '<p style="font-size:11px;letter-spacing:0.3em;text-transform:uppercase;color:#c8893a;margin:0 0 8px 0;">Korva Aventuras</p>' +
        '<h1 style="font-size:28px;color:#f2ede6;margin:0;line-height:1.2;">' + titulo + '</h1>' +
      '</div>' +
      '<div style="padding:36px 40px;">';
}
const P = 'font-size:15px;color:#d9d2c5;line-height:1.8;margin:0 0 20px 0;';
const cierre = () => '</div>' + FOOTER_KORVA + '</div></div>';

function plantillaDespacho(envio) {
  const tipo = tipoDePlantilla(envio);
  const nombre = esc(envio.nombre);
  const tracking = esc(extraerNumeroTracking(envio.tracking_number));
  const ultimaMilla = esc(extraerNumeroTracking(envio.tracking_ultima_milla));
  const pais = esc(String(envio.pais || '').replace(/\s*\([^)]*\)/g, '').trim());
  const saludo = '<p style="font-size:16px;color:#f2ede6;margin:0 0 20px 0;">Hola <strong style="color:#c8893a;">' + nombre + '</strong>,</p>';

  if (tipo === 'argentina') {
    const html = cabecera('¡Tu medalla<br>va en camino!') + saludo +
      '<p style="font-size:15px;color:#d9d2c5;line-height:1.8;margin:0 0 24px 0;">Tu medalla ya fue despachada y se encuentra en camino.</p>' +
      '<div style="background:#0a1628;border-left:3px solid #c8893a;padding:20px;margin:0 0 28px 0;">' +
        '<p style="font-size:12px;letter-spacing:0.15em;text-transform:uppercase;color:#c8893a;margin:0 0 8px 0;">Número de seguimiento</p>' +
        '<p style="font-size:18px;font-family:Courier New,monospace;font-weight:bold;color:#f2ede6;margin:0 0 12px 0;letter-spacing:1px;">' + tracking + '</p>' +
        '<p style="font-size:13px;color:#9fa8b0;margin:0;line-height:1.4;">Link para copiar y pegar tu tracking number:<br><a href="' + URL_SIMPLIFICA + '" style="color:#c8893a;text-decoration:underline;">' + URL_SIMPLIFICA + '</a></p>' +
      '</div>' +
      '<p style="' + P + '">Queremos aprovechar para agradecerte por la paciencia y la confianza durante nuestras primeras entregas. Korva Aventuras es un proyecto joven que estamos construyendo paso a paso junto a personas como vos.</p>' +
      '<p style="' + P + '">Cuando recibas tu medalla, nos ayudaría muchísimo si pudieras dejarnos una pequeña reseña o compartir una historia en Instagram mostrando tu medalla, el paquete o tu experiencia. Cada publicación nos ayuda a seguir creciendo y a llevar nuevas aventuras a más personas.</p>' +
      '<p style="font-size:15px;color:#d9d2c5;line-height:1.8;margin:0 0 24px 0;">Esperamos que disfrutes tu medalla tanto como nosotros disfrutamos crearla.</p>' +
      '<div style="margin:28px 0;border-top:1px solid #1e3254;"></div>' +
      '<p style="font-size:15px;color:#d9d2c5;line-height:1.8;margin:0;">Gracias por formar parte de esta primera edición y por demostrar que <strong>cada paso cuenta</strong>.<br><br>¡Te esperamos en la próxima aventura!<br><strong style="color:#f2ede6;">Equipo Korva Aventuras</strong></p>' +
      cierre();
    return { tipo, subject: ASUNTO, html };
  }

  const url17 = 'https://www.17track.net/?nums=' + encodeURIComponent(extraerNumeroTracking(envio.tracking_number));
  const html = cabecera('¡Tu medalla<br>va hacia ' + pais + '!') + saludo +
    '<p style="font-size:15px;color:#d9d2c5;line-height:1.8;margin:0 0 24px 0;">La espera terminó. Tu paquete ya se encuentra en camino hacia <strong>' + pais + '</strong>.</p>' +
    '<div style="background:#0a1628;border-left:3px solid #c8893a;padding:20px;margin:0 0 28px 0;">' +
      '<p style="font-size:12px;letter-spacing:0.15em;text-transform:uppercase;color:#c8893a;margin:0 0 8px 0;">Número de seguimiento internacional</p>' +
      '<p style="font-size:18px;font-family:Courier New,monospace;font-weight:bold;color:#f2ede6;margin:0 0 12px 0;letter-spacing:1px;">' + tracking + '</p>' +
      (ultimaMilla
        ? '<p style="font-size:12px;letter-spacing:0.15em;text-transform:uppercase;color:#c8893a;margin:0 0 8px 0;">Seguimiento en tu país</p>' +
          '<p style="font-size:16px;font-family:Courier New,monospace;font-weight:bold;color:#f2ede6;margin:0 0 12px 0;letter-spacing:1px;">' + ultimaMilla + '</p>'
        : '') +
      '<p style="font-size:13px;color:#9fa8b0;margin:0;line-height:1.4;">Link para rastrear tu paquete:<br><a href="' + url17 + '" style="color:#c8893a;text-decoration:underline;">Rastrear paquete aquí</a></p>' +
    '</div>' +
    '<p style="' + P + '">Ten en cuenta que los envíos internacionales pueden tardar un poco más debido a los procesos de aduana de cada país, pero tu medalla ya está un paso más cerca de tus manos.</p>' +
    '<p style="' + P + '">Queremos aprovechar para agradecerte por la paciencia y la confianza durante nuestras primeras entregas. Korva Aventuras es un proyecto joven que estamos construyendo paso a paso junto a personas como vos.</p>' +
    '<p style="' + P + '">Cuando la recibas, nos ayudaría muchísimo si pudieras dejarnos una pequeña reseña por mensaje junto con una foto, o compartir una historia en Instagram mostrando tu recompensa. Ver a Korva Aventuras llegar a otros países es nuestro mayor motor.</p>' +
    '<div style="margin:28px 0;border-top:1px solid #1e3254;"></div>' +
    '<p style="font-size:15px;color:#d9d2c5;line-height:1.8;margin:0;">Gracias por llevar nuestros retos más allá de las fronteras. ¡Cada paso cuenta!<br><br><strong style="color:#f2ede6;">Equipo Korva Aventuras</strong></p>' +
    cierre();
  return { tipo, subject: ASUNTO, html };
}

// Manda el correo por Gmail. Devuelve el id del mensaje.
// Después de esto, el endpoint tiene que marcar envios.mail_enviado = true.
let transporte = null;
function gmail() {
  if (!transporte) {
    const nodemailer = require('nodemailer');
    if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
      throw new Error('Faltan GMAIL_USER / GMAIL_APP_PASSWORD en las variables de Railway');
    }
    transporte = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
    });
  }
  return transporte;
}

// Modo de envío (variable ENVIOS_CORREO_MODO en Railway):
//   desactivado (por defecto) → no sale ningún correo
//   prueba                    → todos los correos van SOLO a ENVIOS_CORREO_PRUEBA, con [PRUEBA] en el asunto
//   real                      → van al cliente
function modoCorreo(env = process.env) {
  const m = String(env.ENVIOS_CORREO_MODO || '').trim().toLowerCase();
  return m === 'real' || m === 'prueba' ? m : 'desactivado';
}

async function enviarMailDespacho(envio, transporteInyectado = null, env = process.env) {
  const modo = modoCorreo(env);
  if (modo === 'desactivado') {
    const e = new Error('Correos desactivados (ENVIOS_CORREO_MODO no es "prueba" ni "real")');
    e.codigo = 'correos_desactivados';
    throw e;
  }
  const destinoPrueba = String(env.ENVIOS_CORREO_PRUEBA || '').trim();
  if (modo === 'prueba' && !destinoPrueba) throw new Error('Modo prueba sin ENVIOS_CORREO_PRUEBA');
  if (!envio.email) throw new Error('El envío no tiene email');
  if (!envio.tracking_number) throw new Error('El envío no tiene número de tracking');
  const { subject, html } = plantillaDespacho(envio);
  const info = await (transporteInyectado || gmail()).sendMail({
    from: { name: REMITENTE_NOMBRE, address: env.GMAIL_USER || 'korvaventura@gmail.com' },
    to: modo === 'prueba' ? destinoPrueba : envio.email,
    subject: modo === 'prueba' ? `[PRUEBA → ${envio.email}] ${subject}` : subject,
    html,
  });
  return { id: info.messageId, modo };
}

module.exports = { plantillaDespacho, enviarMailDespacho, tipoDePlantilla, extraerNumeroTracking, modoCorreo };
