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
  const startIndex = appSource.indexOf(start);
  const endIndex = appSource.indexOf(end, startIndex);
  assert.notEqual(startIndex, -1, start);
  assert.notEqual(endIndex, -1, end);
  return appSource.slice(startIndex, endIndex);
}

test('HR Admin has an explicit workspace route allowlist and no Management-only navigation', () => {
  const { MTHRAdminDemoHelpers } = loadDemo();
  const allowed = Array.from(MTHRAdminDemoHelpers.allowedPages());
  for (const page of [
    'dashboard','profile','hr','manpower','ojt','time','documents','requests',
    'history','reports','finance','announcements','calendar'
  ]) assert.ok(allowed.includes(page), page);
  for (const page of ['teamoverview','team-overview','admin-settings','user-management','oic-assignments','footprints']) {
    assert.equal(allowed.includes(page), false, page);
  }
  const navigation = sourceBetween('if (role === "hr_admin") items = [', 'if (role === "oic") items = common.concat([');
  assert.doesNotMatch(navigation, /Team Overview|Settings|User Management|OIC/);
  assert.match(appSource, /state\.role === "hr_admin" && !window\.MTHRAdminDemoHelpers\.allowedPages\(\)\.includes\(state\.page\)/);
});

test('HR Admin dashboard summaries use demo records and derive request, recruitment, OJT and document counts', () => {
  const dashboard = sourceBetween('function dashboard()', 'function profile()');
  assert.match(dashboard, /state\.data\.employees\.filter/);
  assert.match(dashboard, /state\.data\.requests\.filter/);
  assert.match(dashboard, /state\.data\.requisitions\.filter/);
  assert.match(dashboard, /state\.data\.applicants\.filter/);
  assert.match(dashboard, /state\.data\.ojt\.filter/);
  assert.match(dashboard, /state\.data\.contracts\.filter/);
  assert.match(dashboard, /state\.data\.certificates\.filter/);
  assert.doesNotMatch(dashboard, /69,000/);
});

test('Personnel edit validates fields, constrains status transitions and saves linked record updates', () => {
  const { MTHRAdminDemoHelpers } = loadDemo();
  assert.equal(MTHRAdminDemoHelpers.canTransitionPersonnelStatus('Active','Inactive'), true);
  assert.equal(MTHRAdminDemoHelpers.canTransitionPersonnelStatus('Inactive','Active'), true);
  assert.equal(MTHRAdminDemoHelpers.canTransitionPersonnelStatus('Offboarded','Active'), false);
  assert.equal(MTHRAdminDemoHelpers.canTransitionPersonnelStatus('Completed','Active'), false);
  const editor = sourceBetween('function editHrAdminPerson(id)', 'function hrInternAdmin()');
  assert.match(editor, /valid email address/);
  assert.match(editor, /canTransitionPersonnelStatus/);
  assert.match(editor, /renamePersonnelReferences\(oldName, name\)/);
  assert.match(editor, /saveDemo\(\)/);
});

test('ATS assignment enforces approval, open status, headcount, terminal stages, and conversion idempotency', () => {
  const { MTHRAdminDemoHelpers } = loadDemo();
  const requisition = { id:'REQS-TEST', headcount:1, approvalStatus:'Approved', status:'Open' };
  const applicant = { id:'APP-1', stage:'Interview', requisitionId:'' };
  assert.equal(MTHRAdminDemoHelpers.canAssignApplicant(requisition, applicant, []), true);
  const assigned = [{ ...applicant, requisitionId:requisition.id }];
  assert.equal(MTHRAdminDemoHelpers.remainingVacancies(requisition, assigned), 0);
  assert.equal(MTHRAdminDemoHelpers.canAssignApplicant(requisition, { id:'APP-2', stage:'Screened' }, assigned), false);
  assert.equal(MTHRAdminDemoHelpers.canAssignApplicant({ ...requisition, approvalStatus:'Pending' }, applicant, []), false);
  assert.equal(MTHRAdminDemoHelpers.canAssignApplicant({ ...requisition, status:'Filled' }, applicant, []), false);
  assert.equal(MTHRAdminDemoHelpers.remainingVacancies(requisition, [{ ...assigned[0], stage:'Rejected' }]), 1);
  for (const terminal of ['Hired','Rejected','Withdrawn']) {
    assert.equal(MTHRAdminDemoHelpers.canTransitionApplicant(terminal,'Interview'), false);
  }
  const ats = sourceBetween('function hrAdminManpower()', 'function reports()');
  assert.match(ats, /Only approved open requisitions with remaining headcount can receive applicants/);
  assert.match(ats, /applicant\.personnelId/);
  assert.match(ats, /Hired applicant converted to pending personnel/);
  assert.match(ats, /status:"Pending"/);
});

