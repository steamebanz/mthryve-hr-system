const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'mt-report-integrations.js'), 'utf8');
const authSource = fs.readFileSync(path.join(__dirname, '..', 'mt-auth.js'), 'utf8');
const indexSource = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const legacyNavigationSource = fs.readFileSync(path.join(__dirname, '..', 'mt-frontend-optimization.js'), 'utf8');

function createPage(role = 'management', options = {}) {
  let user = options.noUser ? null : { id: 'manager', role, status: options.status || 'active' };
  let authListener;
  const elements = new Map(), observers = new Map(), calls = [], downloads = [], alerts = [];
  const rows = options.rows || {
    manpower_records: [{ id: 'req', department_id: 'dept', position: 'Developer', headcount: 2, status: 'open', approval_status: 'approved', created_at: '2026-03-01T10:00:00Z' }],
    departments: [{ id: 'dept', name: 'Engineering' }],
    certificate_records: [{ id: 'cert', profile_id: 'person', certificate_type: 'COC', certificate_number: 'C-1', status: 'issued', issued_at: '2026-03-02T10:00:00Z' }],
    profiles: [{ id: 'person', full_name: 'Alice Intern' }],
    attendance: [{ id: 'att', user_id: 'person', attendance_date: '2026-03-03', time_in: '2026-03-03T01:00:00Z', time_out: '2026-03-03T09:00:00Z', rendered_hours: 8 }],
    ojt_masterlist: [{ id: 'ojt', profile_id: 'person', name: 'Alice Intern', status: 'active', required_hours: 200, rendering_hours: 50 }],
    ats_applications: [{ id: 'app', applicant_id: 'applicant', requisition_id: 'req', stage: 'interview', created_at: '2026-03-04T10:00:00Z' }],
    applicants: [{ id: 'applicant', full_name: 'Applicant One' }],
    daily_reports: [{ id: 'daily', user_id: 'person', report_date: '2026-03-05', report_type: 'SOD', body: 'Work plan', status: 'submitted', created_at: '2026-03-05T01:00:00Z' }]
  };
  function notify(element) { (observers.get(element) || []).forEach(callback => callback()); }
  class MutationObserver {
    constructor(callback) { this.callback = callback; }
    observe(element) { observers.set(element, [...(observers.get(element) || []), this.callback]); }
  }
  class Element {
    constructor(id, tag = '') {
      this.id = id; this.tagName = tag.toUpperCase(); this.dataset = {}; this.children = [];
      this.listeners = {}; this.value = ''; this.disabled = false; this.hidden = id === 'tab-reports-content';
      this.classList = {
        contains: name => name === 'hidden' && this.hidden,
        add: name => { if (name === 'hidden' && !this.hidden) { this.hidden = true; notify(this); } },
        remove: name => { if (name === 'hidden' && this.hidden) { this.hidden = false; notify(this); } }
      };
    }
    set className(value) { this.hidden = value.split(/\s+/).includes('hidden'); }
    clear() {
      this.children.forEach(child => {
        child.clear();
        if (child.id && elements.get(child.id) === child) elements.delete(child.id);
      });
      this.children = [];
    }
    set innerHTML(html) {
      this.clear(); this.html = html;
      for (const match of html.matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/gi)) {
        const attrs = match[2], id = (attrs.match(/\bid="([^"]+)"/) || [])[1];
        if (!id && !/\bdata-mri-/.test(attrs)) continue;
        const child = new Element(id || '', match[1]);
        child.parentNode = this;
        child.disabled = /\bdisabled\b/.test(attrs);
        child.value = (attrs.match(/\bvalue="([^"]*)"/) || [,''])[1];
        for (const item of attrs.matchAll(/\bdata-([a-z-]+)="([^"]*)"/g)) {
          child.dataset[item[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = item[2];
        }
        if (id) elements.set(id, child);
        this.children.push(child);
      }
    }
    get innerHTML() { return this.html || ''; }
    appendChild(child) { child.parentNode = this; this.children.push(child); if (child.id) elements.set(child.id, child); }
    remove() {}
    addEventListener(type, fn) { (this.listeners[type] || (this.listeners[type] = [])).push(fn); }
    contains(child) { for (let node = child; node; node = node.parentNode) if (node === this) return true; return false; }
    closest(selector) { return selector === 'button' && this.tagName === 'BUTTON' ? this : null; }
    emit(type) {
      if (this.disabled) return;
      for (let node = this; node; node = node.parentNode) {
        for (const fn of node.listeners[type] || []) fn({ target: this });
      }
    }
    click() { this.emit('click'); }
  }
  const main = new Element('main'), host = new Element('tab-reports-content', 'section');
  host.hidden = !options.initialVisible;
  main.appendChild(host);
  const document = {
    readyState: 'complete', head: new Element('head'), body: new Element('body'),
    querySelector: selector => selector === 'main' ? main : null,
    getElementById: id => elements.get(id) || null,
    createElement: tag => new Element('', tag)
  };
  const window = {
    location: { hash: '#/profile', search: options.search || '', pathname: '/' },
    history: { replaceState(_state, _title, url) { window.location.search = ''; window.lastReplacedUrl = url; } },
    switchTab(id) { if (id === 'reports') host.classList.remove('hidden'); else host.classList.add('hidden'); },
    MTAuth: { getUser: () => user, onAuthStateChange(fn) { authListener = fn; fn({ initialized: !options.noUser, user }); } },
    MTDataService: {
      async select(table, query) {
        calls.push({ table, query });
        if (options.fail === table) throw new Error('RLS denied');
        if (options.onSelect) await options.onSelect(table);
        let result = rows[table] || [];
        if (query.filters) result = result.filter(row => query.filters.every(filter =>
          filter.operator === 'in' ? filter.value.includes(row[filter.column]) : row[filter.column] === filter.value));
        if (query.range) result = result.slice(query.range.from, query.range.to + 1);
        return { data: result };
      }
    }
  };
  if (options.sheetsIntegration) window.MTDataService.sheetsIntegration = options.sheetsIntegration;
  class Blob {
    constructor(parts) { this.content = parts.join(''); }
  }
  const URL = { createObjectURL(blob) { downloads.push(blob.content); return 'blob:mock'; }, revokeObjectURL() {} };
  vm.runInNewContext(source, {
    window, document, MutationObserver, Blob, URL, URLSearchParams, Promise, Date, Number, Object, Array, String, Set,
    setTimeout: fn => fn(), alert: message => alerts.push(message)
  });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const find = (key, value) => host.children.find(element => element.dataset[key] === value);
  async function open() { window.switchTab('reports'); await settle(); }
  async function category(id) { const button = find('mriReport', id); assert.ok(button); button.click(); await settle(); }
  function mode(id) { const button = find('mriMode', id); assert.ok(button); button.click(); }
  function filter(id, value) { const input = elements.get(id); assert.ok(input); input.value = value; input.emit('change'); }
  function changeUser(next, initialized = true) { user = next; authListener({ user, initialized }); }
  return { host, calls, rows, alerts, downloads, open, settle, category, mode, filter, changeUser, el: id => elements.get(id) };
}

