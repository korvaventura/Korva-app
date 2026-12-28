'use strict';
const MERCADO_AR='AR';
const MERCADO_INT='INT';
function mercadoPorLocale(locale) {
 const limpio=String(locale||'').replace('_','-');
 const partes=limpio.split('-');
 return partes.some((x,i)=>i>0 && x.toUpperCase()==='AR')?MERCADO_AR:MERCADO_INT;
}
function mercadoPorDefecto() {
 try {return mercadoPorLocale(Intl.DateTimeFormat().resolvedOptions().locale);} catch {return MERCADO_INT;}
}
function precioPorMercado(challenge,mercado=MERCADO_INT) {
 const key=mercado===MERCADO_AR?'price_ars':'price_usd';
 const value=challenge?.[key];
 if(typeof value!=='number' && (typeof value!=='string'||!value.trim()))return null;
 const num=Number(value);
 if(!Number.isFinite(num)||num<=0)return null;
 return mercado===MERCADO_AR
  ? 'ARS $'+num.toLocaleString('es-AR',{maximumFractionDigits:2})
  : 'USD '+num.toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2});
}
function urlSegura(url){
 if(typeof url!=='string'||!/^https:\/\//i.test(url))return null;
 try {const parsed=new URL(url);return parsed.protocol==='https:' && parsed.hostname && !parsed.username && !parsed.password?url:null;} catch{return null;}
}
function enlacePorMercado(challenge,mercado=MERCADO_INT) {
 // Nunca caer en tienda internacional silenciosamente cuando se eligió AR.
 const campo=mercado===MERCADO_AR?'link_shopify_ar':'link_shopify';
 return urlSegura(challenge?.[campo]);
}
module.exports={MERCADO_AR,MERCADO_INT,mercadoPorLocale,mercadoPorDefecto,precioPorMercado,enlacePorMercado};