test('HR Admin subtab changes and record creation clear stale search and status filters', () => {
  const manpower = sourceBetween('function hrAdminManpower()', 'function createHrAdminRequisition()');
  assert.match(manpower, /state\.hrAdminManpowerSearch = ""/);
  const requisition = sourceBetween('function createHrAdminRequisition()', 'function createHrAdminApplicant()');
  const applicant = sourceBetween('function createHrAdminApplicant()', 'function manageHrAdminApplicant(');
  assert.match(requisition, /state\.hrAdminManpowerSearch = ""/);
  assert.match(applicant, /state\.hrAdminManpowerSearch = ""/);
  const documents = sourceBetween('function hrAdminDocuments()', 'function createContract()');
  assert.match(documents, /state\.hrAdminDocumentSearch = ""/);
  assert.match(documents, /state\.hrAdminDocumentStatus = "All statuses"/);
});

test('OJT management exposes applications, masterlist and onboarding with non-negative hour validation', () => {
  const ojt = sourceBetween('function hrAdminOjt()', 'function hrAdmin()');
  assert.match(ojt, /Applications/);
  assert.match(ojt, /Masterlist/);
  assert.match(ojt, /Onboarding/);
  assert.match(ojt, /data-hr-admin-ojt-edit/);
  assert.match(appSource, /Rendered hours must be a non-negative number/);
  assert.match(appSource, /row\.rendered = rendered/);
});

test('Contract and certificate workflows expose status edits, validation, cancel and local persistence', () => {
  const docs = sourceBetween('function hrAdminDocuments()', 'function createContract()');
  assert.match(docs, /data-hr-contract-view/);
  assert.match(docs, /data-hr-certificate-view/);
  assert.match(docs, /Create Contract/);
  assert.match(docs, /Generate Certificate/);
  const contractEdit = sourceBetween('function editHrAdminContract(id)', 'function viewHrAdminCertificate');
  const certificateEdit = sourceBetween('function editHrAdminCertificate(id)', 'function ojt()');
  assert.match(contractEdit, /start > end/);
  assert.match(contractEdit, /saveDemo\(\)/);
  assert.match(contractEdit, /data-close-modal/);
  assert.match(certificateEdit, /certificateUpdateError/);
  assert.match(certificateEdit, /saveDemo\(\)/);
});

test('Certificate edits update selected-status validation and support issuance and revocation', () => {
  const { MTHRAdminDemoHelpers } = loadDemo();
  assert.deepEqual(Array.from(MTHRAdminDemoHelpers.certificateStatuses), ['Pending','Issued','Revoked']);
  assert.equal(
    MTHRAdminDemoHelpers.certificateUpdateError('Pending','Issued',''),
    'Issued certificates require a certificate number.'
  );
  assert.equal(MTHRAdminDemoHelpers.certificateUpdateError('Pending','Issued','COC-001'), '');
  assert.equal(MTHRAdminDemoHelpers.certificateUpdateError('Issued','Revoked',''), '');
  assert.equal(MTHRAdminDemoHelpers.certificateUpdateError('Issued','Pending',''), '');
  assert.equal(
    MTHRAdminDemoHelpers.certificateUpdateError('Pending','Invalid','COC-001'),
    'Choose a valid certificate status.'
  );

  const certificateEdit = sourceBetween('function editHrAdminCertificate(id)', 'function ojt()');
  assert.match(certificateEdit, /numberInput\.required = statusInput\.value === "Issued"/);
  assert.match(certificateEdit, /statusInput\.onchange = updateNumberRequirement/);
  assert.match(certificateEdit, /certificateUpdateError\(row\.status, nextStatus, number\)/);
});

