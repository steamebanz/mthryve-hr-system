const test = require('node:test');
const assert = require('node:assert/strict');
const { connectLambda, getStore } = require('@netlify/blobs');
const { createFunction } = require('../netlify/functions/lib/sheets-adapter');

const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const env = {
  APP_URL: 'https://app.example.test/', SUPABASE_URL: 'https://data.example.test', SUPABASE_ANON_KEY: 'test-publishable-key',
  GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-client-secret',
  GOOGLE_OAUTH_REDIRECT_URI: 'https://app.example.test/.netlify/functions/sheets', SHEETS_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64')
};

// In-memory stand-in for the Netlify Blobs edge, with ETag preconditions like the real service.
function edge() {
  const entries = new Map(), requests = [];
  let version = 0;
  const fetch = async (raw, options = {}) => {
    const url = new URL(raw), method = options.method.toUpperCase(), headers = options.headers || {};
    requests.push({ host: url.host, method });
    const key = url.pathname.split('/').slice(3).join('/'), current = entries.get(key);
    if (method === 'GET') return current ? new Response(current.body, { status: 200, headers: { etag: current.etag } }) : new Response(null, { status: 404 });
    if (method !== 'PUT') throw new Error('Unexpected Blobs method ' + method);
    if ((headers['if-none-match'] === '*' && current) || (headers['if-match'] && (!current || current.etag !== headers['if-match']))) return new Response(null, { status: 412 });
    const etag = '"' + ++version + '"';
    entries.set(key, { body: String(options.body), etag });
    return new Response(null, { status: 200, headers: { etag } });
  };
  return { entries, requests, fetch };
}

function fullContextStore(backend) {
  return getStore({ name: 'mthryve-sheets', siteID: 'site', token: 'blobs-token', edgeURL: 'https://edge.example', uncachedEdgeURL: 'https://uncached.example', fetch: backend.fetch });
}

class MockOAuth2Client {
  generateAuthUrl(options) { return 'https://accounts.google.com/mock?state=' + options.state; }
}

function supabase(raw) {
  const url = new URL(raw);
  return Promise.resolve({ ok: true, json: async () => url.pathname === '/auth/v1/user' ? { id: userId } : [{ id: userId, role: 'hr_intern', status: 'active' }] });
}

function call(handler, body, headers = {}) {
  return handler(new Request('https://app.example.test/.netlify/functions/sheets', { method: 'POST',
    headers: { authorization: 'Bearer supabase-test-token', 'content-type': 'application/json', origin: 'https://app.example.test', ...headers }, body: JSON.stringify(body) }));
}

test('Lambda-compatible Blobs context cannot serve strong reads, which caused BlobsConsistencyError', async () => {
  const blobs = Buffer.from(JSON.stringify({ url: 'https://edge.example', token: 'blobs-token' })).toString('base64');
  try {
    connectLambda({ blobs, headers: { 'x-nf-deploy-id': 'deploy', 'x-nf-site-id': 'site' } });
    await assert.rejects(getStore('mthryve-sheets').getWithMetadata('user/x', { type: 'json', consistency: 'strong' }), { name: 'BlobsConsistencyError' });
  } finally { delete process.env.NETLIFY_BLOBS_CONTEXT; }
});

test('status and start use strong reads and conditional writes against a full Blobs context', async () => {
  const backend = edge(), logs = [];
  const handler = createFunction({ env, fetch: supabase, getStore: () => fullContextStore(backend), OAuth2Client: MockOAuth2Client, log: line => logs.push(line) });
  const status = await call(handler, { action: 'status' });
  assert.equal(status.status, 200);
  assert.deepEqual(await status.json(), { connected: false });
  const start = await call(handler, { action: 'start' });
  assert.equal(start.status, 200);
  assert.match((await start.json()).url, /^https:\/\/accounts\.google\.com\//);
  assert.match(start.headers.get('set-cookie'), /HttpOnly/);
  assert.deepEqual(logs, []);
  assert.ok(backend.requests.some(r => r.method === 'GET' && r.host === 'uncached.example'));
  assert.ok(backend.requests.every(r => r.method !== 'GET' || r.host === 'uncached.example'));
  assert.ok([...backend.entries.keys()].some(key => key.startsWith('state/')));
  assert.equal(backend.entries.get('lock/user/' + userId).body, '{"until":0}');
});

test('an existing unexpired lock still rejects the operation with the real Blobs store', async () => {
  const backend = edge();
  backend.entries.set('lock/user/' + userId, { body: JSON.stringify({ until: Date.now() + 60000 }), etag: '"held"' });
  const handler = createFunction({ env, fetch: supabase, getStore: () => fullContextStore(backend), OAuth2Client: MockOAuth2Client });
  const response = await call(handler, { action: 'start' });
  assert.equal(response.status, 409);
  assert.equal(backend.entries.get('lock/user/' + userId).etag, '"held"');
});

test('storage initialization failures are logged by category and return a generic response', async () => {
  const logs = [];
  const handler = createFunction({ env, fetch: supabase, OAuth2Client: MockOAuth2Client, log: line => logs.push(line),
    getStore() { const error = new Error('The environment has not been configured to use Netlify Blobs: siteID'); error.name = 'MissingBlobsEnvironmentError'; throw error; } });
  const response = await call(handler, { action: 'status' });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /storage is unavailable/);
  assert.equal(JSON.parse(logs[0]).category, 'blobs_environment');
  assert.equal(JSON.parse(logs[0]).stage, 'initialization');
});

test('OAuth callback redirects keep their Location and cookie headers', async () => {
  const backend = edge();
  const handler = createFunction({ env, fetch: supabase, getStore: () => fullContextStore(backend), OAuth2Client: MockOAuth2Client });
  const response = await handler(new Request('https://app.example.test/.netlify/functions/sheets?state=bad', { method: 'GET', redirect: 'manual' }));
  assert.equal(response.status, 303);
  assert.match(response.headers.get('location'), /sheets_error=invalid/);
});