test('only active Management and HR roles can open and load reports', async () => {
  const auth = {};
  vm.runInNewContext(authSource, { window: auth });
  for (const role of ['management', 'hr_admin', 'hr_intern', 'oic', 'independent_contractor', 'intern']) {
    const permitted = ['management', 'hr_admin', 'hr_intern'].includes(role);
    for (const page of ['reports', 'cocreports', 'coereports', 'manpowerreports']) {
      assert.equal(auth.MTAuth.canAccess(role, page), permitted, role + ' ' + page);
    }
    const page = createPage(role);
    await page.open();
    assert.equal(page.calls.length > 0, permitted, role);
    if (!permitted) assert.match(page.host.innerHTML, /authorized account/);
  }
  const inactive = createPage('hr_admin', { status: 'inactive' });
  await inactive.open();
  assert.equal(inactive.calls.length, 0);
});

test('attendance preview shows local times, overnight dates, status pills and hours', async () => {
  const page = createPage();
  page.rows.attendance = [
    { id: 'one', user_id: 'person', attendance_date: '2026-03-03', time_in: '2026-03-03T01:00:00Z', time_out: '2026-03-03T02:00:00Z', rendered_hours: 1 },
    { id: 'two', user_id: 'missing', attendance_date: '2026-03-03', time_in: '2026-03-03T01:00:00Z', time_out: '2026-03-05T01:00:00Z', rendered_hours: 48 },
    { id: 'three', user_id: 'person', attendance_date: '2026-03-03', time_in: '2026-03-03T01:00:00Z', time_out: null, rendered_hours: null }
  ];
  await page.open();
  page.filter('mriReportType', 'attendance');
  await page.settle();
  const html = page.el('mriReportPreview').innerHTML;
  assert.match(html, /1 hrs/);
  assert.match(html, /class="mri-hours"/);
  assert.match(html, /mri-badge ok">Timed Out/);
  assert.match(html, /mri-badge warn">Timed In/);
  assert.match(html, /mri-unavailable">Profile unavailable/);
  assert.doesNotMatch(html, /2026-03-03T01:00:00Z/);
  assert.ok(html.includes(new Date('2026-03-03T01:00:00Z').toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })));
  assert.ok(html.includes(new Date('2026-03-05T01:00:00Z').toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })));
});

