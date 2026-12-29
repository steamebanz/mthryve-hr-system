import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../netlify/functions/lib/engine.js';
import { encryptSecret, sha256 } from '../netlify/functions/lib/crypto-vault.js';
import { createGoogleSheets } from '../netlify/functions/lib/google-sheets.js';
import { cleanupExpiredSessions, createAuthenticator } from '../netlify/functions/lib/server-auth.js';
import { normalizeHeaders, parseSpreadsheetReference } from '../netlify/functions/lib/identity.js';
import { moduleRegistry } from '../src/module-registry.js';

const OWNER_ID = '123e4567-e89b-42d3-a456-426614174000';
const ACCOUNT_ID = '223e4567-e89b-42d3-a456-426614174000';
const DEPARTMENT_ID = '323e4567-e89b-42d3-a456-426614174000';
const SPREADSHEET_ID = 'spreadsheet123456789012345';
const ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
const ENV = {
  APP_URL: 'https://bridge.example.test/data-bridge/',
  INBOUND_GOOGLE_CLIENT_ID: 'client-id',
  INBOUND_GOOGLE_CLIENT_SECRET: 'client-secret',
  INBOUND_GOOGLE_REDIRECT_URI: 'https://bridge.example.test/.netlify/functions/inbound/oauth/callback',
  INBOUND_TOKEN_ENCRYPTION_KEY: ENCRYPTION_KEY,
  SUPABASE_URL: 'https://supabase.example.test',
  SUPABASE_ANON_KEY: 'sb_publishable_12345678901234567890'
};

class MemoryBlobs {
  constructor() {
    this.items = new Map();
    this.sequence = 0;
  }

  async getWithMetadata(key) {
    const item = this.items.get(key);
    return item ? { data: structuredClone(item.data), etag: item.etag, metadata: {} } : null;
  }

  async setJSON(key, data, options = {}) {
    const existing = this.items.get(key);
    if (options.onlyIfNew && existing) return { modified: false, etag: existing.etag };
    if (options.onlyIfMatch && options.onlyIfMatch !== existing?.etag) return { modified: false, etag: existing?.etag };
    const etag = `etag-${++this.sequence}`;
    this.items.set(key, { data: structuredClone(data), etag });
    return { modified: true, etag };
  }

  async delete(key) {
    this.items.delete(key);
  }

  list({ prefix = '', cursor, limit = 100, paginate = false } = {}) {
    if (paginate) {
      const keys = [...this.items.keys()].filter(key => key.startsWith(prefix)).sort();
      const pageSize = this.pageSize || 1000;
      return (async function* () {
        for (let offset = 0; offset < keys.length; offset += pageSize) {
          yield { blobs: keys.slice(offset, offset + pageSize).map(key => ({ key })), directories: [] };
        }
        if (!keys.length) yield { blobs: [], directories: [] };
      })();
    }
    const keys = [...this.items.keys()].filter(key => key.startsWith(prefix) && !key.slice(prefix.length).includes('/')).sort();
    const offset = Number(cursor || 0);
    const page = keys.slice(offset, offset + limit);
    const next = offset + page.length;
    return Promise.resolve({ blobs: page.map(key => ({ key })), cursor: next < keys.length ? String(next) : null, complete: next >= keys.length });
  }
}

function buildFetch({ role = 'hr_admin', rows } = {}) {
  let activeRole = role;
  const sheetRows = rows || new Map([
    [1, ['Stable ID', 'Full Name', 'Email', 'School', 'Course', 'Hours', 'Department ID']],
    [2, ['app-1', 'Avery Example', 'avery@example.test', 'Example University', 'Design', '450', DEPARTMENT_ID]]
  ]);
  const requests = [];
  const fetcher = async (input, options = {}) => {
    const url = new URL(input);
    const method = options.method || 'GET';
    requests.push({ url, method });
    if (url.hostname === 'supabase.example.test' && url.pathname === '/auth/v1/user') {
      return Response.json({ id: OWNER_ID, email: 'hr@example.test' });
    }
    if (url.hostname === 'supabase.example.test' && url.pathname === '/rest/v1/profiles') {
      return Response.json([{ id: OWNER_ID, role: activeRole, status: 'active' }]);
    }
    if (url.hostname === 'supabase.example.test' && url.pathname === '/rest/v1/departments') {
      return Response.json([{ id: DEPARTMENT_ID, name: 'People Operations' }]);
    }
    if (url.hostname === 'oauth2.googleapis.com') {
      return Response.json({ access_token: 'short-lived-test-access-token' });
    }
    if (url.hostname === 'sheets.googleapis.com') {
      const path = decodeURIComponent(url.pathname);
      if (!path.includes('/values/')) {
        return Response.json({
          spreadsheetId: SPREADSHEET_ID,
          properties: { title: 'OJT Intake' },
          sheets: [{ properties: { sheetId: 7, title: 'Incoming', gridProperties: { rowCount: 4, columnCount: 7 } } }]
        });
      }
      const range = path.split('/values/')[1];
      const start = Number(range.match(/!A(\d+):/)[1]);
      const end = Number(range.match(/:(?:[A-Z]+)(\d+)$/)[1]);
      const values = [];
      for (let rowNumber = start; rowNumber <= end; rowNumber++) {
        if (sheetRows.has(rowNumber)) values.push(sheetRows.get(rowNumber));
        else values.push([]);
      }
      while (values.length && values[values.length - 1].length === 0) values.pop();
      return Response.json({ range, values });
    }
    return Response.json({ error: `Unexpected test request: ${method} ${url.href}` }, { status: 500 });
  };
  return { fetcher, requests, sheetRows, setRole(value) { activeRole = value; } };
}

async function seedGoogleAccount(store) {
  const key = Buffer.from(ENCRYPTION_KEY, 'base64');
  await store.setJSON(`user/${OWNER_ID}/account/${ACCOUNT_ID}`, {
    id: ACCOUNT_ID,
    ownerId: OWNER_ID,
    googleSubject: 'google-subject',
    email: 'sheets@example.test',
    status: 'connected',
    token: encryptSecret('refresh-token', key, `mthryve-data-bridge-inbound:v1:user:${OWNER_ID}:account:${ACCOUNT_ID}:refresh`),
    scopes: ['https://www.googleapis.com/auth/drive.metadata.readonly'],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }, { onlyIfNew: true });
}

async function api(engine, path, { method = 'GET', body, headers = {} } = {}) {
  const requestHeaders = new Headers({ authorization: 'Bearer test-access-token', origin: 'https://bridge.example.test', ...headers });
  if (body !== undefined) requestHeaders.set('content-type', 'application/json');
  const response = await engine.handle(new Request(`https://bridge.example.test/api/inbound/${path}`, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body)
  }));
  return { response, body: await response.json() };
}

async function createOjtSource(engine, fields = {
  full_name: { sourceIndex: 1 },
  email: { sourceIndex: 2 },
  school: { sourceIndex: 3 },
  course: { sourceIndex: 4 },
  required_hours: { sourceIndex: 5 },
  department_id: { sourceIndex: 6 }
}) {
  const created = await api(engine, 'sources', {
    method: 'POST',
    body: {
      accountId: ACCOUNT_ID,
      spreadsheetReference: SPREADSHEET_ID,
      worksheetName: 'Incoming',
      moduleId: 'ojt-information',
      stableKeyColumnIndex: 0
    }
  });
  assert.equal(created.response.status, 201);
  const sourceId = created.body.source.id;
  const mapping = await api(engine, `sources/${sourceId}/mapping`, { method: 'POST', body: { fields } });
  assert.equal(mapping.response.status, 201);
  const departments = await api(engine, 'departments');
  assert.equal(departments.response.status, 200);
  return sourceId;
}

