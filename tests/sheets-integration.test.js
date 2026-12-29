const test = require('node:test');
const assert = require('node:assert/strict');
const { createHandler, SCOPE } = require('../netlify/functions/lib/sheets-service');
const { definitions, loadReport } = require('../netlify/functions/lib/sheets-reports');

const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const otherId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const spreadsheetId = 'mock_spreadsheet_123';

function fixture() {
  const blobs = new Map(), calls = [], writes = [], sheets = [];
  let version = 0, role = 'management', active = true, expired = false, googleFailure = false, failMetadata = false, failOwnership = false, failSource = false, failUpdate = false, currentId = userId;
  const env = {
    APP_URL: 'https://app.example.test/', SUPABASE_URL: 'https://data.example.test',
    SUPABASE_ANON_KEY: 'test-publishable-key', GOOGLE_CLIENT_ID: 'test-client',
    GOOGLE_CLIENT_SECRET: 'test-client-secret', GOOGLE_OAUTH_REDIRECT_URI: 'https://app.example.test/.netlify/functions/sheets',
    SHEETS_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64')
  };
  const data = {
    manpower_records: [{ id: 'm1', department_id: 'd1', position: '=HYPERLINK("bad")', headcount: 1, status: 'open', approval_status: 'approved', created_at: '2026-01-01' }],
    departments: [{ id: 'd1', name: 'Engineering' }],
    certificate_records: [], attendance: [], ojt_masterlist: [], ats_applications: [], applicants: [], daily_reports: [], profiles: []
  };
  const store = {
    async getWithMetadata(key) { const entry = blobs.get(key); return entry ? structuredClone(entry) : null; },
    async setJSON(key, value, options = {}) {
      if (failMetadata && key.startsWith('sheet/') && value.lastSuccess) throw new Error('mock persistence failure');
      if (failOwnership && key.startsWith('sheet/') && value.sheetId && !value.lastSuccess) throw new Error('mock ownership failure');
      const current = blobs.get(key);
      if (options.onlyIfNew && current || options.onlyIfMatch && (!current || current.etag !== options.onlyIfMatch)) return { modified: false };
      const etag = String(++version);
      blobs.set(key, { data: structuredClone(value), etag });
      return { modified: true, etag };
    }
  };
  const fetcher = async (raw, options = {}) => {
    const url = new URL(raw);
    calls.push({ url, options });
    assert.equal(options.headers.authorization, 'Bearer supabase-test-token');
    assert.equal(options.headers.apikey, env.SUPABASE_ANON_KEY);
    assert.ok(!options.method || options.method === 'GET', 'No MThryve writes');
    if (url.pathname === '/auth/v1/user') return { ok: true, json: async () => ({ id: currentId }) };
    const table = url.pathname.split('/').pop();
    if (table === 'profiles' && url.searchParams.get('select') === 'id,role,status') {
      return { ok: true, json: async () => [{ id: currentId, role, status: active ? 'active' : 'inactive' }] };
    }
    if (failSource) return { ok: false, status: 403 };
    let rows = data[table];
    assert.ok(rows, 'Unexpected source: ' + table);
    if (url.searchParams.has('certificate_type')) rows = rows.filter(r => 'eq.' + r.certificate_type === url.searchParams.get('certificate_type'));
    const offset = Number(url.searchParams.get('offset') || 0), limit = Number(url.searchParams.get('limit') || 500);
    return { ok: true, json: async () => rows.slice(offset, offset + limit) };
  };
  const google = { client(cfg, refresh) {
    return {
      generateAuthUrl(opts) { assert.equal(opts.code_challenge_method, 'S256'); assert.match(opts.code_challenge, /^[A-Za-z0-9_-]{43}$/); return 'https://accounts.google.com/mock?state=' + opts.state; },
      async getToken(request) { if (request.code !== 'mock-code' || !/^[A-Za-z0-9_-]{43}$/.test(request.codeVerifier)) throw new Error('bad code'); return { tokens: { refresh_token: 'mock-refresh-secret' } }; },
      async getAccessToken() { if (expired) throw new Error('invalid_grant'); assert.equal(refresh, 'mock-refresh-secret'); return { token: 'mock-access-secret' }; },
      async getTokenInfo() { return { scopes: [SCOPE] }; },
      async revokeToken(token) { assert.equal(token, 'mock-refresh-secret'); if (googleFailure) throw new Error('revoke'); },
      async request(request) {
        writes.push(request);
        if (googleFailure) throw new Error('Google unavailable');
        if (request.method !== 'POST') return { data: { spreadsheetId, sheets: structuredClone(sheets) } };
        const ops = request.data.requests;
        if (failUpdate && !ops[0].addSheet) throw new Error('write rejected');
        if (ops[0].addSheet) {
          const props = { sheetId: sheets.length + 10, title: ops[0].addSheet.properties.title, sheetType: 'GRID', gridProperties: { rowCount: 100, columnCount: 26 } };
          sheets.push({ properties: props, values: [] });
          return { data: { replies: [{ addSheet: { properties: props } }] } };
        }
        for (const op of ops) {
          if (op.updateCells) {
            const sheet = sheets.find(item => item.properties.sheetId === (op.updateCells.range || op.updateCells.start).sheetId);
            assert.ok(sheet);
            sheet.values = op.updateCells.rows ? op.updateCells.rows.map(row => row.values.map(v => v.userEnteredValue.stringValue)) : [];
          }
        }
        return { data: {} };
      }
    };
  } };
  const handler = createHandler({ env, fetch: fetcher, store, google, now: () => Date.parse('2026-01-02T03:04:05Z') });
  const post = (body, extra = {}) => handler({ httpMethod: 'POST', headers: { authorization: 'Bearer supabase-test-token', 'content-type': 'application/json', origin: env.APP_URL.slice(0, -1), ...extra }, body: JSON.stringify(body) });
  const parse = response => JSON.parse(response.body);
  async function connect() {
    const start = await post({ action: 'start' });
    assert.equal(start.statusCode, 200, start.body);
    const state = new URL(parse(start).url).searchParams.get('state');
    const callback = await handler({ httpMethod: 'GET', headers: { cookie: start.headers['set-cookie'].split(';')[0] }, queryStringParameters: { state, code: 'mock-code' } });
    assert.match(callback.headers.location, /sheets_state=/);
    const finish = await post({ action: 'finish', state });
    assert.equal(finish.statusCode, 200, finish.body);
    return state;
  }
  return { env, blobs, data, calls, writes, sheets, handler, post, parse, connect,
    setRole: value => { role = value; }, setActive: value => { active = value; },
    setUser: value => { currentId = value; },
    setExpired: value => { expired = value; }, setGoogleFailure: value => { googleFailure = value; },
    setFailMetadata: value => { failMetadata = value; }, setFailOwnership: value => { failOwnership = value; }, setFailSource: value => { failSource = value; },
    setFailUpdate: value => { failUpdate = value; } };
}

