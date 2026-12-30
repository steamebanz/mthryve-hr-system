const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const authSource = read('mt-auth.js');
const accessSource = read('mt-access-control.js');
const componentSource = read('mt-oic-assigned-personnel.js');
const dataServiceSource = read('mt-data-service.js');
const frontendSource = read('frontend only/app.js');
const productionIndex = read('frontend-only/index.html');

function policy() {
  const window = {};
  vm.runInNewContext(authSource, { window });
  return window.MTAuth;
}

function assignedPage(options = {}) {
  const calls = [];
  const user = options.user || { id: 'oic-1', role: 'oic', status: 'active' };
  const host = { innerHTML: '' };
  const assignments = options.assignments || [
    { oic_profile_id: 'oic-1', personnel_profile_id: 'intern-1', active: true, assigned_by: 'hr-1', created_at: '2026-01-01T00:00:00Z' },
    { oic_profile_id: 'oic-1', personnel_profile_id: 'contractor-1', active: true, assigned_by: 'hr-1', created_at: '2026-01-02T00:00:00Z' },
    { oic_profile_id: 'oic-1', personnel_profile_id: 'inactive-assignment', active: false, assigned_by: 'hr-1', created_at: '2026-01-03T00:00:00Z' },
    { oic_profile_id: 'oic-2', personnel_profile_id: 'other-oic-person', active: true, assigned_by: 'hr-1', created_at: '2026-01-04T00:00:00Z' }
  ];
  const profiles = options.profiles || [
    { id: 'intern-1', full_name: 'Assigned Intern', role: 'intern', status: 'active', position: 'Intern', email: 'intern@example.test' },
    { id: 'contractor-1', full_name: 'Assigned Contractor', role: 'independent_contractor', status: 'active', position: 'Artist', email: 'contractor@example.test' },
    { id: 'inactive-assignment', full_name: 'Inactive Assignment', role: 'intern', status: 'active' },
    { id: 'other-oic-person', full_name: 'Other OIC Person', role: 'intern', status: 'active' },
    { id: 'employee-1', full_name: 'Ineligible Employee', role: 'employee', status: 'active' },
    { id: 'inactive-profile', full_name: 'Inactive Profile', role: 'intern', status: 'inactive' }
  ];
  const window = {
    MTAuth: { getUser: () => user },
    MTDataService: {
      async select(table, query) {
        calls.push({ table, query });
        if (options.failTable === table) throw new Error('RLS denied');
        if (options.onSelect) await options.onSelect(table);
        let rows = table === 'oic_personnel_assignments' ? assignments : profiles;
        if (!options.ignoreFilters) {
          rows = rows.filter(row => (query.filters || []).every(filter =>
            filter.operator === 'in' ? filter.value.includes(row[filter.column]) : row[filter.column] === filter.value));
        }
        return { data: rows.map(row => ({ ...row })) };
      }
    }
  };
  const document = {
    getElementById(id) { return id === 'tab-assignedpersonnel-content' ? host : null; }
  };
  vm.runInNewContext(componentSource, { window, document, console: { error() {} }, Set, Array, String, Promise });
  return { api: window.MTOICAssignedPersonnel, calls, host, user };
}

test('OIC gets the Assigned Personnel sidebar route and cannot access Finance', () => {
  const auth = policy();
  const nav = accessSource.match(/\{ id: 'assignedpersonnel', label: 'Assigned Personnel'[^}]*\}/);
  assert.ok(nav);
  assert.equal(auth.canAccess('oic', 'assignedpersonnel'), true);
  for (const role of ['management', 'hr_admin', 'hr_intern', 'independent_contractor', 'intern']) {
    assert.equal(auth.canAccess(role, 'assignedpersonnel'), false, role);
  }
  assert.equal(auth.canAccess('oic', 'finance'), false);
  assert.equal(auth.canAccess('management', 'finance'), true);
  assert.equal(auth.canAccess('hr_admin', 'finance'), true);
});

test('OIC assignments and profiles are restricted to active, eligible linked profiles', async () => {
  const page = assignedPage({ ignoreFilters: true });
  const rows = await page.api.load();
  assert.deepEqual(Array.from(rows, profile => profile.id), ['intern-1', 'contractor-1']);
  const assignmentQuery = page.calls.find(call => call.table === 'oic_personnel_assignments').query;
  assert.equal(assignmentQuery.columns, 'oic_profile_id,personnel_profile_id,active');
  assert.deepEqual(JSON.parse(JSON.stringify(assignmentQuery.filters)), [
    { column: 'oic_profile_id', value: 'oic-1' },
    { column: 'active', value: true }
  ]);
  assert.equal(assignmentQuery.order, undefined);
  const profileQuery = page.calls.find(call => call.table === 'profiles').query;
  assert.deepEqual(JSON.parse(JSON.stringify(profileQuery.filters)), [
    { column: 'id', operator: 'in', value: ['intern-1', 'contractor-1'] },
    { column: 'role', operator: 'in', value: ['intern', 'independent_contractor'] },
    { column: 'status', value: 'active' }
  ]);
});