async function stageOjtRecords(engine, sourceId, idempotencyKey = 'stage-ojt-records') {
  const created = await api(engine, `sources/${sourceId}/backfill`, {
    method: 'POST',
    headers: { 'idempotency-key': idempotencyKey }
  });
  assert.equal(created.response.status, 202);
  const advanced = await api(engine, `jobs/${created.body.job.id}/advance`, { method: 'POST' });
  assert.equal(advanced.body.job.status, 'completed');
  return api(engine, 'records?limit=20');
}

test('spreadsheet references reject non-Google hosts and accept standard spreadsheet IDs', () => {
  assert.equal(parseSpreadsheetReference(SPREADSHEET_ID), SPREADSHEET_ID);
  assert.equal(parseSpreadsheetReference(`https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit`), SPREADSHEET_ID);
  assert.throws(() => parseSpreadsheetReference('https://attacker.example/spreadsheets/d/12345678901234567890'), /standard HTTPS Google Sheets URL/);
});

test('duplicate worksheet headers get distinct column labels without shifting source indexes', () => {
  assert.deepEqual(normalizeHeaders(['Name', 'Phone', 'Phone', '']), [
    'Name', 'Phone (column 2)', 'Phone (column 3)', 'Unlabeled column 4'
  ]);
});

test('source uses the selected worksheet header row throughout mapping and backfill', async () => {
  const rows = new Map([
    [1, ['Title row']],
    [3, ['Stable ID', 'Full Name']],
    [4, ['record-1', 'Avery Example']]
  ]);
  const { fetcher } = buildFetch({ rows });
  const store = new MemoryBlobs();
  await seedGoogleAccount(store);
  const engine = createEngine({ env: ENV, store, fetch: fetcher, log: () => {} });
  const created = await api(engine, 'sources', {
    method: 'POST',
    body: {
      accountId: ACCOUNT_ID,
      spreadsheetReference: SPREADSHEET_ID,
      worksheetName: 'Incoming',
      moduleId: 'ats-recruitment',
      headerRowNumber: 3,
      stableKeyColumnIndex: 0
    }
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.body.source.headerRowNumber, 3);
  assert.deepEqual(created.body.source.headers, ['Stable ID', 'Full Name']);

  const mapping = await api(engine, `sources/${created.body.source.id}/mapping`, {
    method: 'POST',
    body: { fields: { full_name: { sourceIndex: 1 } } }
  });
  assert.equal(mapping.response.status, 201);

  const job = await api(engine, `sources/${created.body.source.id}/backfill`, { method: 'POST' });
  assert.equal(job.body.job.progress.nextRow, 4);
  const advanced = await api(engine, `jobs/${job.body.job.id}/advance`, { method: 'POST' });
  assert.equal(advanced.body.job.status, 'completed');
  assert.equal(advanced.body.records[0].sourceRowNumber, 4);
  assert.deepEqual(advanced.body.records[0].rawSourceHeaders, ['Stable ID', 'Full Name']);

  const updated = await api(engine, `sources/${created.body.source.id}`, {
    method: 'PATCH',
    body: { headerRowNumber: 1, stableKeyColumnIndex: null }
  });
  assert.equal(updated.response.status, 200);
  assert.equal(updated.body.source.id, created.body.source.id);
  assert.equal(updated.body.source.headerRowNumber, 1);
  assert.deepEqual(updated.body.source.headers, ['Title row']);
  assert.equal(updated.body.source.stableKeyColumnIndex, null);
  const staged = await api(engine, 'records?limit=20');
  assert.equal(staged.body.records.length, 1);
  assert.equal(staged.body.records[0].sourceRowNumber, 4);
});

test('OAuth state is single-use, encrypted in storage, and scrubbed after exchange', async () => {
  const store = new MemoryBlobs();
  const fetcher = async input => {
    const url = new URL(input);
    if (url.hostname === 'oauth2.googleapis.com') {
      return Response.json({
        access_token: 'short-lived-access-token',
        refresh_token: 'long-lived-refresh-token',
        scope: 'https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/drive.metadata.readonly https://www.googleapis.com/auth/userinfo.email'
      });
    }
    if (url.hostname === 'www.googleapis.com') {
      return Response.json({ sub: 'google-subject', email: 'sheets@example.test', email_verified: true });
    }
    return Response.json({}, { status: 404 });
  };
  const google = createGoogleSheets({ env: ENV, store, fetch: fetcher });
  const start = await google.startOAuth(OWNER_ID);
  const state = new URL(start.url).searchParams.get('state');
  const callback = await google.handleOAuthCallback(new URL(`https://bridge.example.test/.netlify/functions/inbound/oauth/callback?state=${state}&code=authorization-code`));
  assert.match(callback.redirect, /inbound_google=complete/);
  const account = await google.exchangeCode(OWNER_ID, state);
  assert.equal(account.email, 'sheets@example.test');
  assert.equal(Object.prototype.hasOwnProperty.call(account, 'token'), false);

  const stateKey = `oauth/state/${sha256(state)}`;
  const savedState = (await store.getWithMetadata(stateKey)).data;
  assert.equal(savedState.status, 'completed');
  assert.equal(Object.prototype.hasOwnProperty.call(savedState, 'code'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(savedState, 'verifier'), false);
  const storedAccount = (await store.getWithMetadata(`user/${OWNER_ID}/account/${account.id}`)).data;
  assert.notEqual(storedAccount.token, 'long-lived-refresh-token');
  await assert.rejects(google.exchangeCode(OWNER_ID, state), /expired, used, or belongs/);
});

test('OAuth exchange failures remove encrypted authorization code and PKCE verifier', async () => {
  const store = new MemoryBlobs();
  const fetcher = async input => {
    const url = new URL(input);
    if (url.hostname === 'oauth2.googleapis.com') {
      return Response.json({
        access_token: 'short-lived-access-token',
        refresh_token: 'long-lived-refresh-token',
        scope: 'https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/drive.metadata.readonly'
      });
    }
    if (url.hostname === 'www.googleapis.com') return Response.json({}, { status: 503 });
    return Response.json({}, { status: 404 });
  };
  const google = createGoogleSheets({ env: ENV, store, fetch: fetcher });
  const start = await google.startOAuth(OWNER_ID);
  const state = new URL(start.url).searchParams.get('state');
  await google.handleOAuthCallback(new URL(`https://bridge.example.test/.netlify/functions/inbound/oauth/callback?state=${state}&code=authorization-code`));
  await assert.rejects(google.exchangeCode(OWNER_ID, state), /temporarily unavailable or rate-limited/);
  const failedState = (await store.getWithMetadata(`oauth/state/${sha256(state)}`)).data;
  assert.equal(failedState.status, 'failed');
  assert.equal(Object.prototype.hasOwnProperty.call(failedState, 'code'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(failedState, 'verifier'), false);
});

test('server authorization derives roles from the active Supabase profile', async () => {
  let actualRole = 'hr_admin';
  const fetcher = async (input) => {
    const url = new URL(input);
    if (url.pathname === '/auth/v1/user') return Response.json({ id: OWNER_ID });
    if (url.pathname === '/rest/v1/profiles') return Response.json([{ id: OWNER_ID, role: actualRole, status: 'active' }]);
    return Response.json({}, { status: 404 });
  };
  const auth = createAuthenticator({ env: ENV, fetch: fetcher });
  const request = new Request('https://bridge.example.test/api/inbound/workspace', {
    headers: { authorization: 'Bearer valid-access-token', 'x-user-role': 'management' }
  });
  assert.equal((await auth.requireAdmin(request)).role, 'hr_admin');
  actualRole = 'employee';
  await assert.rejects(auth.requireAdmin(request), /Management, HR Admin, or HR Intern access is required/);
});

test('browser sign-in receives only a short-lived HttpOnly cookie while Supabase tokens remain encrypted server-side', async () => {
  const store = new MemoryBlobs();
  const requests = [];
  const fetcher = async (input, options = {}) => {
    const url = new URL(input);
    requests.push({ url, options });
    if (url.pathname === '/auth/v1/token') {
      return Response.json({
        access_token: 'sensitive-short-lived-access-token',
        refresh_token: 'sensitive-refresh-token',
        expires_in: 3600,
        user: { id: OWNER_ID, email: 'hr@example.test' }
      });
    }
    if (url.pathname === '/auth/v1/user') return Response.json({ id: OWNER_ID, email: 'hr@example.test' });
    if (url.pathname === '/rest/v1/profiles') return Response.json([{ id: OWNER_ID, role: 'hr_admin', status: 'active' }]);
    return Response.json({}, { status: 404 });
  };
  const auth = createAuthenticator({ env: ENV, fetch: fetcher, store });
  const loginRequest = new Request('https://bridge.example.test/api/inbound/auth/login', {
    method: 'POST',
    headers: { origin: 'https://bridge.example.test' }
  });
  const session = await auth.signIn({ email: 'hr@example.test', password: 'secret' }, loginRequest);
  const cookie = session.headers['set-cookie'];
  assert.match(cookie, /^__Host-mthryve-data-bridge=[A-Za-z0-9_-]+;/);
  assert.match(cookie, /; Secure; HttpOnly; SameSite=Strict$/);
  assert.equal(session.actor.role, 'hr_admin');
  assert.equal(JSON.stringify(session).includes('sensitive-short-lived-access-token'), false);
  assert.equal(JSON.stringify(session).includes('sensitive-refresh-token'), false);
  assert.equal(JSON.stringify([...store.items.values()]).includes('sensitive-short-lived-access-token'), false);
  assert.equal(JSON.stringify([...store.items.values()]).includes('sensitive-refresh-token'), false);
  assert.equal(requests.some(item => item.options.body?.includes('secret')), true);

  const sessionRequest = new Request('https://bridge.example.test/api/inbound/auth/session', {
    headers: { cookie: cookie.split(';')[0] }
  });
  assert.equal((await auth.requireAdmin(sessionRequest)).role, 'hr_admin');
  const signedOut = await auth.signOut(new Request('https://bridge.example.test/api/inbound/auth/logout', {
    method: 'POST',
    headers: { origin: 'https://bridge.example.test', cookie: cookie.split(';')[0] }
  }));
  assert.match(signedOut.headers['set-cookie'], /Max-Age=0/);
  await assert.rejects(auth.requireAdmin(sessionRequest), /Your MThryve session expired/);
});

test('authentication diagnostics classify request failures without logging sensitive details', async () => {
  const sensitive = `person@example.test password-value ${ENV.SUPABASE_URL} ${ENV.SUPABASE_ANON_KEY} access-token refresh-token authorization-header cookie-value response-body`;
  const cases = [
    { category: 'timeout', error: new DOMException(sensitive, 'TimeoutError') },
    { category: 'timeout', error: new TypeError(sensitive, { cause: Object.assign(new Error(sensitive), { code: 'ETIMEDOUT' }) }) },
    { category: 'network', reason: 'dns', error: new TypeError(sensitive, { cause: Object.assign(new Error(sensitive), { code: 'ENOTFOUND' }) }) },
    { category: 'network', reason: 'tls', error: new TypeError(sensitive, { cause: Object.assign(new Error(sensitive), { code: 'CERT_HAS_EXPIRED' }) }) },
    { category: 'network', reason: 'connection', error: new TypeError(sensitive, { cause: Object.assign(new Error(sensitive), { code: 'ECONNREFUSED' }) }) },
    { category: 'invalid_url', error: Object.assign(new TypeError(sensitive), { code: 'ERR_INVALID_URL' }) },
    { category: 'unexpected', error: new Error(sensitive) },
    { category: 'unexpected', error: Object.assign(new TypeError(sensitive), { code: sensitive }) }
  ];
  for (const stage of ['password_token', 'user_verification']) {
    for (const { category, reason, error } of cases) {
      const logs = [];
      const fetcher = async input => {
        if (new URL(input).pathname === '/auth/v1/token' && stage === 'user_verification') {
          return Response.json({ access_token: 'access-token', refresh_token: 'refresh-token', expires_in: 3600 });
        }
        throw error;
      };
      const engine = createEngine({
        env: ENV, store: new MemoryBlobs(), fetch: fetcher,
        lookup: async () => ({ address: '192.0.2.1', family: 4 }),
        log: value => logs.push(value)
      });
      const response = await engine.handle(new Request('https://bridge.example.test/api/inbound/auth/login', {
        method: 'POST',
        headers: { origin: 'https://bridge.example.test', 'content-type': 'application/json', cookie: 'cookie-value', 'x-nf-request-id': sensitive },
        body: JSON.stringify({ email: 'person@example.test', password: 'password-value' })
      }));
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), {
        code: 'AUTH_UNAVAILABLE',
        error: 'MThryve authentication could not be reached. Try again shortly.'
      });
      const dnsExpected = stage === 'password_token' && category === 'network';
      assert.equal(logs.length, dnsExpected ? 2 : 1);
      assert.deepEqual(JSON.parse(logs[0]), { stage, category, ...(reason ? { reason } : {}) });
      if (dnsExpected) assert.deepEqual(JSON.parse(logs[1]), { stage: 'password_token', lookup: 'success' });
      for (const entry of logs) {
        for (const value of sensitive.split(' ')) assert.equal(entry.includes(value), false);
        assert.equal(entry.includes('192.0.2.1'), false);
      }
    }
  }
});

test('password-token DNS lookup reports only safe outcomes after network failures', async () => {
  const cases = [
    { lookup: async () => ({ address: '192.0.2.1', family: 4 }), expected: { lookup: 'success' } },
    { lookup: async () => { throw Object.assign(new Error('private error'), { code: 'ENOTFOUND' }); }, expected: { lookup: 'failure', code: 'ENOTFOUND' } },
    { lookup: async () => { throw Object.assign(new Error('private error'), { code: 'EAI_AGAIN' }); }, expected: { lookup: 'failure', code: 'EAI_AGAIN' } },
    { lookup: async () => { throw Object.assign(new Error('private error'), { code: 'private-error-code' }); }, expected: { lookup: 'failure' } },
    { lookup: () => new Promise(() => {}), expected: { lookup: 'timeout' } }
  ];
  for (const item of cases) {
    const logs = [];
    let hostname;
    const auth = createAuthenticator({
      env: ENV, store: new MemoryBlobs(),
      fetch: async () => { throw Object.assign(new Error('private fetch error'), { code: 'ENOTFOUND' }); },
      lookup: value => { hostname = value; return item.lookup(); },
      log: value => logs.push(value)
    });
    const request = new Request('https://bridge.example.test/api/inbound/auth/login', {
      method: 'POST', headers: { origin: 'https://bridge.example.test', cookie: 'private-cookie' }
    });
    await assert.rejects(auth.signIn({ email: 'person@example.test', password: 'password-value' }, request),
      error => error.status === 503 && error.code === 'AUTH_UNAVAILABLE' &&
        error.message === 'MThryve authentication could not be reached. Try again shortly.');
    assert.equal(hostname, new URL(ENV.SUPABASE_URL).hostname);
    assert.deepEqual(logs.map(value => JSON.parse(value)), [
      { stage: 'password_token', category: 'network', reason: 'dns' },
      { stage: 'password_token', ...item.expected }
    ]);
    for (const value of [hostname, ENV.SUPABASE_URL, ENV.SUPABASE_ANON_KEY, 'person@example.test', 'password-value', 'private', '192.0.2.1']) {
      assert.equal(logs.join('\n').includes(value), false);
    }
  }
});

test('invalid Supabase URLs fail configuration with a safe diagnostic before any network request', async () => {
  for (const supabaseUrl of ['not-a-url-with-private-details', 'http://untrusted.example.test', 'https://user:password@supabase.example.test']) {
    const logs = [];
    const engine = createEngine({
      env: { ...ENV, SUPABASE_URL: supabaseUrl },
      store: new MemoryBlobs(),
      fetch: () => { throw new Error('Unexpected request'); },
      log: value => logs.push(value)
    });
    const response = await engine.handle(new Request('https://bridge.example.test/api/inbound/auth/login', {
      method: 'POST',
      headers: { origin: 'https://bridge.example.test', 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'person@example.test', password: 'password-value' })
    }));
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, 'AUTH_CONFIGURATION');
    assert.deepEqual(logs.map(value => JSON.parse(value)), [{ stage: 'configuration', category: 'invalid_url' }]);
    assert.equal(logs[0].includes(supabaseUrl), false);
  }
});

