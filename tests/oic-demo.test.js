const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const mockSource = fs.readFileSync(path.join(root, 'frontend only', 'mock-data.js'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'frontend only', 'app.js'), 'utf8');

function demo() {
  const window = {};
  vm.runInNewContext(mockSource, { window, console });
  return window;
}

function section(start, end) {
  const first = appSource.indexOf(start);
  const last = appSource.indexOf(end, first);
  assert.notEqual(first, -1, start);
  assert.notEqual(last, -1, end);
  return appSource.slice(first, last);
}

test('OIC assignment fixtures use stable personnel IDs and distinguish a second OIC', () => {
  const window = demo();
  const helpers = window.MTOICDemoHelpers;
  const accountId = window.MTDemoAccounts.accountId('oic');
  const assigned = helpers.assignedPersonnel(window.MOCK_DATA, accountId);
  assert.deepEqual(Array.from(assigned, person => person.id), ['INT-001', 'IC-001']);
  assert.deepEqual(
    Array.from(helpers.assignedPersonnel(window.MOCK_DATA, 'demo-oic-2'), person => person.id),
    ['INT-002']
  );
  assert.equal(assigned.some(person => person.id === 'INT-002'), false);
});

test('only active assigned interns and independent contractors are eligible', () => {
  const { MTOICDemoHelpers } = demo();
  const data = {
    oic_personnel_assignments: [
      { oic_profile_id: 'oic-a', personnel_profile_id: 'intern', active: true },
      { oic_profile_id: 'oic-a', personnel_profile_id: 'inactive', active: true },
      { oic_profile_id: 'oic-a', personnel_profile_id: 'employee', active: true },
      { oic_profile_id: 'oic-a', personnel_profile_id: 'removed', active: false }
    ],
    employees: [
      { id: 'intern', name: 'Assigned Intern', role: 'Intern', status: 'Active' },
      { id: 'inactive', name: 'Inactive Intern', role: 'Intern', status: 'Inactive' },
      { id: 'employee', name: 'Assigned Employee', role: 'Employee', status: 'Active' },
      { id: 'removed', name: 'Inactive Assignment', role: 'Independent Contractor', status: 'Active' }
    ]
  };
  assert.deepEqual(Array.from(MTOICDemoHelpers.assignedPersonnel(data, 'oic-a'), person => person.id), ['intern']);
  assert.deepEqual(Array.from(MTOICDemoHelpers.assignedPersonnel(data, '')), []);
});

test('personnel search is applied only after assignment scoping', () => {
  const { MTOICDemoHelpers, MOCK_DATA } = demo();
  const assigned = MTOICDemoHelpers.assignedPersonnel(MOCK_DATA, 'demo-oic-1');
  const search = term => assigned.filter(person =>
    [person.name, person.role, person.department, person.position, person.email].join(' ').toLowerCase().includes(term.toLowerCase()));
  assert.deepEqual(Array.from(search('samantha'), person => person.id), ['INT-001']);
  assert.deepEqual(Array.from(search('john'), person => person.id), []);
  const list = section('function oicAssignedPersonnelPage()', 'function viewOicPersonnel(');
  assert.match(list, /assigned\.filter/);
  assert.match(list, /data-oic-personnel-detail/);
});

