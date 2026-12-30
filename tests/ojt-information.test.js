const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'ojt-information.js'), 'utf8');
const appSource = fs.readFileSync(path.join(__dirname, '..', 'frontend only', 'app.js'), 'utf8');
const entrySource = fs.readFileSync(path.join(__dirname, '..', 'frontend-only', 'index.html'), 'utf8');
const marker = "  if (document.readyState === 'loading')";
const instrumentedSource = source.replace(marker, `  window.__ojtTest = {
    load: loadProductionData,
    submitApplication: submitProductionApplication,
    submitForm: submitProductionForm,
    setModalId: function (id) { currentModalRecordId = id; }
  };
${marker}`);

function createPage({ ignoreApplicationFilters = false, user = { id: 'intern-1', role: 'intern', status: 'active', fullName: 'Test Intern', email: 'intern@example.test' }, rows, provider = 'supabase', failMutation = '' } = {}) {
  rows = rows || {
    ojt_applications: [
      { id: 'app-mine', profile_id: 'intern-1', application_reference: 'APP-1', status: 'Active',
        application_date: '2026-01-01', school: 'My School', course: 'My Course', required_hours: 480,
        target_date: '2026-12-01', school_requirements: 'Submit weekly reports' },
      { id: 'app-other', profile_id: 'other-intern', application_reference: 'APP-2', status: 'Active',
        application_date: '2026-01-02', school: 'Other School', course: 'Other Course', required_hours: 500 }
    ],
    ojt_application_documents: [
      { id: 'doc-mine', application_id: 'app-mine', document_name: 'School endorsement', status: 'submitted' }
    ]
  };
  const calls = [];
  const events = {};
  const host = {
    id: 'tab-ojt-content',
    innerHTML: '',
    addEventListener(name, listener) { events[name] = listener; }
  };
  const main = { appendChild() {} };
  let domReady;
  const document = {
    readyState: 'loading',
    body: { appendChild() {} },
    getElementById(id) { return id === 'tab-ojt-content' ? host : null; },
    querySelector(selector) { return selector === 'main' ? main : null; },
    querySelectorAll() { return []; },
    createElement() { return { setAttribute() {}, classList: { add() {}, remove() {} } }; },
    addEventListener(name, listener) { if (name === 'DOMContentLoaded') domReady = listener; }
  };
  const window = {
    addEventListener() {},
    MTAuth: {
      getUser: () => user,
      providerName: () => provider,
      onAuthStateChange(listener) { listener({ initialized: true, user }); }
    },
    MTDataService: {
      select(table, options) {
        calls.push({ table, options });
        let result = rows[table] || [];
        if (options.filters && !(ignoreApplicationFilters && table === 'ojt_applications')) {
          result = result.filter(row => options.filters.every(filter =>
            filter.operator === 'in' ? filter.value.includes(row[filter.column]) : row[filter.column] === filter.value));
        }
        return Promise.resolve({ data: result });
      },
      update(table, values, options) {
        calls.push({ table, values, options, type: 'update' });
        if (failMutation === 'update:' + table) return Promise.reject(new Error('Synthetic update failure'));
        const selected = (rows[table] || []).filter(row =>
          (options.filters || []).every(filter => row[filter.column] === filter.value));
        selected.forEach(row => Object.assign(row, values));
        return Promise.resolve({ data: selected.map(row => ({ id: row.id, ...row })) });
      },
      insert(table, values) {
        calls.push({ table, values, type: 'insert' });
        if (failMutation === 'insert:' + table) return Promise.reject(new Error('Synthetic insert failure'));
        const inserted = values.map((value, index) => ({ id: 'history-' + (rows[table] || []).length + '-' + index, ...value }));
        rows[table] = (rows[table] || []).concat(inserted);
        return Promise.resolve({ data: inserted });
      },
      rpc(name, args) {
        calls.push({ name, args, type: 'rpc' });
        if (failMutation === 'rpc:' + name) return Promise.reject(new Error('Synthetic RPC failure'));
        if (name === 'save_ojt_application') {
          const created = {
            id: 'app-created', application_reference: 'APP-CREATED',
            applicant_id: 'applicant-created', profile_id: null,
            department_id: args.payload.department_id, school: args.payload.school, course: args.payload.course,
            year_level: args.payload.year_level, application_date: args.payload.date_applied,
            expected_start_date: args.payload.expected_start_date, expected_end_date: args.payload.expected_end_date,
            status: args.payload.status, required_hours: args.payload.required_hours,
            school_requirements: args.payload.school_requirements, target_date: args.payload.target_date
          };
          rows.ojt_applications.push(created);
          rows.applicants.push({
            id: 'applicant-created', full_name: args.payload.full_name,
            email: args.payload.email, phone: args.payload.phone_number,
            details: { address: args.payload.current_address }
          });
          return Promise.resolve({ data: { id: created.id, application_reference: created.application_reference } });
        }
        return Promise.resolve({ data: null });
      }
    }
  };
  vm.runInNewContext(instrumentedSource, {
    window, document, location: { hash: '#/ojt-information' },
    localStorage: { getItem() { return null; }, setItem() {} },
    console: { error() {} }, setTimeout, clearTimeout, Promise, Date, Number, Object, Array, String, Math
  });
  domReady();
  const settle = async () => {
    await new Promise(resolve => setImmediate(resolve));
    await new Promise(resolve => setImmediate(resolve));
  };
  const selectSection = section => events.click({
    target: {
      closest(selector) { return selector === '[data-section]' ? { dataset: { section } } : null; },
      matches() { return false; }
    }
  });
  return { calls, events, host, user, settle, selectSection, window };
}