test('password-token request constructs the expected endpoint and options', async () => {
  let called = false;
  let lookupCalled = false;
  const fetcher = async (input, options) => {
    called = true;
    const url = new URL(input);
    assert.equal(url.origin, new URL(ENV.SUPABASE_URL).origin);
    assert.equal(url.pathname, '/auth/v1/token');
    assert.equal(url.searchParams.get('grant_type'), 'password');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.apikey, ENV.SUPABASE_ANON_KEY);
    assert.deepEqual(JSON.parse(options.body), { email: 'person@example.test', password: 'password-value' });
    assert.ok(options.signal instanceof AbortSignal);
    return new Response(null, { status: 401 });
  };
  const auth = createAuthenticator({
    env: ENV, store: new MemoryBlobs(), fetch: fetcher, log: () => {},
    lookup: () => { lookupCalled = true; throw new Error('Unexpected DNS lookup'); }
  });
  const request = new Request('https://bridge.example.test/api/inbound/auth/login', {
    method: 'POST', headers: { origin: 'https://bridge.example.test' }
  });
  await assert.rejects(auth.signIn({ email: 'person@example.test', password: 'password-value' }, request),
    error => error.status === 401 && error.code === 'AUTH_REQUIRED');
  assert.equal(called, true);
  assert.equal(lookupCalled, false);
});

