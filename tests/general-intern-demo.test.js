const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const mockSource = fs.readFileSync(path.join(root, 'frontend only', 'mock-data.js'), 'utf8');
const demoAppSource = fs.readFileSync(path.join(root, 'frontend only', 'app.js'), 'utf8');
const accessSource = fs.readFileSync(path.join(root, 'mt-access-control.js'), 'utf8');
const profileSource = fs.readFileSync(path.join(root, 'mt-profile-records.js'), 'utf8');
const requestSource = fs.readFileSync(path.join(root, 'mt-frontend-optimization.js'), 'utf8');

function loadInternHelpers() {
  const window = {};
  vm.runInNewContext(mockSource, { window, console });
  return { window, helpers: window.MTInternHelpers, mock: window.MOCK_DATA };
}

test('General Intern demo navigation allows only its approved personal pages', () => {
  const { helpers } = loadInternHelpers();
  assert.deepEqual(Array.from(helpers.allowedPages('intern')), [
    'dashboard', 'profile', 'ojt', 'time', 'documents', 'requests', 'history', 'announcements'
  ]);
  for (const page of ['hr', 'manpower', 'reports', 'finance', 'schedule', 'assignedpersonnel', 'ojt-applications']) {
    assert.equal(helpers.isPageAllowed('intern', page), false, page);
  }
  assert.equal(helpers.isPageAllowed('intern', 'dashboard'), true);
  assert.match(demoAppSource, /if \(role === "intern"\) items = \[/);
  const internNav = demoAppSource.slice(
    demoAppSource.indexOf('if (role === "intern") items = ['),
    demoAppSource.indexOf('items = items.filter', demoAppSource.indexOf('if (role === "intern") items = ['))
  );
  assert.match(internNav, /My OJT Progress/);
  assert.match(internNav, /\["history","History"/);
  assert.doesNotMatch(internNav, /ojt-applications|My OJT Application/);
  assert.match(demoAppSource, /state\.role === "intern" && !window\.MTInternHelpers\.isPageAllowed\("intern", state\.page\)/);
});

test('General Intern profile validation rejects incomplete and invalid values', () => {
  const { helpers } = loadInternHelpers();
  const valid = {
    name: 'Samantha Nicole',
    email: 'samantha@example.demo',
    contact: '09171234567',
    birth: '2000-01-10',
    address: 'Quezon City',
    emergencyName: 'Maria Reyes',
    emergencyRelationship: 'Parent',
    emergencyPhone: '09170000000'
  };
  assert.equal(helpers.validateProfile(valid), '');
  assert.equal(helpers.validateProfile({ ...valid, email: 'invalid' }), 'Enter a valid email address.');
  assert.equal(helpers.validateProfile({ ...valid, emergencyPhone: '' }), 'Emergency Contact Number is required.');
});

test('General Intern demo profile, requirements, OJT and requests persist in the saved demo record', () => {
  assert.match(demoAppSource, /profilesByAccount: state\.profilesByAccount/);
  assert.match(demoAppSource, /birth:state\.profileBirth/);
  assert.match(demoAppSource, /emergencyPhone:state\.emergencyPhone/);
  assert.match(demoAppSource, /acknowledgements: state\.acknowledgements/);
  assert.match(demoAppSource, /role: state\.role/);
  assert.match(demoAppSource, /function internDocuments\(\)/);
  assert.match(demoAppSource, /function internTimeTracking\(\)/);
  assert.match(demoAppSource, /SOD report/);
  assert.match(demoAppSource, /EOD report/);
  assert.match(demoAppSource, /Cancel Request/);
  assert.match(demoAppSource, /applyAccountProfile\(\);/);
});

test('Demo account profiles stay isolated across edits, account switching and reloads', () => {
  const { window } = loadInternHelpers();
  const accounts = window.MTDemoAccounts;
  const accountA = accounts.accountId('management');
  const accountB = accounts.accountId('intern');
  assert.ok(accountA);
  assert.ok(accountB);
  assert.notEqual(accountA, accountB);

  const editedA = {
    name: 'Maria Example',
    email: 'maria@example.demo',
    contact: '0917 222 3333',
    birth: '1997-08-09',
    address: 'Makati City',
    emergencyName: 'Ana Example',
    emergencyRelationship: 'Sibling',
    emergencyPhone: '0917 444 5555'
  };
  let profiles = accounts.saveProfile('management', {}, editedA);
  assert.equal(accounts.profileFor('intern', profiles).name, 'Samantha Nicole');
  assert.deepEqual(JSON.parse(JSON.stringify(accounts.profileFor('management', profiles))), editedA);

  const unsavedDraft = { ...accounts.profileFor('intern', profiles), name: 'Unsaved Name' };
  assert.equal(accounts.profileFor('intern', profiles).name, 'Samantha Nicole');
  const editedB = {
    ...accounts.profileFor('intern', profiles),
    name: 'John Mark Example',
    email: 'john.mark@example.demo',
    contact: '0917 777 8888',
    birth: '2001-02-03',
    address: 'Pasig City',
    emergencyName: 'Luis Example',
    emergencyRelationship: 'Sibling',
    emergencyPhone: '0917 999 0000'
  };
  profiles = accounts.saveProfile('intern', profiles, editedB);
  const reloadedProfiles = JSON.parse(JSON.stringify(profiles));
  assert.equal(accounts.profileFor('management', reloadedProfiles).name, 'Maria Example');
  assert.deepEqual(JSON.parse(JSON.stringify(accounts.profileFor('intern', reloadedProfiles))), editedB);
  assert.notEqual(accounts.profileFor('intern', reloadedProfiles).name, unsavedDraft.name);
});

test('Legacy demo profile migrates only to the previously active account', () => {
  const { window } = loadInternHelpers();
  const accounts = window.MTDemoAccounts;
  const migrated = accounts.migrateLegacyProfile('intern', {}, {
    name: 'Saved Intern Name',
    email: 'saved.intern@example.demo'
  });
  assert.equal(accounts.profileFor('intern', migrated).name, 'Saved Intern Name');
  assert.equal(accounts.profileFor('management', migrated).name, 'Management Demo');
});

test('Time In, Time Out and SOD/EOD attendance state is implemented for Intern only', () => {
  assert.match(demoAppSource, /if \(state\.role === "intern"\) return internTimeTracking\(\)/);
  assert.match(demoAppSource, /SOD report is required before Time In/);
  assert.match(demoAppSource, /EOD report is required before Time Out/);
  assert.match(demoAppSource, /openRow\.hours = window\.MTInternHelpers\.calculateNetRenderedHours/);
  assert.match(demoAppSource, /reconcileInternOjtProgress\(\)/);
});

test('Rendered hours calculate elapsed time and reject invalid or reversed timestamps', () => {
  const { helpers } = loadInternHelpers();
  assert.equal(helpers.calculateRenderedHours(
    '2026-12-29 07:43 AM',
    '2026-12-29 04:47 PM'
  ), 9.07);
  assert.equal(helpers.calculateRenderedHours(
    '2026-12-29 04:47 PM',
    '2026-12-29 07:43 AM'
  ), null);
  assert.equal(helpers.calculateRenderedHours('bad', 'bad'), null);
});

test('Intern OJT and attendance ownership is stable across profile-name edits and legacy seed migration', () => {
  const { window, helpers, mock } = loadInternHelpers();
  const accountId = window.MTDemoAccounts.accountId('intern');
  assert.equal(accountId, 'demo-intern-1');
  assert.equal(mock.ojt.find(row => row.internId === 'MK-001').accountId, accountId);
  const attendanceSeed = mock.attendance.find(row => row.id === 'ATT-001');
  assert.equal(attendanceSeed.accountId, accountId);
  assert.equal(attendanceSeed.ojtId, 'OJT-003');

  const editedProfiles = window.MTDemoAccounts.saveProfile('intern', {}, {
    ...window.MTDemoAccounts.defaultProfile('intern'),
    name: 'Juan Intern'
  });
  assert.equal(window.MTDemoAccounts.profileFor('intern', editedProfiles).name, 'Juan Intern');
  assert.equal(window.MTDemoAccounts.accountId('intern'), accountId);

  const legacyOjt = mock.ojt.map(({ accountId: owner, ...row }) => row);
  const migratedOjt = helpers.migrateSeededOjtOwnership(legacyOjt, mock.ojt);
  assert.equal(helpers.ownedOjtRecords(migratedOjt, accountId)[0].id, 'OJT-003');
  assert.equal(helpers.ownedOjtRecords(migratedOjt, 'demo-intern-2').length, 0);

  const legacyAttendance = mock.attendance.map(({ id, accountId: owner, ojtId, ...row }) => row);
  legacyAttendance[0].name = 'Juan Intern';
  const migratedAttendance = helpers.migrateSeededAttendanceOwnership(legacyAttendance, mock.attendance);
  assert.equal(migratedAttendance[0].id, 'ATT-001');
  assert.equal(migratedAttendance[0].accountId, accountId);
  assert.equal(migratedAttendance[0].ojtId, 'OJT-003');
  assert.equal(helpers.ownedAttendanceRecords(migratedAttendance, accountId).length, 1);
  assert.equal(helpers.ownedAttendanceRecords(migratedAttendance, 'demo-intern-2').length, 0);
  assert.equal(helpers.migrateSeededAttendanceOwnership([
    { name: 'Samantha Nicole', date: '2026-12-30', in: '2026-12-29 07:43 AM', out: '2026-12-29 04:47 PM', hours: '8.07' }
  ], mock.attendance)[0].accountId, undefined);
});

test('Intern rendered hours deduct lunch once and reconcile completed attendance idempotently', () => {
  const { window, helpers } = loadInternHelpers();
  const accountId = window.MTDemoAccounts.accountId('intern');
  const timeIn = '2026-12-29 07:43 AM';
  const timeOut = '2026-12-29 04:47 PM';
  assert.equal(helpers.calculateNetRenderedHours(timeIn, timeOut), 8.07);
  assert.equal(helpers.attendanceNetHours({ in: timeIn, out: timeOut, hours: '8.07' }), 8.07);
  assert.equal(helpers.attendanceNetHours({ in: timeIn, out: timeOut, hours: '' }), 8.07);

  const ojtRows = [
    { id: 'OJT-003', accountId, required: 500, rendered: 0 },
    { id: 'OJT-OTHER', accountId: 'demo-intern-2', required: 480, rendered: 100 }
  ];
  const attendanceRows = [
    { id: 'ATT-001', accountId, ojtId: 'OJT-003', in: timeIn, out: timeOut, hours: '8.07' },
    { id: 'ATT-OTHER', accountId: 'demo-intern-2', ojtId: 'OJT-OTHER', in: timeIn, out: timeOut, hours: '9.07' },
    { id: 'ATT-UNOWNED', ojtId: 'OJT-003', in: timeIn, out: timeOut, hours: '9.07' }
  ];
  assert.equal(helpers.reconcileOjtRenderedHours(ojtRows, attendanceRows, accountId), true);
  assert.equal(ojtRows[0].rendered, 8.07);
  assert.deepEqual(Array.from(ojtRows[0].reconciledAttendanceIds), ['ATT-001']);
  assert.equal(ojtRows[1].rendered, 100);
  assert.equal(helpers.reconcileOjtRenderedHours(ojtRows, attendanceRows, accountId), false);
  assert.equal(ojtRows[0].rendered, 8.07);
  assert.deepEqual(
    JSON.parse(JSON.stringify(helpers.ojtProgress(ojtRows[0]))),
    { rendered: 8.07, required: 500, remaining: 491.93, percent: 2 }
  );
});

test('General Intern OJT and Time Tracking use account-owned records and reconcile on render', () => {
  const internOjt = demoAppSource.slice(
    demoAppSource.indexOf('function internOjtRecord()'),
    demoAppSource.indexOf('function dashboard()')
  );
  const timeTracking = demoAppSource.slice(
    demoAppSource.indexOf('function internTimeTracking()'),
    demoAppSource.indexOf('function timeTracking()')
  );
  const renderer = demoAppSource.slice(
    demoAppSource.indexOf('function render()'),
    demoAppSource.indexOf('$("role-switcher").onchange')
  );
  assert.match(internOjt, /ownedOjtRecords/);
  assert.doesNotMatch(internOjt, /profileName|MK-001/);
  assert.match(timeTracking, /ownedAttendanceRecords/);
  assert.match(timeTracking, /accountId,\s*ojtId:/);
  assert.match(timeTracking, /calculateNetRenderedHours/);
  assert.match(timeTracking, /reconcileInternOjtProgress\(\)/);
  assert.doesNotMatch(timeTracking, /row\.name === name|MK-001/);
  assert.match(renderer, /state\.role === "intern" && reconcileInternOjtProgress\(\)\) saveDemo\(\)/);
});

test('Only cancellable submitted or under-review requests may be cancelled', () => {
  const { helpers } = loadInternHelpers();
  assert.equal(helpers.canCancelRequest('Submitted'), true);
  assert.equal(helpers.canCancelRequest('Under Review'), true);
  assert.equal(helpers.canCancelRequest('Approved'), false);
  assert.equal(helpers.canCancelRequest('Rejected'), false);
  assert.equal(helpers.canCancelRequest('Cancelled'), false);
});

test('General Intern Request Hub and History scope requests to the signed-in account', () => {
  const { window, helpers, mock } = loadInternHelpers();
  const accountId = window.MTDemoAccounts.accountId('intern');
  const owned = helpers.ownedRequests(mock.requests, accountId);
  assert.deepEqual(Array.from(owned, row => row.id), ['REQ-1001']);
  assert.equal(owned[0].requestedBy, 'Samantha Nicole');
  assert.equal(mock.requests.find(row => row.id === 'REQ-1002').accountId, 'demo-intern-2');
  assert.deepEqual(helpers.ownedRequests([
    { id: 'legacy-unowned', requestedBy: 'Samantha Nicole', role: 'General Intern' }
  ], accountId), []);

  const requestHubStart = demoAppSource.indexOf('function requestHub()');
  const newRequestStart = demoAppSource.indexOf('function newRequest()');
  const requestDetailsStart = demoAppSource.indexOf('function requestDetails(id)');
  const reviewRequestStart = demoAppSource.indexOf('function reviewRequest(row,status)');
  const historyStart = demoAppSource.indexOf('function history()');
  const calendarStart = demoAppSource.indexOf('function calendar()');
  assert.match(demoAppSource.slice(requestHubStart, newRequestStart), /state\.role === "intern"[\s\S]*?internRequests\(\)/);
  assert.match(demoAppSource.slice(newRequestStart, requestDetailsStart), /state\.role === "intern"\) request\.accountId = window\.MTDemoAccounts\.accountId\("intern"\)/);
  assert.match(demoAppSource.slice(requestDetailsStart, reviewRequestStart), /state\.role === "intern"[\s\S]*?internRequests\(\)\.find/);
  assert.match(demoAppSource.slice(historyStart, calendarStart), /state\.role === "intern"[\s\S]*?internRequests\(\)/);
});