test('unexpected failures are logged by category without secrets and keep the generic response', async () => {
  const logs = [];
  const f = fixture();
  const secrets = ['supabase-test-token', 'test-client-secret', f.env.SHEETS_ENCRYPTION_KEY, 'mock-code', 'sensitive-cookie'];
  const handler = createHandler({
    env: f.env, log: line => logs.push(line), now: () => 0, google: {},
    fetch: async () => { const error = new TypeError('fetch failed: ' + secrets.join(' ')); error.cause = { code: 'ENOTFOUND' }; throw error; },
    store: { async getWithMetadata() { return null; }, async setJSON() { return { modified: true, etag: '1' }; } }
  });
  const response = await handler({ httpMethod: 'POST', headers: { authorization: 'Bearer supabase-test-token', 'content-type': 'application/json',
    cookie: 'sensitive-cookie', origin: 'https://app.example.test' }, body: JSON.stringify({ action: 'start', code: 'mock-code' }) });
  assert.equal(response.statusCode, 503);
  assert.equal(f.parse(response).error, 'The integration could not complete. Check server configuration and retry.');
  assert.equal(logs.length, 1);
  const record = JSON.parse(logs[0]);
  assert.deepEqual([record.category, record.errorCode, record.stage, record.action], ['network', 'ENOTFOUND', 'authentication', 'start']);
  for (const secret of secrets) assert.ok(!logs[0].includes(secret) && !response.body.includes(secret));
});