test('authentication diagnostics report response status and preserve HTTP and invalid-response errors', async () => {
  const interruptedResponse = {
    ok: true,
    status: 200,
    async json() { throw new DOMException('private response body', 'TimeoutError'); }
  };
  const cases = [
    { stage: 'password_token', upstream: new Response('private response body', { status: 429 }), category: 'http_error', status: 429, code: 'AUTH_RATE_LIMITED', clientStatus: 429 },
    { stage: 'password_token', upstream: new Response('private response body', { status: 503 }), category: 'http_error', status: 503, code: 'AUTH_REQUIRED', clientStatus: 401 },
    { stage: 'user_verification', upstream: new Response('private response body', { status: 401 }), category: 'http_error', status: 401, code: 'AUTH_EXPIRED', clientStatus: 401 },
    { stage: 'user_verification', upstream: new Response('private response body', { status: 500 }), category: 'http_error', status: 500, code: 'AUTH_UNAVAILABLE', clientStatus: 503 },
    { stage: 'password_token', upstream: new Response('private response body', { status: 200 }), category: 'invalid_response', status: 200, code: 'AUTH_UNAVAILABLE', clientStatus: 503 },
    { stage: 'password_token', upstream: Response.json({ access_token: 'access-token' }), category: 'invalid_response', status: 200, code: 'AUTH_UNAVAILABLE', clientStatus: 503 },
    { stage: 'user_verification', upstream: new Response('private response body', { status: 200 }), category: 'invalid_response', status: 200, code: 'AUTH_UNAVAILABLE', clientStatus: 503 },
    { stage: 'password_token', upstream: interruptedResponse, category: 'timeout', status: 200, code: 'AUTH_UNAVAILABLE', clientStatus: 503 },
    { stage: 'user_verification', upstream: interruptedResponse, category: 'timeout', status: 200, code: 'AUTH_UNAVAILABLE', clientStatus: 503 }
  ];
  for (const item of cases) {
    const logs = [];
    const fetcher = async input => {
      if (new URL(input).pathname === '/auth/v1/token' && item.stage === 'user_verification') {
        return Response.json({ access_token: 'access-token', expires_in: 3600 });
      }
      return item.upstream;
    };
    const engine = createEngine({ env: ENV, store: new MemoryBlobs(), fetch: fetcher, log: value => logs.push(value) });
    const response = await engine.handle(new Request('https://bridge.example.test/api/inbound/auth/login', {
      method: 'POST',
      headers: { origin: 'https://bridge.example.test', 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'person@example.test', password: 'password-value' })
    }));
    assert.equal(response.status, item.clientStatus);
    assert.equal((await response.json()).code, item.code);
    assert.equal(logs.length, 1);
    assert.deepEqual(JSON.parse(logs[0]), { stage: item.stage, category: item.category, status: item.status });
    for (const value of ['private response body', 'access-token', 'person@example.test', 'password-value', ENV.SUPABASE_URL, ENV.SUPABASE_ANON_KEY]) {
      assert.equal(logs[0].includes(value), false);
    }
  }
});

test('session cleanup removes expired entries only and preserves active, malformed and unrelated blobs', async () => {
  const store = new MemoryBlobs();
  const expired = `auth-session/${'a'.repeat(64)}`;
  const active = `auth-session/${'b'.repeat(64)}`;
  const malformed = `auth-session/${'c'.repeat(64)}`;
  const unrelated = `auth-session/${'d'.repeat(64)}/nested`;
  await store.setJSON(expired, { token: 'ciphertext', expiresAt: 1000 });
  await store.setJSON(active, { token: 'active-ciphertext', expiresAt: 1001 });
  await store.setJSON(malformed, { token: 'unknown-expiry', expiresAt: '1000' });
  await store.setJSON(unrelated, { expiresAt: 1 });
  await store.setJSON('oauth/state/example', { expiresAt: 1 });
  await seedGoogleAccount(store);

  assert.deepEqual(await cleanupExpiredSessions(store, () => 1000), { examined: 3, removed: 1, failed: 0 });
  assert.equal(await store.getWithMetadata(expired), null);
  assert.equal((await store.getWithMetadata(active)).data.token, 'active-ciphertext');
  for (const key of [malformed, unrelated, 'oauth/state/example', `user/${OWNER_ID}/account/${ACCOUNT_ID}`]) {
    assert.ok(await store.getWithMetadata(key), key);
  }
});

