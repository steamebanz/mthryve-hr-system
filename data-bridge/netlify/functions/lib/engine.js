import crypto from 'node:crypto';
import { getModule, moduleRegistry } from '../../../src/module-registry.js';
import { getModuleField, normalizeModuleRow, validateModuleMapping } from '../../../src/module-review-profile.js';
import { normalizeEmailForDuplicate } from '../../../src/ojt-profile.js';
import { HttpError } from './errors.js';
import { randomToken, sha256 } from './crypto-vault.js';
import { createGoogleSheets, MAX_COLUMNS, MAX_GRID_ROWS } from './google-sheets.js';
import { appOrigin, createAuthenticator, isPublicSupabaseKey } from './server-auth.js';
import {
  getOwnedRecord, listAll, listPage, ownerPrefix, readJson, readMany, recordKey, withSourceLock, writeJson
} from './repository.js';
import { normalizeHeaders, parseSpreadsheetReference, rowFingerprint, stableKeyValue, stableRecordId, validateUuid } from './identity.js';

const CHUNK_ROWS = 25;
const MAX_SCHEDULED_SOURCES = 3;
const MAX_SCHEDULED_CHUNKS_PER_SOURCE = 1;
const MAX_CELL_LENGTH = 10000;
const MAX_ROW_CHARACTERS = 20000;
const MAX_REQUEST_LENGTH = 1024 * 1024;
const SOURCE_POLL_INTERVALS = [15, 30, 60, 120, 240, 360, 720, 1440];

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function publicAccount(account) {
  return {
    id: account.id,
    email: account.email,
    status: account.status,
    scopes: account.scopes,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
    lastError: account.lastError || null
  };
}

function publicSource(source) {
  return {
    id: source.id,
    accountId: source.accountId,
    spreadsheetId: source.spreadsheetId,
    spreadsheetName: source.spreadsheetName,
    worksheetName: source.worksheetName,
    sheetId: source.sheetId,
    moduleId: source.moduleId,
    status: source.status,
    pollingEnabled: source.pollingEnabled,
    pollingConfigured: Boolean(source.pollingRequested ?? source.pollingEnabled),
    pollIntervalMinutes: source.pollIntervalMinutes,
    nextPollAt: source.nextPollAt,
    stableKeyColumnIndex: source.stableKeyColumnIndex,
    headerRowNumber: source.headerRowNumber || 1,
    headers: source.headers,
    rawHeaders: source.rawHeaders || source.headers,
    mappingVersion: source.mappingVersion,
    rowCount: source.rowCount,
    safeRowLimit: source.safeRowLimit,
    lastSuccessfulFetch: source.lastSuccessfulFetch,
    lastError: source.lastError || null,
    createdAt: source.createdAt,
    updatedAt: source.updatedAt
  };
}

function publicJob(job) {
  return {
    id: job.id,
    sourceId: job.sourceId,
    kind: job.kind,
    status: job.status,
    progress: job.progress,
    idempotencyKey: job.idempotencyKey,
    lastError: job.lastError || null,
    startedAt: job.startedAt,
    updatedAt: job.updatedAt,
    completedAt: job.completedAt || null
  };
}

function publicRecord(record) {
  return {
    id: record.id,
    sourceId: record.sourceId,
    jobIds: record.jobIds,
    sourceRowNumber: record.sourceRowNumber,
    sourceRecordKey: record.sourceRecordKey || null,
    sourceHeaders: record.sourceHeaders || [],
    rawSourceHeaders: record.rawSourceHeaders || record.sourceHeaders || [],
    sourceRow: record.sourceRow,
    normalizedValues: record.normalizedValues,
    corrections: record.corrections,
    validationErrors: record.validationErrors,
    status: record.status,
    identityStatus: record.identityStatus,
    sourceFingerprint: record.sourceFingerprint,
    mappingVersion: record.mappingVersion,
    possibleDuplicate: record.possibleDuplicate,
    possibleDuplicateIds: record.possibleDuplicateIds || [],
    sourceChanged: record.sourceChanged || false,
    latestSourceRow: record.latestSourceRow || null,
    latestSourceRowNumber: record.latestSourceRowNumber || null,
    latestSourceHeaders: record.latestSourceHeaders || null,
    sourceMissing: record.sourceMissing || false,
    correctionHistory: record.correctionHistory || [],
    updatedAt: record.updatedAt
  };
}

function makeErrorResponse(error) {
  const known = error instanceof HttpError;
  const status = known ? error.status : 500;
  const body = known
    ? { error: error.message, code: error.code }
    : { error: 'The inbound operation failed unexpectedly. Retry; if it persists, contact the administrator.', code: 'INTERNAL_ERROR' };
  return { status, body };
}

function queryInteger(value, fallback, min, max, label) {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) throw new HttpError(400, 'INVALID_ARGUMENT', `${label} must be an integer from ${min} to ${max}.`);
  return number;
}

function makeSourceRow(headers, values) {
  let totalCharacters = 0;
  return headers.map((header, index) => {
    const raw = values[index] ?? '';
    const value = typeof raw === 'string' ? raw : String(raw);
    if (value.length > MAX_CELL_LENGTH) throw new HttpError(413, 'CELL_TOO_LARGE', `A worksheet cell exceeds the ${MAX_CELL_LENGTH}-character staging limit. Correct or split the value before retrying.`);
    totalCharacters += value.length;
    if (totalCharacters > MAX_ROW_CHARACTERS) throw new HttpError(413, 'ROW_TOO_LARGE', `A worksheet row exceeds the ${MAX_ROW_CHARACTERS}-character staging limit. Reduce the row payload before retrying.`);
    return value;
  });
}

function recordStatus(record) {
  if (record.identityStatus === 'duplicate') return 'duplicate-review';
  if (record.sourceChanged) return 'conflict';
  if (record.sourceMissing) return 'conflict';
  if (record.identityStatus !== 'resolved') return 'unresolved';
  if (record.possibleDuplicate) return 'duplicate-review';
  return record.validationErrors.length ? 'needs-correction' : 'valid';
}