test('legacy navigation admits HR to Reports without expanding team overview access', () => {
  const auth = {};
  vm.runInNewContext(authSource, { window: auth });
  let currentRole = 'management', denied = 0;
  const switched = [];
  const window = {
    MTAuth: { getUser: () => ({ role: currentRole }), canAccess: auth.MTAuth.canAccess },
    switchTab: id => switched.push(id)
  };
  const document = { readyState: 'loading', addEventListener() {}, getElementById() { return null; } };
  const marker = "  if (document.readyState === 'loading') {";
  const exposed = "  window.__test={hook:hookNavigation,canOpen:canOpenManagementPage,stubNotice:function(fn){addAccessNotice=fn;}};\n";
  vm.runInNewContext(legacyNavigationSource.replace(marker, exposed + marker), { window, document });
  window.__test.stubNotice(() => denied++);
  window.__test.hook();
  for (const role of ['management', 'hr_admin', 'hr_intern']) {
    currentRole = role;
    window.switchTab('reports');
    assert.equal(switched.at(-1), 'reports');
    assert.equal(window.__test.canOpen('teamoverview'), role === 'management');
  }
  for (const role of ['oic', 'independent_contractor', 'intern']) {
    currentRole = role;
    window.switchTab('reports');
  }
  assert.equal(denied, 3);
  assert.equal(switched.length, 3);
});

