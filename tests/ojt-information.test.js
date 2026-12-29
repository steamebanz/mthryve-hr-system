const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'ojt-information.js'), 'utf8');

function createPage({ ignoreApplicationFilters = false, user = { id: 'intern-1', role: 'intern', status: 'active', fullName: 'Test Intern', email: 'intern@example.test' }, rows, provider = 'supabase' } = {}) {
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
      }
    }
  };
  vm.runInNewContext(source, {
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
  return { calls, events, host, user, settle, selectSection };
}

test('Intern OJT progress is limited to the signed-in profile and excludes management sections', async () => {
  const page = createPage();
  await page.settle();
  const applicationQuery = page.calls.find(call => call.table === 'ojt_applications');
  assert.deepEqual(JSON.parse(JSON.stringify(applicationQuery.options.filters)), [
    { column: 'profile_id', value: 'intern-1' }
  ]);
  assert.equal(page.calls.some(call => ['ojt_masterlist', 'ojt_onboarding_records', 'ojt_onboarding_templates'].includes(call.table)), false);
  assert.match(page.host.innerHTML, /My OJT Progress/);
  assert.match(page.host.innerHTML, /My School/);
  assert.match(page.host.innerHTML, /School endorsement/);
  assert.doesNotMatch(page.host.innerHTML, /OJT Applications|OJT Masterlist|Onboarding/);
  assert.doesNotMatch(page.host.innerHTML, /Other School|Other Course|APP-2/);

  const fakeSection = { dataset: { section: 'onboarding' } };
  page.events.click({
    target: {
      closest(selector) { return selector === '[data-section]' ? fakeSection : null; },
      matches() { return false; }
    }
  });
  await page.settle();
  assert.equal(page.calls.some(call => ['ojt_masterlist', 'ojt_onboarding_records'].includes(call.table)), false);
  assert.match(page.host.innerHTML, /My OJT Progress/);
});

test('Intern OJT query fails closed if the service returns another profile', async () => {
  const page = createPage({ ignoreApplicationFilters: true });
  await page.settle();
  assert.match(page.host.innerHTML, /outside the signed-in Intern profile/);
  assert.doesNotMatch(page.host.innerHTML, /Other School|Other Course|APP-2/);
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
