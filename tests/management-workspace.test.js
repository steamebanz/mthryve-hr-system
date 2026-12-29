const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const appSource = fs.readFileSync(path.join(root, 'frontend only', 'app.js'), 'utf8');
const mockSource = fs.readFileSync(path.join(root, 'frontend only', 'mock-data.js'), 'utf8');

function sourceBetween(start, end) {
  const first = appSource.indexOf(start);
  const last = appSource.indexOf(end, first);
  assert.notEqual(first, -1, start);
  assert.notEqual(last, -1, end);
  return appSource.slice(first, last);
}

function demo() {
  const window = {};
  vm.runInNewContext(mockSource, { window, console });
  return window;
}

test('Management navigation includes existing administrative workspaces and keeps History', () => {
  const nav = sourceBetween('const management = [', 'const contractor = [');
  for (const page of ['hr','ojt','manpower','documents','reports','time','finance']) {
    assert.match(nav, new RegExp('\\["' + page + '"'));
  }
  assert.match(sourceBetween('const common = [', 'const management = ['), /\["history","History"/);
  assert.match(sourceBetween('let items = common;', 'if (role === "hr_admin") items = ['), /role === "management".*common\.concat\(management\)/s);
});

test('Management dashboard totals derive from seeded workforce and operational records', () => {
  const dashboard = sourceBetween('function dashboard()', 'function profile()');
  for (const key of ['employees','requests','requisitions','applicants','ojt','attendance','contracts','certificates','finance','footprints','events']) {
    assert.match(dashboard, new RegExp('state\\.data\\.' + key));
  }
  assert.doesNotMatch(dashboard, /69,000/);
});

test('Management uses existing authorized personnel, ATS, OJT, documents, reports, attendance, calendar and announcement flows', () => {
  assert.match(sourceBetween('function hrAdmin()', 'function bindHrAdminSearch('), /state\.role === "hr_admin" \|\| state\.role === "management"/);
  assert.match(sourceBetween('function viewHrAdminPerson(id)', 'function editHrAdminPerson(id)'), /#modal-root \[data-hr-personnel-edit\]/);
  assert.match(sourceBetween('function viewHrAdminPerson(id)', 'function editHrAdminPerson(id)'), /if \(edit\) edit\.onclick = \(\) => editHrAdminPerson\(id\)/);
  for (const [fn, next, delegated] of [
    ['function manpower()', 'function hrAdminManpower()', 'hrAdminManpower'],
    ['function ojt()', 'function hrInternOjtInfo()', 'hrAdminOjt'],
    ['function documents()', 'function hrAdminDocuments()', 'hrAdminDocuments'],
    ['function reports()', 'function hrAdminReports()', 'hrAdminReports'],
    ['function timeTracking()', 'function hrAdminTimeTracking()', 'hrAdminTimeTracking'],
    ['function calendar()', 'function hrAdminCalendar()', 'hrAdminCalendar'],
    ['function announcements()', 'function hrAdminAnnouncements()', 'hrAdminAnnouncements']
  ]) {
    assert.match(sourceBetween(fn, next), new RegExp('state\\.role === "management"[^\\n]*' + delegated));
  }
  assert.match(sourceBetween('function render()', '$("role-switcher").onchange'), /state\.role === "oic" && !window\.MTOICDemoHelpers\.isPageAllowed/);
  assert.match(sourceBetween('function render()', '$("role-switcher").onchange'), /state\.role === "hr_admin" && !window\.MTHRAdminDemoHelpers\.allowedPages/);
});

test('Management finance search, filters, editing, validation, publication and persistence are wired', () => {
  const finance = sourceBetween('function managementFinance()', 'function editManagementFinance(');
  const editor = sourceBetween('function editManagementFinance(', 'function hrInternFinance()');
  const create = sourceBetween('function createFinance()', 'function render()');
  assert.match(finance, /bindHrAdminSearch\("management-finance-search", "managementFinanceSearch"\)/);
  assert.match(finance, /management-finance-status/);
  assert.match(finance, /row\.status = "Published"/);
  assert.match(finance, /saveDemo\(\)/);
  assert.match(editor, /data-close-modal/);
  assert.match(editor, /valid non-negative amount/);
  assert.match(editor, /saveDemo\(\)/);
  assert.match(create, /valid non-negative amount/);
  assert.match(create, /status:"Draft"/);
  assert.match(create, /saveDemo\(\)/);
});

test('Management attendance editing is role-gated, validates chronological times, and recalculates hours', () => {
  const attendance = sourceBetween('function hrAdminTimeTracking()', 'function footprints()');
  const editor = sourceBetween('function editManagementAttendance(index)', 'function footprints()');
  assert.match(attendance, /const editable = state\.role === "management"/);
  assert.match(attendance, /data-management-attendance-edit/);
  assert.match(editor, /state\.role !== "management"/);
  assert.match(editor, /Time Out must be later than Time In/);
  assert.match(editor, /calculateDemoAttendanceHours/);
  assert.match(editor, /row\.sod/);
  assert.match(editor, /row\.eod/);
  assert.match(editor, /saveDemo\(\)/);
});

test('Management controls remain separate from HR Admin finance and other role access policies', () => {
  const finance = sourceBetween('function finance()', 'function hrAdminFinance()');
  assert.match(finance, /state\.role === "management"\) return managementFinance\(\)/);
  const hrFinance = sourceBetween('function hrAdminFinance()', 'function managementFinance()');
  assert.doesNotMatch(hrFinance, /id="create-finance"|data-management-finance-publish/);
  const { MTInternHelpers, MTContractorHelpers, MTHRInternHelpers, MTHRAdminDemoHelpers, MTOICDemoHelpers } = demo();
  assert.ok(MTInternHelpers.allowedPages('intern').includes('documents'));
  assert.ok(MTContractorHelpers.allowedPages().includes('attendance'));
  assert.ok(MTHRInternHelpers.allowedPages().includes('ojt-applications'));
  assert.ok(MTHRAdminDemoHelpers.allowedPages().includes('finance'));
  assert.equal(MTOICDemoHelpers.isPageAllowed('finance'), false);
});

test('OIC personnel search updates scoped rows in place without replacing the input', () => {
  const list = sourceBetween('function oicAssignedPersonnelPage()', 'function viewOicPersonnel(');
  assert.match(list, /const assigned = getOicAssignedPersonnel\(\)/);
  assert.match(list, /data-oic-search=/);
  assert.match(list, /row\.hidden = !row\.dataset\.oicSearch\.includes\(value\)/);
  assert.match(list, /oic-personnel-no-results/);
  const inputHandler = list.slice(list.indexOf('search.oninput ='), list.indexOf('document.querySelectorAll("[data-oic-personnel-detail]")'));
  assert.doesNotMatch(inputHandler, /render\(\)/);
  const { MTOICDemoHelpers, MOCK_DATA } = demo();
  const assigned = MTOICDemoHelpers.assignedPersonnel(MOCK_DATA, 'demo-oic-1');
  const matches = term => Array.from(assigned).filter(person =>
    [person.name,person.role,person.department,person.position,person.email].join(' ').toLowerCase().includes(term.toLowerCase()));
  assert.deepEqual(matches('John Mark').map(person => person.id), []);
  assert.deepEqual(matches('Samantha Nicole').map(person => person.id), ['INT-001']);
});
