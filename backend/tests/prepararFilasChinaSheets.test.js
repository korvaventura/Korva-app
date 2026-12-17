'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { HEADERS, construirDireccion, prepararFilasChina } = require('../lib/prepararFilasChinaSheets');

const pedido = () => ({
  id: 'shopify-123', deposito: 'china', aptoParaCargar: true,
  destinatario: { nombre: 'Comprador', email: 'comprador@example.test' },
  direccion: { direccion: 'Manuel Othón 115', ciudad: 'Salamanca',
    provincia: 'Guanajuato', codigo_postal: '36780',
    pais: 'México', telefono: '123456', referencia: 'Casa' },
  items: [{ sku: '1001-RY-004', cantidad: 1 }],
});

test('dirección completa con Reference al final', () => {
  const p = pedido();
  assert.equal(construirDireccion(p.direccion),
    'Manuel Othón 115, Salamanca, Guanajuato, C.P. 36780, México. Reference: Casa');
});
test('sin referencia no incluye etiqueta vacía', () => {
  const d = { direccion: 'A 5', ciudad: 'Ciudad', pais: 'México' };
  assert.equal(construirDireccion(d), 'A 5, Ciudad, México');
});
test('China: columnas en orden y WAITING CONFIRMATION', () => {
  const rows = prepararFilasChina(pedido());
  assert.equal(HEADERS.length, 13);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].identificador_interno, 'shopify-123:1001-RY-004');
  assert.deepEqual(rows[0].valores.slice(0, 4),
    ['Comprador', 1, 'WAITING CONFIRMATION', '1001-RY-004']);
  assert.equal(rows[0].valores[5],
    'Manuel Othón 115, Salamanca, Guanajuato, C.P. 36780, México. Reference: Casa');
});
test('Argentina nunca exporta a China', () => {
  const p = pedido(); p.deposito = 'argentina';
  assert.deepEqual(prepararFilasChina(p), []);
});
test('pedido conjunto con 2 SKU crea dos filas del mismo envío', () => {
  const p = pedido();
  p.items = [{sku:'SKU-A',cantidad:1},{sku:'SKU-B',cantidad:2},{sku:'SKU-A',cantidad:1}];
  const rows = prepararFilasChina(p);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map(r => [r.identificador_interno,r.valores[1]]),
    [['shopify-123:SKU-A',2],['shopify-123:SKU-B',2]]);
});
test('no se prepara si el sistema actual no lo autorizó', () => {
  const p = pedido(); p.aptoParaCargar = false;
  assert.throws(() => prepararFilasChina(p), /no habilitado/);
});
test('no se exportan medallas sin SKU', () => {
  const p = pedido(); p.items[0].sku = '';
  assert.throws(() => prepararFilasChina(p), /SKU/);
});
