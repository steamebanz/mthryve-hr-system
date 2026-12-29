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

function sourceBetween(start, end) {
  return appSource.slice(appSource.indexOf(start), appSource.indexOf(end, appSource.indexOf(start)));
}

test('HR Intern navigation allows authorized modules and blocks restricted routes', () => {
  const { MTHRInternHelpers } = loadDemo();
  const allowed = Array.from(MTHRInternHelpers.allowedPages());
  for (const page of [
    'dashboard', 'profile', 'hr', 'ojt-info', 'ojt-applications', 'ojt-masterlist',
    'onboarding', 'manpower', 'reports', 'documents', 'requests', 'history',
    'announcements', 'time', 'finance', 'calendar'
  ]) {
    assert.ok(allowed.includes(page), page);
  }
  for (const page of [
    'teamoverview', 'team-overview', 'footprints', 'contracts', 'ojt', 'payslips',
    'admin-settings', 'user-management'
  ]) {
    assert.equal(allowed.includes(page), false, page);
  }
  const hrInternNav = sourceBetween('if (role === "hr_intern") items = [', 'if (role === "intern") items = [');
  assert.doesNotMatch(hrInternNav, /Payslips|Contracts & Certificates|Team Overview|Settings/);
  assert.match(appSource, /state\.role === "hr_intern" && !window\.MTHRInternHelpers\.allowedPages\(\)\.includes\(state\.page\)/);
});

test('HR Intern profile and personal records use a separate stable account ID', () => {
  const { MTDemoAccounts, MTHRInternDemoData, MTHRInternHelpers } = loadDemo();
  const hrInternId = MTDemoAccounts.accountId('hr_intern');
  const generalInternId = MTDemoAccounts.accountId('intern');
  assert.ok(hrInternId);
  assert.ok(generalInternId);
  assert.notEqual(hrInternId, generalInternId);

  const initialProfile = MTDemoAccounts.defaultProfile('hr_intern');
  const editedProfile = { ...initialProfile, name: 'HR Intern Profile Test' };
  const profiles = MTDemoAccounts.saveProfile('hr_intern', {}, editedProfile);
  const afterReload = JSON.parse(JSON.stringify(profiles));
  assert.equal(MTDemoAccounts.profileFor('hr_intern', afterReload).name, 'HR Intern Profile Test');
  assert.equal(MTDemoAccounts.profileFor('intern', afterReload).name, 'Samantha Nicole');

  MTHRInternDemoData[hrInternId].documents = [{ id: 'DOC-HR-1', title: 'HR intern document', fileName: 'hr-doc.pdf', status: 'Submitted' }];
  const records = MTHRInternHelpers.seedAccountRecords(hrInternId);
  assert.equal(records.documents[0].accountId, hrInternId);
  assert.deepEqual(JSON.parse(JSON.stringify(MTHRInternHelpers.seedAccountRecords(generalInternId).documents)), []);
  assert.match(appSource, /hrInternRecordsByAccount: state\.hrInternRecordsByAccount/);
  assert.match(appSource, /records\[key\] = records\[key\]\.filter\(\(row\) => row\.accountId === accountId\)/);
});

test('HR Intern profile editor validates, saves to its profile map, and supports cancellation', () => {
  const profile = sourceBetween('function profile()', 'function editProfile()');
  assert.match(appSource, /function editProfile\(\)/);
  assert.match(profile, /state\.role === "hr_intern" \? "HR Intern" : "Employee"/);
  assert.match(profile, /state\.role === "hr_intern" \? "HR & Admin" : "Central Operations"/);
  assert.match(appSource, /window\.MTInternHelpers\.validateProfile\(values\)/);
  assert.match(appSource, /saveDemo\(\);\s*closeModal\(\);\s*toast\("Profile updated in demonstration storage\."\)/);
  assert.match(appSource, /data-close-modal/);
  assert.match(appSource, /profilesByAccount: state\.profilesByAccount/);
});

test('HR & Admin and Manpower/ATS use view-only actions for HR Intern', () => {
  const admin = sourceBetween('function hrInternAdmin()', 'function viewHrInternAccount');
  const manpower = sourceBetween('function hrInternManpower()', 'function viewHrInternManpowerRecord');
  assert.match(admin, /data-hr-account-view/);
  assert.doesNotMatch(admin, />Edit</);
  assert.match(manpower, /data-hr-manpower-tab/);
  assert.match(manpower, /Personnel|Requisitions|ATS|Assignments/);
  assert.match(manpower, /data-hr-manpower-view/);
  assert.doesNotMatch(manpower, />Edit</);
  assert.doesNotMatch(manpower, /Create Requisition|Create Applicant/);
});

