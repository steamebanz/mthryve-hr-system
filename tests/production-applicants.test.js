const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const serviceSource = fs.readFileSync(path.join(root, 'mt-production-applicants.js'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'frontend only', 'app.js'), 'utf8');
const entrySource = fs.readFileSync(path.join(root, 'frontend-only', 'index.html'), 'utf8');

function setup(role = 'hr_admin', options = {}) {
  const rows = options.rows || [];
  const calls = [];
  const user = { id: 'manager-1', role, status: options.status || 'active' };
  const window = {
    MTAuth: { getUser: () => Promise.resolve(user) },
    MTDataService: {
      async select(table, query) {
        calls.push({ type: 'select', table, query });
        if (options.failSelect || options.failSelectTable === table) throw new Error('Read denied');
        let data = table === 'applicants' ? rows.slice() : ((options.tables || {})[table] || []).slice();
        if (query.range) data = data.slice(query.range.from, query.range.to + 1);
        if (options.changeSessionOnApplicantSelect && table === 'applicants') user.id = 'manager-2';
        return { data };
      },
      async insert(table, record, query) {
        calls.push({ type: 'insert', table, record, query });
        if (options.failInsert) throw new Error('Write denied');
        if (options.emptyInsert) return { data: null, error: null };
        const saved = { id: 'persisted-applicant-1', ...record };
        rows.push(saved);
        if (options.changeSessionOnInsert) user.id = 'manager-2';
        return { data: saved, error: null };
      },
      async update(table, values, query) {
        calls.push({ type: 'update', table, values, query });
        if (options.failUpdate) throw new Error('Update denied');
        const row = rows.find(item => String(item.id) === String(query.filters[0].value));
        if (!row) return { data: null, error: null };
        Object.assign(row, values);
        if (options.changeSessionOnUpdate) user.id = 'manager-2';
        return { data: { id: row.id, ...row }, error: null };
      }
    }
  };
  vm.runInNewContext(serviceSource, { window, Promise, JSON, Array, String, Error });
  return { api: window.MTProductionApplicants, calls, rows, user };
}

test('production applicant creation writes only supported fields and reload retrieves the persisted record', async () => {
  const store = [];
  const writer = setup('hr_admin', { rows: store });
  const created = await writer.api.create({
    name: 'Jordan Lee', email: 'jordan@example.test', phone: '555-0123',
    position: 'Analyst', department: 'Operations'
  });

  assert.equal(created.id, 'persisted-applicant-1');
  const insertCall = writer.calls.find(call => call.type === 'insert');
  assert.equal(insertCall.table, 'applicants');
  assert.deepEqual(JSON.parse(JSON.stringify(insertCall.record)), {
    full_name: 'Jordan Lee',
    email: 'jordan@example.test',
    phone: '555-0123',
    details: { position: 'Analyst', department: 'Operations' }
  });
  assert.deepEqual(JSON.parse(JSON.stringify(insertCall.query)), {
    returning: 'id,full_name,email,phone,details',
    single: true
  });

  const afterReload = setup('hr_admin', { rows: store });
  const applicants = await afterReload.api.load();
  assert.deepEqual(JSON.parse(JSON.stringify(applicants)), [{
    id: 'persisted-applicant-1',
    name: 'Jordan Lee',
    email: 'jordan@example.test',
    phone: '555-0123',
    position: 'Analyst',
    department: 'Operations',
    stage: 'New Applicant',
    requisitionId: '',
    applicationId: '',
    history: []
  }]);
  assert.equal(afterReload.calls[0].table, 'applicants');
  assert.equal(afterReload.calls[0].query.columns, 'id,full_name,email,phone,details');
});

