'use strict';
const crypto = require('node:crypto');
const SESSION_MS = 8 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 15 * 60 * 1000;
const attempts = new Map();
function secret() { const v = process.env.ADMIN_HTML_SESSION_SECRET || ''; return v.length >= 32 ? v : null; }
function hasConfig() { return Boolean((process.env.ADMIN_HTML_PASSWORD || '').length >= 12 && secret()); }
function same(a,b) { const ha=crypto.createHash('sha256').update(a).digest(); const hb=crypto.createHash('sha256').update(b).digest(); return crypto.timingSafeEqual(ha,hb); }
function encode(o) { return Buffer.from(JSON.stringify(o)).toString('base64url'); }
function sign(payload) { return crypto.createHmac('sha256',secret()).update(payload).digest('base64url'); }
function issueToken() { const payload=encode({type:'korva-html-admin',exp:Date.now()+SESSION_MS,nonce:crypto.randomBytes(16).toString('hex')}); return payload+'.'+sign(payload); }
function verifyToken(token) {
  if (!secret() || typeof token !== 'string' || token.length>2048) return false;
  const p=token.split('.');
  if (p.length!==2 || !/^[A-Za-z0-9_-]+$/.test(p[0]) || !/^[A-Za-z0-9_-]+$/.test(p[1])) return false;
  if (!same(sign(p[0]),p[1])) return false;
  try { const d=JSON.parse(Buffer.from(p[0],'base64url').toString()); return d.type==='korva-html-admin' && Number.isSafeInteger(d.exp) && Date.now()<d.exp; } catch { return false; }
}
function loginHandler(req,res) {
  res.set('Cache-Control','no-store');
  if (!hasConfig()) return res.status(503).json({error:'El acceso del Admin HTML todavía no está configurado en Railway.'});
  const ip=req.ip||'unknown',now=Date.now(),old=attempts.get(ip),cur=old&&old.until>now?old:{count:0,until:now+WINDOW_MS};
  if (cur.count>=MAX_ATTEMPTS) return res.status(429).json({error:'Demasiados intentos. Probá más tarde.'});
  const password=req.body&&req.body.password;
  if(typeof password!=='string'||password.length>512||!same(password,process.env.ADMIN_HTML_PASSWORD)) {
    cur.count++; attempts.set(ip,cur); return res.status(401).json({error:'Contraseña incorrecta.'});
  }
  attempts.delete(ip);
  return res.json({token:issueToken(),expires_in:SESSION_MS/1000});
}
module.exports={loginHandler,verifyToken};