test('Legacy seeded General Intern requests migrate by stable request ID, not display name', () => {
  const { window, helpers, mock } = loadInternHelpers();
  const legacyRows = mock.requests.map(({ accountId, ...row }) => row);
  const migrated = helpers.migrateSeededRequestOwnership(legacyRows, mock.requests);
  assert.deepEqual(
    Array.from(helpers.ownedRequests(migrated, window.MTDemoAccounts.accountId('intern')), row => row.id),
    ['REQ-1001']
  );
  assert.equal(migrated.find(row => row.id === 'REQ-1002').accountId, 'demo-intern-2');
  assert.equal(
    helpers.migrateSeededRequestOwnership([
      { id: 'legacy-unowned', requestedBy: 'Samantha Nicole', role: 'General Intern' }
    ], mock.requests)[0].accountId,
    undefined
  );
  assert.match(demoAppSource, /migrateSeededRequestOwnership\(\s*state\.data\.requests,\s*window\.MOCK_DATA\.requests\s*\)/);
});

test('General Intern announcement hub hides drafts and audiences not targeted to interns', () => {
  const { helpers, mock } = loadInternHelpers();
  const announcements = mock.announcements.concat([
    { id: 'ANN-INTERN', title: 'Intern Update', audience: 'Interns', status: 'Published' },
    { id: 'ANN-EMPLOYEE', title: 'Employee Update', audience: 'Employees', status: 'Published' },
    { id: 'ANN-DRAFT', title: 'Draft Update', audience: 'All Personnel', status: 'Draft' }
  ]);
  assert.deepEqual(
    Array.from(helpers.visibleAnnouncements(announcements), row => row.id),
    ['ANN-001', 'ANN-INTERN']
  );
  assert.equal(helpers.findVisibleAnnouncement(announcements, 'ANN-001').title, 'Year-end Town Hall');
  assert.equal(helpers.findVisibleAnnouncement(announcements, 'ANN-003'), null);
  assert.equal(helpers.findVisibleAnnouncement(announcements, 'ANN-EMPLOYEE'), null);
  assert.equal(helpers.findVisibleAnnouncement(announcements, 'ANN-DRAFT'), null);
});