test('all report categories read verified live sources and surface actual records', async () => {
  const page = createPage();
  await page.open();
  assert.match(page.el('mriReportPreview').innerHTML, /Developer/);
  assert.match(page.el('mriReportPreview').innerHTML, /Engineering/);
  for (const [category, expected, table] of [
    ['coc', 'Alice Intern', 'certificate_records'], ['coe', 'No records', 'certificate_records'],
    ['attendance', 'Alice Intern', 'attendance'], ['ojt', '25.0%', 'ojt_masterlist'],
    ['recruitment', 'Applicant One', 'ats_applications']
  ]) {
    await page.category(category);
    assert.match(page.el('mriReportPreview').innerHTML, new RegExp(expected), category);
    assert.ok(page.calls.some(call => call.table === table), category);
  }
  assert.ok(page.calls.some(call => call.table === 'certificate_records' && call.query.filters[0].value === 'COC'));
  assert.doesNotMatch(source, /data-mri-report="sod"|data-mri-report="eod"|SOD Reports|EOD Reports/);
  assert.doesNotMatch(source, /localStorage|mt_frontend_requests_v1|mt_time_footprints_v1/);
  assert.doesNotMatch(indexSource, /<script src="mt-unified-reports\.js/);
});

test('OJT report refreshes linked names from profiles by profile ID', async () => {
  const page = createPage();
  page.rows.ojt_masterlist[0].name = 'Stale OJT Name';
  page.rows.profiles[0].full_name = 'Current Profile Name';
  await page.open();
  await page.category('ojt');
  assert.match(page.el('mriReportPreview').innerHTML, /Current Profile Name/);
  assert.doesNotMatch(page.el('mriReportPreview').innerHTML, /Stale OJT Name/);
  const profileQuery = page.calls.find(call => call.table === 'profiles' &&
    call.query.filters && call.query.filters[0].value.includes('person'));
  assert.equal(profileQuery.query.filters[0].column, 'id');
});

test('CSV export uses the active category and filters and neutralizes spreadsheet formulas', async () => {
  const page = createPage();
  page.rows.certificate_records = [
    { id: 'one', profile_id: 'person', certificate_type: 'COC', certificate_number: '  =HYPERLINK("https://example.test")', status: 'issued', issued_at: '2026-03-05T01:00:00Z' },
    { id: 'two', profile_id: 'person', certificate_type: 'COC', certificate_number: 'Other certificate', status: 'issued', issued_at: '2026-03-06T01:00:00Z' },
    { id: 'three', profile_id: 'person', certificate_type: 'COC', certificate_number: 'Undated', status: 'issued', issued_at: null }
  ];
  await page.open();
  await page.category('coc');
  page.filter('mriStatus', 'issued');
  page.filter('mriFrom', '2026-03-05');
  page.filter('mriTo', '2026-03-05');
  page.mode('export');
  page.el('mriExportNow').click();
  assert.equal(page.downloads.length, 1);
  assert.match(page.downloads[0], /"'  =HYPERLINK\(""https:\/\/example\.test""\)"/);
  assert.doesNotMatch(page.downloads[0], /Other certificate|Undated|Developer/);
  assert.match(page.el('mriReportPreview').innerHTML, /1 matching records/);
});

test('CSV also neutralizes formula prefixes and leading control characters', async () => {
  const page = createPage();
  const dangerous = ['+cmd', '-12', '@formula', '\ttext', '\rtext', '\ntext', '  \ttext'];
  page.rows.certificate_records = dangerous.map((value, index) => ({
    id: String(index), profile_id: 'person', certificate_type: 'COC', certificate_number: value, status: 'issued', issued_at: '2026-03-05T01:00:00Z'
  }));
  await page.open();
  await page.category('coc');
  page.el('mriExportNow').click();
  for (const value of dangerous) assert.ok(page.downloads[0].includes('"\'' + value + '"'), value);
});

test('source failures, missing hours and unavailable integrations are explicit', async () => {
  const denied = createPage('hr_admin', { fail: 'manpower_records' });
  await denied.open();
  assert.match(denied.el('mriReportPreview').innerHTML, /RLS denied/);
  assert.equal(denied.el('mriExportNow').disabled, true);
  const page = createPage();
  page.rows.ojt_masterlist[0].required_hours = null;
  await page.open();
  await page.category('ojt');
  assert.match(page.el('mriReportPreview').innerHTML, /50/);
  assert.doesNotMatch(page.el('mriReportPreview').innerHTML, /0\.0%/);
  assert.equal(page.el('mriFrom').disabled, true);
  for (const mode of ['sheets', 'sync', 'import']) {
    page.mode(mode);
    await page.settle();
    assert.match(page.host.innerHTML, /not configured/);
  }
});

test('Sheets controls submit an explicit destination and category, and show success or failure', async () => {
  const calls = [];
  const page = createPage('hr_admin', { sheetsIntegration: async request => {
    calls.push(request);
    if (request.action === 'status') return { connected: true, stored: true, lastSuccess: {} };
    if (request.action === 'sync') return { rows: 1, worksheet: 'MThryve - OJT', lastSuccess: '2026-01-02T03:04:05.000Z' };
    throw new Error('Google unavailable');
  } });
  await page.open();
  page.mode('sheets'); await page.settle();
  assert.match(page.host.innerHTML, /Connected and verified/);
  page.filter('mriSpreadsheet', 'spreadsheet_12345');
  page.filter('mriSheetsCategory', 'ojt');
  page.el('mriSheetsSync').click(); await page.settle();
  assert.equal(calls.at(-1).action, 'sync');
  assert.equal(calls.at(-1).spreadsheetId, 'spreadsheet_12345');
  assert.equal(calls.at(-1).category, 'ojt');
  assert.match(page.host.innerHTML, /Synchronized 1 records/);
  assert.match(page.host.innerHTML, /2026-01-02/);
  page.el('mriSheetsDisconnect').click(); await page.settle();
  assert.match(page.host.innerHTML, /Google unavailable/);
});

test('Sheets last-sync status is cleared immediately when the destination changes', async () => {
  const page = createPage('management', { sheetsIntegration: async request => {
    if (request.action === 'status') return { connected: true, stored: true, lastSuccess: request.spreadsheetId ? { manpower: '2026-01-02T03:04:05.000Z' } : {} };
    throw new Error('Unexpected action');
  } });
  await page.open();
  page.mode('sheets'); await page.settle();
  page.filter('mriSpreadsheet', 'spreadsheet_12345');
  page.el('mriSheetsStatus').click(); await page.settle();
  assert.match(page.host.innerHTML, /2026-01-02/);
  page.filter('mriSpreadsheet', 'other_spreadsheet_12345');
  assert.match(page.el('mriSheetsLastSuccess').textContent, /Refresh connection status/);
  page.filter('mriSheetsCategory', 'ojt');
  assert.match(page.host.innerHTML, /Refresh connection status/);
  assert.doesNotMatch(page.host.innerHTML, /2026-01-02/);
});

test('Sheets callback waits for restored authentication and finishes only once', async () => {
  const calls = [];
  const page = createPage('management', { noUser: true, search: '?sheets_state=returned-state', sheetsIntegration: async request => {
    calls.push(request);
    return { connected: true };
  } });
  assert.equal(calls.length, 0);
  page.changeUser({ id: 'manager', role: 'management', status: 'active' });
  await page.settle();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].action, 'finish');
  assert.equal(calls[0].state, 'returned-state');
  assert.match(page.host.innerHTML, /connected and verified/i);
  page.changeUser({ id: 'manager', role: 'management', status: 'active' });
  await page.settle();
  assert.equal(calls.length, 1);
});