test('bounded session cleanup advances through oversized and paginated listings', async () => {
  const store = new MemoryBlobs();
  const keys = Array.from({ length: 130 }, (_, index) => `auth-session/${sha256(`session-${index}`)}`);
  for (const key of keys) await store.setJSON(key, { expiresAt: 1 });
  let maxExamined = 0;
  for (let run = 0; run < 40 && keys.some(key => store.items.has(key)); run++) {
    const result = await cleanupExpiredSessions(store, () => 2);
    maxExamined = Math.max(maxExamined, result.examined);
  }
  assert.ok(maxExamined <= 100);
  assert.equal(keys.filter(key => store.items.has(key)).length, 0);

  const paged = new MemoryBlobs();
  paged.pageSize = 1;
  const laterKey = `auth-session/${'f'.repeat(64)}`;
  await paged.setJSON(`auth-session/${'0'.repeat(64)}`, { expiresAt: 1 });
  await paged.setJSON(laterKey, { expiresAt: 1 });
  assert.equal((await cleanupExpiredSessions(paged, () => 2)).removed, 0);
  for (let run = 0; run < 17 && paged.items.has(laterKey); run++) await cleanupExpiredSessions(paged, () => 2);
  assert.equal(await paged.getWithMetadata(laterKey), null);
});

test('cleanup failures leave expired sessions rejected and retryable', async () => {
  const store = new MemoryBlobs();
  const sessionId = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  const key = `auth-session/${sha256(sessionId)}`;
  await store.setJSON(key, { token: 'ciphertext', expiresAt: 1000 });
  const originalDelete = store.delete.bind(store);
  store.delete = async () => { throw new Error('storage error containing a secret'); };
  assert.deepEqual(await cleanupExpiredSessions(store, () => 1000), { examined: 1, removed: 0, failed: 1 });
  assert.deepEqual((await store.getWithMetadata(key)).data, { expiresAt: 1000 });
  const auth = createAuthenticator({ env: ENV, fetch: () => { throw new Error('unexpected network request'); }, store, now: () => 1000 });
  const request = new Request('https://bridge.example.test/', { headers: { cookie: `__Host-mthryve-data-bridge=${sessionId}` } });
  await assert.rejects(auth.requireAdmin(request), error => error.status === 401 && error.code === 'AUTH_EXPIRED');
  store.delete = originalDelete;
  assert.equal((await cleanupExpiredSessions(store, () => 1000)).removed, 1);
});

test('cleanup does not delete a session changed after it was read', async () => {
  const store = new MemoryBlobs();
  const key = `auth-session/${'a'.repeat(64)}`;
  await store.setJSON(key, { expiresAt: 1, token: 'old' });
  const originalSet = store.setJSON.bind(store);
  store.setJSON = async (target, value, options) => {
    if (target === key && options?.onlyIfMatch) await originalSet(key, { expiresAt: 2000, token: 'new' });
    return originalSet(target, value, options);
  };
  assert.equal((await cleanupExpiredSessions(store, () => 1000)).removed, 0);
  assert.equal((await store.getWithMetadata(key)).data.token, 'new');
});

test('cleanup fails safely when a session has no ETag', async () => {
  const store = new MemoryBlobs();
  const key = `auth-session/${'a'.repeat(64)}`;
  await store.setJSON(key, { expiresAt: 1, token: 'ciphertext' });
  const originalRead = store.getWithMetadata.bind(store);
  store.getWithMetadata = async (target, options) => {
    const entry = await originalRead(target, options);
    if (target === key && entry) delete entry.etag;
    return entry;
  };
  assert.deepEqual(await cleanupExpiredSessions(store, () => 1000), { examined: 1, removed: 0, failed: 1 });
  assert.equal((await originalRead(key)).data.token, 'ciphertext');
});

test('logout deletes only the current session', async () => {
  const store = new MemoryBlobs();
  const current = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  const other = 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';
  const currentKey = `auth-session/${sha256(current)}`;
  const otherKey = `auth-session/${sha256(other)}`;
  await store.setJSON(currentKey, { expiresAt: 2000 });
  await store.setJSON(otherKey, { expiresAt: 2000 });
  await store.setJSON('oauth/state/example', { expiresAt: 1 });
  const auth = createAuthenticator({ env: ENV, fetch: () => {}, store });
  await auth.signOut(new Request('https://bridge.example.test/', {
    method: 'POST', headers: { origin: 'https://bridge.example.test', cookie: `__Host-mthryve-data-bridge=${current}` }
  }));
  assert.equal(await store.getWithMetadata(currentKey), null);
  assert.ok(await store.getWithMetadata(otherKey));
  assert.ok(await store.getWithMetadata('oauth/state/example'));
});

test('browser sign-in rejects cross-origin requests and unauthorized MThryve roles', async () => {
  const store = new MemoryBlobs();
  const fetcher = async input => {
    const url = new URL(input);
    if (url.pathname === '/auth/v1/token') {
      return Response.json({ access_token: 'short-lived-token', expires_in: 3600, user: { id: OWNER_ID } });
    }
    if (url.pathname === '/auth/v1/user') return Response.json({ id: OWNER_ID });
    if (url.pathname === '/rest/v1/profiles') return Response.json([{ id: OWNER_ID, role: 'intern', status: 'active' }]);
    return Response.json({}, { status: 404 });
  };
  const auth = createAuthenticator({ env: ENV, fetch: fetcher, store });
  await assert.rejects(auth.signIn({ email: 'hr@example.test', password: 'secret' }, new Request(
    'https://bridge.example.test/api/inbound/auth/login',
    { method: 'POST', headers: { origin: 'https://attacker.example.test' } }
  )), /This origin cannot access Data Bridge authentication/);
  await assert.rejects(auth.signIn({ email: 'hr@example.test', password: 'secret' }, new Request(
    'https://bridge.example.test/api/inbound/auth/login',
    { method: 'POST', headers: { origin: 'https://bridge.example.test' } }
  )), /Management, HR Admin, or HR Intern access is required/);
  assert.equal(store.items.size, 0);
});

test('protected mutations fail closed on invalid APP_URL or untrusted Origin and allow the configured origin', async () => {
  const store = new MemoryBlobs();
  const { fetcher } = buildFetch();
  const sourceId = '423e4567-e89b-42d3-a456-426614174000';
  const jobId = '523e4567-e89b-42d3-a456-426614174000';
  await store.setJSON(`user/${OWNER_ID}/source/${sourceId}`, { id: sourceId, ownerId: OWNER_ID });
  await store.setJSON(`user/${OWNER_ID}/job/${jobId}`, { id: jobId, ownerId: OWNER_ID, sourceId, status: 'queued' });
  const sessionId = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  const sessionHash = sha256(sessionId);
  await store.setJSON(`auth-session/${sessionHash}`, {
    token: encryptSecret('test-access-token', Buffer.from(ENCRYPTION_KEY, 'base64'), `mthryve-data-bridge-session:v1:${sessionHash}`),
    expiresAt: Date.now() + 60000
  });
  const cookie = `__Host-mthryve-data-bridge=${sessionId}`;
  const request = origin => {
    const headers = { cookie };
    if (origin !== undefined) headers.origin = origin;
    return new Request(`https://bridge.example.test/api/inbound/jobs/${jobId}/pause`, { method: 'POST', headers });
  };
  for (const appUrl of [undefined, '', 'not a URL', 'https://user:pass@bridge.example.test/', 'https://bridge.example.test/?query=1', 'http://bridge.example.test/', 'https://bridge.example.test/no-trailing-slash']) {
    const engine = createEngine({ env: { ...ENV, APP_URL: appUrl }, store, fetch: fetcher, log: () => {} });
    const response = await engine.handle(request('https://bridge.example.test'));
    assert.equal(response.status, 503, appUrl);
    assert.equal((await response.json()).code, 'APP_CONFIGURATION', appUrl);
    const configuration = await engine.getConfiguration();
    assert.equal(configuration.configured, false, appUrl);
  }
  const engine = createEngine({ env: ENV, store, fetch: fetcher, log: () => {} });
  for (const origin of [undefined, 'null', 'not-an-origin', 'https://attacker.example.test', 'https://bridge.example.test.attacker.example']) {
    const response = await engine.handle(request(origin));
    assert.equal(response.status, 403, String(origin));
    assert.equal((await response.json()).code, 'ORIGIN_FORBIDDEN', String(origin));
  }
  assert.equal((await store.getWithMetadata(`user/${OWNER_ID}/job/${jobId}`)).data.status, 'queued');
  const allowed = await engine.handle(request('https://bridge.example.test'));
  assert.equal(allowed.status, 200);
  assert.equal((await allowed.json()).job.status, 'paused');
});

