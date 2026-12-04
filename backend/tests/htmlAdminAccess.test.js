'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loginHandler, verifyToken } = require('../middleware/htmlAdminAccess');
function mockRes() {
  return {
    statusCode: 200, headers: {},
    status(n) { this.statusCode = n; return this; },
    set(k,v) { this.headers[k]=v; return this; },
    json(body) { this.body=body; return this; }
  };
}
const password='password-for-tests-only-1234';
const secret='this-is-a-test-session-secret-long-enough-123456';
test('login con contraseña correcta entrega sesión firmada', () => {
  const oldP=process.env.ADMIN_HTML_PASSWORD, oldS=process.env.ADMIN_HTML_SESSION_SECRET;
  try {
    process.env.ADMIN_HTML_PASSWORD=password;
    process.env.ADMIN_HTML_SESSION_SECRET=secret;
    const res=mockRes();
    loginHandler({ip:'test-success',body:{password}},res);
    assert.equal(res.statusCode,200);
    assert.equal(verifyToken(res.body.token),true);
    assert.equal(verifyToken(res.body.token+'x'),false);
  } finally {
    if(oldP === undefined) delete process.env.ADMIN_HTML_PASSWORD; else process.env.ADMIN_HTML_PASSWORD=oldP;
    if(oldS === undefined) delete process.env.ADMIN_HTML_SESSION_SECRET; else process.env.ADMIN_HTML_SESSION_SECRET=oldS;
  }
});
test('sin configuracion en Railway no habilita login', () => {
  const old=process.env.ADMIN_HTML_SESSION_SECRET;
  try {
    delete process.env.ADMIN_HTML_SESSION_SECRET;
    const res=mockRes();
    loginHandler({ip:'test-no-config',body:{password}},res);
    assert.equal(res.statusCode,503);
  } finally {
    if(old === undefined) delete process.env.ADMIN_HTML_SESSION_SECRET; else process.env.ADMIN_HTML_SESSION_SECRET=old;
  }
});