test('General Intern announcement cards open details and acknowledge only once from the detail view', () => {
  const { helpers } = loadInternHelpers();
  const announcements = [
    { id: 'ANN-ALL', title: 'Company Update', audience: 'All Personnel', status: 'Published', date: '2026-12-29', body: 'Full update content.' },
    { id: 'ANN-DRAFT', title: 'Unpublished', audience: 'Interns', status: 'Draft' }
  ];
  const acknowledgements = [];
  assert.equal(helpers.canAcknowledgeAnnouncement(announcements, 'ANN-ALL', acknowledgements), true);
  acknowledgements.push('ANN-ALL');
  assert.equal(helpers.canAcknowledgeAnnouncement(announcements, 'ANN-ALL', acknowledgements), false);
  assert.equal(helpers.canAcknowledgeAnnouncement(announcements, 'ANN-DRAFT', acknowledgements), false);

  const announcementHub = demoAppSource.slice(
    demoAppSource.indexOf('function announcements()'),
    demoAppSource.indexOf('function hrAdminAnnouncements()')
  );
  const details = demoAppSource.slice(
    demoAppSource.indexOf('function viewInternAnnouncement(id)'),
    demoAppSource.indexOf('function hrAdminAnnouncements()')
  );
  assert.match(announcementHub, /visibleAnnouncements\(state\.data\.announcements\)/);
  assert.match(announcementHub, /data-intern-announcement-view/);
  assert.match(announcementHub, /Not Acknowledged/);
  assert.match(details, /findVisibleAnnouncement\(state\.data\.announcements, id\)/);
  assert.match(details, /Publication Date/);
  assert.match(details, /Audience/);
  assert.match(details, /Status/);
  assert.match(details, /Content/);
  assert.match(details, /data-intern-announcement-ack/);
  assert.match(details, /saveDemo\(\)/);
  assert.match(details, /render\(\);\s*viewInternAnnouncement\(id\)/);
  assert.match(demoAppSource, /acknowledgementsByAccount: state\.acknowledgementsByAccount/);
});

