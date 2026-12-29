import crypto from 'node:crypto';
import { HttpError, requireValue } from './errors.js';
import { parseSpreadsheetReference, validateUuid } from './identity.js';
import { decryptSecret, encryptSecret, randomToken, sha256 } from './crypto-vault.js';

export const SPREADSHEETS_READ_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
export const DRIVE_METADATA_SCOPE = 'https://www.googleapis.com/auth/drive.metadata.readonly';
export const EMAIL_SCOPE = 'https://www.googleapis.com/auth/userinfo.email';
export const MAX_COLUMNS = 100;
export const MAX_GRID_ROWS = 20000;

const OAUTH_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const OAUTH_TOKEN = 'https://oauth2.googleapis.com/token';
const OAUTH_REVOKE = 'https://oauth2.googleapis.com/revoke';
const GOOGLE_API = 'https://sheets.googleapis.com/v4';
const GOOGLE_DRIVE = 'https://www.googleapis.com/drive/v3';
const GOOGLE_USERINFO = 'https://www.googleapis.com/oauth2/v3/userinfo';
const MAX_TIMEOUT_MS = 12000;

export function createGoogleSheets({ env, store, fetch: fetcher, now = Date.now }) {
  function config() {
    const names = ['INBOUND_GOOGLE_CLIENT_ID', 'INBOUND_GOOGLE_CLIENT_SECRET', 'INBOUND_GOOGLE_REDIRECT_URI',
      'INBOUND_TOKEN_ENCRYPTION_KEY', 'APP_URL', 'SUPABASE_URL', 'SUPABASE_ANON_KEY'];
    if (names.some(name => !env[name])) throw new HttpError(503, 'INBOUND_NOT_CONFIGURED', 'Inbound Google and MThryve server configuration is incomplete.');
    let redirect;
    let app;
    let supabase;
    try {
      redirect = new URL(env.INBOUND_GOOGLE_REDIRECT_URI);
      app = new URL(env.APP_URL);
      supabase = new URL(env.SUPABASE_URL);
    } catch {
      throw new HttpError(503, 'INBOUND_NOT_CONFIGURED', 'Inbound service URLs are invalid.');
    }
    if (redirect.protocol !== 'https:' && !(redirect.protocol === 'http:' && redirect.hostname === 'localhost')) {
      throw new HttpError(503, 'INBOUND_NOT_CONFIGURED', 'Inbound OAuth redirect must use HTTPS.');
    }
    if (redirect.origin !== app.origin || redirect.pathname !== '/.netlify/functions/inbound/oauth/callback' ||
        redirect.search || redirect.hash || app.search || app.hash || !app.pathname.endsWith('/')) {
      throw new HttpError(503, 'INBOUND_NOT_CONFIGURED', 'Inbound OAuth redirect URI must match the Data Bridge callback URL.');
    }
    if (supabase.protocol !== 'https:' || supabase.username || supabase.password) {
      throw new HttpError(503, 'INBOUND_NOT_CONFIGURED', 'MThryve authentication URL is invalid.');
    }
    const key = Buffer.from(env.INBOUND_TOKEN_ENCRYPTION_KEY, 'base64');
    if (key.length !== 32 || key.toString('base64') !== env.INBOUND_TOKEN_ENCRYPTION_KEY) {
      throw new HttpError(503, 'INBOUND_NOT_CONFIGURED', 'Inbound token encryption key must be canonical base64 for 32 random bytes.');
    }
    return { app, redirect, key, clientId: env.INBOUND_GOOGLE_CLIENT_ID, clientSecret: env.INBOUND_GOOGLE_CLIENT_SECRET };
  }

  async function googleFetch(url, options = {}) {
    let response;
    try {
      response = await fetcher(url, { ...options, signal: options.signal || AbortSignal.timeout(MAX_TIMEOUT_MS) });
    } catch (error) {
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') throw new HttpError(504, 'GOOGLE_TIMEOUT', 'Google did not respond before the request timed out.');
      throw new HttpError(502, 'GOOGLE_UNAVAILABLE', 'Google could not be reached. Retry the operation.');
    }
    return response;
  }

  async function googleJson(url, options = {}) {
    const response = await googleFetch(url, { ...options, headers: { accept: 'application/json', ...(options.headers || {}) } });
    if (response.status === 401) throw new HttpError(401, 'GOOGLE_REAUTH_REQUIRED', 'Google authorization expired or was revoked. Reconnect the account.');
    if (response.status === 403) throw new HttpError(403, 'GOOGLE_PERMISSION_DENIED', 'Google denied read access. Check the account and spreadsheet permissions.');
    if (response.status === 404) throw new HttpError(404, 'GOOGLE_NOT_FOUND', 'The spreadsheet or worksheet was not found or is not accessible to this Google account.');
    if (response.status === 429 || response.status >= 500) throw new HttpError(503, 'GOOGLE_RETRYABLE', 'Google is temporarily unavailable or rate-limited. Retry safely.');
    if (!response.ok) throw new HttpError(502, 'GOOGLE_API_ERROR', 'Google rejected the read request. Check the spreadsheet and permissions.');
    try { return await response.json(); }
    catch { throw new HttpError(502, 'GOOGLE_RESPONSE_INVALID', 'Google returned malformed spreadsheet data.'); }
  }

  function tokenAad(ownerId, accountId) { return `mthryve-data-bridge-inbound:v1:user:${ownerId}:account:${accountId}:refresh`; }
  function stateKey(stateHash) { return `oauth/state/${stateHash}`; }
  function accountKey(ownerId, accountId) { return `user/${ownerId}/account/${accountId}`; }

  async function startOAuth(ownerId) {
    const cfg = config();
    const state = randomToken(32);
    const key = stateKey(sha256(state));
    const verifier = randomToken(64);
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const entry = {
      version: 1,
      ownerId,
      status: 'pending',
      createdAt: new Date(now()).toISOString(),
      expiresAt: now() + 10 * 60 * 1000,
      verifier: encryptSecret(verifier, cfg.key, `${key}:pkce`)
    };
    const saved = await store.setJSON(key, entry, { onlyIfNew: true });
    if (!saved.modified) throw new HttpError(503, 'OAUTH_STATE', 'Could not create a unique OAuth state. Try again.');
    const url = new URL(OAUTH_AUTH);
    url.searchParams.set('client_id', cfg.clientId);
    url.searchParams.set('redirect_uri', cfg.redirect.href);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', `${SPREADSHEETS_READ_SCOPE} ${DRIVE_METADATA_SCOPE} ${EMAIL_SCOPE}`);
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('prompt', 'consent');
    url.searchParams.set('include_granted_scopes', 'false');
    url.searchParams.set('state', state);
    url.searchParams.set('code_challenge', challenge);
    url.searchParams.set('code_challenge_method', 'S256');
    return { url: url.href };
  }

  async function handleOAuthCallback(url) {
    const cfg = config();
    const state = url.searchParams.get('state') || '';
    if (!/^[A-Za-z0-9_-]{43}$/.test(state)) throw new HttpError(400, 'OAUTH_STATE_INVALID', 'Google authorization state is invalid or expired.');
    const key = stateKey(sha256(state));
    const entry = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
    if (!entry || entry.data.status !== 'pending' || entry.data.expiresAt <= now()) {
      throw new HttpError(400, 'OAUTH_STATE_INVALID', 'Google authorization state is invalid, expired, or already used.');
    }
    const claimed = await store.setJSON(key, { ...entry.data, status: 'callback-processing' }, { onlyIfMatch: entry.etag });
    if (!claimed.modified) throw new HttpError(409, 'OAUTH_STATE_REPLAYED', 'Google authorization state has already been used.');
    const destination = new URL(cfg.app.href);
    destination.searchParams.set('inbound_google', 'complete');
    destination.searchParams.set('state', state);
    if (url.searchParams.has('error') || !url.searchParams.has('code')) {
      await store.setJSON(key, { ownerId: entry.data.ownerId, status: 'denied', expiresAt: entry.data.expiresAt, deniedAt: now() }, { onlyIfMatch: claimed.etag });
      destination.searchParams.set('result', 'denied');
      return { redirect: destination.href };
    }
    const code = url.searchParams.get('code');
    if (typeof code !== 'string' || code.length > 4096) {
      await store.setJSON(key, { ownerId: entry.data.ownerId, status: 'failed', expiresAt: entry.data.expiresAt }, { onlyIfMatch: claimed.etag });
      throw new HttpError(400, 'OAUTH_CODE_INVALID', 'Google authorization response was invalid.');
    }
    const saved = await store.setJSON(key, {
      ...entry.data,
      status: 'code-ready',
      code: encryptSecret(code, cfg.key, key),
      callbackAt: now()
    }, { onlyIfMatch: claimed.etag });
    if (!saved.modified) throw new HttpError(409, 'OAUTH_STATE_REPLAYED', 'Google authorization state has already been used.');
    return { redirect: destination.href };
  }

  async function exchangeCode(ownerId, state) {
    const cfg = config();
    if (typeof state !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(state)) {
      throw new HttpError(400, 'OAUTH_STATE_INVALID', 'Google authorization state is invalid or expired.');
    }
    const key = stateKey(sha256(state));
    const entry = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
    if (!entry || entry.data.ownerId !== ownerId || entry.data.status !== 'code-ready' || entry.data.expiresAt <= now()) {
      throw new HttpError(409, 'OAUTH_STATE_INVALID', 'Google authorization state is expired, used, or belongs to another MThryve account.');
    }
    const claimed = await store.setJSON(key, { ...entry.data, status: 'exchanging' }, { onlyIfMatch: entry.etag });
    if (!claimed.modified) throw new HttpError(409, 'OAUTH_STATE_REPLAYED', 'Google authorization state has already been used.');
    try {
      const code = decryptSecret(entry.data.code, cfg.key, key);
      const verifier = decryptSecret(entry.data.verifier, cfg.key, `${key}:pkce`);
      const tokenResponse = await googleFetch(OAUTH_TOKEN, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
        body: new URLSearchParams({
          code,
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          redirect_uri: cfg.redirect.href,
          code_verifier: verifier,
          grant_type: 'authorization_code'
        })
      });
      let tokens;
      try { tokens = await tokenResponse.json(); }
      catch { tokens = null; }
      if (!tokenResponse.ok || !tokens?.access_token || !tokens?.refresh_token) {
        throw new HttpError(502, 'GOOGLE_TOKEN_EXCHANGE', 'Google did not issue the required offline read-only authorization. No connection was saved.');
      }
      const grantedScopes = new Set(String(tokens.scope || '').split(/\s+/));
      if (!grantedScopes.has(SPREADSHEETS_READ_SCOPE) || !grantedScopes.has(DRIVE_METADATA_SCOPE)) {
        throw new HttpError(403, 'GOOGLE_SCOPE_MISSING', 'Google did not grant the required read-only spreadsheet permissions.');
      }
      const identity = await googleJson(GOOGLE_USERINFO, {
        headers: { authorization: `Bearer ${tokens.access_token}` }
      });
      if (typeof identity.sub !== 'string' || !identity.sub || typeof identity.email !== 'string' || !identity.email_verified) {
        throw new HttpError(502, 'GOOGLE_IDENTITY_INVALID', 'Google did not return a verified account identity.');
      }
      const priorAccounts = await store.list({ prefix: `user/${ownerId}/account/`, limit: 100 });
      for (const blob of priorAccounts.blobs || []) {
        const prior = await store.getWithMetadata(blob.key, { type: 'json', consistency: 'strong' });
        if (prior?.data.status === 'connected' && prior.data.googleSubject === identity.sub) {
          throw new HttpError(409, 'GOOGLE_ACCOUNT_ALREADY_CONNECTED', 'This Google account is already connected to this MThryve profile.');
        }
      }
      const accountId = crypto.randomUUID();
      const storageKey = accountKey(ownerId, accountId);
      const account = {
        id: accountId,
        ownerId,
        googleSubject: identity.sub,
        email: identity.email.toLowerCase(),
        status: 'connected',
        token: encryptSecret(tokens.refresh_token, cfg.key, tokenAad(ownerId, accountId)),
        scopes: [...grantedScopes],
        createdAt: new Date(now()).toISOString(),
        updatedAt: new Date(now()).toISOString(),
        lastError: null
      };
      const saved = await store.setJSON(storageKey, account, { onlyIfNew: true });
      if (!saved.modified) throw new HttpError(409, 'ACCOUNT_COLLISION', 'Could not save this Google account. Try connecting again.');
      await store.setJSON(key, { ownerId, status: 'completed', accountId, completedAt: now(), expiresAt: entry.data.expiresAt }, { onlyIfMatch: claimed.etag });
      return { id: accountId, email: account.email, status: account.status, scopes: account.scopes };
    } catch (error) {
      const current = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
      if (current?.data.status === 'exchanging') {
        const cleaned = await store.setJSON(key, {
          ownerId,
          status: 'failed',
          expiresAt: entry.data.expiresAt,
          errorCode: error.code || 'OAUTH_EXCHANGE_FAILED'
        }, { onlyIfMatch: current.etag });
        if (!cleaned.modified) throw new HttpError(503, 'OAUTH_STATE_CLEANUP', 'The failed Google authorization could not be safely finalized. Retry account connection.');
      }
      throw error;
    }
  }

  async function getAccount(ownerId, accountId) {
    validateUuid(accountId, 'Google account');
    const key = accountKey(ownerId, accountId);
    const entry = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
    if (!entry || entry.data.ownerId !== ownerId || entry.data.status !== 'connected' || !entry.data.token) {
      throw new HttpError(404, 'ACCOUNT_NOT_CONNECTED', 'The connected Google account was not found or needs reconnection.');
    }
    return { key, entry, account: entry.data };
  }

  async function refreshAccessToken(ownerId, accountId) {
    const cfg = config();
    const { key, entry, account } = await getAccount(ownerId, accountId);
    const refreshToken = decryptSecret(account.token, cfg.key, tokenAad(ownerId, accountId));
    let response;
    try {
      response = await googleFetch(OAUTH_TOKEN, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
        body: new URLSearchParams({
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token'
        })
      });
    } catch (error) {
      if (error.status === 503 || error.status === 504) throw error;
      throw new HttpError(502, 'GOOGLE_REFRESH_UNAVAILABLE', 'Google token refresh failed. Retry safely.');
    }
    let token;
    try { token = await response.json(); }
    catch { token = null; }
    if (token?.error === 'invalid_grant') {
      const needsReconnect = { ...account, status: 'needs_reconnect', token: null, updatedAt: new Date(now()).toISOString(), lastError: 'revoked_or_expired' };
      await store.setJSON(key, needsReconnect, { onlyIfMatch: entry.etag });
      throw new HttpError(401, 'GOOGLE_REAUTH_REQUIRED', 'Google authorization was revoked or expired. Reconnect the account.');
    }
    if (!response.ok || !token?.access_token) throw new HttpError(503, 'GOOGLE_REFRESH_FAILED', 'Google could not refresh the account authorization. Retry or reconnect.');
    return token.access_token;
  }

  async function apiGet(ownerId, accountId, url) {
    const accessToken = await refreshAccessToken(ownerId, accountId);
    return googleJson(url, { headers: { authorization: `Bearer ${accessToken}` } });
  }

  async function listSpreadsheets(ownerId, accountId, pageToken) {
    const account = await getAccount(ownerId, accountId);
    if (!account.account.scopes.includes(DRIVE_METADATA_SCOPE)) {
      throw new HttpError(403, 'DRIVE_SCOPE_MISSING', 'Reconnect Google with read-only Drive metadata access to list spreadsheets. Adding a spreadsheet by URL remains available.');
    }
    const url = new URL(`${GOOGLE_DRIVE}/files`);
    url.searchParams.set('q', "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false");
    url.searchParams.set('fields', 'nextPageToken,files(id,name,mimeType,modifiedTime,webViewLink)');
    url.searchParams.set('pageSize', '100');
    url.searchParams.set('orderBy', 'modifiedTime desc');
    if (pageToken) {
      requireValue(typeof pageToken === 'string' && /^[A-Za-z0-9_=/+-]{1,4096}$/.test(pageToken),
        400, 'INVALID_PAGE_TOKEN', 'The Google pagination token is invalid.');
      url.searchParams.set('pageToken', pageToken);
    }
    const result = await apiGet(ownerId, accountId, url);
    return {
      files: Array.isArray(result.files) ? result.files.map(file => ({
        id: parseSpreadsheetReference(file.id),
        name: String(file.name || '').slice(0, 240),
        modifiedTime: file.modifiedTime || null,
        webViewLink: file.webViewLink || null
      })) : [],
      nextPageToken: typeof result.nextPageToken === 'string' ? result.nextPageToken : null
    };
  }

  async function getSpreadsheet(ownerId, accountId, spreadsheetReference) {
    const spreadsheetId = parseSpreadsheetReference(spreadsheetReference);
    const url = new URL(`${GOOGLE_API}/spreadsheets/${encodeURIComponent(spreadsheetId)}`);
    url.searchParams.set('includeGridData', 'false');
    url.searchParams.set('fields', 'spreadsheetId,properties(title),sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)))');
    const result = await apiGet(ownerId, accountId, url);
    if (!Array.isArray(result.sheets)) throw new HttpError(502, 'GOOGLE_SHEETS_INVALID', 'Google did not return worksheet metadata.');
    return {
      id: parseSpreadsheetReference(result.spreadsheetId || spreadsheetId),
      title: String(result.properties?.title || '').slice(0, 240),
      sheets: result.sheets.map(sheet => ({
        sheetId: Number(sheet.properties?.sheetId),
        title: String(sheet.properties?.title || '').slice(0, 240),
        rowCount: Math.max(0, Number(sheet.properties?.gridProperties?.rowCount) || 0),
        columnCount: Math.min(MAX_COLUMNS, Math.max(0, Number(sheet.properties?.gridProperties?.columnCount) || 0))
      })).filter(sheet => Number.isInteger(sheet.sheetId) && sheet.title)
    };
  }

  function columnName(index) {
    let current = index + 1;
    let name = '';
    while (current > 0) {
      const remainder = (current - 1) % 26;
      name = String.fromCharCode(65 + remainder) + name;
      current = Math.floor((current - 1) / 26);
    }
    return name;
  }

  function rangeFor(title, startRow, endRow, startColumn = 0, endColumn = MAX_COLUMNS - 1) {
    const safeTitle = `'${title.replace(/'/g, "''")}'`;
    return `${safeTitle}!${columnName(startColumn)}${startRow}:${columnName(endColumn)}${endRow}`;
  }

  async function getValues(ownerId, accountId, spreadsheetId, range, valueRenderOption = 'FORMATTED_VALUE') {
    const id = parseSpreadsheetReference(spreadsheetId);
    const url = new URL(`${GOOGLE_API}/spreadsheets/${encodeURIComponent(id)}/values/${encodeURIComponent(range)}`);
    url.searchParams.set('majorDimension', 'ROWS');
    url.searchParams.set('valueRenderOption', valueRenderOption);
    const response = await apiGet(ownerId, accountId, url);
    if (!Array.isArray(response.values)) return { range: response.range || range, values: [] };
    return { range: response.range || range, values: response.values };
  }

  async function revokeAccount(ownerId, accountId) {
    const cfg = config();
    const { key, entry, account } = await getAccount(ownerId, accountId);
    const refreshToken = decryptSecret(account.token, cfg.key, tokenAad(ownerId, accountId));
    let revocation = 'revoked';
    let error = null;
    try {
      const response = await googleFetch(OAUTH_REVOKE, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: refreshToken })
      });
      if (!response.ok && response.status !== 400) {
        revocation = 'local_only';
        error = 'Google did not confirm remote token revocation.';
      }
    } catch {
      revocation = 'local_only';
      error = 'Google could not be reached to confirm remote token revocation.';
    }
    const saved = await store.setJSON(key, {
      ...account,
      status: 'disconnected',
      token: null,
      updatedAt: new Date(now()).toISOString(),
      lastError: error ? 'remote_revocation_unconfirmed' : null
    }, { onlyIfMatch: entry.etag });
    if (!saved.modified) throw new HttpError(409, 'ACCOUNT_CHANGED', 'The Google account changed while it was being disconnected. Retry.');
    return { disconnected: true, googleRevocation: revocation, warning: error };
  }

  return {
    config,
    startOAuth,
    handleOAuthCallback,
    exchangeCode,
    getAccount,
    refreshAccessToken,
    listSpreadsheets,
    getSpreadsheet,
    getValues,
    rangeFor,
    revokeAccount
  };
}
