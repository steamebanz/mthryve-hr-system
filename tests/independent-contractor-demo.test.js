const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const mockSource = fs.readFileSync(path.join(root, 'frontend only', 'mock-data.js'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'frontend only', 'app.js'), 'utf8');

function loadDemo() {
  const window = {};
  vm.runInNewContext(mockSource, { window, console });
  return window;
}

test('Independent Contractor navigation and dashboard contain only personal-workspace modules and stats', () => {
  const { MTContractorHelpers } = loadDemo();
  assert.deepEqual(Array.from(MTContractorHelpers.allowedPages()), [
    'dashboard', 'profile', 'time', 'attendance', 'documents', 'requests', 'history', 'announcements'
  ]);
  assert.match(appSource, /\["dashboard","Dashboard","⌂"\].*\["attendance","My Attendance \/ Rendered Hours","◷"\]/s);
  assert.match(appSource, /Your Independent Contractor workspace/);
  assert.match(appSource, /records\.attendance\.length/);
  const contractorNav = appSource.slice(
    appSource.indexOf('if (role === "contractor") items = ['),
    appSource.indexOf('if (role === "hr_intern") items = [')
  );
  assert.doesNotMatch(contractorNav, /finance|Finance|HR & Admin|Payslips/);
});

test('Independent Contractor profile edits persist under its stable account ID without changing another account', () => {
  const { MTDemoAccounts } = loadDemo();
  assert.match(appSource, /querySelectorAll\("\[data-close-modal\]"\)\.forEach/);
  const contractorId = MTDemoAccounts.accountId('contractor');
  const internId = MTDemoAccounts.accountId('intern');
  assert.ok(contractorId);
  assert.ok(internId);
  assert.notEqual(contractorId, internId);

  const edited = {
    name: 'Contractor Profile A',
    email: 'contractor.a@example.demo',
    contact: '0917 555 1000',
    birth: '1995-02-13',
    address: 'Pasig City',
    emergencyName: 'Alex Example',
    emergencyRelationship: 'Sibling',
    emergencyPhone: '0917 555 2000'
  };
  const profiles = MTDemoAccounts.saveProfile('contractor', {}, edited);
  const afterReload = JSON.parse(JSON.stringify(profiles));
  assert.deepEqual(JSON.parse(JSON.stringify(MTDemoAccounts.profileFor('contractor', afterReload))), edited);
  assert.equal(MTDemoAccounts.profileFor('intern', afterReload).name, 'Samantha Nicole');
});

test('Contractor seed records include only its existing attendance, documents and requests', () => {
  const { MOCK_DATA, MTContractorHelpers, MTDemoAccounts } = loadDemo();
  const id = MTDemoAccounts.accountId('contractor');
  const data = JSON.parse(JSON.stringify(MOCK_DATA));
  data.attendance.push({
    name: 'Contractor Profile A',
    date: '2026-12-29',
    in: '2026-12-29 08:00 AM',
    out: '',
    hours: ''
  });
  data.contracts.push({
    id: 'CON-OTHER',
    person: 'Contractor Profile A',
    type: 'Independent Contractor',
    status: 'Active'
  });
  data.requests.push({
    id: 'REQ-IC-OWN',
    requestedBy: 'Von Mark Sara',
    role: 'Independent Contractor',
    status: 'Submitted',
    history: ['Submitted']
  });
  const records = MTContractorHelpers.seedAccountRecords(
    id,
    ['Von Mark Sara', 'Contractor Profile A'],
    data
  );
  assert.deepEqual(JSON.parse(JSON.stringify(records.attendance)), []);
  assert.deepEqual(
    Array.from(records.documents, row => [row.id, row.category]),
    [['CON-1001', 'Contract'], ['COE-1001', 'Certificate']]
  );
  assert.deepEqual(Array.from(records.requests, row => row.id), ['REQ-IC-OWN']);
  assert.ok(records.requests.every(row => row.accountId === id));
  assert.ok(records.documents.every(row => !('person' in row)));
});

test('Contractor time in/out has no SOD/EOD gate and rendered hours calculate from timestamps', () => {
  const { MTContractorHelpers, MTInternHelpers } = loadDemo();
  assert.equal(MTInternHelpers.calculateRenderedHours(
    '2026-12-29 08:00:00 AM',
    '2026-12-29 05:00:00 PM'
  ), 9);
  assert.equal(MTInternHelpers.calculateRenderedHours('invalid', 'invalid'), null);
  assert.equal(MTContractorHelpers.renderedHours([
    { hours: '9.00' },
    { hours: '' },
    { hours: '4.25' }
  ]), 13.25);
  assert.match(appSource, /function contractorTimeTracking\(\)/);
  assert.match(appSource, /id:"ATT-IC-" \+ Date\.now\(\)/);
  assert.match(appSource, /row\.hours = hours\.toFixed\(2\)/);
  assert.doesNotMatch(appSource.slice(
    appSource.indexOf('function contractorTimeTracking()'),
    appSource.indexOf('function contractorAttendance()')
  ), /SOD|EOD/);
});

test('Contractor documents upload and view state are saved in the account record map', () => {
  assert.match(appSource, /function contractorDocuments\(\)/);
  assert.match(appSource, /row\.fileName = input\.files\[0\]\.name/);
  assert.match(appSource, /row\.status = "Submitted"/);
  assert.match(appSource, /contractorRecordsByAccount: state\.contractorRecordsByAccount/);
  assert.match(appSource, /row\.fileName \+ " is saved in this demo record\."/);
});

test('Contractor requests, cancellable statuses and Request History are account-scoped', () => {
  const { MTContractorHelpers } = loadDemo();
  assert.equal(MTContractorHelpers.canCancelRequest('Submitted'), true);
  assert.equal(MTContractorHelpers.canCancelRequest('Under Review'), true);
  assert.equal(MTContractorHelpers.canCancelRequest('Approved'), false);
  assert.equal(MTContractorHelpers.canCancelRequest('Rejected'), false);
  assert.match(appSource, /contractorRecords\(\)\.requests\.unshift\(request\)/);
  assert.match(appSource, /contractorRecords\(\)\.requests\.find\(\(item\) => item\.id === id\)/);
  assert.match(appSource, /state\.role === "contractor"\s*\?\s*contractorRecords\(\)\.requests/);
  assert.match(appSource, /My Request History/);
});

test('Contractor announcements are audience-filtered and acknowledgements persist per account', () => {
  assert.match(appSource, /row\.status === "Published" && \["All Personnel", "Independent Contractors"\]\.includes\(row\.audience\)/);
  assert.match(appSource, /acknowledgementsByAccount: state\.acknowledgementsByAccount/);
  assert.match(appSource, /function applyAccountAcknowledgements\(\)/);
  assert.match(appSource, /Announcements & Notifications/);
});

test('Contractor navigation and direct page rendering deny finance, HR and OJT modules', () => {
  const { MTContractorHelpers } = loadDemo();
  const allowed = MTContractorHelpers.allowedPages();
  for (const page of ['finance', 'hr', 'ojt', 'manpower', 'reports', 'calendar', 'footprints']) {
    assert.equal(allowed.includes(page), false, page);
  }
  const contractorNav = appSource.slice(appSource.indexOf('if (role === "contractor") items = ['));
  assert.doesNotMatch(contractorNav.slice(0, contractorNav.indexOf('if (role === "hr_intern")')), /finance|Finance/);
  assert.match(appSource, /state\.role === "contractor" && !window\.MTContractorHelpers\.allowedPages\(\)\.includes\(state\.page\)/);
});