test('Netlify Blobs failures are categorized, and expected 4xx failures are not logged', async () => {
  const logs = [];
  const f = fixture();
  const blobError = new Error('The environment has not been configured to use Netlify Blobs. To use it manually, supply the following properties when creating a store: siteID, token');
  blobError.name = 'MissingBlobsEnvironmentError';
  const handler = createHandler({
    env: f.env, log: line => logs.push(line), google: {},
    fetch: async url => ({ ok: true, json: async () => String(url).includes('/auth/v1/user') ? { id: userId } : [{ id: userId, role: 'management', status: 'active' }] }),
    store: { async getWithMetadata() { throw blobError; } }
  });
  const request = headers => ({ httpMethod: 'POST', headers: { authorization: 'Bearer t', 'content-type': 'application/json', ...headers }, body: JSON.stringify({ action: 'status' }) });
  assert.equal((await handler(request({}))).statusCode, 503);
  assert.equal(JSON.parse(logs[0]).category, 'blobs_environment');
  assert.equal(JSON.parse(logs[0]).stage, 'action');
  assert.equal((await handler(request({ origin: 'https://evil.example' }))).statusCode, 403);
  assert.equal(logs.length, 1);
});

test('requires configuration, valid session and active server-verified HR role before Google access', async () => {
  const f = fixture();
  for (const role of ['oic', 'independent_contractor', 'intern']) {
    f.setRole(role);
    assert.equal((await f.post({ action: 'start', role: 'management' })).statusCode, 403);
  }
  f.setRole('hr_intern'); f.setActive(false);
  assert.equal((await f.post({ action: 'start' })).statusCode, 403);
  assert.equal((await f.post({ action: 'start' }, { authorization: '' })).statusCode, 401);
  assert.equal((await f.post({ action: 'start' }, { origin: 'https://evil.example' })).statusCode, 403);
  assert.equal(f.writes.length, 0);
  delete f.env.GOOGLE_CLIENT_SECRET;
  assert.equal((await f.post({ action: 'status' })).statusCode, 503);
});

test('all three authorized active roles can initiate OAuth', async () => {
  for (const role of ['management', 'hr_admin', 'hr_intern']) {
    const f = fixture();
    f.setRole(role);
    assert.equal((await f.post({ action: 'start' })).statusCode, 200, role);
  }
});

test('OAuth credentials stay encrypted, are bound to user and state is single use', async () => {
  const f = fixture(), state = await f.connect();
  assert.equal((await f.post({ action: 'finish', state })).statusCode, 403);
  const replay = await f.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { state, code: 'mock-code' } });
  assert.match(replay.headers.location, /sheets_error=expired/);
  assert.doesNotMatch(JSON.stringify([...f.blobs.values()]), /mock-refresh-secret|mock-access-secret/);
  assert.equal((await f.post({ action: 'start' })).statusCode, 409);
  assert.equal(f.parse(await f.post({ action: 'status' })).connected, true);
  assert.equal((await f.post({ action: 'disconnect' })).statusCode, 200);
  assert.equal(f.parse(await f.post({ action: 'status' })).connected, false);
});

test('OAuth completion requires the initiating user and disconnect invalidates pending authorizations', async () => {
  const f = fixture();
  const start = await f.post({ action: 'start' });
  const state = new URL(f.parse(start).url).searchParams.get('state');
  const noCookie = await f.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { state, code: 'mock-code' } });
  assert.match(noCookie.headers.location, /sheets_error=invalid/);
  await f.handler({ httpMethod: 'GET', headers: { cookie: start.headers['set-cookie'].split(';')[0] }, queryStringParameters: { state, code: 'mock-code' } });
  f.setUser(otherId);
  assert.equal((await f.post({ action: 'finish', state })).statusCode, 403);
  f.setUser(userId);
  await f.connect();
  assert.equal((await f.post({ action: 'disconnect' })).statusCode, 200);
  assert.equal((await f.post({ action: 'finish', state })).statusCode, 409);
});