test('reload joins the latest ATS stage and requisition through stable record IDs', async () => {
  const harness = setup('hr_admin', {
    rows: [
      { id: 'candidate-1', full_name: 'Jordan Lee', details: {} },
      { id: 'candidate-2', full_name: 'Sam Rivera', details: { position: 'Analyst', department: 'Operations' } }
    ],
    tables: {
      ats_applications: [
        { id: 'application-latest', applicant_id: 'candidate-1', requisition_id: 'requisition-1', stage: 'interview', created_at: '2025-02-02T00:00:00Z' },
        { id: 'application-earlier', applicant_id: 'candidate-1', requisition_id: 'requisition-2', stage: 'screening', created_at: '2025-02-01T00:00:00Z' }
      ],
      manpower_records: [
        { id: 'requisition-1', position: 'Senior Analyst', department_id: 'department-1' },
        { id: 'requisition-2', position: 'Analyst', department_id: 'department-2' }
      ],
      departments: [
        { id: 'department-1', name: 'Finance' },
        { id: 'department-2', name: 'Operations' }
      ]
    }
  });

  const applicants = await harness.api.load();
  assert.deepEqual(JSON.parse(JSON.stringify(applicants[0])), {
    id: 'candidate-1',
    name: 'Jordan Lee',
    email: '',
    phone: '',
    position: 'Senior Analyst',
    department: 'Finance',
    stage: 'Interview',
    requisitionId: 'requisition-1',
    applicationId: 'application-latest',
    history: []
  });
  assert.deepEqual(JSON.parse(JSON.stringify(applicants[1])), {
    id: 'candidate-2',
    name: 'Sam Rivera',
    email: '',
    phone: '',
    position: 'Analyst',
    department: 'Operations',
    stage: 'New Applicant',
    requisitionId: '',
    applicationId: '',
    history: []
  });
  assert.deepEqual(harness.calls.filter(call => call.type === 'select').map(call => call.table), [
    'applicants', 'ats_applications', 'manpower_records', 'departments'
  ]);
});

test('creation and retrieval failures are surfaced and never become success-shaped results', async () => {
  const invalid = setup('management');
  await assert.rejects(() => invalid.api.create({
    name: '', position: 'Analyst', department: 'Operations'
  }), /Enter an applicant name/);
  assert.equal(invalid.calls.length, 0);

  const writeFailure = setup('management', { failInsert: true });
  await assert.rejects(() => writeFailure.api.create({
    name: 'Jordan Lee', position: 'Analyst', department: 'Operations'
  }), /Write denied/);
  assert.equal(writeFailure.rows.length, 0);

  const unconfirmedWrite = setup('management', { emptyInsert: true });
  await assert.rejects(() => unconfirmedWrite.api.create({
    name: 'Jordan Lee', position: 'Analyst', department: 'Operations'
  }), /could not be confirmed as saved/);

  const readFailure = setup('hr_admin', { failSelect: true });
  await assert.rejects(() => readFailure.api.load(), /Read denied/);

  const relationshipFailure = setup('hr_admin', { failSelectTable: 'ats_applications' });
  await assert.rejects(() => relationshipFailure.api.load(), /Read denied/);

  const reloadFailure = setup('hr_admin', { failSelect: true });
  const createdBeforeReloadFailure = await reloadFailure.api.create({
    name: 'Jordan Lee', position: 'Analyst', department: 'Operations'
  });
  assert.equal(createdBeforeReloadFailure.id, 'persisted-applicant-1');
  await assert.rejects(() => reloadFailure.api.load(), /Read denied/);
  assert.equal(reloadFailure.rows.length, 1);
});

test('duplicate applicant emails are rejected before creating a second persistent record', async () => {
  const existing = { id: 'existing-1', full_name: 'Existing Applicant', email: 'person@example.test' };
  const harness = setup('hr_admin', { rows: [existing] });
  await assert.rejects(() => harness.api.create({
    name: 'Another Person', email: ' PERSON@example.test ', position: 'Analyst', department: 'Operations'
  }), error => error.code === 'DUPLICATE_APPLICANT');
  assert.equal(harness.rows.length, 1);
  assert.equal(harness.calls.some(call => call.type === 'insert'), false);

  const updateHarness = setup('management', { rows: [
    { ...existing },
    { id: 'existing-2', full_name: 'Other Applicant', email: 'other@example.test' }
  ] });
  await assert.rejects(() => updateHarness.api.update('existing-2', {
    name: 'Other Applicant', email: ' PERSON@example.test ', phone: ''
  }), error => error.code === 'DUPLICATE_APPLICANT');
  assert.equal(updateHarness.rows[1].email, 'other@example.test');
});