test('assignment query failures do not trigger unassigned or broad personnel fallbacks', async () => {
  const page = assignedPage({ failTable: 'oic_personnel_assignments' });
  await assert.rejects(page.api.load(), /RLS denied/);
  assert.deepEqual(page.calls.map(call => call.table), ['oic_personnel_assignments']);
});

test('Assigned Personnel renders an empty state and does not render stale cross-session data', async () => {
  const empty = assignedPage({ assignments: [] });
  await empty.api.render();
  assert.match(empty.host.innerHTML, /No active personnel are currently assigned/);

  let release;
  const held = assignedPage({
    onSelect(table) {
      if (table === 'oic_personnel_assignments') return new Promise(resolve => { release = resolve; });
    }
  });
  const pending = held.api.render();
  while (!release) await new Promise(resolve => setImmediate(resolve));
  held.user.id = 'oic-2';
  release();
  await pending;
  assert.deepEqual(held.calls.map(call => call.table), ['oic_personnel_assignments']);
  assert.doesNotMatch(held.host.innerHTML, /Assigned Intern|Assigned Contractor/);
});

test('production Assigned Personnel mounts the authoritative helper used by OIC OJT views', async () => {
  const page = assignedPage();
  const target = { innerHTML: '' };
  assert.equal(page.api.mount(target), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.match(target.innerHTML, /Assigned Intern/);
  assert.match(target.innerHTML, /Assigned Contractor/);
  const assignmentQuery = page.calls.find(call => call.table === 'oic_personnel_assignments').query;
  assert.equal(assignmentQuery.filters[0].column, 'oic_profile_id');
  assert.equal(assignmentQuery.filters[0].value, page.user.id);
  assert.match(frontendSource, /productionOicAssignedPage = productionMode && state\.page === "assignedpersonnel" && state\.role === "oic"/);
  assert.match(frontendSource, /window\.MTOICAssignedPersonnel\.mount\(assignedHost\)/);
  assert.ok(productionIndex.indexOf('../mt-data-service.js') < productionIndex.indexOf('../mt-oic-assigned-personnel.js'));
  assert.ok(productionIndex.indexOf('../mt-oic-assigned-personnel.js') < productionIndex.indexOf('../frontend only/app.js'));
});

test('OIC module restrictions preserve other role workspaces', () => {
  const auth = policy();
  assert.equal(auth.canAccess('oic', 'documents'), false);
  assert.equal(auth.canAccess('oic', 'timetracking'), false);
  for (const role of ['management', 'hr_admin', 'intern']) {
    assert.equal(auth.canAccess(role, 'documents'), true, role);
    assert.equal(auth.canAccess(role, 'timetracking'), true, role);
  }
  assert.equal(auth.canAccess('hr_intern', 'documents'), false);
  assert.equal(auth.canAccess('hr_intern', 'timetracking'), true);
  assert.equal(auth.canAccess('independent_contractor', 'documents'), true);
  assert.equal(auth.canAccess('independent_contractor', 'timetracking'), true);
  for (const role of ['management', 'hr_admin', 'hr_intern', 'independent_contractor', 'intern']) {
    assert.equal(auth.canAccess(role, 'finance'), !['independent_contractor', 'intern'].includes(role), role);
  }
});

test('MTDataService permits the assignment table while retaining access checks', () => {
  let listener;
  const window = {
    MTAuth: {
      onAuthStateChange(fn) { listener = fn; fn({ initialized: true, user: { id: 'oic-1', role: 'oic', status: 'active' } }); }
    }
  };
  const from = table => {
    const query = {
      select() { return query; },
      eq() { return query; },
      then(resolve, reject) { return Promise.resolve({ data: [{ table }], error: null }).then(resolve, reject); }
    };
    return query;
  };
  vm.runInNewContext(dataServiceSource, { window, Error, Number, Object, Array, Promise });
  window.MTDataService.registerClient({ from, rpc() {} });
  return window.MTDataService.select('oic_personnel_assignments', { filters: [{ column: 'oic_profile_id', value: 'oic-1' }] })
    .then(result => assert.equal(result.data[0].table, 'oic_personnel_assignments'))
    .then(() => {
      listener({ initialized: true, user: null });
      assert.throws(() => window.MTDataService.select('oic_personnel_assignments', { filters: [{ column: 'oic_profile_id', value: 'oic-1' }] }), /active authenticated session/);
    });
});