test('OIC dashboard and activity counts are derived from assigned personnel only', () => {
  const dashboard = section('if (state.role === "oic") {', '    const content = state.role === "intern"');
  assert.match(dashboard, /getOicAssignedPersonnel\(\)/);
  assert.match(dashboard, /oicAssignedRecords\(state\.data\.attendance/);
  assert.match(dashboard, /oicAssignedRecords\(state\.data\.ojt/);
  assert.match(dashboard, /oicRequests\(\)/);
  assert.match(dashboard, /oicAssignedRecords\(state\.data\.footprints/);
  assert.doesNotMatch(dashboard, /state\.data\.employees\.length|state\.data\.applicants\.length/);
});

test('attendance and OJT data are filtered by stable assignment membership before display', () => {
  const { MTOICDemoHelpers, MOCK_DATA } = demo();
  const assigned = MTOICDemoHelpers.assignedPersonnel(MOCK_DATA, 'demo-oic-1');
  const attendance = MTOICDemoHelpers.assignedRecords(MOCK_DATA.attendance, assigned, 'name');
  const ojt = MTOICDemoHelpers.assignedRecords(MOCK_DATA.ojt, assigned, 'name');
  assert.deepEqual(Array.from(attendance, row => row.name), ['Samantha Nicole']);
  assert.deepEqual(Array.from(ojt, row => row.name), ['Samantha Nicole']);
  const time = section('function timeTracking()', 'function hrAdminTimeTracking()');
  assert.match(time, /oicAssignedRecords\(state\.data\.attendance/);
  const oicOjt = section('function oicOjt()', 'function ojt()');
  assert.match(oicOjt, /oicAssignedRecords\(state\.data\.ojt/);
});

test('assigned requests include assigned users and the OIC account but exclude other records', () => {
  const { MTOICDemoHelpers, MOCK_DATA } = demo();
  const assigned = MTOICDemoHelpers.assignedPersonnel(MOCK_DATA, 'demo-oic-1');
  const rows = [
    { id: 'assigned', requestedBy: 'Samantha Nicole', role: 'General Intern' },
    { id: 'assigned-contractor', requestedBy: 'Von Mark Sara', role: 'Independent Contractor' },
    { id: 'other-intern', requestedBy: 'John Mark Arceo', role: 'General Intern' },
    { id: 'wrong-role', requestedBy: 'Samantha Nicole', role: 'Independent Contractor' },
    { id: 'own', requestedBy: 'OIC Demo', role: 'OIC', requesterId: 'demo-oic-1' },
    { id: 'other-oic', requestedBy: 'Other OIC', role: 'OIC', requesterId: 'demo-oic-2' }
  ];
  assert.deepEqual(
    Array.from(MTOICDemoHelpers.assignedRequests(rows, assigned, 'demo-oic-1', 'OIC Demo'), row => row.id),
    ['assigned', 'assigned-contractor', 'own']
  );
  assert.match(section('function requestHub()', 'function newRequest()'), /oicRequests\(\)/);
  assert.match(section('function history()', 'function calendar()'), /oicRequests\(\)/);
  assert.match(section('function requestDetails(id)', 'function reviewRequest('), /oicRequests\(\)\.find/);
});

test('OIC route guard blocks restricted pages and keeps the OIC navigation distinct', () => {
  const { MTOICDemoHelpers } = demo();
  for (const page of ['dashboard', 'profile', 'assignedpersonnel', 'ojt', 'time', 'requests', 'history', 'calendar', 'announcements']) {
    assert.equal(MTOICDemoHelpers.isPageAllowed(page), true, page);
  }
  for (const page of ['hr', 'manpower', 'documents', 'reports', 'finance', 'footprints', 'attendance']) {
    assert.equal(MTOICDemoHelpers.isPageAllowed(page), false, page);
  }
  assert.match(appSource, /state\.role === "oic" && !window\.MTOICDemoHelpers\.isPageAllowed\(state\.page\)/);
  const nav = section('if (role === "oic") items = common.concat([', 'if (role === "contractor") items = [');
  assert.match(nav, /assignedpersonnel/);
  assert.doesNotMatch(nav, /finance|documents|manpower|reports/);
});

test('unauthorized OIC edits are blocked while assigned details remain read-only', () => {
  const { MTOICDemoHelpers, MOCK_DATA } = demo();
  const assigned = MTOICDemoHelpers.assignedPersonnel(MOCK_DATA, 'demo-oic-1');
  const rows = MTOICDemoHelpers.assignedRecords(MOCK_DATA.ojt, assigned, 'name');
  assert.equal(rows.some(row => row.id === 'OJT-002'), false);
  const details = section('function viewOicOjt(id)', 'function ojt()');
  assert.match(details, /oicAssignedRecords\(state\.data\.ojt/);
  assert.doesNotMatch(details, /<form|Save Changes|data-ojt-edit/);
  assert.match(section('function addEvent()', 'function editHrAdminEvent('), /state\.role === "oic"/);
  assert.match(section('function createAnnouncement()', 'function editHrAdminAnnouncement('), /state\.role === "oic"/);
  assert.match(section('function reviewRequest(row,status)', 'function history()'), /!\["management","hr_admin","hr_intern"\]\.includes\(state\.role\)/);
});

test('permitted OIC profile editing, own requests, notifications, and History remain available', () => {
  const profile = section('function profile()', 'function editProfile()');
  const request = section('function newRequest()', 'function requestDetails(');
  const announcements = section('function announcements()', 'function hrAdminAnnouncements()');
  assert.match(profile, /state\.role === "contractor" \|\| state\.role === "oic"/);
  assert.match(request, /state\.role === "oic"\) request\.requesterId/);
  assert.match(announcements, /data-ack=/);
  assert.match(announcements, /state\.role === "oic"[\s\S]*row\.status === "Published"/);
  assert.match(appSource, /assignedpersonnel:oicAssignedPersonnelPage/);
  assert.match(appSource, /state\.page = "dashboard";/);
});

test('other demo role allowlists are unchanged by OIC policy', () => {
  const { MTOICDemoHelpers, MTInternHelpers, MTContractorHelpers, MTHRInternHelpers, MTHRAdminDemoHelpers } = demo();
  assert.ok(MTOICDemoHelpers.allowedPages().includes('assignedpersonnel'));
  assert.ok(MTInternHelpers.allowedPages('intern').includes('documents'));
  assert.ok(MTContractorHelpers.allowedPages().includes('attendance'));
  assert.ok(MTHRInternHelpers.allowedPages().includes('ojt-applications'));
  assert.ok(MTHRAdminDemoHelpers.allowedPages().includes('finance'));
});