test('refresh keeps active filters visible when their values disappear from the data', async () => {
  const page = createPage();
  await page.open();
  page.filter('mriStatus', 'open');
  page.rows.manpower_records[0].status = 'closed';
  page.el('mriRefresh').click();
  await page.settle();
  assert.match(page.host.innerHTML, /<option value="open" selected>open<\/option>/);
  assert.match(page.el('mriReportPreview').innerHTML, /No records match/);
  page.el('mriExportNow').click();
  assert.equal(page.downloads.length, 0);
  assert.match(page.alerts[0], /No filtered records/);
});

test('active route waits for authentication and reads every page only once', async () => {
  const page = createPage('management', { noUser: true, initialVisible: true });
  page.rows.manpower_records = Array.from({ length: 501 }, (_, i) => ({
    id: 'req-' + i, department_id: 'dept', position: 'Position ' + i,
    headcount: 1, status: 'open', approval_status: 'approved', created_at: '2026-03-01'
  }));
  await page.settle();
  assert.equal(page.calls.length, 0);
  const restored = { id: 'manager', role: 'hr_admin', status: 'active' };
  page.changeUser(restored);
  await page.settle();
  assert.match(page.el('mriReportPreview').innerHTML, /501 matching records/);
  assert.equal(page.calls.filter(call => call.table === 'manpower_records').length, 2);
  page.changeUser(restored);
  await page.open();
  assert.equal(page.calls.filter(call => call.table === 'manpower_records').length, 2);
});

test('stale responses cannot expose reports after a session change', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const page = createPage('management', { onSelect: async table => { if (table === 'manpower_records') await gate; } });
  await page.open();
  assert.match(page.el('mriReportPreview').innerHTML, /Loading/);
  page.changeUser({ id: 'other', role: 'intern', status: 'active' });
  release();
  await page.settle();
  assert.match(page.host.innerHTML, /authorized account/);
  assert.doesNotMatch(page.host.innerHTML, /Developer/);
});