test('General Intern cannot mount or retrieve the HR OJT Applications module', async () => {
  const page = createPage();
  await page.settle();
  const pageHost = { innerHTML: '', addEventListener() {} };
  assert.equal(page.window.MTOjtInformation.mount(pageHost, 'applications'), false);
  assert.equal(await page.window.__ojtTest.load(), false);
  await page.settle();
  assert.equal(page.calls.length, 0);
  assert.equal(pageHost.innerHTML, '');
  assert.match(appSource, /productionOjtPage = productionMode && \([\s\S]*?\["management","hr_admin","hr_intern"\]\.includes\(state\.role\)[\s\S]*?state\.page === "ojt"[\s\S]*?state\.role === "hr_intern" && \["ojt-info","ojt-applications","ojt-masterlist","onboarding"\]\.includes\(state\.page\)/);
  assert.doesNotMatch(appSource, /state\.role === "intern" && state\.page === "ojt-applications"/);
  assert.match(source, /return !!user && \['management', 'hr_admin', 'hr_intern'\]\.indexOf\(user\.role\) >= 0/);
});

test('General Intern My OJT Progress remains on its separate self-service route', () => {
  const page = createPage();
  assert.match(appSource, /state\.page === "ojt" && state\.role === "intern"/);
  assert.match(appSource, /window\.MTTimeFootprints\.mount\(timeHost, state\.page === "ojt" \? "hours" : "time"\)/);
  assert.match(appSource, /\["ojt","My OJT Progress","⌁"\]/);
  assert.match(appSource, /\["history","History","◷"\]/);
  assert.match(entrySource, /mt-data-service\.js[\s\S]*ojt-information\.js[\s\S]*frontend only\/app\.js/);
  assert.equal(page.calls.length, 0);
});

test('authorized HR OJT application creation persists and is visible after a fresh session load', async () => {
  const rows = {
    ojt_applications: [],
    ojt_application_documents: [],
    ojt_application_history: [],
    applicants: [],
    departments: [{ id: 'dept-1', name: 'Operations' }]
  };
  const page = createPage({
    user: { id: 'hr-1', role: 'hr_admin', status: 'active', fullName: 'HR Admin' },
    rows
  });
  await page.settle();
  const submit = { disabled: false, textContent: 'Create', dataset: {} };
  const form = { querySelector() { return submit; }, isConnected: false };
  await page.window.__ojtTest.submitApplication(form, {
    fullName: 'Applicant One', email: 'applicant@example.test', phone: '123',
    school: 'School A', course: 'Course A', departmentId: 'dept-1',
    dateApplied: '2026-12-30', targetDate: '2027-01-30', status: 'Pending',
    requiredHours: '480', schoolRequirements: 'Endorsement'
  });
  assert.equal(rows.ojt_applications.length, 1);
  assert.equal(rows.ojt_applications[0].id, 'app-created');
  assert.equal(rows.ojt_applications[0].applicant_id, 'applicant-created');

  const freshLogin = createPage({
    user: { id: 'hr-1', role: 'hr_admin', status: 'active', fullName: 'HR Admin' },
    rows
  });
  await freshLogin.settle();
  assert.match(freshLogin.host.innerHTML, /Applicant One/);
  assert.match(freshLogin.host.innerHTML, /School A/);
  assert.equal(freshLogin.calls.some(call => call.table === 'ojt_applications'), true);
});

test('authorized HR application edits persist through stable application and applicant IDs', async () => {
  const rows = {
    ojt_applications: [{
      id: 'application-1', applicant_id: 'applicant-1', profile_id: null, department_id: 'dept-1',
      application_reference: 'APP-1', status: 'Active', application_date: '2026-01-01',
      school: 'Old School', course: 'Old Course', required_hours: 480, school_requirements: 'Old requirements'
    }],
    applicants: [{
      id: 'applicant-1', full_name: 'Old Name', email: 'old@example.test', phone: '111',
      details: { address: 'Old address' }
    }],
    departments: [{ id: 'dept-1', name: 'Operations' }],
    ojt_application_documents: [],
    ojt_application_history: []
  };
  const user = { id: 'hr-1', role: 'management', status: 'active', fullName: 'Manager' };
  const page = createPage({ user, rows });
  await page.settle();
  page.window.__ojtTest.setModalId('application-1');
  const submit = { disabled: false, textContent: 'Save', dataset: {} };
  const form = { querySelector() { return submit; }, isConnected: false };
  await page.window.__ojtTest.submitForm(form, 'ojtEditForm', {
    status: 'Active', fullName: 'Updated Name', email: 'updated@example.test', phone: '222',
    address: 'New address', school: 'New School', course: 'New Course', department: 'dept-1',
    requiredHours: '500', schoolRequirements: 'Updated requirements',
    dateApplied: '2026-01-02', targetDate: '2027-02-01',
    expectedStartDate: '2027-01-10', expectedEndDate: '2027-06-10', yearLevel: '4'
  });
  assert.equal(rows.ojt_applications[0].id, 'application-1');
  assert.equal(rows.ojt_applications[0].school, 'New School');
  assert.equal(rows.ojt_applications[0].required_hours, 500);
  assert.equal(rows.applicants[0].id, 'applicant-1');
  assert.equal(rows.applicants[0].full_name, 'Updated Name');

  const freshLogin = createPage({ user, rows });
  await freshLogin.settle();
  assert.match(freshLogin.host.innerHTML, /Updated Name/);
  assert.match(freshLogin.host.innerHTML, /New School/);
  assert.doesNotMatch(freshLogin.host.innerHTML, /Old Name|Old School/);
});

function tableHeaders(html) {
  const head = html.match(/<thead>[\s\S]*?<\/thead>/)[0];
  return Array.from(head.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g), match =>
    match[1].replace(/<[^>]*>/g, '').replace(/\s*[↑↓]$/, '').trim());
}

