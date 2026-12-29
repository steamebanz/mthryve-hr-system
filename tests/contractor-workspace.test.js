const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const authSource = fs.readFileSync(path.join(root, 'mt-auth.js'), 'utf8');
const accessSource = fs.readFileSync(path.join(root, 'mt-access-control.js'), 'utf8');

function accessPolicy() {
  const window = {};
  vm.runInNewContext(authSource, { window });
  return window.MTAuth;
}

function expectedNav() {
  const window = {
    addEventListener() {}
  };
  vm.runInNewContext(authSource, { window });
  const document = {
    readyState: 'loading',
    addEventListener() {}
  };
  const instrumented = accessSource.replace(
    '  function navSignature(nav) {',
    '  window.__testExpectedNav = expectedNav;\n  function navSignature(nav) {'
  );
  vm.runInNewContext(instrumented, { window, document, console: { error() {} } });
  return window.__testExpectedNav;
}

test('Independent Contractor navigation matches the approved workspace', () => {
  const auth = accessPolicy();
  const nav = expectedNav();
  assert.deepEqual(Array.from(nav({ role: 'independent_contractor' }), item => [item.id, item.label]), [
    ['dashboard', 'Dashboard'],
    ['eprofile', 'My Profile'],
    ['timetracking', 'Time Tracking'],
    ['documents', 'My Documents'],
    ['requests', 'My Requests & History'],
    ['hub', 'Announcements & Notifications']
  ]);
  assert.equal(auth.canAccess('independent_contractor', 'dashboard'), true);
  assert.equal(auth.canAccess('independent_contractor', 'finance'), false);
  assert.equal(auth.canAccess('management', 'finance'), true);
  assert.equal(auth.canAccess('hr_admin', 'finance'), true);
  assert.equal(auth.canAccess('hr_intern', 'finance'), true);
});

test('HR Intern is excluded from Documents while retaining other authorized navigation', () => {
  const auth = accessPolicy();
  const nav = expectedNav();
  const ids = Array.from(nav({ role: 'hr_intern' }), item => item.id);
  assert.equal(ids.includes('documents'), false);
  for (const page of ['requests', 'hr', 'ojt', 'manpowerats', 'reports', 'finance']) {
    assert.equal(auth.canAccess('hr_intern', page), true, page);
  }
});

test('General Intern navigation is limited to the approved personal workspace', () => {
  const auth = accessPolicy();
  const nav = expectedNav();
  assert.deepEqual(Array.from(nav({ role: 'intern' }), item => [item.id, item.label]), [
    ['dashboard', 'Dashboard'],
    ['eprofile', 'My Profile'],
    ['ojt', 'My OJT Progress'],
    ['timetracking', 'Time Tracking / Rendered Hours'],
    ['documents', 'My Requirements & Documents'],
    ['requests', 'My Requests & History'],
    ['history', 'History'],
    ['hub', 'Announcements & Notifications']
  ]);
  assert.equal(auth.canAccess('intern', 'dashboard'), true);
  assert.equal(auth.canAccess('intern', 'finance'), false);
  assert.equal(auth.canAccess('intern', 'schedule'), false);
  for (const role of ['management', 'hr_admin', 'hr_intern']) {
    assert.equal(auth.canAccess(role, 'finance'), true, role);
  }
  assert.equal(auth.canAccess('oic', 'assignedpersonnel'), true);
  assert.equal(auth.canAccess('independent_contractor', 'finance'), false);
});

test('Independent Contractor Dashboard is isolated without changing OIC navigation or Profile landing', () => {
  const auth = accessPolicy();
  const nav = expectedNav();
  assert.equal(auth.canAccess('management', 'dashboard'), false);
  assert.equal(auth.canAccess('oic', 'dashboard'), false);
  assert.deepEqual(Array.from(nav({ role: 'oic' }), item => item.id), [
    'eprofile', 'assignedpersonnel', 'requests', 'history', 'schedule', 'hub'
  ]);
  assert.match(accessSource, /var DEFAULT_PAGE = 'eprofile';/);
});