test('origin diagnostics distinguish missing, mismatched and invalid configuration without logging headers', async () => {
  const productionOrigin = 'https://mthryve-data-bridge.netlify.app';
  const sensitiveOrigin = 'https://private-header-value.example.test';
  const sensitiveCookie = 'private-cookie-value';
  const logs = [];
  const engine = createEngine({
    env: { ...ENV, APP_URL: `${productionOrigin}/` },
    store: new MemoryBlobs(),
    fetch: () => { throw new Error('Unexpected request'); },
    log: value => logs.push(value)
  });
  const request = (origin, path = '/api/inbound/auth/login') => {
    const headers = {
      'content-type': 'application/json',
      cookie: sensitiveCookie,
      host: 'private-host-value.example.test',
      referer: 'https://private-referer-value.example.test/',
      'x-forwarded-host': 'private-forwarded-host-value.example.test'
    };
    if (origin !== undefined) headers.origin = origin;
    return new Request(`${productionOrigin}${path}`, { method: 'POST', headers, body: '{}' });
  };
  for (const [origin, reason] of [[undefined, 'origin_missing'], [sensitiveOrigin, 'origin_mismatch'], ['null', 'origin_mismatch']]) {
    const response = await engine.handle(request(origin));
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, 'ORIGIN_FORBIDDEN');
    assert.deepEqual(JSON.parse(logs.pop()), { stage: 'api_origin', reason });
  }
  for (const path of ['/api/inbound/auth/login', '/.netlify/functions/inbound/auth/login']) {
    const response = await engine.handle(request(productionOrigin, path));
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, 'INVALID_CREDENTIALS');
  }
  assert.equal(logs.length, 0);

  const invalidLogs = [];
  const invalidEngine = createEngine({
    env: { ...ENV, APP_URL: 'private-invalid-app-url' },
    store: new MemoryBlobs(),
    fetch: () => { throw new Error('Unexpected request'); },
    log: value => invalidLogs.push(value)
  });
  const response = await invalidEngine.handle(request(productionOrigin));
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, 'APP_CONFIGURATION');
  assert.deepEqual(invalidLogs.map(value => JSON.parse(value)), [{ stage: 'api_origin', reason: 'origin_parse_error' }]);
  for (const value of [productionOrigin, sensitiveOrigin, sensitiveCookie, 'private-invalid-app-url', 'private-host-value', 'private-referer-value', 'private-forwarded-host-value']) {
    assert.equal(invalidLogs.join('\n').includes(value), false);
  }
});

test('local development accepts localhost origins without accepting arbitrary HTTP origins', async () => {
  const { fetcher: baseFetch } = buildFetch();
  const fetcher = async (input, options) => {
    if (new URL(input).pathname === '/auth/v1/token') {
      return Response.json({ access_token: 'test-access-token', expires_in: 3600, user: { id: OWNER_ID, email: 'hr@example.test' } });
    }
    return baseFetch(input, options);
  };
  const localEngine = createEngine({ env: { ...ENV, APP_URL: 'http://localhost:8888/' }, store: new MemoryBlobs(), fetch: fetcher, log: () => {} });
  const login = await localEngine.handle(new Request('http://localhost:8888/api/inbound/auth/login', {
    method: 'POST',
    headers: { origin: 'http://localhost:8888', 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'hr@example.test', password: 'test-password' })
  }));
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const response = await localEngine.handle(new Request('http://localhost:8888/api/inbound/jobs/invalid/pause', {
    method: 'POST',
    headers: { cookie, origin: 'http://localhost:8888' }
  }));
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, 'INVALID_ID');
});

test('backfill stages authenticated review records idempotently and never writes to Supabase', async () => {
  const store = new MemoryBlobs();
  await seedGoogleAccount(store);
  const { fetcher, requests, sheetRows } = buildFetch();
  const engine = createEngine({ env: ENV, store, fetch: fetcher, log: () => {} });
  const departmentResult = await api(engine, 'departments');
  assert.equal(departmentResult.response.status, 200);

  const created = await api(engine, 'sources', {
    method: 'POST',
    body: {
      accountId: ACCOUNT_ID,
      spreadsheetReference: SPREADSHEET_ID,
      worksheetName: 'Incoming',
      moduleId: 'ojt-information',
      stableKeyColumnIndex: 0
    }
  });
  assert.equal(created.response.status, 201);
  const sourceId = created.body.source.id;
  const fields = {
    full_name: { sourceIndex: 1 },
    email: { sourceIndex: 2 },
    school: { sourceIndex: 3 },
    course: { sourceIndex: 4 },
    required_hours: { sourceIndex: 5 },
    department_id: { sourceIndex: 6 }
  };
  const mapping = await api(engine, `sources/${sourceId}/mapping`, { method: 'POST', body: { fields } });
  assert.equal(mapping.response.status, 201);

  const firstJob = await api(engine, `sources/${sourceId}/backfill`, { method: 'POST', headers: { 'idempotency-key': 'first-backfill' } });
  const retryJob = await api(engine, `sources/${sourceId}/backfill`, { method: 'POST', headers: { 'idempotency-key': 'first-backfill' } });
  assert.equal(firstJob.response.status, 202);
  assert.equal(retryJob.body.duplicate, true);
  assert.equal(retryJob.body.job.id, firstJob.body.job.id);
  const completed = await api(engine, `jobs/${firstJob.body.job.id}/advance`, { method: 'POST' });
  assert.equal(completed.body.job.status, 'completed');
  const records = await api(engine, 'records?limit=20');
  assert.equal(records.body.records.length, 1);
  assert.equal(records.body.records[0].status, 'valid');
  assert.equal(records.body.records[0].normalizedValues.department_id, DEPARTMENT_ID);
  assert.equal(records.body.records[0].sourceRecordKey, 'app-1');
  assert.deepEqual(records.body.records[0].sourceHeaders, sheetRows.get(1));

  const deniedSubmission = await api(engine, `records/${records.body.records[0].id}/submit`, { method: 'POST', body: {} });
  assert.equal(deniedSubmission.response.status, 423);
  assert.equal(deniedSubmission.body.code, 'OFFICIAL_SUBMISSION_DISABLED');
  assert.equal(requests.some(item => item.url.hostname === 'supabase.example.test' && item.url.pathname.startsWith('/rest/v1/') && item.method !== 'GET'), false);

  sheetRows.set(2, ['app-1', 'Avery Updated', 'avery@example.test', 'Example University', 'Design', '450', DEPARTMENT_ID]);
  const changedJob = await api(engine, `sources/${sourceId}/backfill`, { method: 'POST', headers: { 'idempotency-key': 'second-backfill' } });
  const changed = await api(engine, `jobs/${changedJob.body.job.id}/advance`, { method: 'POST' });
  assert.equal(changed.body.job.status, 'completed');
  const conflicted = await api(engine, 'records?limit=20');
  assert.equal(conflicted.body.records[0].status, 'conflict');
  assert.equal(conflicted.body.records[0].sourceChanged, true);
  assert.equal(conflicted.body.records[0].latestSourceRowNumber, 2);
  assert.deepEqual(conflicted.body.records[0].latestSourceHeaders, sheetRows.get(1));

  await api(engine, `records/${conflicted.body.records[0].id}/resolve`, { method: 'POST', body: { action: 'use-latest-source' } });
  const updatedRow = sheetRows.get(2);
  sheetRows.set(2, []);
  sheetRows.set(3, updatedRow);
  const movedJob = await api(engine, `sources/${sourceId}/backfill`, { method: 'POST', headers: { 'idempotency-key': 'moved-backfill' } });
  await api(engine, `jobs/${movedJob.body.job.id}/advance`, { method: 'POST' });
  const moved = await api(engine, 'records?limit=20');
  assert.equal(moved.body.records.length, 1);
  assert.equal(moved.body.records[0].sourceRowNumber, 3);
  assert.equal(moved.body.records[0].status, 'valid');

  sheetRows.set(4, ['app-1', 'Avery Duplicate', 'avery@example.test', 'Example University', 'Design', '450', DEPARTMENT_ID]);
  const duplicateJob = await api(engine, `sources/${sourceId}/backfill`, { method: 'POST', headers: { 'idempotency-key': 'duplicate-backfill' } });
  await api(engine, `jobs/${duplicateJob.body.job.id}/advance`, { method: 'POST' });
  const duplicates = await api(engine, 'records?limit=20');
  assert.equal(duplicates.body.records.length, 2);
  assert.ok(duplicates.body.records.every(record => record.status === 'duplicate-review'));
  assert.ok(duplicates.body.records.every(record => record.validationErrors.some(error => error.code === 'duplicate_source_key')));
});