export function createEngine({ env, store, fetch: fetcher = globalThis.fetch, now = Date.now, log = console.error, lookup }) {
  let configuredOrigin;
  let originError;
  try { configuredOrigin = appOrigin(env.APP_URL); }
  catch (error) {
    if (!(error instanceof HttpError)) throw error;
    originError = error;
  }
  const auth = createAuthenticator({ env, fetch: fetcher, store, now, log, lookup });
  const google = createGoogleSheets({ env, store, fetch: fetcher, now });

  function isoNow() {
    return new Date(now()).toISOString();
  }

  async function parseBody(request) {
    const contentType = request.headers.get('content-type') || '';
    if (!contentType.toLowerCase().startsWith('application/json')) {
      throw new HttpError(415, 'CONTENT_TYPE', 'Send this request as application/json.');
    }
    const text = await request.text();
    if (text.length > MAX_REQUEST_LENGTH) throw new HttpError(413, 'REQUEST_TOO_LARGE', 'Request payload exceeds the allowed size.');
    try { return text ? JSON.parse(text) : {}; }
    catch { throw new HttpError(400, 'INVALID_JSON', 'Request body must be valid JSON.'); }
  }

  async function readSource(ownerId, sourceId) {
    return getOwnedRecord(store, ownerId, 'source', validateUuid(sourceId, 'source'), 'source');
  }

  async function readAccount(ownerId, accountId) {
    return getOwnedRecord(store, ownerId, 'account', validateUuid(accountId, 'Google account'), 'Google account');
  }

  async function readJob(ownerId, jobId) {
    return getOwnedRecord(store, ownerId, 'job', validateUuid(jobId, 'job'), 'import job');
  }

  async function readRecord(ownerId, recordId) {
    const id = typeof recordId === 'string' ? recordId : '';
    if (!/^[A-Za-z0-9._-]{1,180}$/.test(id)) throw new HttpError(400, 'INVALID_ID', 'The staged record identifier is invalid.');
    return getOwnedRecord(store, ownerId, 'record', id, 'staged record');
  }

  async function listOwned(ownerId, type, cursor, limit, maxItems = 10000) {
    const prefix = `${ownerPrefix(ownerId)}${type}/`;
    const page = await listPage(store, prefix, cursor, limit);
    if (page.keys.length > maxItems) throw new HttpError(413, 'LIST_LIMIT', 'Too many stored records to list in a single request. Use a narrower filter.');
    return { values: await readMany(store, page.keys), cursor: page.cursor, complete: page.complete };
  }

  async function loadWorkspace(ownerId) {
    const [accountKeys, sourceKeys, jobKeys, recordKeys] = await Promise.all([
      listPage(store, `${ownerPrefix(ownerId)}account/`, undefined, 100),
      listPage(store, `${ownerPrefix(ownerId)}source/`, undefined, 200),
      listPage(store, `${ownerPrefix(ownerId)}job/`, undefined, 100),
      listPage(store, `${ownerPrefix(ownerId)}record/`, undefined, 100)
    ]);
    const [accounts, sources, jobs, records] = await Promise.all([
      readMany(store, accountKeys.keys), readMany(store, sourceKeys.keys),
      readMany(store, jobKeys.keys), readMany(store, recordKeys.keys)
    ]);
    return {
      accounts: accounts.map(publicAccount),
      sources: sources.map(publicSource),
      jobs: jobs.filter(job => typeof job.id === 'string' && job.sourceId).map(publicJob),
      records: records.map(publicRecord),
      pagination: {
        sources: sourceKeys.cursor,
        jobs: jobKeys.cursor,
        records: recordKeys.cursor
      },
      capabilities: {
        moduleRegistry: moduleRegistry.map(({ id, name, adapter }) => ({ id, name, status: adapter.status, verified: adapter.verified })),
        officialSubmission: false
      }
    };
  }

  async function saveSourceIndex(source) {
    const key = `poll-source/${source.id}`;
    const entry = await readJson(store, key);
    const value = { ownerId: source.ownerId, sourceId: source.id, enabled: source.pollingEnabled, nextPollAt: source.nextPollAt || 0 };
    await writeJson(store, key, value, entry);
  }

  async function createSource(ownerId, body) {
    if (!isObject(body)) throw new HttpError(400, 'INVALID_SOURCE', 'A source configuration is required.');
    const accountId = validateUuid(body.accountId, 'Google account');
    const accountEntry = await google.getAccount(ownerId, accountId);
    const spreadsheetId = parseSpreadsheetReference(body.spreadsheetReference || body.spreadsheetId || '');
    const spreadsheet = await google.getSpreadsheet(ownerId, accountId, spreadsheetId);
    const worksheetName = typeof body.worksheetName === 'string' ? body.worksheetName.trim() : '';
    const sheet = spreadsheet.sheets.find(item => item.title === worksheetName);
    if (!sheet) throw new HttpError(404, 'WORKSHEET_NOT_FOUND', 'Choose a worksheet that exists in the selected spreadsheet.');
    if (!getModule(body.moduleId)) throw new HttpError(400, 'MODULE_UNKNOWN', 'Choose a registered target module.');
    const headerRowNumber = queryInteger(body.headerRowNumber, 1, 1, MAX_GRID_ROWS, 'Header row');
    const headersResult = await google.getValues(ownerId, accountId, spreadsheetId,
      google.rangeFor(worksheetName, headerRowNumber, headerRowNumber));
    let headers = [];
    if (headersResult.values.length && headersResult.values[0].some(value => String(value ?? '').trim())) {
      headers = normalizeHeaders(headersResult.values[0]);
    }
    if (!headers.length) throw new HttpError(422, 'EMPTY_WORKSHEET', `Worksheet "${worksheetName}" has no readable headers in row ${headerRowNumber}. Choose the row containing its column headings.`);
    const stableKeyColumnIndex = body.stableKeyColumnIndex === null || body.stableKeyColumnIndex === undefined || body.stableKeyColumnIndex === ''
      ? null : queryInteger(body.stableKeyColumnIndex, null, 0, headers.length - 1, 'Stable key column');
    const pollIntervalMinutes = queryInteger(body.pollIntervalMinutes, 60, 15, 1440, 'Polling interval');
    if (!SOURCE_POLL_INTERVALS.includes(pollIntervalMinutes)) {
      throw new HttpError(400, 'INVALID_POLL_INTERVAL', 'Choose a supported polling interval from 15 minutes to 24 hours.');
    }
    const pollingEnabled = body.pollingEnabled === true;
    const sourceId = crypto.randomUUID();
    const timestamp = isoNow();
    const source = {
      id: sourceId,
      ownerId,
      accountId,
      spreadsheetId,
      spreadsheetName: spreadsheet.title,
      worksheetName,
      sheetId: sheet.sheetId,
      moduleId: body.moduleId,
      status: 'active',
      pollingEnabled,
      pollingRequested: pollingEnabled,
      pollIntervalMinutes,
      nextPollAt: pollingEnabled ? now() : null,
      headerRowNumber,
      stableKeyColumnIndex,
      headers,
      rawHeaders: headersResult.values[0].map(value => String(value ?? '').trim()),
      rowCount: sheet.rowCount,
      safeRowLimit: Math.min(sheet.rowCount, MAX_GRID_ROWS),
      exceedsSafeRowLimit: sheet.rowCount > MAX_GRID_ROWS,
      mappingVersion: 0,
      lastSuccessfulFetch: null,
      lastError: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      activePollJobId: null
    };
    await store.setJSON(recordKey(ownerId, 'mapping', `${sourceId}-v0`), {
      ownerId, sourceId, version: 0, fields: {}, createdAt: timestamp, createdBy: ownerId
    }, { onlyIfNew: true });
    await store.setJSON(recordKey(ownerId, 'source', sourceId), source, { onlyIfNew: true });
    await store.setJSON(`poll-source/${sourceId}`, { ownerId, sourceId, enabled: pollingEnabled, nextPollAt: source.nextPollAt || 0 }, { onlyIfNew: true });
    return { source: publicSource(source), googleAccount: publicAccount(accountEntry.account) };
  }

  async function updateSource(ownerId, sourceId, body) {
    if (!isObject(body)) throw new HttpError(400, 'INVALID_SOURCE', 'Source changes are required.');
    return withSourceLock(store, ownerId, sourceId, async () => {
      const { key, entry, value: source } = await readSource(ownerId, sourceId);
      const moduleChanged = body.moduleId !== undefined && body.moduleId !== source.moduleId;
      const requestedHeaderRow = body.headerRowNumber === undefined
        ? source.headerRowNumber || 1
        : queryInteger(body.headerRowNumber, source.headerRowNumber || 1, 1, MAX_GRID_ROWS, 'Header row');
      const headerRowChanged = requestedHeaderRow !== (source.headerRowNumber || 1);
      if (moduleChanged || headerRowChanged) {
        const jobKeys = await listAll(store, `${ownerPrefix(ownerId)}job/`, 10000);
        const jobs = await readMany(store, jobKeys);
        if (jobs.some(job => job.sourceId === sourceId && ['queued', 'running', 'retryable', 'paused'].includes(job.status))) {
          throw new HttpError(409, 'JOB_IN_PROGRESS', 'Pause or finish active jobs before changing the source header or target module.');
        }
        if (moduleChanged) {
          const recordKeys = await listAll(store, `${ownerPrefix(ownerId)}record/`, 10000);
          const records = await readMany(store, recordKeys);
          if (records.some(record => record.sourceId === sourceId)) {
            throw new HttpError(409, 'SOURCE_HAS_STAGED_RECORDS', 'Create a new source configuration to use a different module after records have been staged.');
          }
        }
      }
      const next = { ...source };
      if (headerRowChanged) {
        const spreadsheet = await google.getSpreadsheet(ownerId, source.accountId, source.spreadsheetId);
        const worksheet = spreadsheet.sheets.find(item => item.sheetId === source.sheetId);
        if (!worksheet) throw new HttpError(404, 'WORKSHEET_NOT_FOUND', 'The configured worksheet no longer exists.');
        const headerResult = await google.getValues(ownerId, source.accountId, source.spreadsheetId,
          google.rangeFor(source.worksheetName, requestedHeaderRow, requestedHeaderRow));
        if (!headerResult.values.length || !headerResult.values[0].some(value => String(value ?? '').trim())) {
          throw new HttpError(422, 'EMPTY_WORKSHEET', `Worksheet "${source.worksheetName}" has no readable headers in row ${requestedHeaderRow}.`);
        }
        next.headerRowNumber = requestedHeaderRow;
        next.rawHeaders = headerResult.values[0].map(value => String(value ?? '').trim());
        next.headers = normalizeHeaders(headerResult.values[0]);
        next.stableKeyColumnIndex = null;
      }
      if (body.moduleId !== undefined) {
        if (!getModule(body.moduleId)) throw new HttpError(400, 'MODULE_UNKNOWN', 'Choose a registered target module.');
        next.moduleId = body.moduleId;
      }
      if (body.stableKeyColumnIndex !== undefined && !headerRowChanged) {
        next.stableKeyColumnIndex = body.stableKeyColumnIndex === null || body.stableKeyColumnIndex === ''
          ? null : queryInteger(body.stableKeyColumnIndex, null, 0, source.headers.length - 1, 'Stable key column');
      }
      if (body.status !== undefined) {
        if (!['active', 'paused', 'disconnected'].includes(body.status)) throw new HttpError(400, 'INVALID_SOURCE_STATUS', 'Source status must be active, paused, or disconnected.');
        if (body.status === 'active') await google.getAccount(ownerId, source.accountId);
        next.status = body.status;
      }
      if (body.pollingEnabled !== undefined) {
        if (typeof body.pollingEnabled !== 'boolean') throw new HttpError(400, 'INVALID_SOURCE', 'Polling enabled must be a boolean.');
        next.pollingRequested = body.pollingEnabled;
      }
      if (body.pollIntervalMinutes !== undefined) {
        next.pollIntervalMinutes = queryInteger(body.pollIntervalMinutes, source.pollIntervalMinutes, 15, 1440, 'Polling interval');
        if (!SOURCE_POLL_INTERVALS.includes(next.pollIntervalMinutes)) {
          throw new HttpError(400, 'INVALID_POLL_INTERVAL', 'Choose a supported polling interval from 15 minutes to 24 hours.');
        }
      }
      if (next.status === 'active') {
        next.pollingEnabled = body.pollingEnabled === undefined
          ? Boolean(source.pollingRequested ?? source.pollingEnabled)
          : body.pollingEnabled;
      } else {
        next.pollingRequested = Boolean(source.pollingRequested ?? source.pollingEnabled);
        next.pollingEnabled = false;
      }
      if (next.moduleId !== source.moduleId || headerRowChanged) {
        let version = (source.mappingVersion || 0) + 1;
        let mappingReady = false;
        for (let attempt = 0; attempt < 100; attempt++, version++) {
          const mappingKey = recordKey(ownerId, 'mapping', `${sourceId}-v${version}`);
          const mapping = {
            ownerId,
            sourceId,
            moduleId: next.moduleId,
            version,
            fields: {},
            createdAt: isoNow(),
            createdBy: ownerId,
            basedOnVersion: source.mappingVersion || 0
          };
          const created = await store.setJSON(mappingKey, mapping, { onlyIfNew: true });
          if (created.modified) {
            next.mappingVersion = version;
            mappingReady = true;
            break;
          }
          const existingMapping = await readJson(store, mappingKey);
          if (existingMapping?.data?.moduleId === next.moduleId && Object.keys(existingMapping.data.fields || {}).length === 0) {
            next.mappingVersion = version;
            mappingReady = true;
            break;
          }
        }
        if (!mappingReady) throw new HttpError(503, 'MAPPING_VERSION_UNAVAILABLE', 'A new empty mapping version could not be created for the selected module.');
      }
      next.nextPollAt = next.pollingEnabled ? (source.nextPollAt || now()) : null;
      next.updatedAt = isoNow();
      const saved = await writeJson(store, key, next, entry);
      await saveSourceIndex(next);
      return { source: publicSource(next), etag: saved.etag };
    }, now, log);
  }

  async function reconnectSource(ownerId, sourceId, body) {
    if (!isObject(body)) throw new HttpError(400, 'INVALID_SOURCE', 'A connected Google account is required.');
    const accountId = validateUuid(body.accountId, 'Google account');
    await google.getAccount(ownerId, accountId);
    return withSourceLock(store, ownerId, sourceId, async () => {
      const { key, entry, value } = await readSource(ownerId, sourceId);
      const changed = {
        ...value,
        accountId,
        status: 'active',
        pollingEnabled: Boolean(value.pollingRequested ?? value.pollingEnabled),
        nextPollAt: Boolean(value.pollingRequested ?? value.pollingEnabled) ? now() : null,
        lastError: null,
        updatedAt: isoNow()
      };
      await writeJson(store, key, changed, entry);
      await saveSourceIndex(changed);
      return { source: publicSource(changed) };
    }, now, log);
  }

  async function previewSource(ownerId, sourceId, url) {
    const { value: source } = await readSource(ownerId, sourceId);
    const headerRowNumber = source.headerRowNumber || 1;
    const startRow = queryInteger(url.searchParams.get('startRow'), headerRowNumber + 1, headerRowNumber + 1, MAX_GRID_ROWS, 'Starting row');
    const limit = queryInteger(url.searchParams.get('limit'), 10, 1, 50, 'Preview size');
    const result = await google.getValues(ownerId, source.accountId, source.spreadsheetId,
      google.rangeFor(source.worksheetName, startRow, Math.min(MAX_GRID_ROWS, startRow + limit - 1)));
    const rows = result.values.slice(0, limit).map((values, index) => ({
      rowNumber: startRow + index,
      values: makeSourceRow(source.headers, values)
    }));
    return { source: publicSource(source), headers: source.headers, rows, empty: rows.length === 0, limit };
  }

  async function getWorksheets(ownerId, url) {
    const accountId = validateUuid(url.searchParams.get('accountId') || '', 'Google account');
    const spreadsheetId = parseSpreadsheetReference(url.searchParams.get('spreadsheetReference') || url.searchParams.get('spreadsheetId') || '');
    const spreadsheet = await google.getSpreadsheet(ownerId, accountId, spreadsheetId);
    return { spreadsheetId: spreadsheet.id, spreadsheetName: spreadsheet.title, worksheets: spreadsheet.sheets };
  }

  async function currentMapping(ownerId, source) {
    const version = source.mappingVersion || 0;
    const { entry } = await getOwnedRecord(store, ownerId, 'mapping', `${source.id}-v${version}`, 'field mapping');
    return entry.data;
  }

  async function saveMapping(ownerId, sourceId, body) {
    if (!isObject(body) || !isObject(body.fields)) throw new HttpError(400, 'INVALID_MAPPING', 'A field mapping is required.');
    return withSourceLock(store, ownerId, sourceId, async () => {
      let { key: sourceKey, entry: sourceEntry, value: source } = await readSource(ownerId, sourceId);
      if (!getModule(source.moduleId)?.adapter) throw new HttpError(409, 'MODULE_NOT_READY', 'A review profile is not available for this module.');
      if (!source.headers.length) throw new HttpError(409, 'HEADERS_REQUIRED', 'Preview a non-empty worksheet with a header row before mapping.');
      const errors = validateModuleMapping(source.moduleId, body.fields, source.headers.length);
      if (errors.length) throw new HttpError(422, 'MAPPING_INVALID', 'Correct the mapping errors before saving.');
      const version = (source.mappingVersion || 0) + 1;
      const timestamp = isoNow();
      const mapping = {
        ownerId,
        sourceId,
        moduleId: source.moduleId,
        version,
        fields: structuredClone(body.fields),
        createdAt: timestamp,
        createdBy: ownerId,
        basedOnVersion: source.mappingVersion || 0
      };
      const mappingKey = recordKey(ownerId, 'mapping', `${sourceId}-v${version}`);
      await store.setJSON(mappingKey, mapping, { onlyIfNew: true });
      const updated = { ...source, mappingVersion: version, updatedAt: timestamp };
      await writeJson(store, sourceKey, updated, sourceEntry);
      return { mapping: { version, fields: mapping.fields, createdAt: timestamp }, source: publicSource(updated) };
    }, now, log);
  }

  async function previewMapping(ownerId, sourceId, body) {
    if (!isObject(body) || !isObject(body.fields)) throw new HttpError(400, 'INVALID_MAPPING', 'A field mapping is required.');
    const { value: source } = await readSource(ownerId, sourceId);
    if (!getModule(source.moduleId)?.adapter) throw new HttpError(409, 'MODULE_NOT_READY', 'A review profile is not available for this module.');
    const errors = validateModuleMapping(source.moduleId, body.fields, source.headers.length);
    if (errors.length) throw new HttpError(422, 'MAPPING_INVALID', 'Correct the mapping errors before previewing.');
    const headerRowNumber = source.headerRowNumber || 1;
    const rowNumber = queryInteger(body.rowNumber, headerRowNumber + 1, headerRowNumber + 1, MAX_GRID_ROWS, 'Preview row');
    const result = await google.getValues(ownerId, source.accountId, source.spreadsheetId,
      google.rangeFor(source.worksheetName, rowNumber, rowNumber));
    const row = result.values[0] || [];
    const normalized = normalizeModuleRow(source.moduleId, source.headers, makeSourceRow(source.headers, row), body.fields);
    const verifiedDepartmentIds = source.moduleId === 'ojt-information' ? await loadVerifiedDepartmentIds(ownerId) : null;
    if (source.moduleId === 'ojt-information' && normalized.values.department_id && (!verifiedDepartmentIds || !verifiedDepartmentIds.has(normalized.values.department_id))) {
      normalized.errors.push({
        field: 'department_id',
        code: 'department_unverified',
        message: 'Select a department returned by the authenticated MThryve department list before this row can be valid.'
      });
    }
    return {
      rowNumber,
      sourceValues: source.headers.map((header, index) => ({ header, value: row[index] ?? '' })),
      normalizedValues: normalized.values,
      validationErrors: normalized.errors,
      validForReview: normalized.errors.length === 0,
      officialSubmissionEnabled: false
    };
  }

  async function listDepartments(user) {
    const url = new URL(`${user.supabase.base}/rest/v1/departments`);
    url.searchParams.set('select', 'id,name');
    url.searchParams.set('order', 'name.asc');
    url.searchParams.set('limit', '200');
    let response;
    try {
      response = await fetcher(url, {
        method: 'GET',
        headers: { apikey: user.supabase.anonKey, authorization: `Bearer ${user.accessToken}`, accept: 'application/json' },
        signal: AbortSignal.timeout(9000)
      });
    } catch {
      throw new HttpError(503, 'DEPARTMENTS_UNAVAILABLE', 'Verified MThryve department options could not be loaded.');
    }
    if (!response.ok) throw new HttpError(response.status === 401 || response.status === 403 ? 403 : 503,
      'DEPARTMENTS_UNAVAILABLE', 'Verified MThryve department options could not be loaded.');
    let departments;
    try { departments = await response.json(); }
    catch { throw new HttpError(503, 'DEPARTMENTS_INVALID', 'MThryve returned invalid department data.'); }
    if (!Array.isArray(departments)) throw new HttpError(503, 'DEPARTMENTS_INVALID', 'MThryve returned invalid department data.');
    const safeDepartments = departments.filter(item =>
      typeof item.name === 'string' && typeof item.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.id))
      .map(item => ({ id: item.id.toLowerCase(), name: item.name }));
    const key = recordKey(user.id, 'department-cache', 'current');
    const existing = await readJson(store, key);
    await writeJson(store, key, { ownerId: user.id, departments: safeDepartments, fetchedAt: now() }, existing, !existing);
    return safeDepartments;
  }

  async function normalizeRecord(source, mapping, sourceRow, corrections = {}, verifiedDepartmentIds = null) {
    const adapter = getModule(source.moduleId)?.adapter;
    if (!adapter) {
      return {
        values: {},
        errors: [{ field: null, code: 'module_unverified', message: 'No module-specific review profile is registered.' }]
      };
    }
    const result = adapter.normalize({
      headers: source.headers,
      row: sourceRow,
      fields: mapping?.fields || {},
      corrections
    });
    const errors = [...result.errors];
    if (source.moduleId === 'ojt-information' && result.values.department_id && (!verifiedDepartmentIds || !verifiedDepartmentIds.has(result.values.department_id))) {
      errors.push({
        field: 'department_id',
        code: 'department_unverified',
        message: 'Select a department returned by the authenticated MThryve department list before this row can be valid.'
      });
    }
    return { values: result.values, errors };
  }

  async function loadVerifiedDepartmentIds(ownerId) {
    const entry = await readJson(store, recordKey(ownerId, 'department-cache', 'current'));
    if (!entry || now() - entry.data.fetchedAt > 60 * 60 * 1000) return null;
    return new Set(entry.data.departments.map(item => item.id));
  }

  async function loadMappingVersion(ownerId, sourceId, version) {
    const key = recordKey(ownerId, 'mapping', `${sourceId}-v${version}`);
    const entry = await readJson(store, key);
    if (!entry || entry.data.sourceId !== sourceId) throw new HttpError(503, 'MAPPING_VERSION_MISSING', 'The staged record’s field mapping version is unavailable.');
    return entry.data;
  }

  async function writeRecord(ownerId, record) {
    const key = recordKey(ownerId, 'record', record.id);
    const existing = await readJson(store, key);
    const saved = await writeJson(store, key, record, existing, !existing);
    return { record, created: !existing, etag: saved.etag };
  }

  async function markRecord(ownerId, recordId, mutate) {
    const { key, entry, value } = await readRecord(ownerId, recordId);
    const changed = mutate(structuredClone(value));
    await writeJson(store, key, changed, entry);
    return changed;
  }

  async function checkEmailCandidate(ownerId, sourceId, email, recordId) {
    const normalizedEmail = normalizeEmailForDuplicate(email);
    if (!normalizedEmail) return [];
    const indexId = `${sourceId}-${sha256(normalizedEmail)}`;
    const key = recordKey(ownerId, 'email-index', indexId);
    const entry = await readJson(store, key);
    const ids = Array.isArray(entry?.data.recordIds) ? [...new Set(entry.data.recordIds)] : [];
    if (!ids.includes(recordId)) ids.push(recordId);
    await writeJson(store, key, { ownerId, sourceId, recordIds: ids.slice(-20), updatedAt: isoNow() }, entry, !entry);
    if (ids.length > 1) {
      for (const duplicateId of ids.slice(-20)) {
        await markRecord(ownerId, duplicateId, record => {
          record.possibleDuplicate = true;
          record.possibleDuplicateIds = ids.filter(id => id !== duplicateId).slice(0, 20);
          record.status = 'duplicate-review';
          if (!record.validationErrors.some(error => error.code === 'possible_duplicate_email')) {
            record.validationErrors.push({ field: 'email', code: 'possible_duplicate_email', message: 'Another staged row has the same normalized email. Confirm whether these records are duplicates; matching email alone does not establish identity.' });
          }
          record.updatedAt = isoNow();
          return record;
        });
      }
    }
    return ids.filter(id => id !== recordId);
  }

  async function stageRow(ownerId, source, job, rowNumber, rawValues, verifiedDepartmentIds) {
    const row = makeSourceRow(source.headers, rawValues);
    if (row.every(value => !value.trim())) return { blank: true, staged: false, invalid: false, unresolved: false };
    const fingerprint = rowFingerprint(row);
    const stableKey = stableKeyValue(row, source.stableKeyColumnIndex);
    const sourceHeaders = [...source.headers];
    const rawSourceHeaders = [...(source.rawHeaders || source.headers)];
    const resolved = Boolean(stableKey);
    const identityDigest = resolved ? sha256(`${source.id}\0${stableKey}`) : null;
    const identityId = resolved ? `${source.id}-${identityDigest}` : `unresolved-${source.id}-${rowNumber}`;
    const identityKey = recordKey(ownerId, 'identity', identityId);
    let identityEntry = await readJson(store, identityKey);
    const mapping = await loadMappingVersion(ownerId, source.id, source.mappingVersion || 0);

    if (resolved) {
      const jobKeyIndex = recordKey(ownerId, 'job-key-index', `${job.id}-${identityDigest}`);
      let seenInJob = await readJson(store, jobKeyIndex);
      if (seenInJob && seenInJob.data.firstRowNumber !== rowNumber) {
        const primaryId = stableRecordId(source.id, stableKey);
        const primary = await readJson(store, recordKey(ownerId, 'record', primaryId));
        if (primary) {
          const duplicateError = {
            field: null,
            code: 'duplicate_source_key',
            message: 'This stable source key appears more than once in the worksheet. Resolve the duplicate before review.'
          };
          const markedPrimary = {
            ...primary.data,
            sourceHeaders: primary.data.sourceHeaders || sourceHeaders,
            jobIds: [...new Set([...(primary.data.jobIds || []), job.id])].slice(-50),
            identityStatus: 'duplicate',
            lastSeenAt: isoNow(),
            lastSeenPollId: job.kind === 'poll' ? job.id : primary.data.lastSeenPollId,
            validationErrors: [...primary.data.validationErrors.filter(error => error.code !== duplicateError.code), duplicateError],
            status: 'duplicate-review',
            updatedAt: isoNow()
          };
          await writeJson(store, recordKey(ownerId, 'record', primaryId), markedPrimary, primary);
          const duplicateId = `${primaryId}.dup-${rowNumber}`;
          const duplicateEntry = await readJson(store, recordKey(ownerId, 'record', duplicateId));
          if (!duplicateEntry) {
            const normalized = await normalizeRecord(source, mapping, row, {}, verifiedDepartmentIds);
            const duplicateRecord = {
              id: duplicateId, ownerId, sourceId: source.id, jobIds: [job.id], sourceRowNumber: rowNumber,
              sourceRecordKey: stableKey, sourceHeaders, sourceRow: row, normalizedValues: normalized.values, corrections: {},
              validationErrors: [...normalized.errors, duplicateError],
              status: 'duplicate-review', identityStatus: 'duplicate', sourceKeyHash: identityDigest,
              sourceFingerprint: fingerprint, sourceChanged: false, sourceMissing: false, possibleDuplicate: false,
              possibleDuplicateIds: [primaryId], mappingVersion: source.mappingVersion || 0,
              firstSeenAt: isoNow(), lastSeenAt: isoNow(), lastSeenPollId: job.kind === 'poll' ? job.id : null,
              correctionHistory: [], sourceHistory: [], updatedAt: isoNow()
            };
            await writeRecord(ownerId, duplicateRecord);
            const ids = Array.isArray(identityEntry?.data.recordIds) ? identityEntry.data.recordIds : [primaryId];
            await writeJson(store, identityKey, {
              ownerId, sourceId: source.id, recordIds: [...new Set([...ids, duplicateId])].slice(0, 50),
              lastFingerprint: fingerprint, updatedAt: isoNow()
            }, identityEntry, !identityEntry);
            await checkEmailCandidate(ownerId, source.id, duplicateRecord.normalizedValues.email, duplicateId);
          } else if (duplicateEntry.data.sourceFingerprint !== fingerprint) {
            await writeJson(store, recordKey(ownerId, 'record', duplicateId), {
              ...duplicateEntry.data,
              latestSourceRow: row,
              latestSourceRowNumber: rowNumber,
              latestSourceHeaders: sourceHeaders,
              latestSourceFingerprint: fingerprint,
              sourceChanged: true,
              validationErrors: [...duplicateEntry.data.validationErrors.filter(error => error.code !== 'source_changed'), {
                field: null, code: 'source_changed', message: 'This duplicate-key row changed after staging. Review both versions before resolving the conflict.'
              }],
              status: 'conflict',
              lastSeenAt: isoNow(),
              lastSeenPollId: job.kind === 'poll' ? job.id : duplicateEntry.data.lastSeenPollId,
              updatedAt: isoNow()
            }, duplicateEntry);
          } else {
            await writeJson(store, recordKey(ownerId, 'record', duplicateId), {
              ...duplicateEntry.data,
              jobIds: [...new Set([...(duplicateEntry.data.jobIds || []), job.id])].slice(-50),
              lastSeenAt: isoNow(),
              lastSeenPollId: job.kind === 'poll' ? job.id : duplicateEntry.data.lastSeenPollId,
              sourceMissing: false,
              updatedAt: isoNow()
            }, duplicateEntry);
          }
          return { blank: false, staged: true, invalid: true, unresolved: false, duplicate: true };
        }
      } else if (!seenInJob) {
        const savedSeen = await store.setJSON(jobKeyIndex, {
          ownerId, sourceId: source.id, jobId: job.id, firstRowNumber: rowNumber, stableKeyHash: identityDigest
        }, { onlyIfNew: true });
        if (!savedSeen.modified) seenInJob = await readJson(store, jobKeyIndex);
      }
      const existingIds = Array.isArray(identityEntry?.data.recordIds) ? identityEntry.data.recordIds : [];
      const primaryId = existingIds[0] || stableRecordId(source.id, stableKey);
      const primary = await readJson(store, recordKey(ownerId, 'record', primaryId));
      if (!primary) {
        const normalized = await normalizeRecord(source, mapping, row, {}, verifiedDepartmentIds);
        const record = {
          id: primaryId, ownerId, sourceId: source.id, jobIds: [job.id], sourceRowNumber: rowNumber,
          sourceRecordKey: stableKey, sourceHeaders, sourceRow: row, normalizedValues: normalized.values, corrections: {}, validationErrors: normalized.errors,
          status: 'needs-correction', identityStatus: 'resolved', sourceKeyHash: identityDigest,
          sourceFingerprint: fingerprint, sourceChanged: false, sourceMissing: false, possibleDuplicate: false,
          possibleDuplicateIds: [], mappingVersion: source.mappingVersion || 0,
          firstSeenAt: isoNow(), lastSeenAt: isoNow(), lastSeenPollId: job.kind === 'poll' ? job.id : null,
          correctionHistory: [], sourceHistory: [], updatedAt: isoNow()
        };
        record.status = recordStatus(record);
        await writeRecord(ownerId, record);
        await writeJson(store, identityKey, { ownerId, sourceId: source.id, recordIds: [primaryId], lastFingerprint: fingerprint, updatedAt: isoNow() }, identityEntry, !identityEntry);
        const duplicates = await checkEmailCandidate(ownerId, source.id, record.normalizedValues.email, primaryId);
        return { blank: false, staged: true, invalid: record.validationErrors.length > 0, unresolved: false, duplicate: duplicates.length > 0 };
      }
      if (primary.data.ownerId !== ownerId || primary.data.sourceId !== source.id || primary.data.sourceKeyHash !== identityDigest) {
        throw new HttpError(409, 'IDENTITY_COLLISION', 'The stable source identity conflicts with an existing staged record. No staged values were overwritten.');
      }
      if (!identityEntry) {
        await writeJson(store, identityKey, {
          ownerId, sourceId: source.id, recordIds: [primaryId], lastFingerprint: primary.data.sourceFingerprint, updatedAt: isoNow()
        }, null, true);
        identityEntry = await readJson(store, identityKey);
      }
      if (primary.data.sourceFingerprint !== fingerprint) {
        const history = [...(primary.data.sourceHistory || []), {
          sourceRow: row,
          fingerprint,
          rowNumber,
          observedAt: isoNow()
        }].slice(-20);
        const changed = {
          ...primary.data,
          jobIds: [...new Set([...(primary.data.jobIds || []), job.id])].slice(-50),
          latestSourceRow: row,
          latestSourceRowNumber: rowNumber,
          latestSourceHeaders: sourceHeaders,
          latestSourceFingerprint: fingerprint,
          latestSourceRowNumber: rowNumber,
          sourceChanged: true,
          sourceHistory: history,
          lastSeenAt: isoNow(),
          lastSeenPollId: job.kind === 'poll' ? job.id : primary.data.lastSeenPollId,
          sourceMissing: false,
          validationErrors: [...primary.data.validationErrors.filter(error => error.code !== 'source_changed'), {
            field: null, code: 'source_changed', message: 'This source row changed after staging. Review the earlier staged values and the latest sheet values before resolving the conflict.'
          }],
          status: 'conflict',
          updatedAt: isoNow()
        };
        await writeJson(store, recordKey(ownerId, 'record', primaryId), changed, primary);
        const nextIdentity = { ...identityEntry.data, lastFingerprint: fingerprint, updatedAt: isoNow() };
        await writeJson(store, identityKey, nextIdentity, identityEntry);
        return { blank: false, staged: true, invalid: true, unresolved: false, conflict: true };
      }
      const refreshed = {
        ...primary.data,
        jobIds: [...new Set([...(primary.data.jobIds || []), job.id])].slice(-50),
        sourceRowNumber: rowNumber,
        lastSeenAt: isoNow(),
        lastSeenPollId: job.kind === 'poll' ? job.id : primary.data.lastSeenPollId,
        sourceMissing: false,
        updatedAt: isoNow()
      };
      await writeJson(store, recordKey(ownerId, 'record', primaryId), refreshed, primary);
      return { blank: false, staged: true, invalid: refreshed.validationErrors.length > 0, unresolved: false };
    }

    const unresolvedId = `unresolved-${source.id}-${rowNumber}`;
    const unresolvedRecordKey = recordKey(ownerId, 'record', unresolvedId);
    const prior = await readJson(store, unresolvedRecordKey);
    if (prior && prior.data.sourceFingerprint !== fingerprint) {
      const updatedPrior = {
        ...prior.data,
        sourceChanged: true,
        latestSourceRow: row,
        latestSourceRowNumber: rowNumber,
        latestSourceHeaders: sourceHeaders,
        latestSourceFingerprint: fingerprint,
        validationErrors: [...prior.data.validationErrors.filter(error => error.code !== 'source_changed'), {
          field: null, code: 'source_changed', message: 'The row at this worksheet position changed, but no stable source key exists to identify it. Review both values manually.'
        }],
        status: 'conflict',
        lastSeenAt: isoNow(),
        lastSeenPollId: job.kind === 'poll' ? job.id : prior.data.lastSeenPollId,
        sourceMissing: false,
        updatedAt: isoNow()
      };
      await writeJson(store, unresolvedRecordKey, updatedPrior, prior);
      return { blank: false, staged: true, invalid: true, unresolved: true, conflict: true };
    }
    const record = prior?.data || {
      id: unresolvedId,
      ownerId,
      sourceId: source.id,
      jobIds: [],
      sourceRowNumber: rowNumber,
      sourceRecordKey: null,
      sourceHeaders,
      rawSourceHeaders,
      sourceRow: row,
      normalizedValues: {},
      corrections: {},
      validationErrors: [],
      status: 'unresolved',
      identityStatus: 'unresolved',
      sourceKeyHash: null,
      sourceFingerprint: fingerprint,
      sourceChanged: false,
      sourceMissing: false,
      possibleDuplicate: false,
      possibleDuplicateIds: [],
      mappingVersion: source.mappingVersion || 0,
      firstSeenAt: isoNow(),
      correctionHistory: [],
      sourceHistory: [],
      updatedAt: isoNow()
    };
    const recordMapping = prior
      ? await loadMappingVersion(ownerId, source.id, prior.data.mappingVersion)
      : mapping;
    const normalized = await normalizeRecord(source, recordMapping, row, record.corrections, verifiedDepartmentIds);
    const updated = {
      ...record,
      jobIds: [...new Set([...(record.jobIds || []), job.id])].slice(-50),
      sourceHeaders: record.sourceHeaders || sourceHeaders,
      sourceRow: row,
      normalizedValues: normalized.values,
      validationErrors: [...normalized.errors, {
        field: null, code: 'identity_unresolved', message: 'No stable unique source key is configured. This row position/fingerprint is only a reconciliation hint, not a permanent identity.'
      }],
      status: 'unresolved',
      sourceRowNumber: rowNumber,
      lastSeenAt: isoNow(),
      lastSeenPollId: job.kind === 'poll' ? job.id : record.lastSeenPollId,
      sourceMissing: false,
      updatedAt: isoNow()
    };
    await writeJson(store, unresolvedRecordKey, updated, prior, !prior);
    if (updated.normalizedValues.email) await checkEmailCandidate(ownerId, source.id, updated.normalizedValues.email, unresolvedId);
    return { blank: false, staged: true, invalid: updated.validationErrors.length > 0, unresolved: true };
  }

  async function createJob(ownerId, sourceId, kind, idempotencyKey) {
    const requestKey = typeof idempotencyKey === 'string' && idempotencyKey.length <= 200
      ? sha256(`${ownerId}\0${sourceId}\0${kind}\0${idempotencyKey}`)
      : sha256(`${ownerId}\0${sourceId}\0${kind}\0${randomToken()}`);
    return withSourceLock(store, ownerId, sourceId, async () => {
      let { key: sourceKey, entry: sourceEntry, value: source } = await readSource(ownerId, sourceId);
      if (source.status !== 'active') throw new HttpError(409, 'SOURCE_INACTIVE', 'Reconnect or resume the source before fetching rows.');
      await google.getAccount(ownerId, source.accountId);
      const indexKey = recordKey(ownerId, 'idempotency', sha256(`${sourceId}\0${kind}\0${requestKey}`));
      const priorRequest = await readJson(store, indexKey);
      if (priorRequest?.data.jobId) {
        const existingJob = await readJson(store, recordKey(ownerId, 'job', priorRequest.data.jobId));
        if (existingJob) return { job: publicJob(existingJob.data), duplicate: true };
      }
      if (kind === 'poll' && source.activePollJobId) {
        const existingPoll = await readJson(store, recordKey(ownerId, 'job', source.activePollJobId));
        if (existingPoll && ['queued', 'running', 'retryable'].includes(existingPoll.data.status)) {
          await writeJson(store, indexKey, { ownerId, sourceId, kind, jobId: existingPoll.data.id, requestKey }, priorRequest, !priorRequest);
          return { job: publicJob(existingPoll.data), duplicate: true };
        }
        if (existingPoll?.data.status === 'paused') {
          throw new HttpError(409, 'POLL_JOB_PAUSED', 'Resume or cancel the paused poll job before starting another poll.');
        }
      }
      if (kind === 'poll') {
        const spreadsheet = await google.getSpreadsheet(ownerId, source.accountId, source.spreadsheetId);
        const worksheet = spreadsheet.sheets.find(sheet => sheet.sheetId === source.sheetId);
        if (!worksheet) throw new HttpError(404, 'WORKSHEET_NOT_FOUND', 'The configured worksheet no longer exists.');
        const headerRowNumber = source.headerRowNumber || 1;
        const latestHeader = await google.getValues(ownerId, source.accountId, source.spreadsheetId,
          google.rangeFor(source.worksheetName, headerRowNumber, headerRowNumber));
        let currentHeaders = [];
        if (latestHeader.values.length && latestHeader.values[0].some(value => String(value ?? '').trim())) {
          currentHeaders = normalizeHeaders(latestHeader.values[0]);
        }
        if (JSON.stringify(currentHeaders) !== JSON.stringify(source.headers)) {
          const changedSource = {
            ...source,
            status: 'paused',
            pollingRequested: Boolean(source.pollingRequested ?? source.pollingEnabled),
            pollingEnabled: false,
            nextPollAt: null,
            lastError: 'The worksheet header row changed. Review the source configuration and mapping before polling again.',
            updatedAt: isoNow()
          };
          await writeJson(store, sourceKey, changedSource, sourceEntry);
          await saveSourceIndex(changedSource);
          throw new HttpError(409, 'WORKSHEET_HEADERS_CHANGED', changedSource.lastError);
        }
        const refreshed = {
          ...source,
          spreadsheetName: spreadsheet.title,
          rowCount: worksheet.rowCount,
          safeRowLimit: Math.min(worksheet.rowCount, MAX_GRID_ROWS),
          exceedsSafeRowLimit: worksheet.rowCount > MAX_GRID_ROWS,
          updatedAt: isoNow()
        };
        const saved = await writeJson(store, sourceKey, refreshed, sourceEntry);
        sourceEntry = await readJson(store, sourceKey);
        source = refreshed;
        if (!saved.modified) throw new HttpError(409, 'CONCURRENT_UPDATE', 'The source changed while its latest worksheet size was being checked.');
        await saveSourceIndex(source);
      }
      const jobId = crypto.randomUUID();
      const createdAt = isoNow();
      const safeLimit = Math.min(source.safeRowLimit || source.rowCount || 0, MAX_GRID_ROWS);
      const sourceSnapshot = {
        spreadsheetId: source.spreadsheetId,
        worksheetName: source.worksheetName,
        sheetId: source.sheetId,
        moduleId: source.moduleId,
        headerRowNumber: source.headerRowNumber || 1,
        stableKeyColumnIndex: source.stableKeyColumnIndex,
        headers: source.headers,
        rawHeaders: source.rawHeaders || source.headers,
        mappingVersion: source.mappingVersion || 0,
        rowCount: source.rowCount,
        safeRowLimit: safeLimit,
        exceedsSafeRowLimit: source.exceedsSafeRowLimit
      };
      const job = {
        id: jobId,
        ownerId,
        sourceId,
        kind,
        status: 'queued',
        idempotencyKey: requestKey,
        progress: { nextRow: (source.headerRowNumber || 1) + 1, totalRows: safeLimit, scanned: 0, staged: 0, invalid: 0, unresolved: 0, chunks: 0 },
        lastError: null,
        startedAt: null,
        updatedAt: createdAt,
        completedAt: null,
        sourceSnapshot,
        pollStartedAt: kind === 'poll' ? now() : null,
        resumeCount: 0
      };
      await store.setJSON(recordKey(ownerId, 'job', jobId), job, { onlyIfNew: true });
      await writeJson(store, indexKey, { ownerId, sourceId, kind, jobId, requestKey }, priorRequest, !priorRequest);
      if (kind === 'poll') {
        const updatedSource = {
          ...source,
          activePollJobId: jobId,
          nextPollAt: now() + source.pollIntervalMinutes * 60 * 1000,
          updatedAt: createdAt
        };
        await writeJson(store, sourceKey, updatedSource, sourceEntry);
        await saveSourceIndex(updatedSource);
      }
      return { job: publicJob(job), duplicate: false };
    }, now, log);
  }

  async function completePoll(ownerId, source, job) {
    const { key: jobKey, entry: jobEntry } = await readJob(ownerId, job.id);
    if (job.sourceSnapshot.stableKeyColumnIndex !== null && job.sourceSnapshot.stableKeyColumnIndex !== undefined) {
      const page = await listPage(store, `${ownerPrefix(ownerId)}record/`, job.reconcileCursor || undefined, 50);
      const records = await readMany(store, page.keys);
      for (const record of records.filter(item => item.sourceId === source.id && item.identityStatus === 'resolved')) {
        if (record.lastSeenPollId === job.id || record.sourceMissing) continue;
        await markRecord(ownerId, record.id, changed => {
          changed.sourceMissing = true;
          changed.validationErrors = [...changed.validationErrors.filter(error => error.code !== 'source_row_missing'), {
            field: null, code: 'source_row_missing', message: 'This stable source key was not present in the completed worksheet reconciliation. No MThryve record was deleted.'
          }];
          changed.status = 'conflict';
          changed.updatedAt = isoNow();
          return changed;
        });
      }
      if (!page.complete && page.cursor) {
        const checkpoint = { ...job, status: 'reconciling', reconcileCursor: page.cursor, updatedAt: isoNow() };
        await writeJson(store, jobKey, checkpoint, jobEntry);
        return { job: publicJob(checkpoint), complete: false };
      }
    }
    const completed = { ...job, status: 'completed', reconcileCursor: null, completedAt: job.completedAt || isoNow(), updatedAt: isoNow() };
    await writeJson(store, jobKey, completed, jobEntry);
    const { key, entry, value } = await readSource(ownerId, source.id);
    if (value.activePollJobId === job.id) {
      const updated = { ...value, activePollJobId: null, nextPollAt: now() + value.pollIntervalMinutes * 60 * 1000, lastSuccessfulFetch: isoNow(), lastError: null, updatedAt: isoNow() };
      await writeJson(store, key, updated, entry);
      await saveSourceIndex(updated);
    }
    return { job: publicJob(completed), complete: true };
  }

  async function advanceJob(ownerId, jobId, options = {}) {
    const { value: initialJob } = await readJob(ownerId, jobId);
    if (initialJob.status === 'paused' && !options.resume) throw new HttpError(409, 'JOB_PAUSED', 'Resume the paused job before processing another chunk.');
    if (['completed', 'failed', 'limit-reached', 'cancelled'].includes(initialJob.status)) return { job: publicJob(initialJob), records: [] };
    const { value: initialSource } = await readSource(ownerId, initialJob.sourceId);
    return withSourceLock(store, ownerId, initialSource.id, async () => {
      let { key: jobKey, entry: jobEntry, value: job } = await readJob(ownerId, jobId);
      let { key: sourceKey, entry: sourceEntry, value: source } = await readSource(ownerId, job.sourceId);
      if (job.status === 'paused' && !options.resume) throw new HttpError(409, 'JOB_PAUSED', 'Resume the paused job before processing another chunk.');
      if (['completed', 'failed', 'limit-reached', 'cancelled'].includes(job.status)) return { job: publicJob(job), records: [] };
      if (source.status !== 'active') throw new HttpError(409, 'SOURCE_INACTIVE', 'Reconnect or resume the source before processing this job.');
      source = { ...source, ...job.sourceSnapshot };
      if (job.status === 'reconciling') {
        const reconciliation = await completePoll(ownerId, source, job);
        return { job: reconciliation.job, records: [] };
      }
      if (!source.headers.length) {
        const failed = { ...job, status: 'failed', lastError: { code: 'EMPTY_WORKSHEET', message: 'The worksheet has no readable header row. Add unique column headers before importing.', at: isoNow() }, updatedAt: isoNow() };
        await writeJson(store, jobKey, failed, jobEntry);
        if (job.kind === 'poll' && source.activePollJobId === job.id) {
          const stopped = { ...source, activePollJobId: null, nextPollAt: now() + source.pollIntervalMinutes * 60 * 1000, lastError: failed.lastError.message, updatedAt: isoNow() };
          await writeJson(store, sourceKey, stopped, sourceEntry);
          await saveSourceIndex(stopped);
        }
        throw new HttpError(422, 'EMPTY_WORKSHEET', failed.lastError.message);
      }
      if (options.resume) {
        job = { ...job, status: 'running', lastError: null, resumeCount: job.resumeCount + 1, updatedAt: isoNow() };
        jobEntry = await writeJson(store, jobKey, job, jobEntry).then(async saved => ({ ...(await readJson(store, jobKey)), etag: saved.etag }));
        jobEntry.data = job;
      }
      const startRow = job.progress.nextRow;
      const limitRow = Math.min(job.progress.totalRows, startRow + CHUNK_ROWS - 1);
      if (startRow > limitRow) {
        const finalStatus = source.exceedsSafeRowLimit ? 'limit-reached'
          : job.kind === 'poll' && source.stableKeyColumnIndex !== null && source.stableKeyColumnIndex !== undefined ? 'reconciling' : 'completed';
        const completed = { ...job, status: finalStatus, completedAt: isoNow(), updatedAt: isoNow() };
        await writeJson(store, jobKey, completed, jobEntry);
        if (completed.status === 'reconciling') await completePoll(ownerId, source, completed);
        else if (job.kind === 'poll' && finalStatus === 'completed') await completePoll(ownerId, source, completed);
        return { job: publicJob(completed), records: [] };
      }
      const chunkKey = `${recordKey(ownerId, 'job', jobId)}/chunk/${startRow}`;
      let marker = await readJson(store, chunkKey);
      let chunkResult;
      if (marker) {
        chunkResult = marker.data.result;
      } else {
        try {
          if (!sourceEntry.data.rowCount) {
            const refreshedSpreadsheet = await google.getSpreadsheet(ownerId, source.accountId, source.spreadsheetId);
            const worksheet = refreshedSpreadsheet.sheets.find(sheet => sheet.sheetId === source.sheetId);
            if (!worksheet) throw new HttpError(404, 'WORKSHEET_NOT_FOUND', 'The configured worksheet no longer exists.');
            source = { ...source, rowCount: worksheet.rowCount, safeRowLimit: Math.min(worksheet.rowCount, MAX_GRID_ROWS), exceedsSafeRowLimit: worksheet.rowCount > MAX_GRID_ROWS };
            await writeJson(store, sourceKey, source, sourceEntry);
          }
          const values = await google.getValues(ownerId, source.accountId, source.spreadsheetId,
            google.rangeFor(source.worksheetName, startRow, limitRow));
          const result = { scanned: 0, staged: 0, invalid: 0, unresolved: 0, recordIds: [] };
          const verifiedDepartmentIds = await loadVerifiedDepartmentIds(ownerId);
          for (let index = 0; index < limitRow - startRow + 1; index++) {
            const rawRow = values.values[index] || [];
            const row = makeSourceRow(source.headers, rawRow);
            if (row.every(value => !value.trim())) continue;
            result.scanned++;
            const outcome = await stageRow(ownerId, source, job, startRow + index, rawRow, verifiedDepartmentIds);
            if (outcome.staged) result.staged++;
            if (outcome.invalid) result.invalid++;
            if (outcome.unresolved) result.unresolved++;
            const identityValue = stableKeyValue(row, source.stableKeyColumnIndex);
            result.recordIds.push(identityValue
              ? stableRecordId(source.id, identityValue)
              : `unresolved-${source.id}-${startRow + index}`);
          }
          chunkResult = { ...result, startRow, endRow: limitRow, at: isoNow() };
          const savedMarker = await store.setJSON(chunkKey, { ownerId, jobId, result: chunkResult }, { onlyIfNew: true });
          if (!savedMarker.modified) marker = await readJson(store, chunkKey);
        } catch (error) {
          const latest = await readJson(store, jobKey);
          if (latest) {
            const retryable = [429, 502, 503, 504].includes(error.status);
            const failed = {
              ...latest.data,
              status: retryable ? 'retryable' : 'failed',
              lastError: { code: error.code || 'FETCH_FAILED', message: error.message || 'The source fetch failed.', at: isoNow() },
              updatedAt: isoNow()
            };
            await writeJson(store, jobKey, failed, latest);
            if (!retryable && job.kind === 'poll') {
              const currentSource = await readJson(store, sourceKey);
              if (currentSource?.data.activePollJobId === job.id) {
                const stopped = {
                  ...currentSource.data,
                  activePollJobId: null,
                  nextPollAt: now() + currentSource.data.pollIntervalMinutes * 60 * 1000,
                  lastError: error.message || 'The scheduled poll failed.',
                  updatedAt: isoNow()
                };
                await writeJson(store, sourceKey, stopped, currentSource);
                await saveSourceIndex(stopped);
              }
            }
          }
          if (error.code === 'GOOGLE_REAUTH_REQUIRED' || error.code === 'ACCOUNT_NOT_CONNECTED') {
            const currentSource = await readJson(store, sourceKey);
            if (currentSource) {
              const changed = {
                ...currentSource.data,
                status: 'needs_reconnect',
                pollingRequested: Boolean(currentSource.data.pollingRequested ?? currentSource.data.pollingEnabled),
                pollingEnabled: false,
                activePollJobId: null,
                nextPollAt: null,
                lastError: error.message,
                updatedAt: isoNow()
              };
              await writeJson(store, sourceKey, changed, currentSource);
              await saveSourceIndex(changed);
            }
          }
          throw error;
        }
        if (marker) chunkResult = marker.data.result;
      }
      const latestJob = await readJson(store, jobKey);
      if (!latestJob) throw new HttpError(503, 'JOB_MISSING', 'The import job checkpoint could not be read.');
      const nextRow = limitRow + 1;
      const done = nextRow > latestJob.data.progress.totalRows;
      const finalStatus = done
        ? source.exceedsSafeRowLimit ? 'limit-reached'
          : job.kind === 'poll' && source.stableKeyColumnIndex !== null && source.stableKeyColumnIndex !== undefined ? 'reconciling' : 'completed'
        : 'running';
      const progress = {
        ...latestJob.data.progress,
        nextRow,
        scanned: latestJob.data.progress.scanned + chunkResult.scanned,
        staged: latestJob.data.progress.staged + chunkResult.staged,
        invalid: latestJob.data.progress.invalid + chunkResult.invalid,
        unresolved: latestJob.data.progress.unresolved + chunkResult.unresolved,
        chunks: latestJob.data.progress.chunks + 1
      };
      const updatedJob = {
        ...latestJob.data,
        status: finalStatus,
        progress,
        startedAt: latestJob.data.startedAt || isoNow(),
        completedAt: done ? isoNow() : null,
        lastError: null,
        updatedAt: isoNow()
      };
      await writeJson(store, jobKey, updatedJob, latestJob);
      const refreshedSource = await readJson(store, sourceKey);
      if (refreshedSource) {
        const updatedSource = {
          ...refreshedSource.data,
          lastSuccessfulFetch: isoNow(),
          lastError: null,
          ...(job.kind === 'poll' && done && finalStatus !== 'reconciling' ? { activePollJobId: null, nextPollAt: now() + source.pollIntervalMinutes * 60 * 1000 } : {}),
          updatedAt: isoNow()
        };
        await writeJson(store, sourceKey, updatedSource, refreshedSource);
        await saveSourceIndex(updatedSource);
        if (job.kind === 'poll' && done && updatedJob.status === 'reconciling') {
          const reconciliation = await completePoll(ownerId, updatedSource, updatedJob);
          updatedJob.status = reconciliation.job.status;
        } else if (job.kind === 'poll' && done && updatedJob.status === 'completed') {
          await completePoll(ownerId, updatedSource, updatedJob);
        }
      }
      const recordIds = chunkResult.recordIds.slice(0, 20);
      const records = [];
      for (const recordId of recordIds) {
        const stored = await readJson(store, recordKey(ownerId, 'record', recordId));
        if (stored) records.push(publicRecord(stored.data));
      }
      return { job: publicJob(updatedJob), records };
    }, now, log);
  }

  async function pauseJob(ownerId, jobId) {
    const { value: job } = await readJob(ownerId, jobId);
    const { value: source } = await readSource(ownerId, job.sourceId);
    return withSourceLock(store, ownerId, source.id, async () => {
      const latest = await readJob(ownerId, jobId);
      if (!['queued', 'running', 'retryable'].includes(latest.value.status)) {
        throw new HttpError(409, 'JOB_NOT_PAUSABLE', 'Only queued, running, or retryable jobs can be paused.');
      }
      const changed = { ...latest.value, status: 'paused', updatedAt: isoNow() };
      await writeJson(store, latest.key, changed, latest.entry);
      return { job: publicJob(changed) };
    }, now, log);
  }

  async function resolveSourceConflict(ownerId, recordId, body) {
    if (!isObject(body) || !['keep-staged', 'use-latest-source'].includes(body.action)) {
      throw new HttpError(400, 'INVALID_RESOLUTION', 'Choose keep-staged or use-latest-source.');
    }
    const { key, entry, value: record } = await readRecord(ownerId, recordId);
    if (!record.sourceChanged) throw new HttpError(409, 'NO_SOURCE_CONFLICT', 'This staged row has no unresolved source edit.');
    const { value: source } = await readSource(ownerId, record.sourceId);
    const mapping = await loadMappingVersion(ownerId, record.sourceId, record.mappingVersion);
    const changes = {
      ...record,
      sourceChanged: false,
      sourceMissing: false,
      validationErrors: record.validationErrors.filter(error => !['source_changed', 'source_row_missing'].includes(error.code)),
      updatedAt: isoNow(),
      correctionHistory: [...(record.correctionHistory || []), {
        action: body.action, at: isoNow(), by: ownerId, mappingVersion: record.mappingVersion
      }].slice(-100)
    };
    if (body.action === 'keep-staged' && record.latestSourceFingerprint) {
        changes.sourceFingerprint = record.latestSourceFingerprint;
        changes.sourceRowNumber = record.latestSourceRowNumber || record.sourceRowNumber;
    }
    if (body.action === 'use-latest-source') {
      changes.sourceRow = record.latestSourceRow;
      changes.sourceRecordKey = stableKeyValue(changes.sourceRow, source.stableKeyColumnIndex);
      changes.sourceHeaders = record.latestSourceHeaders || source.headers;
      changes.sourceFingerprint = record.latestSourceFingerprint;
      changes.sourceRowNumber = record.latestSourceRowNumber || record.sourceRowNumber;
      const normalized = await normalizeRecord(source, mapping, changes.sourceRow, changes.corrections, await loadVerifiedDepartmentIds(ownerId));
      changes.normalizedValues = normalized.values;
      changes.validationErrors.push(...normalized.errors);
    }
    delete changes.latestSourceRow;
    delete changes.latestSourceHeaders;
    delete changes.latestSourceRowNumber;
    delete changes.latestSourceFingerprint;
    delete changes.latestSourceRowNumber;
    changes.status = recordStatus(changes);
    await writeJson(store, key, changes, entry);
    return { record: publicRecord(changes) };
  }

  async function correctRecord(ownerId, recordId, body) {
    if (!isObject(body) || !isObject(body.corrections)) throw new HttpError(400, 'INVALID_CORRECTION', 'Provide field-level corrections.');
    const { key, entry, value: record } = await readRecord(ownerId, recordId);
    const { value: source } = await readSource(ownerId, record.sourceId);
    const mapping = await loadMappingVersion(ownerId, record.sourceId, record.mappingVersion);
    const corrections = { ...record.corrections };
    for (const [fieldId, value] of Object.entries(body.corrections)) {
      if (!getModuleField(source.moduleId, fieldId)) throw new HttpError(400, 'INVALID_CORRECTION_FIELD', 'Correction field is not in this module review profile.');
      if (value !== null && (typeof value !== 'string' || value.length > 5000)) {
        throw new HttpError(400, 'INVALID_CORRECTION', 'Corrections must be text values no longer than 5000 characters.');
      }
      corrections[fieldId] = value;
    }
    const normalized = await normalizeRecord(source, mapping, record.sourceRow, corrections, await loadVerifiedDepartmentIds(ownerId));
    const updated = {
      ...record,
      corrections,
      normalizedValues: normalized.values,
      validationErrors: [...normalized.errors, ...record.validationErrors.filter(error =>
        ['identity_unresolved', 'duplicate_source_key', 'possible_duplicate_email', 'source_changed', 'source_row_missing'].includes(error.code))],
      correctionHistory: [...(record.correctionHistory || []), {
        at: isoNow(),
        by: ownerId,
        mappingVersion: record.mappingVersion,
        changes: Object.fromEntries(Object.entries(body.corrections).map(([field, value]) => [field, { before: record.corrections?.[field] ?? null, after: value }]))
      }].slice(-100),
      updatedAt: isoNow()
    };
    updated.status = recordStatus(updated);
    await writeJson(store, key, updated, entry);
    return { record: publicRecord(updated), validForReview: updated.status === 'valid', officialSubmissionEnabled: false };
  }

  async function createBackfill(ownerId, sourceId, request) {
    const key = request.headers.get('idempotency-key') || crypto.randomUUID();
    const created = await createJob(ownerId, sourceId, 'backfill', key);
    if (!created.duplicate) {
      const { key: sourceKey, entry, value: source } = await readSource(ownerId, sourceId);
      if (source.headers.length) {
        const updated = { ...source, lastError: null, updatedAt: isoNow() };
        await writeJson(store, sourceKey, updated, entry);
      }
    }
    return created;
  }

  async function startPoll(ownerId, sourceId, request) {
    const key = request.headers.get('idempotency-key') || crypto.randomUUID();
    return createJob(ownerId, sourceId, 'poll', key);
  }

  async function listHistory(ownerId, url) {
    const limit = queryInteger(url.searchParams.get('limit'), 50, 1, 100, 'History page size');
    const [jobs, records] = await Promise.all([
      listOwned(ownerId, 'job', url.searchParams.get('jobsCursor') || undefined, limit, 10000),
      listOwned(ownerId, 'record', url.searchParams.get('recordsCursor') || undefined, limit, 10000)
    ]);
    return {
      jobs: jobs.values.filter(job => typeof job.id === 'string' && job.sourceId).map(publicJob),
      records: records.values.map(publicRecord),
      cursors: { jobs: jobs.cursor, records: records.cursor }
    };
  }

  async function listPollIndexPage(cursor) {
    return store.list({ prefix: 'poll-source/', ...(cursor ? { cursor } : {}), limit: 250 });
  }

  async function runScheduledPolls(nextRun = null) {
    const schedulerLockKey = 'scheduler/poll-lock';
    const lockEntry = await readJson(store, schedulerLockKey);
    if (lockEntry?.data.until > now()) return { skipped: 'another-poll-is-running', started: 0, completedChunks: 0 };
    const ownerToken = crypto.randomUUID();
    const lockWrite = await store.setJSON(schedulerLockKey, { owner: ownerToken, until: now() + 120000 },
      lockEntry ? { onlyIfMatch: lockEntry.etag } : { onlyIfNew: true });
    if (!lockWrite.modified) return { skipped: 'another-poll-is-running', started: 0, completedChunks: 0 };
    let failed = false;
    try {
      const stateKey = 'scheduler/poll-cursor';
      const cursorEntry = await readJson(store, stateKey);
      const page = await listPollIndexPage(cursorEntry?.data.cursor || undefined);
      const nextCursor = page.complete ? null : page.cursor || null;
      const cursorState = { cursor: nextCursor, updatedAt: now(), nextRun };
      await store.setJSON(stateKey, cursorState, cursorEntry ? { onlyIfMatch: cursorEntry.etag } : { onlyIfNew: true });
      let started = 0;
      let processedSources = 0;
      let completedChunks = 0;
      for (const blob of (page.blobs || [])) {
        if (processedSources >= MAX_SCHEDULED_SOURCES) break;
        const pointer = await readJson(store, blob.key);
        if (!pointer?.data.enabled || !pointer.data.ownerId || !pointer.data.sourceId) continue;
        const ownerId = validateUuid(pointer.data.ownerId, 'source owner');
        const source = await readJson(store, recordKey(ownerId, 'source', validateUuid(pointer.data.sourceId, 'source')));
        if (!source || source.data.status !== 'active' || !source.data.pollingEnabled) continue;
        const hasJob = source.data.activePollJobId;
        if (hasJob) {
          const activeJob = await readJson(store, recordKey(ownerId, 'job', hasJob));
          if (!activeJob || activeJob.data.status === 'paused') continue;
          if (['completed', 'failed', 'limit-reached', 'cancelled'].includes(activeJob.data.status)) {
            const cleared = { ...source.data, activePollJobId: null, nextPollAt: now() + source.data.pollIntervalMinutes * 60 * 1000, updatedAt: isoNow() };
            const saved = await writeJson(store, recordKey(ownerId, 'source', source.data.id), cleared, source);
            await saveSourceIndex(cleared);
            if (!saved.modified) continue;
            continue;
          }
          if (!['queued', 'running', 'retryable', 'reconciling'].includes(activeJob.data.status)) continue;
        }
        if (!hasJob && source.data.nextPollAt > now()) continue;
        processedSources++;
        let jobId = hasJob;
        if (!jobId) {
          const created = await createJob(ownerId, source.data.id, 'poll', `scheduled-${Math.floor(now() / (source.data.pollIntervalMinutes * 60000))}`);
          jobId = created.job.id;
          started++;
        }
        for (let count = 0; count < MAX_SCHEDULED_CHUNKS_PER_SOURCE; count++) {
          const result = await advanceJob(ownerId, jobId);
          completedChunks++;
          if (['completed', 'limit-reached', 'failed'].includes(result.job.status)) break;
        }
      }
      return { started, completedChunks, nextRun: nextRun || null };
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      try {
        const current = await readJson(store, schedulerLockKey);
        if (current?.data.owner === ownerToken) {
          const released = await store.setJSON(schedulerLockKey, { owner: null, until: 0 }, { onlyIfMatch: current.etag });
          if (!released.modified) throw new Error('Scheduler lock changed before release.');
        }
      } catch (error) {
        if (!failed) throw new HttpError(503, 'SCHEDULER_LOCK_RELEASE', 'The polling scheduler finished but could not release its lock. It will resume after the lease expires.');
        log(JSON.stringify({ event: 'data_bridge_scheduler_lock_release_failed', error: error.name || 'Error' }));
      }
    }
  }

  async function disconnectAccount(ownerId, accountId) {
    const { value: account } = await readAccount(ownerId, accountId);
    const result = await google.revokeAccount(ownerId, accountId);
    const sourceKeys = await listAll(store, `${ownerPrefix(ownerId)}source/`, 10000);
    for (const key of sourceKeys) {
      const entry = await readJson(store, key);
      if (!entry || entry.data.accountId !== account.id || entry.data.status === 'disconnected') continue;
      const source = {
        ...entry.data,
        status: 'disconnected',
        pollingRequested: Boolean(entry.data.pollingRequested ?? entry.data.pollingEnabled),
        pollingEnabled: false,
        activePollJobId: null,
        nextPollAt: null,
        updatedAt: isoNow()
      };
      await writeJson(store, key, source, entry);
      await saveSourceIndex(source);
    }
    return result;
  }

  async function getConfiguration() {
    const publicAuthKey = isPublicSupabaseKey(env.SUPABASE_ANON_KEY) ? env.SUPABASE_ANON_KEY : null;
    const authConfigured = Boolean(env.SUPABASE_URL && publicAuthKey);
    let supabaseUrl = null;
    if (authConfigured) {
      try {
        const parsed = new URL(env.SUPABASE_URL);
        if (parsed.protocol === 'https:' && !parsed.username && !parsed.password && !parsed.search && !parsed.hash) {
          supabaseUrl = parsed.origin;
        }
      } catch {
        // Invalid public auth URLs remain unconfigured and are reported below.
      }
    }
    if (originError) {
      return { configured: false, authConfigured: Boolean(supabaseUrl), supabaseUrl, message: originError.message };
    }
    try {
      google.config();
      return { configured: true, authConfigured: Boolean(supabaseUrl), supabaseUrl, demoMode: false };
    } catch (error) {
      return {
        configured: false,
        authConfigured: Boolean(supabaseUrl && publicAuthKey),
        supabaseUrl,
        message: error.message || 'Server credentials are not configured.'
      };
    }
  }

  async function handle(request) {
    const url = new URL(request.url);
    const path = url.pathname
      .replace(/^\/api\/inbound\/?/, '')
      .replace(/^\/\.netlify\/functions\/inbound\/?/, '')
      .replace(/^\/+|\/+$/g, '');
    const parts = path ? path.split('/') : [];
    const origin = request.headers.get('origin');
    const stateChanging = !['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase());
    if (stateChanging && originError) {
      log(JSON.stringify({ stage: 'api_origin', reason: 'origin_parse_error' }));
      throw originError;
    }
    if ((stateChanging && !origin) || (origin && (!configuredOrigin || origin !== configuredOrigin))) {
      const reason = !configuredOrigin ? 'origin_parse_error' : !origin ? 'origin_missing' : 'origin_mismatch';
      log(JSON.stringify({ stage: 'api_origin', reason }));
      throw new HttpError(403, 'ORIGIN_FORBIDDEN', 'This origin cannot access the Data Bridge API.');
    }
    if (request.method === 'OPTIONS') {
      return { status: 204, headers: { 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': 'Authorization,Content-Type,Idempotency-Key', 'access-control-max-age': '600' }, body: null };
    }
    if (parts[0] === 'configuration' && request.method === 'GET') return { status: 200, body: await getConfiguration() };
    if (parts[0] === 'oauth' && parts[1] === 'callback' && request.method === 'GET') {
      const result = await google.handleOAuthCallback(url);
      return { status: 303, headers: { location: result.redirect }, body: null };
    }
    if (parts[0] === 'auth' && parts[1] === 'login' && request.method === 'POST') {
      const session = await auth.signIn(await parseBody(request), request);
      return { status: 200, headers: session.headers, body: { actor: session.actor, expiresAt: session.expiresAt } };
    }
    if (parts[0] === 'auth' && parts[1] === 'logout' && request.method === 'POST') {
      return { status: 200, ...(await auth.signOut(request)), body: { signedOut: true } };
    }
    if (!parts.length) throw new HttpError(404, 'NOT_FOUND', 'Inbound API route was not found.');
    const user = await auth.requireAdmin(request);
    const ownerId = user.id;
    const method = request.method.toUpperCase();

    if (parts[0] === 'auth' && parts[1] === 'session' && method === 'GET') {
      return { status: 200, body: { actor: { id: user.id, email: user.email, role: user.role } } };
    }
    if (parts[0] === 'workspace' && method === 'GET') {
      return { status: 200, body: { ...(await loadWorkspace(ownerId)), actor: { role: user.role }, officialSubmissionEnabled: false } };
    }
    if (parts[0] === 'accounts' && parts[1] === 'oauth' && parts[2] === 'start' && method === 'POST') {
      return { status: 200, body: await google.startOAuth(ownerId) };
    }
    if (parts[0] === 'accounts' && parts[1] === 'oauth' && parts[2] === 'finish' && method === 'POST') {
      const body = await parseBody(request);
      return { status: 201, body: { account: await google.exchangeCode(ownerId, body.state) } };
    }
    if (parts[0] === 'accounts' && parts.length === 1 && method === 'GET') {
      const accounts = await listOwned(ownerId, 'account', url.searchParams.get('cursor') || undefined, queryInteger(url.searchParams.get('limit'), 50, 1, 100, 'Page size'));
      return { status: 200, body: { accounts: accounts.values.map(publicAccount), cursor: accounts.cursor } };
    }
    if (parts[0] === 'accounts' && parts[1] === 'spreadsheets' && method === 'GET') {
      const accountId = validateUuid(url.searchParams.get('accountId') || '', 'Google account');
      return { status: 200, body: await google.listSpreadsheets(ownerId, accountId, url.searchParams.get('pageToken')) };
    }
    if (parts[0] === 'accounts' && parts[1] === 'worksheets' && method === 'GET') {
      return { status: 200, body: await getWorksheets(ownerId, url) };
    }
    if (parts[0] === 'accounts' && parts[1] && method === 'DELETE') {
      return { status: 200, body: await disconnectAccount(ownerId, parts[1]) };
    }
    if (parts[0] === 'departments' && method === 'GET') {
      return { status: 200, body: { departments: await listDepartments(user) } };
    }
    if (parts[0] === 'sources' && parts.length === 1 && method === 'GET') {
      const sources = await listOwned(ownerId, 'source', url.searchParams.get('cursor') || undefined, queryInteger(url.searchParams.get('limit'), 100, 1, 200, 'Page size'));
      return { status: 200, body: { sources: sources.values.map(publicSource), cursor: sources.cursor } };
    }
    if (parts[0] === 'sources' && parts.length === 1 && method === 'POST') {
      return { status: 201, body: await createSource(ownerId, await parseBody(request)) };
    }
    if (parts[0] === 'sources' && parts[1]) {
      const sourceId = validateUuid(parts[1], 'source');
      if (parts[2] === 'preview' && method === 'GET') return { status: 200, body: await previewSource(ownerId, sourceId, url) };
      if (parts[2] === 'reconnect' && method === 'POST') return { status: 200, body: await reconnectSource(ownerId, sourceId, await parseBody(request)) };
      if (parts[2] === 'backfill' && method === 'POST') return { status: 202, body: await createBackfill(ownerId, sourceId, request) };
      if (parts[2] === 'poll' && method === 'POST') return { status: 202, body: await startPoll(ownerId, sourceId, request) };
      if (parts[2] === 'mapping' && method === 'GET') {
        const { value: source } = await readSource(ownerId, sourceId);
        const mapping = await currentMapping(ownerId, source);
        return { status: 200, body: { mapping: { version: mapping.version, fields: mapping.fields, createdAt: mapping.createdAt }, source: publicSource(source) } };
      }
      if (parts[2] === 'mapping' && method === 'POST') return { status: 201, body: await saveMapping(ownerId, sourceId, await parseBody(request)) };
      if (parts[2] === 'mapping-preview' && method === 'POST') return { status: 200, body: await previewMapping(ownerId, sourceId, await parseBody(request)) };
      if (parts.length === 2 && method === 'PATCH') return { status: 200, body: await updateSource(ownerId, sourceId, await parseBody(request)) };
    }
    if (parts[0] === 'jobs' && parts[1]) {
      const jobId = validateUuid(parts[1], 'job');
      if (parts[2] === 'advance' && method === 'POST') return { status: 200, body: await advanceJob(ownerId, jobId) };
      if (parts[2] === 'resume' && method === 'POST') return { status: 200, body: await advanceJob(ownerId, jobId, { resume: true }) };
      if (parts[2] === 'pause' && method === 'POST') return { status: 200, body: await pauseJob(ownerId, jobId) };
      if (method === 'GET' && !parts[2]) {
        const { value: job } = await readJob(ownerId, jobId);
        return { status: 200, body: { job: publicJob(job) } };
      }
    }
    if (parts[0] === 'records' && parts.length === 1 && method === 'GET') {
      const limit = queryInteger(url.searchParams.get('limit'), 100, 1, 200, 'Page size');
      const records = await listOwned(ownerId, 'record', url.searchParams.get('cursor') || undefined, limit);
      const filtered = records.values.filter(record =>
        (!url.searchParams.get('sourceId') || record.sourceId === url.searchParams.get('sourceId')) &&
        (!url.searchParams.get('jobId') || record.jobIds.includes(url.searchParams.get('jobId'))));
      return { status: 200, body: { records: filtered.map(publicRecord), cursor: records.cursor } };
    }
    if (parts[0] === 'records' && parts[1]) {
      if (parts[2] === 'corrections' && method === 'PATCH') return { status: 200, body: await correctRecord(ownerId, parts[1], await parseBody(request)) };
      if (parts[2] === 'resolve' && method === 'POST') return { status: 200, body: await resolveSourceConflict(ownerId, parts[1], await parseBody(request)) };
      if (parts[2] === 'submit' && method === 'POST') {
        await readRecord(ownerId, parts[1]);
        throw new HttpError(423, 'OFFICIAL_SUBMISSION_DISABLED', 'Official submission is disabled until the deployed OJT RPC contract and authorization flow are verified. No MThryve write was made.');
      }
    }
    if (parts[0] === 'history' && method === 'GET') return { status: 200, body: await listHistory(ownerId, url) };
    throw new HttpError(404, 'NOT_FOUND', 'Inbound API route was not found.');
  }

  async function handleRequest(request) {
    const headers = {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff'
    };
    try {
      const result = await handle(request);
      Object.assign(headers, result.headers || {});
      return new Response(result.body === null ? null : JSON.stringify(result.body), { status: result.status, headers });
    } catch (error) {
      const response = makeErrorResponse(error);
      if (!(error instanceof HttpError)) {
        log(JSON.stringify({ event: 'data_bridge_request_failed', errorName: error?.name || 'Error', code: /^[A-Z0-9_]{2,40}$/.test(error?.code || '') ? error.code : undefined }));
      }
      return new Response(JSON.stringify(response.body), { status: response.status, headers });
    }
  }

  return { handle: handleRequest, runScheduledPolls, getConfiguration };
}