test('expired Google credentials and revocation failures are explicit', async () => {
  const f = fixture(); await f.connect();
  f.setExpired(true);
  const status = f.parse(await f.post({ action: 'status' }));
  assert.equal(status.connected, false); assert.equal(status.needsReconnect, true);
  assert.equal((await f.post({ action: 'sync', category: 'manpower', spreadsheetId })).statusCode, 401);
  f.setGoogleFailure(true);
  assert.equal((await f.post({ action: 'disconnect' })).statusCode, 502);
  assert.equal(f.parse(await f.post({ action: 'status' })).stored, true);
  assert.equal((await f.post({ action: 'forget' })).statusCode, 200);
});

test('repeated sync replaces only the owned worksheet, clears stale rows and writes literal strings', async () => {
  const f = fixture(); await f.connect();
  f.sheets.push({ properties: { sheetId: 7, title: 'Unrelated', sheetType: 'GRID', gridProperties: { rowCount: 20, columnCount: 10 } }, values: [['keep']] });
  const request = { action: 'sync', category: 'manpower', spreadsheetId };
  const first = await f.post(request);
  assert.equal(first.statusCode, 200, first.body);
  assert.equal(f.parse(first).rows, 1);
  const managed = f.sheets[1];
  assert.equal(managed.values[1][1], '=HYPERLINK("bad")');
  assert.deepEqual(f.sheets[0].values, [['keep']]);
  assert.ok(!JSON.stringify(managed.values).includes('m1'));
  f.data.manpower_records = [];
  const second = await f.post(request);
  assert.equal(second.statusCode, 200, second.body);
  assert.equal(managed.values.length, 1);
  assert.deepEqual(managed.values[0], definitions.manpower.headers);
  assert.deepEqual(f.sheets[0].values, [['keep']]);
  const updates = f.writes.filter(c => c.method === 'POST' && !c.data.requests[0].addSheet);
  assert.equal(updates.length, 2);
  assert.ok(updates.every(c => c.data.requests.some(r => r.updateCells && r.updateCells.range && r.updateCells.range.sheetId === managed.properties.sheetId)));
  const status = f.parse(await f.post({ action: 'status', spreadsheetId }));
  assert.equal(status.lastSuccess.manpower, '2026-01-02T03:04:05.000Z');
  assert.ok(f.calls.every(c => !c.options.method || c.options.method === 'GET'));
});

test('categories retain separate worksheets and last-success timestamps', async () => {
  const f = fixture(); await f.connect();
  const manpower = { action: 'sync', category: 'manpower', spreadsheetId };
  const ojt = { action: 'sync', category: 'ojt', spreadsheetId };
  f.data.ojt_masterlist.push({ id: 'ojt1', name: 'Intern', status: 'active', required_hours: 200, rendering_hours: 50 });
  assert.equal((await f.post(manpower)).statusCode, 200);
  const original = structuredClone(f.sheets[0].values);
  assert.equal((await f.post(ojt)).statusCode, 200);
  assert.equal(f.sheets.length, 2);
  assert.deepEqual(f.sheets[0].values, original);
  assert.deepEqual(f.sheets[1].values[0], definitions.ojt.headers);
  f.data.ojt_masterlist = [];
  assert.equal((await f.post(ojt)).statusCode, 200);
  assert.deepEqual(f.sheets[0].values, original);
  assert.equal(f.sheets[1].values.length, 1);
  const status = f.parse(await f.post({ action: 'status', spreadsheetId }));
  assert.equal(status.lastSuccess.manpower, '2026-01-02T03:04:05.000Z');
  assert.equal(status.lastSuccess.ojt, '2026-01-02T03:04:05.000Z');
});

test('unmanaged matching tabs and Google or metadata failures never report success', async () => {
  const f = fixture(); await f.connect();
  const req = { action: 'sync', category: 'manpower', spreadsheetId };
  f.sheets.push({ properties: { sheetId: 7, title: 'MThryve - MANPOWER', sheetType: 'GRID', gridProperties: { rowCount: 20, columnCount: 10 } }, values: [['preserve']] });
  assert.equal((await f.post(req)).statusCode, 409);
  assert.deepEqual(f.sheets[0].values, [['preserve']]);
  f.sheets[0].properties.title = 'renamed';
  f.setGoogleFailure(true);
  assert.equal((await f.post(req)).statusCode, 502);
  f.setGoogleFailure(false); f.setFailMetadata(true);
  const failure = await f.post(req);
  assert.equal(failure.statusCode, 502);
  assert.match(f.parse(failure).error, /worksheet was updated/);
});