test('every registered module maps, previews, stages, corrects, and remains blocked from destination submission', async () => {
  const store = new MemoryBlobs();
  await seedGoogleAccount(store);
  const { fetcher, requests } = buildFetch();
  const engine = createEngine({ env: ENV, store, fetch: fetcher, log: () => {} });
  const stagedIds = [];

  for (const module of moduleRegistry) {
    let sourceId;
    let fields;
    if (module.id === 'ojt-information') {
      sourceId = await createOjtSource(engine);
      fields = {
        full_name: { sourceIndex: 1 },
        email: { sourceIndex: 2 },
        school: { sourceIndex: 3 },
        course: { sourceIndex: 4 },
        department_id: { sourceIndex: 6 }
      };
    } else {
      const created = await api(engine, 'sources', {
        method: 'POST',
        body: {
          accountId: ACCOUNT_ID,
          spreadsheetReference: SPREADSHEET_ID,
          worksheetName: 'Incoming',
          moduleId: module.id,
          stableKeyColumnIndex: 0
        }
      });
      assert.equal(created.response.status, 201, module.id);
      sourceId = created.body.source.id;
      fields = { [module.fields[0].id]: { sourceIndex: 1 } };
      const mapping = await api(engine, `sources/${sourceId}/mapping`, { method: 'POST', body: { fields } });
      assert.equal(mapping.response.status, 201, module.id);
    }

    const preview = await api(engine, `sources/${sourceId}/mapping-preview`, {
      method: 'POST',
      body: { fields, rowNumber: 2 }
    });
    assert.equal(preview.response.status, 200, module.id);
    assert.equal(preview.body.officialSubmissionEnabled, false, module.id);

    const job = await api(engine, `sources/${sourceId}/backfill`, {
      method: 'POST',
      headers: { 'idempotency-key': `module-${module.id}` }
    });
    const advanced = await api(engine, `jobs/${job.body.job.id}/advance`, { method: 'POST' });
    assert.equal(advanced.body.job.status, 'completed', module.id);
    const record = advanced.body.records.find(item => item.sourceId === sourceId);
    assert.ok(record, module.id);
    stagedIds.push({ id: record.id, moduleId: module.id, sourceId });

    if (module.id !== 'ojt-information') {
      const field = module.fields[0];
      const corrected = await api(engine, `records/${record.id}/corrections`, {
        method: 'PATCH',
        body: { corrections: { [field.id]: 'Corrected in Data Bridge' } }
      });
      assert.equal(corrected.response.status, 200, module.id);
      assert.equal(corrected.body.record.normalizedValues[field.id], 'Corrected in Data Bridge', module.id);
    }
  }

  for (const record of stagedIds) {
    const blocked = await api(engine, `records/${record.id}/submit`, { method: 'POST', body: {} });
    assert.equal(blocked.response.status, 423, record.moduleId);
    assert.equal(blocked.body.code, 'OFFICIAL_SUBMISSION_DISABLED', record.moduleId);
  }
  const reassignment = await api(engine, `sources/${stagedIds[0].sourceId}`, {
    method: 'PATCH',
    body: { moduleId: 'ojt-masterlist' }
  });
  assert.equal(reassignment.response.status, 409);
  assert.equal(reassignment.body.code, 'SOURCE_HAS_STAGED_RECORDS');
  assert.equal(requests.some(item =>
    item.url.hostname === 'supabase.example.test' && item.url.pathname.startsWith('/rest/v1/') && item.method !== 'GET'), false);
});

test('changing an unstaged source module starts a fresh mapping version', async () => {
  const store = new MemoryBlobs();
  await seedGoogleAccount(store);
  const { fetcher } = buildFetch();
  const engine = createEngine({ env: ENV, store, fetch: fetcher, log: () => {} });
  const created = await api(engine, 'sources', {
    method: 'POST',
    body: {
      accountId: ACCOUNT_ID,
      spreadsheetReference: SPREADSHEET_ID,
      worksheetName: 'Incoming',
      moduleId: 'announcements'
    }
  });
  const sourceId = created.body.source.id;
  await api(engine, `sources/${sourceId}/mapping`, {
    method: 'POST',
    body: { fields: { title: { sourceIndex: 1 } } }
  });

  const updated = await api(engine, `sources/${sourceId}`, {
    method: 'PATCH',
    body: { moduleId: 'event-calendar' }
  });
  assert.equal(updated.response.status, 200);
  const mapping = await api(engine, `sources/${sourceId}/mapping`);
  assert.equal(mapping.body.mapping.version, 2);
  assert.deepEqual(mapping.body.mapping.fields, {});
});

test('server rejects authenticated users whose MThryve profile is not import-authorized', async () => {
  const store = new MemoryBlobs();
  const { fetcher } = buildFetch({ role: 'employee' });
  const engine = createEngine({ env: ENV, store, fetch: fetcher, log: () => {} });
  const result = await api(engine, 'workspace');
  assert.equal(result.response.status, 403);
  assert.equal(result.body.code, 'ROLE_FORBIDDEN');
});

