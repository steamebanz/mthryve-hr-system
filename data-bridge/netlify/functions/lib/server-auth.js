import { lookup as dnsLookup } from 'node:dns/promises';
import { decryptSecret, decodeEncryptionKey, encryptSecret, randomToken, sha256 } from './crypto-vault.js';
import { HttpError, requireValue } from './errors.js';
import { validateUuid } from './identity.js';

export const IMPORT_ADMIN_ROLES = Object.freeze(['management', 'hr_admin', 'hr_intern']);
const BEARER = /^Bearer ([A-Za-z0-9._~-]+)$/;
const SESSION_COOKIE = '__Host-mthryve-data-bridge';
const SESSION_PREFIX = 'auth-session/';
const SESSION_AAD = 'mthryve-data-bridge-session:v1:';
const CLEANUP_STATE_KEY = 'scheduler/auth-session-cleanup';
const CLEANUP_BATCH_SIZE = 100;
const HEX_DIGITS = '0123456789abcdef';
const TIMEOUT_CODES = new Set(['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT']);
const DNS_CODES = new Set(['ENOTFOUND', 'EAI_AGAIN']);
const DNS_LOOKUP_CODES = new Set(['ENOTFOUND', 'EAI_AGAIN', 'EAI_FAIL', 'ETIMEDOUT', 'ESERVFAIL', 'EREFUSED', 'ENODATA']);
const DNS_LOOKUP_TIMEOUT_MS = 1000;
const TLS_CODES = new Set([
  'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'ERR_TLS_CERT_ALTNAME_INVALID'
]);
const CONNECTION_CODES = new Set(['ECONNREFUSED', 'ECONNRESET', 'ECONNABORTED', 'ENETUNREACH', 'EHOSTUNREACH', 'EPIPE', 'UND_ERR_SOCKET']);

function authFailureDetails(error) {
  const codes = [error?.code, error?.cause?.code];
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError' || codes.some(code => TIMEOUT_CODES.has(code))) return { category: 'timeout' };
  if (codes.includes('ERR_INVALID_URL')) return { category: 'invalid_url' };
  if (codes.some(code => DNS_CODES.has(code))) return { category: 'network', reason: 'dns' };
  if (codes.some(code => TLS_CODES.has(code))) return { category: 'network', reason: 'tls' };
  if (codes.some(code => CONNECTION_CODES.has(code))) return { category: 'network', reason: 'connection' };
  return { category: 'unexpected' };
}

export async function cleanupExpiredSessions(store, now = Date.now) {
  const state = await store.getWithMetadata(CLEANUP_STATE_KEY, { type: 'json', consistency: 'strong' });
  const pending = state ? state.data?.pending : [''];
  if ((state && (typeof state.etag !== 'string' || !state.etag)) ||
      !Array.isArray(pending) || pending.length > 961 ||
      pending.some(prefix => typeof prefix !== 'string' || !/^[0-9a-f]{0,64}$/.test(prefix))) {
    throw new Error('Invalid session cleanup state.');
  }
  const remaining = pending.length ? [...pending] : [''];
  const prefix = remaining.pop();
  let keys;
  if (prefix.length === 64) {
    keys = [`${SESSION_PREFIX}${prefix}`];
  } else {
    const iterator = store.list({ prefix: `${SESSION_PREFIX}${prefix}`, paginate: true })[Symbol.asyncIterator]();
    const first = await iterator.next();
    const blobs = first.done ? [] : first.value.blobs;
    if (!Array.isArray(blobs)) throw new Error('Invalid session cleanup listing.');
    const more = blobs.length > CLEANUP_BATCH_SIZE || !(await iterator.next()).done;
    if (more) {
      for (const digit of HEX_DIGITS) remaining.push(`${prefix}${digit}`);
      keys = [];
    } else {
      keys = blobs.map(blob => blob.key).filter(key =>
        typeof key === 'string' && key.startsWith(`${SESSION_PREFIX}${prefix}`) &&
        /^auth-session\/[0-9a-f]{64}$/.test(key));
    }
  }

  const cutoff = now();
  let removed = 0;
  let failed = 0;
  for (const key of keys) {
    try {
      const entry = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
      if (!entry || !Number.isFinite(entry.data?.expiresAt) || entry.data.expiresAt > cutoff) continue;
      if (typeof entry.etag !== 'string' || !entry.etag) throw new Error('Session cleanup requires an ETag.');
      // Session keys are immutable after creation; the conditional tombstone protects a changed entry.
      const claimed = await store.setJSON(key, { expiresAt: entry.data.expiresAt }, { onlyIfMatch: entry.etag });
      if (!claimed.modified) continue;
      await store.delete(key);
      removed++;
    } catch {
      failed++;
    }
  }
  const saved = await store.setJSON(CLEANUP_STATE_KEY, { pending: remaining },
    state ? { onlyIfMatch: state.etag } : { onlyIfNew: true });
  if (!saved.modified) throw new Error('Session cleanup state changed concurrently.');
  return { examined: keys.length, removed, failed };
}

