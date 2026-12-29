import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoStore } from '../src/demo-store.js';
import { getModule, moduleRegistry } from '../src/module-registry.js';
import { getModuleFields, normalizeModuleRow } from '../src/module-review-profile.js';
import { OJT_FIELDS, normalizeOjtRow } from '../src/ojt-profile.js';
import { correctStagedRecord, createDemoBatch, createWorksheetSource, requestSubmission, updateSource } from '../src/workflow.js';

function source(overrides = {}) {
  return createWorksheetSource({
    id: 'source-1',
    accountId: 'account-1',
    accountEmail: 'demo@example.invalid',
    spreadsheetName: 'Sample intake',
    spreadsheetRef: 'DEMO-ID',
    worksheetName: 'Incoming',
    moduleId: 'ojt-information',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides
  });
}

test('registry exposes review-only profiles for every requested module without enabling submission', () => {
  assert.deepEqual(moduleRegistry.map(item => item.name), [
    'OJT Information', 'OJT Masterlist', 'Current Manpower', 'ATS / Recruitment',
    'Employee Information / Personnel', 'Contracts', 'Certificates', 'Finance',
    'Time Tracking', 'Footprints', 'Request Hub', 'Event Calendar', 'Announcements'
  ]);
  for (const item of moduleRegistry) {
    assert.equal(item.adapter.verified, false);
    assert.equal(item.adapter.status, 'review-validation-ready');
    assert.equal(item.adapter.submissionEnabled, false);
    assert.ok(item.fields.length > 0);
  }
  assert.equal(getModule('not-a-module'), null);
});

test('all module review profiles map, normalize, and accept in-app corrections without asserting unknown requirements', () => {
  for (const item of moduleRegistry) {
    const field = getModuleFields(item.id)[0];
    const mapping = { [field.id]: { sourceIndex: 0 } };
    const normalized = normalizeModuleRow(item.id, ['Source column'], ['  Example value  '], mapping);
    assert.equal(normalized.values[field.id], 'Example value', item.id);
    assert.equal(normalized.errors.some(error => error.field === field.id), false, item.id);
    if (item.id !== 'ojt-information') {
      assert.equal(normalized.errors.length, 0, item.id);
      assert.equal(normalized.values[item.fields[1].id], null, item.id);
      const corrected = normalizeModuleRow(item.id, ['Source column'], ['Original'], mapping, { [field.id]: '  Corrected  ' });
      assert.equal(corrected.values[field.id], 'Corrected', item.id);
      assert.equal(field.required, null, item.id);
    }
  }
});

test('worksheet source configurations remain independent when one configuration changes', () => {
  const first = source();
  const second = source({ id: 'source-2', worksheetName: 'Archive', moduleId: 'contracts' });
  const updated = updateSource([first, second], first.id, { moduleId: 'finance', status: 'paused' });

  assert.equal(updated[0].moduleId, 'finance');
  assert.equal(updated[0].status, 'paused');
  assert.equal(updated[0].id, first.id);
  assert.equal(updated[0].accountId, first.accountId);
  assert.equal(updated[1].moduleId, 'contracts');
  assert.equal(updated[1].status, 'connected');
  assert.throws(() => updateSource([first], 'missing', {}), /not found/);
});

test('demo fetch stages reviewable records but blocks unverified module imports', () => {
  const sourceConfig = source();
  const result = createDemoBatch({
    source: sourceConfig,
    existingBatches: [],
    id: 'batch-1',
    idempotencyKey: 'fetch-1',
    createdAt: '2026-01-01T00:00:00.000Z'
  });

  assert.equal(result.duplicate, false);
  assert.equal(result.batch.records.length, 3);
  assert.equal(result.batch.status, 'blocked');
  assert.equal(result.batch.records[0].normalizedPayload, null);
  assert.equal(result.batch.records[0].status, 'blocked');
  assert.match(result.batch.records[0].validationIssues[0], /not been verified/i);
  assert.deepEqual(requestSubmission(result.batch), {
    ok: false,
    reason: 'Resolve all validation issues before requesting submission.'
  });
  assert.throws(() => createDemoBatch({
    source: { ...sourceConfig, status: 'disconnected' },
    existingBatches: [],
    id: 'batch-2',
    idempotencyKey: 'fetch-2',
    createdAt: '2026-01-01T00:00:00.000Z'
  }), /Only connected/);
});