test('OJT field errors identify the field and corrections revalidate staged values in the bridge', async () => {
  const store = new MemoryBlobs();
  await seedGoogleAccount(store);
  const rows = new Map([
    [1, ['Stable ID', 'Full Name', 'Email', 'School', 'Course', 'Hours', 'Department ID']],
    [2, ['app-invalid', 'Avery Example', 'not-an-email', 'Example University', 'Design', '450', DEPARTMENT_ID]]
  ]);
  const { fetcher } = buildFetch({ rows });
  const engine = createEngine({ env: ENV, store, fetch: fetcher, log: () => {} });
  const sourceId = await createOjtSource(engine);
  const staged = await stageOjtRecords(engine, sourceId, 'invalid-field-row');
  const record = staged.body.records[0];
  assert.equal(record.status, 'needs-correction');
  assert.equal(record.sourceRecordKey, 'app-invalid');
  assert.equal(record.sourceRowNumber, 2);
  assert.deepEqual(record.sourceHeaders, rows.get(1));
  assert.ok(record.validationErrors.some(error => error.field === 'email' && error.code === 'invalid_email'));

  const corrected = await api(engine, `records/${record.id}/corrections`, {
    method: 'PATCH',
    body: { corrections: { email: 'avery@example.test' } }
  });
  assert.equal(corrected.response.status, 200);
  assert.equal(corrected.body.validForReview, true);
  assert.equal(corrected.body.record.status, 'valid');
  assert.equal(corrected.body.record.normalizedValues.email, 'avery@example.test');
  assert.deepEqual(corrected.body.record.sourceRow, rows.get(2));
  assert.equal(corrected.body.officialSubmissionEnabled, false);
});

test('unverified OJT contract blocks authorized submissions, denies unauthorized users, and retries/timeouts fail closed', async () => {
  const store = new MemoryBlobs();
  await seedGoogleAccount(store);
  const { fetcher: baseFetch, requests, setRole } = buildFetch();
  let authTimedOut = false;
  const fetcher = async (input, options) => {
    const url = new URL(input);
    if (authTimedOut && url.pathname === '/auth/v1/user') throw new DOMException('Authentication request timed out.', 'TimeoutError');
    return baseFetch(input, options);
  };
  const engine = createEngine({ env: ENV, store, fetch: fetcher, log: () => {} });
  const sourceId = await createOjtSource(engine);
  const { body: records } = await stageOjtRecords(engine, sourceId, 'submission-guard');
  const recordId = records.records[0].id;
  const workspace = await api(engine, 'workspace');
  assert.equal(workspace.body.officialSubmissionEnabled, false);

  for (const role of ['management', 'hr_admin', 'hr_intern']) {
    setRole(role);
    const blocked = await api(engine, `records/${recordId}/submit`, { method: 'POST', body: {} });
    assert.equal(blocked.response.status, 423);
    assert.equal(blocked.body.code, 'OFFICIAL_SUBMISSION_DISABLED');
  }
  setRole('employee');
  const unauthorized = await api(engine, `records/${recordId}/submit`, { method: 'POST', body: {} });
  assert.equal(unauthorized.response.status, 403);
  assert.equal(unauthorized.body.code, 'ROLE_FORBIDDEN');

  setRole('hr_admin');
  authTimedOut = true;
  const timeout = await api(engine, `records/${recordId}/submit`, { method: 'POST', body: {} });
  assert.equal(timeout.response.status, 503);
  assert.equal(timeout.body.code, 'AUTH_UNAVAILABLE');
  authTimedOut = false;
  const retry = await api(engine, `records/${recordId}/submit`, { method: 'POST', body: {} });
  assert.equal(retry.response.status, 423);
  assert.equal(retry.body.code, 'OFFICIAL_SUBMISSION_DISABLED');
  assert.equal(requests.some(item => item.url.hostname === 'supabase.example.test' && item.url.pathname.startsWith('/rest/v1/') && item.method !== 'GET'), false);
});

test('paused and disconnected sources cannot start imports and account disconnect removes local credentials', async () => {
  const store = new MemoryBlobs();
  await seedGoogleAccount(store);
  const { fetcher } = buildFetch();
  const engine = createEngine({ env: ENV, store, fetch: fetcher, log: () => {} });
  const sourceId = await createOjtSource(engine);

  const paused = await api(engine, `sources/${sourceId}`, { method: 'PATCH', body: { status: 'paused' } });
  assert.equal(paused.body.source.status, 'paused');
  const pausedBackfill = await api(engine, `sources/${sourceId}/backfill`, { method: 'POST' });
  assert.equal(pausedBackfill.response.status, 409);
  assert.equal(pausedBackfill.body.code, 'SOURCE_INACTIVE');

  const resumed = await api(engine, `sources/${sourceId}`, { method: 'PATCH', body: { status: 'active' } });
  assert.equal(resumed.body.source.status, 'active');
  const sourceDisconnected = await api(engine, `sources/${sourceId}`, { method: 'PATCH', body: { status: 'disconnected' } });
  assert.equal(sourceDisconnected.body.source.status, 'disconnected');
  const sourceDisconnectBackfill = await api(engine, `sources/${sourceId}/backfill`, { method: 'POST' });
  assert.equal(sourceDisconnectBackfill.response.status, 409);
  assert.equal(sourceDisconnectBackfill.body.code, 'SOURCE_INACTIVE');
  await api(engine, `sources/${sourceId}`, { method: 'PATCH', body: { status: 'active' } });
  const disconnected = await api(engine, `accounts/${ACCOUNT_ID}`, { method: 'DELETE' });
  assert.equal(disconnected.response.status, 200);
  assert.equal(disconnected.body.disconnected, true);
  const sources = await api(engine, 'sources?limit=20');
  assert.equal(sources.body.sources[0].status, 'disconnected');
  const accounts = await api(engine, 'accounts?limit=20');
  assert.equal(accounts.body.accounts[0].status, 'disconnected');
  const disconnectedBackfill = await api(engine, `sources/${sourceId}/backfill`, { method: 'POST' });
  assert.equal(disconnectedBackfill.response.status, 409);
  assert.equal(disconnectedBackfill.body.code, 'SOURCE_INACTIVE');
  const storedAccount = (await store.getWithMetadata(`user/${OWNER_ID}/account/${ACCOUNT_ID}`)).data;
  assert.equal(storedAccount.token, null);
});

test('revoked Google refresh access marks the account for reconnect without creating an import', async () => {
  const store = new MemoryBlobs();
  await seedGoogleAccount(store);
  const { fetcher: baseFetch } = buildFetch();
  let revoked = false;
  const fetcher = async (input, options) => {
    const url = new URL(input);
    if (revoked && url.hostname === 'oauth2.googleapis.com' && url.pathname === '/token') {
      return Response.json({ error: 'invalid_grant' }, { status: 400 });
    }
    return baseFetch(input, options);
  };
  const engine = createEngine({ env: ENV, store, fetch: fetcher, log: () => {} });
  const sourceId = await createOjtSource(engine);
  revoked = true;
  const preview = await api(engine, `sources/${sourceId}/preview?rowNumber=2`);
  assert.equal(preview.response.status, 401);
  assert.equal(preview.body.code, 'GOOGLE_REAUTH_REQUIRED');
  const accounts = await api(engine, 'accounts?limit=20');
  assert.equal(accounts.body.accounts[0].status, 'needs_reconnect');
  const storedAccount = (await store.getWithMetadata(`user/${OWNER_ID}/account/${ACCOUNT_ID}`)).data;
  assert.equal(storedAccount.token, null);
  assert.equal((await api(engine, 'history?limit=20')).body.jobs.length, 0);
});