export function appOrigin(value) {
  let url;
  if (typeof value !== 'string' || /[\u0000-\u0020\u007f]/.test(value)) {
    throw new HttpError(503, 'APP_CONFIGURATION', 'Data Bridge application URL is missing or invalid.');
  }
  try { url = new URL(value); }
  catch { throw new HttpError(503, 'APP_CONFIGURATION', 'Data Bridge application URL is missing or invalid.'); }
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === 'localhost')) ||
      url.username || url.password || url.search || url.hash || !url.pathname.endsWith('/')) {
    throw new HttpError(503, 'APP_CONFIGURATION', 'Data Bridge application URL is missing or invalid.');
  }
  return url.origin;
}

export function isPublicSupabaseKey(value) {
  if (typeof value !== 'string' || value.length < 20 || value.length > 4096) return false;
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(value)) return true;
  const parts = value.split('.');
  if (parts.length !== 3 || !/^[A-Za-z0-9_-]+$/.test(parts[1])) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return payload.role === 'anon';
  } catch {
    return false;
  }
}

export function createAuthenticator({ env, fetch: fetcher, store, now = Date.now, timeoutMs = 9000, log = console.error, lookup = dnsLookup }) {
  function logAuthFailure(stage, category, status, reason) {
    const record = { stage, category };
    if (Number.isInteger(status) && status >= 100 && status <= 599) record.status = status;
    if (reason) record.reason = reason;
    log(JSON.stringify(record));
  }

  function logRequestFailure(stage, error, status) {
    const { category, reason } = authFailureDetails(error);
    logAuthFailure(stage, category, status, reason);
    return category;
  }

  async function logDnsLookup(hostname) {
    let timer;
    try {
      const result = await Promise.race([
        Promise.resolve().then(() => lookup(hostname)).then(
          () => ({ lookup: 'success' }),
          error => ({
            lookup: 'failure',
            ...(DNS_LOOKUP_CODES.has(error?.code) ? { code: error.code } : {})
          })
        ),
        new Promise(resolve => { timer = setTimeout(() => resolve({ lookup: 'timeout' }), DNS_LOOKUP_TIMEOUT_MS); })
      ]);
      log(JSON.stringify({ stage: 'password_token', ...result }));
    } finally {
      clearTimeout(timer);
    }
  }

  function config() {
    if (!env.SUPABASE_URL || !isPublicSupabaseKey(env.SUPABASE_ANON_KEY)) {
      throw new HttpError(503, 'AUTH_CONFIGURATION', 'MThryve authentication is not configured for Data Bridge.');
    }
    let base;
    try { base = new URL(env.SUPABASE_URL); }
    catch {
      logAuthFailure('configuration', 'invalid_url');
      throw new HttpError(503, 'AUTH_CONFIGURATION', 'MThryve authentication is not configured for Data Bridge.');
    }
    if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash) {
      logAuthFailure('configuration', 'invalid_url');
      throw new HttpError(503, 'AUTH_CONFIGURATION', 'MThryve authentication URL is invalid.');
    }
    return { base: base.origin, anonKey: env.SUPABASE_ANON_KEY };
  }

  function encryptionKey() {
    return decodeEncryptionKey(env.INBOUND_TOKEN_ENCRYPTION_KEY);
  }

  function sessionKey(sessionId) {
    return `${SESSION_PREFIX}${sha256(sessionId)}`;
  }

  function cookieHeader(sessionId, maxAge) {
    return `${SESSION_COOKIE}=${sessionId}; Max-Age=${maxAge}; Path=/; Secure; HttpOnly; SameSite=Strict`;
  }

  function clearCookieHeader() {
    return `${SESSION_COOKIE}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Strict`;
  }

  function readSessionId(request) {
    const cookie = request.headers.get('cookie') || '';
    const value = cookie.split(';').map(part => part.trim()).find(part => part.startsWith(`${SESSION_COOKIE}=`));
    const sessionId = value?.slice(SESSION_COOKIE.length + 1);
    return sessionId && /^[A-Za-z0-9_-]{40,64}$/.test(sessionId) ? sessionId : null;
  }

  function requireSameOrigin(request) {
    if (request.headers.get('origin') !== appOrigin(env.APP_URL)) {
      throw new HttpError(403, 'ORIGIN_FORBIDDEN', 'This origin cannot access Data Bridge authentication.');
    }
  }

  async function verifyAccessToken(accessToken, settings) {
    let userResponse;
    try {
      userResponse = await fetcher(`${settings.base}/auth/v1/user`, {
        method: 'GET',
        headers: { apikey: settings.anonKey, authorization: `Bearer ${accessToken}`, accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (error) {
      logRequestFailure('user_verification', error);
      throw new HttpError(503, 'AUTH_UNAVAILABLE', 'MThryve authentication could not be reached. Try again shortly.');
    }
    if (!userResponse.ok) logAuthFailure('user_verification', 'http_error', userResponse.status);
    if (userResponse.status === 401 || userResponse.status === 403) throw new HttpError(401, 'AUTH_EXPIRED', 'Your MThryve session is invalid or expired. Sign in again.');
    if (!userResponse.ok) throw new HttpError(503, 'AUTH_UNAVAILABLE', 'MThryve authentication could not verify the current session.');
    let user;
    try { user = await userResponse.json(); }
    catch (error) {
      if (error instanceof SyntaxError) logAuthFailure('user_verification', 'invalid_response', userResponse.status);
      else logRequestFailure('user_verification', error, userResponse.status);
      throw new HttpError(503, 'AUTH_UNAVAILABLE', 'MThryve authentication returned an invalid session response.');
    }
    const userId = validateUuid(user?.id, 'authenticated account');
    const profileUrl = new URL(`${settings.base}/rest/v1/profiles`);
    profileUrl.searchParams.set('select', 'id,role,status');
    profileUrl.searchParams.set('id', `eq.${userId}`);
    profileUrl.searchParams.set('limit', '2');
    let profileResponse;
    try {
      profileResponse = await fetcher(profileUrl, {
        method: 'GET',
        headers: { apikey: settings.anonKey, authorization: `Bearer ${accessToken}`, accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch {
      throw new HttpError(503, 'PROFILE_UNAVAILABLE', 'The MThryve account profile could not be verified.');
    }
    if (profileResponse.status === 401 || profileResponse.status === 403) throw new HttpError(403, 'PROFILE_FORBIDDEN', 'The authenticated account cannot read its own MThryve profile.');
    if (!profileResponse.ok) throw new HttpError(503, 'PROFILE_UNAVAILABLE', 'The MThryve account profile could not be verified.');
    let profiles;
    try { profiles = await profileResponse.json(); }
    catch { throw new HttpError(503, 'PROFILE_UNAVAILABLE', 'MThryve returned an invalid profile response.'); }
    if (!Array.isArray(profiles) || profiles.length !== 1 || profiles[0].id !== userId) {
      throw new HttpError(403, 'PROFILE_MISSING', 'An active MThryve profile is required for Data Bridge.');
    }
    const profile = profiles[0];
    requireValue(profile.status === 'active', 403, 'PROFILE_INACTIVE', 'An active MThryve profile is required for Data Bridge.');
    requireValue(IMPORT_ADMIN_ROLES.includes(profile.role), 403, 'ROLE_FORBIDDEN', 'Management, HR Admin, or HR Intern access is required.');
    return { id: userId, email: user.email || null, role: profile.role, accessToken, supabase: settings };
  }

  async function signIn({ email, password }, request) {
    requireSameOrigin(request);
    requireValue(typeof email === 'string' && email.trim().length > 0 && email.length <= 320, 400, 'INVALID_CREDENTIALS', 'Enter a valid MThryve email and password.');
    requireValue(typeof password === 'string' && password.length > 0 && password.length <= 1024, 400, 'INVALID_CREDENTIALS', 'Enter a valid MThryve email and password.');
    if (!store) throw new HttpError(503, 'SESSION_STORAGE', 'Secure sign-in storage is unavailable.');
    const settings = config();
    const authUrl = new URL(`${settings.base}/auth/v1/token`);
    authUrl.searchParams.set('grant_type', 'password');
    let response;
    try {
      response = await fetcher(authUrl, {
        method: 'POST',
        headers: { apikey: settings.anonKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (error) {
      if (logRequestFailure('password_token', error) === 'network') {
        await logDnsLookup(authUrl.hostname);
      }
      throw new HttpError(503, 'AUTH_UNAVAILABLE', 'MThryve authentication could not be reached. Try again shortly.');
    }
    if (!response.ok) logAuthFailure('password_token', 'http_error', response.status);
    if (!response.ok) throw new HttpError(response.status === 429 ? 429 : 401, response.status === 429 ? 'AUTH_RATE_LIMITED' : 'AUTH_REQUIRED', response.status === 429 ? 'Too many sign-in attempts. Wait before trying again.' : 'MThryve sign-in failed. Check your credentials and try again.');
    let result;
    try { result = await response.json(); }
    catch (error) {
      if (error instanceof SyntaxError) logAuthFailure('password_token', 'invalid_response', response.status);
      else logRequestFailure('password_token', error, response.status);
      throw new HttpError(503, 'AUTH_UNAVAILABLE', 'MThryve authentication returned an invalid response.');
    }
    if (typeof result?.access_token !== 'string' || !result.access_token || !Number.isFinite(Number(result.expires_in))) {
      logAuthFailure('password_token', 'invalid_response', response.status);
      throw new HttpError(503, 'AUTH_UNAVAILABLE', 'MThryve authentication returned an invalid session.');
    }
    const actor = await verifyAccessToken(result.access_token, settings);
    const sessionId = randomToken(32);
    const id = sessionKey(sessionId);
    const expiresIn = Math.min(3600, Math.floor(Number(result.expires_in)));
    if (expiresIn < 1) throw new HttpError(401, 'AUTH_EXPIRED', 'MThryve returned an expired session. Sign in again.');
    const saved = await store.setJSON(id, {
      token: encryptSecret(result.access_token, encryptionKey(), `${SESSION_AAD}${sha256(sessionId)}`),
      expiresAt: now() + expiresIn * 1000
    }, { onlyIfNew: true });
    if (!saved.modified) throw new HttpError(503, 'SESSION_STORAGE', 'A secure sign-in session could not be created.');
    return {
      actor: { id: actor.id, role: actor.role, email: result.user?.email || email.trim() },
      expiresAt: now() + expiresIn * 1000,
      headers: { 'set-cookie': cookieHeader(sessionId, expiresIn) }
    };
  }

  async function requireAdmin(request) {
    const settings = config();
    const authorization = request.headers.get('authorization') || '';
    const bearer = BEARER.exec(authorization);
    if (bearer) return verifyAccessToken(bearer[1], settings);

    const sessionId = readSessionId(request);
    if (!sessionId || !store) throw new HttpError(401, 'AUTH_REQUIRED', 'Sign in with an active MThryve account to use inbound migration.');
    const id = sessionKey(sessionId);
    const entry = await store.getWithMetadata(id, { type: 'json', consistency: 'strong' });
    if (!entry || !Number.isFinite(entry.data?.expiresAt) || entry.data.expiresAt <= now()) {
      throw new HttpError(401, 'AUTH_EXPIRED', 'Your MThryve session expired. Sign in again.');
    }
    const accessToken = decryptSecret(entry.data.token, encryptionKey(), `${SESSION_AAD}${sha256(sessionId)}`);
    try {
      return await verifyAccessToken(accessToken, settings);
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) await store.delete(id);
      throw error;
    }
  }

  async function signOut(request) {
    requireSameOrigin(request);
    const sessionId = readSessionId(request);
    if (sessionId && store) await store.delete(sessionKey(sessionId));
    return { headers: { 'set-cookie': clearCookieHeader() } };
  }

  return { requireAdmin, signIn, signOut };
}
