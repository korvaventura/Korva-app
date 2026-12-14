'use strict';const test=require('node:test'),assert=require('node:assert/strict');
const {combinarDEM}=require('./leerDEM');
function dem(r,h){return {version:1,previewOnly:true,nx:2,nz:2,minX:-r,maxX:r,minZ:-r,maxZ:r,centro:{lat:0,lon:0},heightsM:[h,h,h,h],tiles:[{url:'https://example.invalid/dem',sha256:'a'.repeat(64)}]};}
test('mantiene detalle central y fusiona solo el límite real sin extrapolar',()=>{
 const f=combinarDEM(dem(10,200),dem(200,100),{lat:0,lon:0},4);
 assert.equal(f(0,0).h,200);assert.equal(f(8,0).h,150);assert.equal(f(10,0).h,100);assert.equal(f(180,0).h,100);
 assert.throws(()=>f(210,0),/fuera de cobertura/);
});
