'use strict';

const crypto = require('node:crypto');
const { definitions, loadReport } = require('./sheets-reports');
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const LEASE_MS = 5 * 60 * 1000;
const STATE_MS = 10 * 60 * 1000;

class Failure extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function config(env) {
  const { SUPABASE_URL, SUPABASE_ANON_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET,
    GOOGLE_OAUTH_REDIRECT_URI, SHEETS_ENCRYPTION_KEY, APP_URL } = env;
  if (![SUPABASE_URL, SUPABASE_ANON_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET,
    GOOGLE_OAUTH_REDIRECT_URI, SHEETS_ENCRYPTION_KEY, APP_URL].every(Boolean)) {
    throw new Failure(503, 'Google Sheets integration is not configured.');
  }
  const key = Buffer.from(SHEETS_ENCRYPTION_KEY, 'base64');
  if (key.length !== 32 || key.toString('base64') !== SHEETS_ENCRYPTION_KEY) throw new Failure(503, 'Google Sheets encryption key is invalid.');
  let app, redirect, supabase;
  try { app = new URL(APP_URL); redirect = new URL(GOOGLE_OAUTH_REDIRECT_URI); supabase = new URL(SUPABASE_URL); }
  catch { throw new Failure(503, 'Integration URLs are invalid.'); }
  if (!['https:', 'http:'].includes(app.protocol) || (app.protocol !== 'https:' && app.hostname !== 'localhost') ||
      redirect.origin !== app.origin || redirect.pathname !== '/.netlify/functions/sheets' ||
      redirect.search || redirect.hash || app.search || app.hash || app.pathname !== '/' ||
      supabase.protocol !== 'https:' || supabase.username || supabase.password) {
    throw new Failure(503, 'Integration URLs are invalid.');
  }
  return { app, supabase: supabase.origin, anon: SUPABASE_ANON_KEY, key,
    clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET, redirect: redirect.href };
}