test('fetch retries with the same idempotency key return the existing batch', () => {
  const sourceConfig = source();
  const original = createDemoBatch({
    source: sourceConfig,
    existingBatches: [],
    id: 'batch-original',
    idempotencyKey: 'same-request',
    createdAt: '2026-01-01T00:00:00.000Z'
  });
  const retry = createDemoBatch({
    source: sourceConfig,
    existingBatches: [original.batch],
    id: 'batch-retry',
    idempotencyKey: 'same-request',
    createdAt: '2026-01-02T00:00:00.000Z'
  });

  assert.equal(retry.duplicate, true);
  assert.equal(retry.batch.id, 'batch-original');
});

test('corrections update staged rows in-app while retaining verification safeguards', () => {
  const initial = createDemoBatch({
    source: source(),
    existingBatches: [],
    id: 'batch-1',
    idempotencyKey: 'fetch-1',
    createdAt: '2026-01-01T00:00:00.000Z'
  }).batch;
  const corrected = correctStagedRecord(initial, initial.records[0].id, {
    ...initial.records[0].sourceRow,
    source_column_2: 'Corrected in the bridge'
  });

  assert.equal(corrected.records[0].sourceRow.source_column_2, 'Corrected in the bridge');
  assert.equal(initial.records[0].sourceRow.source_column_2, 'Example value — not imported');
  assert.equal(corrected.records[1].sourceRow.source_column_2, 'Example value — not imported');
  assert.equal(corrected.records[0].status, 'blocked');
  assert.equal(requestSubmission(corrected).ok, false);
  assert.throws(() => correctStagedRecord(initial, 'missing-record', {}), /not found/);
});

test('OJT review validation keeps optional required-hours aligned with the existing application form', () => {
  const headers = ['Name', 'Email', 'School', 'Course', 'Department'];
  const row = ['Avery Example', 'avery@example.test', 'Example University', 'Design', '323e4567-e89b-42d3-a456-426614174000'];
  const fields = {
    full_name: { sourceIndex: 0 },
    email: { sourceIndex: 1 },
    school: { sourceIndex: 2 },
    course: { sourceIndex: 3 },
    department_id: { sourceIndex: 4 }
  };
  const normalized = normalizeOjtRow(headers, row, fields);

  assert.equal(OJT_FIELDS.find(field => field.id === 'required_hours').required, false);
  assert.equal(normalized.values.required_hours, null);
  assert.equal(normalized.errors.some(error => error.field === 'required_hours'), false);
});

test('submission remains blocked for a reviewed row until its adapter is verified', () => {
  const batch = createDemoBatch({
    source: source(),
    existingBatches: [],
    id: 'batch-reviewed',
    idempotencyKey: 'reviewed-fetch',
    createdAt: '2026-01-01T00:00:00.000Z'
  }).batch;
  const reviewed = {
    ...batch,
    records: batch.records.map(record => ({ ...record, status: 'valid', validationIssues: [] }))
  };

  assert.deepEqual(requestSubmission(reviewed), {
    ok: false,
    reason: 'This module is not verified for import. No submission was made.'
  });
});

test('demo store persists local changes and reset restores safe sample data', () => {
  const values = new Map();
  const storage = {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
    removeItem(key) { values.delete(key); }
  };
  const store = createDemoStore(storage);
  const initial = store.getState();
  assert.equal(initial.sources.length, 1);
  assert.equal(initial.batches.length, 1);

  store.update(current => ({ ...current, sources: [...current.sources, { ...current.sources[0], id: 'source-new' }] }));
  assert.equal(store.getState().sources.length, 2);
  const reloaded = createDemoStore(storage);
  assert.equal(reloaded.getState().sources.length, 2);

  assert.equal(reloaded.reset().sources.length, 1);
  assert.equal(createDemoStore(storage).getState().sources.length, 1);
});

test('demo store reports corrupt saved state instead of silently replacing it', () => {
  const storage = {
    getItem() { return '{invalid'; },
    setItem() {},
    removeItem() {}
  };
  assert.throws(() => createDemoStore(storage), /could not be read/);
});