test('Personal OJT Info stays separate from operational applications, masterlist and onboarding updates', () => {
  const personal = sourceBetween('function hrInternOjtInfo()', 'function hrInternOjtApplications');
  const applications = sourceBetween('function hrInternOjtApplications()', 'function hrInternOjtMasterlist');
  const masterlist = sourceBetween('function hrInternOjtMasterlist()', 'function hrInternOnboarding');
  const onboarding = sourceBetween('function hrInternOnboarding()', 'function ojtDetails');
  const details = sourceBetween('function ojtDetails(id)', 'function hrAdmin()');
  assert.match(personal, /hrInternRecords\(\)\.personalOjtInfo/);
  assert.doesNotMatch(personal, /state\.data\.ojt/);
  assert.match(applications, /data-hr-ojt-application-view/);
  assert.match(masterlist, /data-hr-ojt-master-edit/);
  assert.match(onboarding, /data-hr-onboarding-update/);
  assert.match(details, /row\.status = form\.get\("status"\)/);
  assert.match(details, /row\.rendered = rendered/);
  assert.match(details, /saveDemo\(\)/);
  assert.match(details, /Rendered hours must be a non-negative number/);
});

test('Requirements, personal document uploads, and finance records remain account-scoped', () => {
  const documents = sourceBetween('function hrInternDocuments()', 'function uploadHrInternDocument');
  const upload = sourceBetween('function uploadHrInternDocument()', 'function contractorDocuments');
  const finance = sourceBetween('function hrInternFinance()', 'function createFinance');
  assert.match(documents, /records\.requirements/);
  assert.match(documents, /records\.documents/);
  assert.match(documents, /data-hr-intern-requirement-upload/);
  assert.match(upload, /accountId,/);
  assert.match(upload, /fileName:file\.name/);
  assert.match(upload, /status:"Submitted"/);
  assert.match(upload, /saveDemo\(\)/);
  assert.match(finance, /row\.accountId === accountId && row\.status === "Published"/);
  assert.doesNotMatch(finance, /Create Record|data-finance-view|69,000/);
});

test('HR Intern Time In and Time Out save one account-owned attendance row and calculate hours', () => {
  const time = sourceBetween('function hrInternTimeTracking()', 'function contractorTimeTracking');
  assert.match(time, /row\.accountId === accountId && row\.date === dateKey/);
  assert.match(time, /id:"ATT-HRI-" \+ Date\.now\(\)/);
  assert.match(time, /row\.out = outTime/);
  assert.match(time, /row\.hours = hours\.toFixed\(2\)/);
  assert.match(time, /window\.MTHRInternHelpers\.renderedHours\(ownRows\)/);
  assert.match(time, /saveDemo\(\)/);
  assert.doesNotMatch(time, /SOD|EOD/);
  const { MTInternHelpers, MTHRInternHelpers } = loadDemo();
  assert.equal(MTInternHelpers.calculateRenderedHours(
    '2026-12-29 08:00:00 AM',
    '2026-12-29 05:00:00 PM'
  ), 9);
  assert.equal(MTHRInternHelpers.renderedHours([
    { hours: '8.25' }, { hours: '' }, { hours: '1.50' }
  ]), 9.75);
});

test('HR Intern request review, History, announcements, and acknowledgements retain existing behavior', () => {
  const requests = sourceBetween('function requestHub()', 'function newRequest');
  const history = sourceBetween('function history()', 'function calendar');
  const announcements = sourceBetween('function announcements()', 'function internDocuments');
  assert.match(requests, /state\.role === "management" \|\| state\.role === "hr_admin" \|\| state\.role === "hr_intern"/);
  assert.match(requests, /request-history-jump/);
  assert.doesNotMatch(requests, /state\.role === "hr_intern"\s*\?\s*contractorRecords/);
  assert.match(history, /state\.data\.requests/);
  assert.match(announcements, /state\.acknowledgements\.includes\(row\.id\)/);
  assert.match(announcements, /data-ack=/);
  assert.match(announcements, /\["management","hr_admin"\]\.includes\(state\.role\)/);
  assert.doesNotMatch(announcements, /\["management","hr_admin","hr_intern"\]/);
  assert.match(appSource, /state\.acknowledgementsByAccount\[accountId\] = state\.acknowledgements\.slice\(\)/);
  assert.match(appSource, /acknowledgementsByAccount: state\.acknowledgementsByAccount/);
});