function tableRows(html) {
  const body = html.match(/<tbody>[\s\S]*?<\/tbody>/)[0];
  return Array.from(body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g), row =>
    Array.from(row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g), cell =>
      cell[1].replace(/<[^>]*>/g, '').trim()));
}

test('Management Masterlist renders stored IDs first, with a fallback for null and empty IDs', async () => {
  const rows = { ojt_masterlist: [
    { id: 'master-1', application_id: 'app-1', intern_id: 'CR-002', name: 'Alice', email_address: 'alice@example.test',
      university: 'University A', course_taking: 'Course A', year_level: '3', status: 'Active' },
    { id: 'master-2', intern_id: null, name: 'Bob', status: 'For Start', profile_id: 'profile-2' },
    { id: 'master-3', intern_id: '', name: 'Cara', status: 'Completed' },
    { id: 'master-4', intern_id: 'IT099', name: 'Pending Person', status: 'Pending' }
  ], profiles: [{ id: 'profile-2', full_name: 'Bob' }] };
  const page = createPage({ user: { id: 'manager-1', role: 'management' }, rows });
  await page.settle();
  page.selectSection('masterlist');
  await page.settle();

  assert.deepEqual(tableHeaders(page.host.innerHTML), [
    'Intern ID', 'Name', 'Email', 'University', 'Course', 'Year Level', 'Status', 'Actions'
  ]);
  const rendered = tableRows(page.host.innerHTML);
  assert.deepEqual(rendered[0], ['CR-002', 'Alice', 'alice@example.test', 'University A', 'Course A', '3', 'Active', 'Link Account']);
  assert.deepEqual(rendered[1].slice(0, 2), ['—', 'Bob']);
  assert.deepEqual(rendered[2].slice(0, 2), ['—', 'Cara']);
  assert.equal(rendered.length, 3);
  assert.doesNotMatch(page.host.innerHTML, /app-1|Pending Person/);
  const queries = page.calls.filter(call => call.table === 'ojt_masterlist');
  assert.equal(queries.length, 1);
  assert.match(queries[0].options.columns, /\bintern_id\b/);
});

