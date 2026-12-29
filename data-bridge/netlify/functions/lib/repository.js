import crypto from 'node:crypto';
import { HttpError } from './errors.js';
import { validateUuid } from './identity.js';

export function ownerPrefix(ownerId) {
  return `user/${validateUuid(ownerId, 'MThryve account')}/`;
}

export function recordKey(ownerId, type, id) {
  if (!['account', 'source', 'job', 'record', 'mapping', 'identity', 'job-key-index', 'email-index', 'idempotency', 'department-cache', 'lock'].includes(type)) {
    throw new HttpError(500, 'STORAGE_KEY', 'Invalid internal storage record type.');
  }
  if (typeof id !== 'string' || !/^[A-Za-z0-9._-]{1,180}$/.test(id)) {
    throw new HttpError(400, 'INVALID_ID', 'The requested record identifier is invalid.');
  }
  return `${ownerPrefix(ownerId)}${type}/${id}`;
}

export async function readJson(store, key) {
  return store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
}

export async function writeJson(store, key, value, entry = null, onlyIfNew = false) {
  const options = onlyIfNew ? { onlyIfNew: true } : entry ? { onlyIfMatch: entry.etag } : {};
  const result = await store.setJSON(key, value, options);
  if (!result.modified) throw new HttpError(409, 'CONCURRENT_UPDATE', 'This record changed in another request. Reload it and retry.');
  return result;
}

export async function getOwnedRecord(store, ownerId, type, id, label = 'record') {
  const key = recordKey(ownerId, type, id);
  const entry = await readJson(store, key);
  if (!entry || entry.data.ownerId !== ownerId) throw new HttpError(404, 'NOT_FOUND', `The ${label} was not found.`);
  return { key, entry, value: entry.data };
}

export async function listPage(store, prefix, cursor, limit = 100) {
  const result = await store.list({ prefix, ...(cursor ? { cursor } : {}), limit });
  const keys = (result.blobs || []).map(blob => blob.key).filter(key => !key.slice(prefix.length).includes('/'));
  return {
    keys,
    cursor: result.cursor || null,
    complete: result.complete === true
  };
}

export async function listAll(store, prefix, maxItems = 10000) {
  const keys = [];
  let cursor;
  for (let page = 0; page < 100; page++) {
    const result = await listPage(store, prefix, cursor, Math.min(1000, maxItems - keys.length));
    keys.push(...result.keys);
    if (keys.length > maxItems) throw new HttpError(413, 'LIST_LIMIT', 'Too many stored records to list in a single request. Use a narrower filter.');
    if (result.complete || !result.cursor) return keys;
    cursor = result.cursor;
  }
  throw new HttpError(503, 'LIST_INCOMPLETE', 'Stored records could not be fully listed within the safe request limit.');
}

export async function readMany(store, keys) {
  const values = [];
  for (const key of keys) {
    const entry = await readJson(store, key);
    if (entry) values.push({ key, ...entry.data });
  }
  return values;
}

export async function withSourceLock(store, ownerId, sourceId, fn, now = Date.now, log = console.error) {
  const key = recordKey(ownerId, 'lock', `source-${sourceId}`);
  const existing = await readJson(store, key);
  if (existing?.data.until > now()) throw new HttpError(409, 'SOURCE_BUSY', 'Another fetch or reconciliation is in progress for this source.');
  const lockOwner = crypto.randomUUID();
  const acquired = await store.setJSON(key, { owner: lockOwner, until: now() + 90000 }, existing ? { onlyIfMatch: existing.etag } : { onlyIfNew: true });
  if (!acquired.modified) throw new HttpError(409, 'SOURCE_BUSY', 'Another fetch or reconciliation is in progress for this source.');
  let failure;
  try {
    return await fn();
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    try {
      const current = await readJson(store, key);
      if (current?.data.owner === lockOwner) {
        const released = await store.setJSON(key, { owner: null, until: 0 }, { onlyIfMatch: current.etag });
        if (!released.modified) throw new Error('The source lock changed before release.');
      }
    } catch (error) {
      if (!failure) throw new HttpError(503, 'LOCK_RELEASE_FAILED', 'The source operation finished, but its lock could not be released. Retry after the short lease expires.');
      log(JSON.stringify({ event: 'data_bridge_lock_release_failed', sourceId, error: error.name || 'Error' }));
    }
  }
}
