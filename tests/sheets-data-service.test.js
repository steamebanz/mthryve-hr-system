const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'mt-data-service.js'), 'utf8');

function setup() {
  let listener, fetchCalls = [], resolveResponse;
  const user = { id: 'manager', role: 'management', status: 'active' };
  const window = { MTAuth: { onAuthStateChange(fn) { listener = fn; fn({ initialized: true, user }); } } };
  const fetch = async (url, options) => {
    fetchCalls.push({ url, options });
    if (resolveResponse) await new Promise(resolve => { resolveResponse.resolve = resolve; });
    return { ok: true, json: async () => ({ connected: true }) };
  };
  vm.runInNewContext(source, { window, fetch, Error, JSON, Object, Array, Number });
  window.MTDataService.registerClient({
    from() {}, rpc() {},
    auth: { async getSession() { return { data: { session: { access_token: 'session-token', user: { id: 'manager' } } } }; } }
  });
  return { service: window.MTDataService, fetchCalls, listener, user, defer() { resolveResponse = {}; return resolveResponse; } };
}

test('Sheets calls use the shared authenticated session and only the fixed Netlify endpoint', async () => {
  const { service, fetchCalls } = setup();
  const response = await service.sheetsIntegration({ action: 'status' });
  assert.equal(response.connected, true);
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].url, '/.netlify/functions/sheets');
  assert.equal(fetchCalls[0].options.headers.Authorization, 'Bearer session-token');
  assert.equal(fetchCalls[0].options.method, 'POST');
  assert.doesNotMatch(JSON.stringify(response), /session-token/);
});

test('Sheets calls do not return data after an account is signed out and restored', async () => {
  const f = setup(), deferred = f.defer();
  const promise = f.service.sheetsIntegration({ action: 'status' });
  await new Promise(resolve => setImmediate(resolve));
  f.listener({ initialized: false, user: null });
  f.listener({ initialized: true, user: f.user });
  deferred.resolve();
  await assert.rejects(promise, /session changed/i);
});
