import crypto from 'node:crypto';
import { HttpError, requireValue } from './errors.js';

const SHEETS_HOSTS = new Set(['docs.google.com']);
const SPREADSHEET_ID = /^[A-Za-z0-9_-]{20,200}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseSpreadsheetReference(reference) {
  if (typeof reference !== 'string' || !reference.trim() || reference.length > 2048) {
    throw new HttpError(400, 'INVALID_SPREADSHEET', 'Enter a Google Sheets URL or spreadsheet ID.');
  }
  const text = reference.trim();
  let id = text;
  if (text.includes('://')) {
    let url;
    try { url = new URL(text); }
    catch { throw new HttpError(400, 'INVALID_SPREADSHEET', 'The spreadsheet URL is invalid.'); }
    requireValue(url.protocol === 'https:' && SHEETS_HOSTS.has(url.hostname.toLowerCase()) && !url.port &&
      !url.username && !url.password,
    400, 'INVALID_SPREADSHEET', 'Only a standard HTTPS Google Sheets URL is accepted.');
    const match = /^\/spreadsheets\/d\/([A-Za-z0-9_-]{20,200})(?:\/(?:edit|view))?\/?$/.exec(url.pathname);
    if (!match) throw new HttpError(400, 'INVALID_SPREADSHEET', 'The URL must point to a Google spreadsheet, not an arbitrary web address.');
    id = match[1];
  }
  if (!SPREADSHEET_ID.test(id)) throw new HttpError(400, 'INVALID_SPREADSHEET', 'The spreadsheet ID has an invalid format.');
  return id;
}

export function validateUuid(value, label = 'identifier') {
  if (typeof value !== 'string' || !UUID.test(value)) throw new HttpError(400, 'INVALID_ID', `The ${label} is invalid.`);
  return value.toLowerCase();
}

export function normalizeHeaders(rawHeaders) {
  if (!Array.isArray(rawHeaders)) throw new HttpError(422, 'INVALID_HEADERS', 'The worksheet does not contain a readable header row.');
  const headers = rawHeaders.map(value => String(value ?? '').trim());
  if (!headers.length || headers.every(value => !value)) throw new HttpError(422, 'EMPTY_WORKSHEET', 'The worksheet has no header row.');
  const totals = new Map();
  headers.forEach(value => {
    const normalized = value.toLocaleLowerCase();
    if (normalized) totals.set(normalized, (totals.get(normalized) || 0) + 1);
  });
  return headers.map((value, index) => {
    const label = value || `Unlabeled column ${index + 1}`;
    return (totals.get(value.toLocaleLowerCase()) || 0) > 1 ? `${label} (column ${index + 1})` : label;
  });
}

export function rowFingerprint(row) {
  return crypto.createHash('sha256').update(JSON.stringify(row)).digest('hex');
}

export function stableKeyValue(row, sourceKeyIndex) {
  if (!Number.isInteger(sourceKeyIndex) || sourceKeyIndex < 0) return null;
  const value = String(row[sourceKeyIndex] ?? '').trim();
  return value || null;
}

export function stableRecordId(sourceId, key) {
  return `${sourceId}-${crypto.createHash('sha256').update(String(key)).digest('hex').slice(0, 40)}`;
}
