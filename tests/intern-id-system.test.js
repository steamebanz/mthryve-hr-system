const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migration = fs.readFileSync(
  path.join(__dirname, '..', 'migrations', '20261229_management_short_ids.sql'),
  'utf8'
);
const review = fs.readFileSync(
  path.join(__dirname, '..', 'migrations', '20261229_ojt_intern_id_review.sql'),
  'utf8'
);

test('Intern ID migration preserves exact department formats', () => {
  assert.match(migration, /'CR-' \|\| lpad/);
  assert.match(migration, /'EC-' \|\| lpad/);
  assert.match(migration, /'HA-' \|\| lpad/);
  assert.match(migration, /'IT' \|\| lpad/);
  assert.match(migration, /'LO-' \|\| lpad/);
  assert.doesNotMatch(migration, /new\.intern_id := 'IT-'/);
});

test('unknown departments do not silently receive a fallback Intern ID', () => {
  assert.match(migration, /Cannot generate an Intern ID/);
  assert.doesNotMatch(migration, /else\s+prefix := 'LO';/);
});

test('backfill and trigger preserve existing IDs and use unique sequences', () => {
  assert.match(migration, /where m\.intern_id is null/);
  assert.match(migration, /if new\.intern_id is not null/);
  assert.match(migration, /nextval\('public\.mt_intern_(cr|ec|ha|it|lo)_short_seq'\)/);
  assert.match(migration, /ojt_masterlist_intern_id_uidx/);
});

test('read-only review reports UUID, name, evidence, existing ID, and confidence', () => {
  assert.match(review, /existing_ojt_masterlist_uuid/);
  assert.match(review, /intern_name/);
  assert.match(review, /identified_department/);
  assert.match(review, /evidence/);
  assert.match(review, /existing_intern_id/);
  assert.match(review, /confidence/);
  assert.doesNotMatch(review, /\b(update|insert|delete|drop|alter|truncate)\b/i);
});