test("HR Admin certificate editing is not exposed through other roles' document views", () => {
  const { MTHRAdminDemoHelpers, MTHRInternHelpers, MTInternHelpers, MTContractorHelpers, MTOICDemoHelpers } = loadDemo();
  assert.ok(MTHRAdminDemoHelpers.allowedPages().includes('documents'));
  assert.ok(MTHRInternHelpers.allowedPages().includes('documents'));
  assert.ok(MTInternHelpers.allowedPages('intern').includes('documents'));
  assert.ok(MTContractorHelpers.allowedPages().includes('documents'));
  assert.equal(MTOICDemoHelpers.isPageAllowed('documents'), false);

  const dispatcher = sourceBetween('function documents()', 'function hrAdminDocuments()');
  assert.match(dispatcher, /state\.role === "hr_admin"\) return hrAdminDocuments\(\)/);
  assert.match(dispatcher, /state\.role === "management"\) return hrAdminDocuments\(\)/);
  assert.match(dispatcher, /state\.role === "hr_intern"\) return hrInternDocuments\(\)/);
  assert.match(dispatcher, /state\.role === "contractor"\) return contractorDocuments\(\)/);
  assert.match(dispatcher, /state\.role === "intern"\) return internDocuments\(\)/);
  assert.match(appSource, /state\.role === "oic" && !window\.MTOICDemoHelpers\.isPageAllowed\(state\.page\)/);
});

test('Request review preserves history and prevents terminal or unauthorized status changes', () => {
  const requests = sourceBetween('function requestDetails(id)', 'function history()');
  assert.match(requests, /start-request-review/);
  assert.match(requests, /canReviewRequest\(row\.status\)/);
  const review = sourceBetween('function reviewRequest(row,status)', 'function history()');
  assert.match(review, /allowedTransition/);
  assert.match(review, /row\.history\.push/);
  assert.match(review, /saveDemo\(\)/);
  assert.match(requests, /cancel-request/);
});

test('Reports combine certificates, separate attendance types, filter real rows and export CSV', () => {
  const reports = sourceBetween('function hrAdminReports()', 'function formatDemoTime');
  assert.match(reports, /Certificates \/ COC-COE Reports/);
  assert.match(reports, /Manpower Attendance Reports/);
  assert.match(reports, /OJT Attendance Reports/);
  assert.match(reports, /state\.hrAdminReportSearch/);
  assert.match(reports, /hrAdminReportFrom/);
  assert.match(reports, /hrAdminReportTo/);
  assert.match(reports, /link\.click\(\)/);
  assert.match(reports, /\\u0000-\\u0020/);
});

test('HR Admin finance is view-only and does not expose Management record creation', () => {
  const finance = sourceBetween('function hrAdminFinance()', 'function managementFinance()');
  assert.match(finance, /data-hr-finance-view/);
  assert.doesNotMatch(finance, /Create Record|create-finance/);
  const create = sourceBetween('function createFinance()', 'function render()');
  assert.match(create, /state\.role !== "management"/);
});

test('Announcement acknowledgement, calendar edits and profile data save through frontend storage', () => {
  const announcements = sourceBetween('function hrAdminAnnouncements()', 'function internDocuments()');
  assert.match(announcements, /data-hr-announcement-edit/);
  assert.match(announcements, /data-ack=/);
  assert.match(announcements, /saveDemo\(\)/);
  const calendar = sourceBetween('function hrAdminCalendar()', 'function announcements()');
  assert.match(calendar, /data-hr-event-edit/);
  assert.match(calendar, /state\.hrAdminCalendarMonth/);
  assert.match(calendar, /saveDemo\(\)/);
  assert.match(appSource, /profilesByAccount: state\.profilesByAccount/);
  assert.match(appSource, /applyAccountProfile\(\);/);
});