test('Canonical Intern navigation includes Dashboard, History and own-workspace modules', () => {
  assert.match(accessSource, /\['dashboard', 'eprofile', 'ojt', 'timetracking', 'documents', 'requests', 'history', 'hub'\]/);
  assert.doesNotMatch(accessSource, /items = items\.filter\(function \(item\) \{ return item\.id !== 'dashboard'; \}\)/);
  assert.match(accessSource, /Emergency contact name/);
  assert.match(accessSource, /emergencyPhone: form\.elements\.emergencyPhone/);
});

test('Canonical profile and Request Hub expose Intern-only cancel/update persistence', () => {
  assert.match(profileSource, /user\.id !== profileId/);
  assert.match(profileSource, /Personal details saved successfully/);
  const authWindow = {};
  vm.runInNewContext(requestSource, { window: authWindow, document: { readyState: 'loading', addEventListener() {} }, localStorage: { getItem() { return null; }, setItem() {} } });
  const api = authWindow.MTRequestHub;
  assert.equal(api.canCancel('intern'), true);
  assert.equal(api.canCancel('independent_contractor'), false);
  assert.deepEqual(
    JSON.parse(JSON.stringify(api.buildCancelUpdate(
      { id: 'intern-1', role: 'intern' },
      { id: 'request-1', status: 'submitted' },
      '2026-12-29T10:00:00.000Z'
    ))),
    {
      status: 'cancelled',
      reviewed_by: null,
      reviewed_at: null,
      updated_at: '2026-12-29T10:00:00.000Z'
    }
  );
  assert.throws(() => api.buildCancelUpdate(
    { id: 'intern-1', role: 'intern' },
    { id: 'request-1', status: 'approved' },
    '2026-12-29T10:00:00.000Z'
  ));
});