function seal(value, key, label) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(label));
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') };
}
function open(value, key, label) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(value.iv, 'base64'));
  decipher.setAAD(Buffer.from(label));
  decipher.setAuthTag(Buffer.from(value.tag, 'base64'));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(value.data, 'base64')), decipher.final()]).toString('utf8'));
}
function result(statusCode, body, extra = {}) {
  return { statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store',
    'referrer-policy': 'no-referrer', ...extra }, body: JSON.stringify(body) };
}
function redirect(url, cookie) {
  const headers = { location: url, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' };
  if (cookie) headers['set-cookie'] = cookie;
  return { statusCode: 303, headers, body: '' };
}
function stateCookie(value, cfg, maxAge) {
  return 'mthryve_sheets_oauth=' + value + '; Path=/.netlify/functions/sheets; HttpOnly; SameSite=Lax; Max-Age=' + maxAge +
    (cfg.app.protocol === 'https:' ? '; Secure' : '');
}

const ACTIONS = ['start', 'finish', 'status', 'disconnect', 'forget', 'sync'];

// Builds a log record from allow-listed fields only. Raw messages are logged solely for
// errors whose text is fixed by this code or Netlify Blobs; other messages may embed request data.
function diagnose(error) {
  const name = error && typeof error.name === 'string' ? error.name.slice(0, 60) : 'Unknown';
  const code = [error && error.code, error && error.cause && error.cause.code]
    .find(value => typeof value === 'string' && /^[A-Z0-9_]{2,40}$/.test(value));
  const status = error && Number.isInteger(error.status) ? error.status : undefined;
  const text = error && typeof error.message === 'string' ? error.message.slice(0, 200) : undefined;
  let category = 'unexpected', message;
  if (error instanceof Failure) { category = 'handled_failure'; message = text; }
  else if (name === 'MissingBlobsEnvironmentError') { category = 'blobs_environment'; message = text; }
  else if (name === 'BlobsInternalError') { category = 'blobs_request'; message = text; }
  else if (name === 'BlobsConsistencyError') { category = 'blobs_consistency'; message = text; }
  else if (name === 'TimeoutError' || name === 'AbortError') category = 'timeout';
  else if (error instanceof TypeError && /fetch failed/i.test(text || '')) category = 'network';
  else if (name === 'GaxiosError') category = 'google_client';
  else if (error instanceof SyntaxError) category = 'invalid_response';
  else if (/^ERR_(CRYPTO|OSSL)/.test(code || '')) category = 'crypto';
  return { category, errorName: name, errorCode: code, upstreamStatus: status, message };
}

function logFailure(log, error, context = {}) {
  try {
    const record = { event: 'sheets_integration_error', stage: context.stage, action: ACTIONS.includes(context.action) ? context.action : undefined,
      ...diagnose(error) };
    (log || console.error)(JSON.stringify(record));
  } catch { /* diagnostics must never alter the response */ }
}

function createHandler({ env, fetch: fetcher, store, google, now = Date.now, log }) {
  const readEntry = key => store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
  const setEntry = (key, value, options) => store.setJSON(key, value, options);
  async function lock(key) {
    const name = 'lock/' + key, entry = await readEntry(name), time = now();
    if (entry && entry.data.until > time) throw new Failure(409, 'Another integration operation is in progress. Try again shortly.');
    const written = await setEntry(name, { until: time + LEASE_MS }, entry ? { onlyIfMatch: entry.etag } : { onlyIfNew: true });
    if (!written.modified) throw new Failure(409, 'Another integration operation is in progress. Try again shortly.');
    return async () => {
      const released = await setEntry(name, { until: 0 }, { onlyIfMatch: written.etag });
      if (!released.modified) throw new Error('Integration lock release failed.');
    };
  }
  async function withLock(key, fn) {
    const release = await lock(key);
    let value, failure;
    try { value = await fn(); } catch (error) { failure = error; }
    try { await release(); }
    catch { throw new Failure(503, 'The operation may have completed, but its lock could not be released. Check the destination before retrying.'); }
    if (failure) throw failure;
    return value;
  }
  async function authenticated(event, cfg) {
    const authorization = event.headers.authorization || event.headers.Authorization || '';
    if (!/^Bearer [^\s]+$/i.test(authorization)) throw new Failure(401, 'Sign in to use Google Sheets.');
    const headers = { apikey: cfg.anon, authorization };
    const auth = await fetcher(cfg.supabase + '/auth/v1/user', { headers, signal: AbortSignal.timeout(15000) });
    if (!auth.ok) throw new Failure(auth.status === 401 || auth.status === 403 ? 401 : 502, 'Could not validate your session.');
    const user = await auth.json();
    if (!user || typeof user.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(user.id)) throw new Failure(401, 'Invalid authenticated user.');
    const url = new URL(cfg.supabase + '/rest/v1/profiles');
    url.search = new URLSearchParams({ select: 'id,role,status', id: 'eq.' + user.id }).toString();
    const profileResponse = await fetcher(url.href, { headers, signal: AbortSignal.timeout(15000) });
    if (!profileResponse.ok) throw new Failure(403, 'Could not verify access to reports.');
    const profiles = await profileResponse.json(), profile = Array.isArray(profiles) && profiles[0];
    if (!profile || profile.id !== user.id || profile.status !== 'active' || !['management', 'hr_admin', 'hr_intern'].includes(profile.role)) {
      throw new Failure(403, 'An active Management or HR account is required.');
    }
    return { id: user.id, headers };
  }
  function reportReader(cfg, headers) {
    return async (table, columns, filters = {}, order = 'id.asc') => {
      const rows = [], size = 500;
      for (;;) {
        const url = new URL(cfg.supabase + '/rest/v1/' + table);
        url.search = new URLSearchParams({ select: columns, ...filters, order, limit: String(size), offset: String(rows.length) }).toString();
        const response = await fetcher(url.href, { headers, signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Failure(502, 'An authorized report source could not be loaded.');
        const page = await response.json();
        if (!Array.isArray(page)) throw new Failure(502, 'A report source returned an invalid response.');
        rows.push(...page);
        if (!page.length) return rows;
        if (rows.length >= 100000) throw new Failure(413, 'The report is too large to synchronize.');
      }
    };
  }
  async function credential(cfg, id) {
    const key = 'user/' + id, entry = await readEntry(key);
    if (!entry || !entry.data.token) throw new Failure(409, 'Connect Google Sheets first.');
    try { return open(entry.data.token, cfg.key, key).refreshToken; }
    catch { throw new Failure(503, 'Stored Google credentials cannot be decrypted. Reconnect after checking the encryption key.'); }
  }
  async function verifiedGoogle(cfg, refreshToken) {
    try {
      const client = google.client(cfg, refreshToken);
      const token = await client.getAccessToken();
      const info = await client.getTokenInfo(typeof token === 'string' ? token : token.token);
      if (!info.scopes || !info.scopes.includes(SCOPE)) throw new Error('Missing scope');
      return client;
    } catch { throw new Failure(401, 'Google authorization could not be verified. It may have expired, been rejected, or Google may be unavailable.'); }
  }
  async function callback(event, cfg) {
    const q = event.queryStringParameters || {}, state = q.state;
    const destination = new URL(cfg.app.href);
    destination.hash = '/reports';
    if (typeof state !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(state)) {
      destination.searchParams.set('sheets_error', 'invalid');
      return redirect(destination.href);
    }
    const key = 'state/' + state, entry = await readEntry(key);
    if (!entry || entry.data.status !== 'pending' || entry.data.expires < now()) {
      destination.searchParams.set('sheets_error', 'expired');
      return redirect(destination.href);
    }
    const cookies = (event.headers.cookie || event.headers.Cookie || '').split(';');
    const cookie = cookies.map(item => item.trim()).find(item => item.startsWith('mthryve_sheets_oauth='));
    const nonce = cookie && cookie.slice('mthryve_sheets_oauth='.length);
    const hash = nonce && crypto.createHash('sha256').update(nonce).digest('hex');
    if (!nonce || !/^[A-Za-z0-9_-]{43}$/.test(nonce) || hash !== entry.data.nonceHash) {
      destination.searchParams.set('sheets_error', 'invalid');
      return redirect(destination.href);
    }
    const claimed = await setEntry(key, { ...entry.data, status: 'processing' }, { onlyIfMatch: entry.etag });
    if (!claimed.modified) {
      destination.searchParams.set('sheets_error', 'expired');
      return redirect(destination.href, stateCookie('', cfg, 0));
    }
    try {
      if (q.error || !q.code) throw new Error('Authorization declined');
      const verifier = open(entry.data.verifier, cfg.key, key + ':pkce').verifier;
      const tokens = await google.client(cfg).getToken({ code: q.code, codeVerifier: verifier });
      const refreshToken = tokens.tokens && tokens.tokens.refresh_token;
      if (!refreshToken) throw new Error('No offline access');
      await verifiedGoogle(cfg, refreshToken);
      const saved = await setEntry(key, { id: entry.data.id, generation: entry.data.generation, expires: entry.data.expires, status: 'ready',
        token: seal({ refreshToken }, cfg.key, key) }, { onlyIfMatch: claimed.etag });
      if (!saved.modified) throw new Error('State changed');
      destination.searchParams.set('sheets_state', state);
    } catch {
      await setEntry(key, { status: 'failed', expires: entry.data.expires }, { onlyIfMatch: claimed.etag });
      destination.searchParams.set('sheets_error', 'authorization');
    }
    return redirect(destination.href);
  }
  async function run(event, context) {
    context.stage = 'configuration';
    const cfg = config(env);
    context.stage = 'request';
    if (event.httpMethod === 'GET') return callback(event, cfg);
    if (event.httpMethod !== 'POST') throw new Failure(405, 'Method not allowed.');
    const origin = event.headers.origin || event.headers.Origin;
    if (origin && origin !== cfg.app.origin) throw new Failure(403, 'Invalid request origin.');
    if (!/^application\/json(?:\s*;|$)/i.test(event.headers['content-type'] || event.headers['Content-Type'] || '')) throw new Failure(415, 'JSON is required.');
    if (!event.body || event.body.length > 4096) throw new Failure(400, 'Invalid request.');
    let body;
    try { body = JSON.parse(event.body); } catch { throw new Failure(400, 'Invalid JSON.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Failure(400, 'Invalid request.');
    context.action = body.action;
    context.stage = 'authentication';
    const user = await authenticated(event, cfg);
    context.stage = 'action';
    if (body.action === 'start') {
      return withLock('user/' + user.id, async () => {
        const state = crypto.randomBytes(32).toString('base64url');
        const nonce = crypto.randomBytes(32).toString('base64url');
        const verifier = crypto.randomBytes(32).toString('base64url');
        const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
        const existing = await readEntry('user/' + user.id);
        if (existing?.data.token) throw new Failure(409, 'Disconnect the existing Google account before connecting another.');
        const saved = await setEntry('state/' + state, { id: user.id, generation: existing?.data.generation || null,
          nonceHash: crypto.createHash('sha256').update(nonce).digest('hex'),
          verifier: seal({ verifier }, cfg.key, 'state/' + state + ':pkce'), status: 'pending', expires: now() + STATE_MS }, { onlyIfNew: true });
        if (!saved.modified) throw new Failure(409, 'Could not start authorization. Try again.');
        return result(200, { url: google.client(cfg).generateAuthUrl({ access_type: 'offline', prompt: 'consent', scope: [SCOPE],
          state, code_challenge_method: 'S256', code_challenge: challenge }) },
          { 'set-cookie': stateCookie(nonce, cfg, 600) });
      });
    }
    if (body.action === 'finish') {
      if (typeof body.state !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(body.state)) throw new Failure(400, 'Invalid authorization state.');
      return withLock('user/' + user.id, async () => {
        const key = 'state/' + body.state, entry = await readEntry(key);
        if (!entry || entry.data.status !== 'ready' || entry.data.id !== user.id || entry.data.expires < now()) throw new Failure(403, 'Authorization state expired or belongs to a different account.');
        const existing = await readEntry('user/' + user.id);
        if ((existing?.data.generation || null) !== entry.data.generation) throw new Failure(409, 'The connection changed. Start authorization again.');
        const refreshToken = open(entry.data.token, cfg.key, key).refreshToken;
        await verifiedGoogle(cfg, refreshToken);
        const used = await setEntry(key, { status: 'used', expires: entry.data.expires }, { onlyIfMatch: entry.etag });
        if (!used.modified) throw new Failure(409, 'Authorization state was already used.');
        await setEntry('user/' + user.id, { token: seal({ refreshToken }, cfg.key, 'user/' + user.id),
          generation: crypto.randomBytes(16).toString('hex') });
        return result(200, { connected: true });
      });
    }
    if (body.action === 'status') {
      const entry = await readEntry('user/' + user.id);
      if (!entry || !entry.data.token) return result(200, { connected: false });
      try { await verifiedGoogle(cfg, await credential(cfg, user.id)); }
      catch (error) {
        if (error instanceof Failure && (error.status === 401 || error.status === 503)) return result(200, { connected: false, stored: true, needsReconnect: true });
        throw error;
      }
      const times = {};
      if (body.spreadsheetId) {
        if (typeof body.spreadsheetId !== 'string' || !/^[A-Za-z0-9_-]{10,200}$/.test(body.spreadsheetId)) throw new Failure(400, 'Enter a valid spreadsheet ID.');
        for (const id of Object.keys(definitions)) {
          const item = await readEntry('sheet/' + crypto.createHash('sha256').update(body.spreadsheetId + ':' + id).digest('hex'));
          if (item && item.data.lastSuccess) times[id] = item.data.lastSuccess;
        }
      }
      return result(200, { connected: true, stored: true, lastSuccess: times });
    }
    if (body.action === 'disconnect' || body.action === 'forget') {
      return withLock('user/' + user.id, async () => {
        if (body.action === 'disconnect') {
          const refreshToken = await credential(cfg, user.id);
          try { await google.client(cfg).revokeToken(refreshToken); }
          catch { throw new Failure(502, 'Google could not revoke access. Revoke it in your Google account, then remove the saved connection.'); }
        } else {
          const entry = await readEntry('user/' + user.id);
          if (!entry || !entry.data.token) throw new Failure(409, 'No saved connection exists.');
        }
        await setEntry('user/' + user.id, { disconnected: true, generation: crypto.randomBytes(16).toString('hex') });
        return result(200, { connected: false, revoked: body.action === 'disconnect' });
      });
    }
    if (body.action !== 'sync') throw new Failure(400, 'Unknown integration action.');
    if (typeof body.spreadsheetId !== 'string' || !/^[A-Za-z0-9_-]{10,200}$/.test(body.spreadsheetId) ||
        typeof body.category !== 'string' || !Object.hasOwn(definitions, body.category)) throw new Failure(400, 'Choose a valid spreadsheet ID and report category.');
    return withLock('user/' + user.id, async () => {
      const client = await verifiedGoogle(cfg, await credential(cfg, user.id));
      const rows = await loadReport(body.category, reportReader(cfg, user.headers));
      const sheetKey = 'sheet/' + crypto.createHash('sha256').update(body.spreadsheetId + ':' + body.category).digest('hex');
      return withLock(sheetKey, async () => {
        const title = 'MThryve - ' + body.category.toUpperCase();
        const base = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(body.spreadsheetId);
        let spreadsheet;
        try { spreadsheet = (await client.request({ url: base + '?fields=spreadsheetId,sheets(properties(sheetId,title,sheetType,gridProperties))', timeout: 15000, retry: false })).data; }
        catch { throw new Failure(502, 'Could not access the destination spreadsheet. Check Google permissions and the spreadsheet ID.'); }
        if (!spreadsheet || spreadsheet.spreadsheetId !== body.spreadsheetId || !Array.isArray(spreadsheet.sheets)) throw new Failure(502, 'Google returned an invalid spreadsheet.');
        let registry = await readEntry(sheetKey), sheet;
        if (registry && Number.isInteger(registry.data.sheetId)) {
          sheet = spreadsheet.sheets.find(s => s.properties && s.properties.sheetId === registry.data.sheetId);
          if (!sheet || sheet.properties.title !== title || sheet.properties.sheetType !== 'GRID') throw new Failure(409, 'The managed worksheet is missing or renamed. Restore its original title before syncing.');
        } else {
          if (spreadsheet.sheets.some(s => s.properties && s.properties.title === title)) throw new Failure(409, 'A worksheet with the reserved name already exists and is not managed by MThryve. Rename it before syncing.');
          let created;
          try { created = (await client.request({ url: base + ':batchUpdate', method: 'POST', data: { requests: [{ addSheet: { properties: { title } } }] }, timeout: 15000, retry: false })).data; }
          catch { throw new Failure(502, 'Could not create the dedicated worksheet. Check Google permissions.'); }
          const props = created && created.replies && created.replies[0] && created.replies[0].addSheet && created.replies[0].addSheet.properties;
          if (!props || !Number.isInteger(props.sheetId) || props.title !== title || !props.gridProperties) throw new Failure(502, 'Google did not confirm the new worksheet. Check the spreadsheet before retrying.');
          sheet = { properties: props };
          let saved;
          try { saved = await setEntry(sheetKey, { sheetId: props.sheetId, title }, registry ? { onlyIfMatch: registry.etag } : { onlyIfNew: true }); }
          catch { throw new Failure(503, 'The worksheet was created, but ownership could not be saved. Check the spreadsheet and rename the new worksheet before retrying.'); }
          if (!saved.modified) throw new Failure(409, 'The worksheet was created, but ownership could not be saved. Check the spreadsheet and rename the new worksheet before retrying.');
          registry = { data: { sheetId: props.sheetId, title }, etag: saved.etag };
        }
        const props = sheet.properties, grid = props.gridProperties;
        if (!grid || !Number.isInteger(grid.rowCount) || !Number.isInteger(grid.columnCount)) throw new Failure(502, 'Worksheet dimensions are unavailable.');
        const requiredRows = Math.max(grid.rowCount, rows.length), requiredColumns = Math.max(grid.columnCount, rows[0].length);
        const requests = [];
        if (requiredRows !== grid.rowCount || requiredColumns !== grid.columnCount) {
          requests.push({ updateSheetProperties: { properties: { sheetId: props.sheetId, gridProperties: { rowCount: requiredRows, columnCount: requiredColumns } }, fields: 'gridProperties.rowCount,gridProperties.columnCount' } });
        }
        requests.push({ updateCells: { range: { sheetId: props.sheetId }, fields: 'userEnteredValue' } });
        requests.push({ updateCells: { start: { sheetId: props.sheetId, rowIndex: 0, columnIndex: 0 },
          rows: rows.map(row => ({ values: row.map(value => ({ userEnteredValue: { stringValue: value == null ? '' : String(value) } })) })), fields: 'userEnteredValue' } });
        try { await client.request({ url: base + ':batchUpdate', method: 'POST', data: { requests }, timeout: 15000, retry: false }); }
        catch { throw new Failure(502, 'Google did not confirm synchronization. The worksheet may have changed; check it before retrying.'); }
        const lastSuccess = new Date(now()).toISOString();
        try {
          const saved = await setEntry(sheetKey, { ...registry.data, lastSuccess }, { onlyIfMatch: registry.etag });
          if (!saved.modified) throw new Error('Concurrent metadata change');
        } catch { throw new Failure(502, 'The worksheet was updated, but the successful sync timestamp could not be saved.'); }
        return result(200, { lastSuccess, rows: rows.length - 1, worksheet: title });
      });
    });
  }
  return async event => {
    const context = {};
    try { return await run(event, context); }
    catch (error) {
      if (!(error instanceof Failure) || error.status >= 500) logFailure(log, error, context);
      if (error instanceof Failure) return result(error.status, { error: error.message });
      return result(503, { error: 'The integration could not complete. Check server configuration and retry.' });
    }
  };
}

module.exports = { createHandler, logFailure, seal, open, SCOPE };