test('reports an orphaned worksheet when ownership persistence fails', async () => {
  const f = fixture(); await f.connect();
  f.setFailOwnership(true);
  const response = await f.post({ action: 'sync', category: 'manpower', spreadsheetId });
  assert.equal(response.statusCode, 503);
  assert.match(f.parse(response).error, /created.*ownership.*rename/i);
  assert.equal(f.sheets.length, 1);
  assert.deepEqual(f.sheets[0].values, []);
});

test('RLS-denied report reads and Google write failures do not record successful syncs', async () => {
  const f = fixture(); await f.connect();
  const req = { action: 'sync', category: 'manpower', spreadsheetId };
  f.setFailSource(true);
  assert.equal((await f.post(req)).statusCode, 502);
  assert.equal(f.writes.length, 0);
  f.setFailSource(false); f.setFailUpdate(true);
  const failed = await f.post(req);
  assert.equal(failed.statusCode, 502);
  assert.match(f.parse(failed).error, /worksheet may have changed/i);
  const status = f.parse(await f.post({ action: 'status', spreadsheetId }));
  assert.equal(status.lastSuccess.manpower, undefined);
});

test('all supported reports export only defined fields, without internal IDs', async () => {
  const fixtureRows = {
    manpower_records: [{ id: otherId, department_id: 'department', position: 'Developer', headcount: 2, status: 'open', approval_status: 'approved', created_at: '2026-03-01T10:00:00Z' }],
    departments: [{ id: 'department', name: 'Engineering' }],
    certificate_records: [
      { id: 'c1', profile_id: userId, certificate_type: 'COC', certificate_number: 'C-1', status: 'issued', issued_at: '2026-03-02' },
      { id: 'c2', profile_id: userId, certificate_type: 'COE', certificate_number: 'E-1', status: 'issued', issued_at: '2026-03-03' }
    ],
    profiles: [{ id: userId, full_name: 'Intern' }],
    attendance: [{ id: 'attendance', user_id: userId, attendance_date: '2026-03-04', time_in: 'in', time_out: 'out', rendered_hours: 8 }],
    ojt_masterlist: [{ id: otherId, profile_id: userId, name: 'Intern', required_hours: 200, rendering_hours: 50, status: 'active' }],
    ats_applications: [{ id: 'application', applicant_id: 'applicant', requisition_id: otherId, stage: 'interview', created_at: '2026-03-05' }],
    applicants: [{ id: 'applicant', full_name: 'Applicant' }],
    daily_reports: [{ id: 'daily', user_id: userId, report_date: '2026-03-06', report_type: 'SOD', body: 'Plan', status: 'submitted', created_at: 'now' }]
  };
  const read = async (table, _columns, filters = {}) => fixtureRows[table].filter(row =>
    !filters.certificate_type || filters.certificate_type === 'eq.' + row.certificate_type);
  const expected = {
    manpower: ['Engineering', 'Developer', 2, 'open', 'approved', '2026-03-01'],
    coc: ['Intern', 'C-1', 'issued', '2026-03-02'],
    coe: ['Intern', 'E-1', 'issued', '2026-03-03'],
    attendance: ['Intern', '2026-03-04', 'in', 'out', 8, 'Timed Out'],
    ojt: ['Intern', 'active', 200, 50, '150.00', '25.0%'],
    recruitment: ['Applicant', 'Developer', 'Engineering', 'interview', '2026-03-05'],
    sod: ['Intern', '2026-03-06', 'SOD', 'Plan', 'submitted', 'now']
  };
  for (const category of Object.keys(definitions)) {
    const output = await loadReport(category, read);
    assert.deepEqual(output[0], definitions[category].headers);
    assert.deepEqual(output[1], expected[category]);
    assert.doesNotMatch(JSON.stringify(output), new RegExp(userId + '|' + otherId));
  }
});
