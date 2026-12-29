import { getModule } from './module-registry.js';

export function createWorksheetSource({ id, accountId, accountEmail, spreadsheetName, spreadsheetRef, worksheetName, moduleId, createdAt }) {
  if (!id || !accountId || !accountEmail || !spreadsheetName || !spreadsheetRef || !worksheetName || !getModule(moduleId)) {
    throw new Error('A source needs an account, spreadsheet, worksheet, and registered target module.');
  }
  return {
    id,
    accountId,
    accountEmail,
    spreadsheetName,
    spreadsheetRef,
    worksheetName,
    moduleId,
    status: 'connected',
    lastSuccessfulFetch: null,
    createdAt
  };
}

export function updateSource(sources, sourceId, changes) {
  if (!sources.some(source => source.id === sourceId)) throw new Error('Source configuration was not found.');
  return sources.map(source => source.id === sourceId ? { ...source, ...changes, id: source.id, accountId: source.accountId } : source);
}

export function createDemoBatch({ source, existingBatches, id, idempotencyKey, createdAt }) {
  const existing = existingBatches.find(batch => batch.idempotencyKey === idempotencyKey);
  if (existing) return { batch: existing, duplicate: true };
  if (!source || source.status !== 'connected') throw new Error('Only connected source configurations can be fetched.');
  const module = getModule(source.moduleId);
  const records = [1, 2, 3].map(index => {
    const sourceRow = {
      source_column_1: `Demo row ${String(index).padStart(3, '0')}`,
      source_column_2: 'Example value — not imported',
      source_column_3: `Sample worksheet row ${index + 1}`
    };
    const normalized = module.adapter.verified
      ? module.adapter.normalize({ headers: Object.keys(sourceRow), row: Object.values(sourceRow), fields: {} })
      : { ok: false, reason: 'Target fields and the existing import workflow have not been verified.' };
    return {
      id: `${id}-row-${index}`,
      sourceRowNumber: index + 1,
      sourceRow,
      normalizedPayload: normalized.ok ? normalized.value : null,
      validationIssues: normalized.ok ? [] : normalized.errors?.map(error => error.message) || [normalized.reason || 'Module adapter verification is required.'],
      status: normalized.ok ? 'valid' : 'blocked'
    };
  });
  return {
    duplicate: false,
    batch: {
      id,
      sourceId: source.id,
      moduleId: source.moduleId,
      idempotencyKey,
      status: records.some(record => record.status === 'blocked') ? 'blocked' : 'ready-for-review',
      createdAt,
      records,
      submissionStatus: 'not-submitted'
    }
  };
}

export function correctStagedRecord(batch, recordId, sourceRow) {
  let found = false;
  const records = batch.records.map(record => {
    if (record.id !== recordId) return record;
    found = true;
    const module = getModule(batch.moduleId);
    const normalized = module.adapter.verified
      ? module.adapter.normalize({ headers: Object.keys(sourceRow), row: Object.values(sourceRow), fields: {}, corrections: sourceRow })
      : { ok: false, reason: 'Target fields and the existing import workflow have not been verified.' };
    return {
      ...record,
      sourceRow: { ...sourceRow },
      normalizedPayload: normalized.ok ? normalized.value : null,
      validationIssues: normalized.ok ? [] : normalized.errors?.map(error => error.message) || [normalized.reason || 'Module adapter verification is required.'],
      status: normalized.ok ? 'valid' : 'blocked'
    };
  });
  if (!found) throw new Error('Staged record was not found.');
  return {
    ...batch,
    records,
    status: records.some(record => record.status === 'blocked') ? 'blocked' : 'ready-for-review'
  };
}

export function requestSubmission(batch) {
  if (batch.records.some(record => record.status !== 'valid')) {
    return { ok: false, reason: 'Resolve all validation issues before requesting submission.' };
  }
  const module = getModule(batch.moduleId);
  if (!module?.adapter.verified) {
    return { ok: false, reason: 'This module is not verified for import. No submission was made.' };
  }
  return { ok: false, reason: 'Server-side reviewer authorization and the MThryve integration are not configured. No submission was made.' };
}