test('applicant editing updates the stable record ID and survives fresh retrieval', async () => {
  const store = [{
    id: 'candidate-1', full_name: 'Old Name', email: 'old@example.test', phone: '111',
    details: { position: 'Analyst', department: 'Operations' }
  }];
  const writer = setup('management', { rows: store });
  const saved = await writer.api.update('candidate-1', {
    name: 'Updated Name', email: 'new@example.test', phone: '222'
  });
  assert.equal(saved.id, 'candidate-1');
  const updateCall = writer.calls.find(call => call.type === 'update');
  assert.equal(updateCall.table, 'applicants');
  assert.deepEqual(JSON.parse(JSON.stringify(updateCall.query.filters)), [{ column: 'id', value: 'candidate-1' }]);

  const afterReload = setup('management', { rows: store });
  const applicants = await afterReload.api.load();
  assert.equal(applicants[0].id, 'candidate-1');
  assert.equal(applicants[0].name, 'Updated Name');
  assert.equal(applicants[0].email, 'new@example.test');
  assert.equal(applicants[0].phone, '222');
});

test('only active Management and HR Admin can read or create persistent applicants', async () => {
  for (const [role, status] of [
    ['management', 'active'], ['hr_admin', 'active'], ['hr_intern', 'active'],
    ['oic', 'active'], ['hr_admin', 'inactive'], ['hr_admin', 'suspended']
  ]) {
    const harness = setup(role, { status });
    const allowed = status === 'active' && ['management', 'hr_admin'].includes(role);
    if (allowed) {
      await harness.api.load();
      assert.deepEqual(harness.calls.filter(call => call.type === 'select').map(call => call.table), [
        'applicants', 'ats_applications', 'manpower_records', 'departments'
      ], role);
    } else {
      await assert.rejects(async () => harness.api.load(), /active Management or HR Admin/);
      await assert.rejects(async () => harness.api.create({
        name: 'Jordan Lee', position: 'Analyst', department: 'Operations'
      }), /active Management or HR Admin/);
      await assert.rejects(async () => harness.api.update('candidate-1', {
        name: 'Jordan Lee'
      }), /active Management or HR Admin/);
      assert.equal(harness.calls.length, 0, role);
    }
  }
});

test('applicant operations reject a changed session before and after mutations', async () => {
  const beforeMutation = setup('management', { changeSessionOnApplicantSelect: true });
  await assert.rejects(() => beforeMutation.api.create({
    name: 'Jordan Lee', email: 'jordan@example.test', position: 'Analyst', department: 'Operations'
  }), /active session changed during the applicant operation/);
  assert.equal(beforeMutation.calls.some(call => call.type === 'insert'), false);

  const afterMutation = setup('hr_admin', {
    rows: [{ id: 'candidate-1', full_name: 'Old Name', email: 'old@example.test' }],
    changeSessionOnUpdate: true
  });
  await assert.rejects(() => afterMutation.api.update('candidate-1', {
    name: 'Updated Name', email: 'new@example.test'
  }), /active session changed during the applicant operation/);
  assert.equal(afterMutation.rows[0].full_name, 'Updated Name');
  assert.equal(afterMutation.calls.filter(call => call.type === 'update').length, 1);
});

test('the production entry loads the shared applicant service and the ATS route uses it', () => {
  assert.match(entrySource, /<script src="\.\.\/mt-data-service\.js"><\/script>\s*<script src="\.\.\/mt-production-applicants\.js"><\/script>/);
  assert.match(entrySource, /href="\.\.\/frontend only\/styles\.css"/);
  assert.match(appSource, /productionMode && state\.hrAdminManpowerTab === "ATS"[\s\S]*?loadProductionApplicants/);
  assert.match(appSource, /window\.MTProductionApplicants\.create\(/);
  assert.match(appSource, /productionApplicants\.rows\.some\(\(row\) => String\(row\.id\) === savedApplicantId\)/);
  assert.match(appSource, /formElement\.onsubmit = async \(event\) =>/);
  assert.match(appSource, /try \{\s*const created = await window\.MTProductionApplicants\.create/);
  assert.match(appSource, /if \(!await finishIfConfirmed\(\)\)[\s\S]*?Retry list confirmation/);
  assert.match(appSource, /id="hr-admin-applicant-error"[^>]*role="alert"/);
  assert.ok(appSource.indexOf('if (!loaded || !productionApplicants.rows.some((row) => String(row.id) === savedApplicantId)) return false;') <
    appSource.indexOf('closeModal();', appSource.indexOf('const finishIfConfirmed')));
});