test('linked OJT application and Masterlist names refresh by profile ID', async () => {
  const rows = {
    ojt_applications: [{
      id: 'app-linked', profile_id: 'profile-1', applicant_id: 'applicant-1',
      application_reference: 'APP-1', status: 'Active', application_date: '2026-01-01',
      required_hours: 480, school: 'School A', course: 'Course A'
    }],
    applicants: [{ id: 'applicant-1', full_name: 'Stale Applicant Name', email: 'stale@example.test' }],
    profiles: [{ id: 'profile-1', full_name: 'Current Profile Name', email: 'current@example.test' }],
    ojt_application_documents: [],
    ojt_application_history: [],
    ojt_masterlist: [{ id: 'master-1', profile_id: 'profile-1', name: 'Stale Masterlist Name', status: 'Active' }]
  };
  const page = createPage({ user: { id: 'manager-1', role: 'management' }, rows });
  await page.settle();
  assert.match(page.host.innerHTML, /Current Profile Name/);
  assert.match(page.host.innerHTML, /current@example\.test/);
  assert.doesNotMatch(page.host.innerHTML, /Stale Applicant Name/);
  assert.doesNotMatch(page.host.innerHTML, /stale@example\.test/);
  const applicationProfileQuery = page.calls.find(call =>
    call.table === 'profiles' && call.options.columns === 'id,full_name,email');
  assert.deepEqual(JSON.parse(JSON.stringify(applicationProfileQuery.options.filters)), [
    { column: 'id', operator: 'in', value: ['profile-1'] }
  ]);

  page.selectSection('masterlist');
  await page.settle();
  assert.deepEqual(tableRows(page.host.innerHTML)[0].slice(0, 2), ['—', 'Current Profile Name']);
  assert.doesNotMatch(page.host.innerHTML, /Stale Masterlist Name/);
});

test('Revisiting Masterlist reloads newly synchronized Active records through the existing query', async () => {
  const rows = { ojt_masterlist: [
    { id: 'existing', intern_id: 'IT001', name: 'Existing Intern', status: 'Active' }
  ] };
  const page = createPage({ user: { id: 'manager-1', role: 'management' }, rows });
  await page.settle();
  page.selectSection('masterlist');
  await page.settle();
  rows.ojt_masterlist.push({ id: 'new', intern_id: null, name: 'New Intern', status: 'Active' });
  page.selectSection('applications');
  page.selectSection('masterlist');
  await page.settle();

  assert.deepEqual(tableRows(page.host.innerHTML).map(row => row.slice(0, 2)), [
    ['IT001', 'Existing Intern'], ['—', 'New Intern']
  ]);
  assert.equal(page.calls.filter(call => call.table === 'ojt_masterlist').length, 2);
});

test('Masterlist empty state spans the eight production columns', async () => {
  const page = createPage({ user: { id: 'manager-1', role: 'management' }, rows: {} });
  await page.settle();
  page.selectSection('masterlist');
  await page.settle();
  assert.match(page.host.innerHTML, /<td colspan="8"[^>]*>[\s\S]*?No OJT records found\.[\s\S]*?<\/td>/);
});

test('Demo Masterlist also puts Intern ID before the name without dropping its other columns', async () => {
  const page = createPage({ user: { id: 'manager-1', role: 'management' }, provider: 'demo' });
  page.selectSection('masterlist');
  assert.deepEqual(tableHeaders(page.host.innerHTML).slice(0, 4), ['Intern ID', 'Full Name', 'OJT ID', 'Email']);
  assert.equal(tableRows(page.host.innerHTML)[0][0], '—');
});

test('OJT textarea renderers use fixed-size controls', () => {
  const openings = source.match(/<textarea\b[\s\S]*?>/g);
  assert.equal(openings.length, 2);
  openings.forEach(opening => assert.match(opening, /style="resize:none"/));
});
