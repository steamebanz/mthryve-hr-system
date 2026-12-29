const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'mt-time-footprints.js'), 'utf8');
const serviceSource = fs.readFileSync(path.join(__dirname, '..', 'mt-data-service.js'), 'utf8');
const indexSource = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const productionIndexSource = fs.readFileSync(path.join(__dirname, '..', 'frontend-only', 'index.html'), 'utf8');
const frontendSource = fs.readFileSync(path.join(__dirname, '..', 'frontend only', 'app.js'), 'utf8');
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());

function createPage(role = 'intern', options = {}) {
  let user = options.noUser ? null : { id: 'user-1', role, status: options.status || 'active', fullName: 'Test Intern' };
  let initialized = !options.noUser;
  let authListener;
  let boot;
  const elements = new Map();
  const observers = new Map();
  const logs = [];
  const calls = [];
  const rows = options.attendance || [];
  const masterlist = options.ojt || [];
  const reportRows = options.reports || [];
  const footprintRows = options.footprints || [];
  const profiles = options.profiles || [];
  function notify(element) {
    for (const callback of observers.get(element) || []) callback([]);
  }
  class MutationObserver {
    constructor(callback) { this.callback = callback; }
    observe(element) {
      if (!observers.has(element)) observers.set(element, []);
      observers.get(element).push(this.callback);
    }
  }
  class Element {
    constructor(id, tagName = '') {
      this.id = id;
      this.tagName = tagName.toUpperCase();
      this.children = [];
      this.dataset = {};
      this.value = '';
      this.hidden = id === 'tab-timetracking-content';
      this.classList = {
        contains: name => name === 'hidden' && this.hidden,
        add: name => { if (name === 'hidden' && !this.hidden) { this.hidden = true; notify(this); } },
        remove: name => { if (name === 'hidden' && this.hidden) { this.hidden = false; notify(this); } }
      };
    }
    set className(value) { this.hidden = value.split(/\s+/).includes('hidden'); }
    removeChildren() {
      for (const child of this.children) {
        child.removeChildren();
        if (elements.get(child.id) === child) elements.delete(child.id);
      }
      this.children = [];
    }
    set innerHTML(html) {
      this.removeChildren();
      this.html = html;
      for (const match of html.matchAll(/<([a-z][a-z0-9]*)\b([^>]*\bid="([^"]+)"[^>]*)>/gi)) {
        const element = new Element(match[3], match[1]);
        element.disabled = /\bdisabled\b/.test(match[2]);
        const value = match[2].match(/\bvalue="([^"]*)"/);
        if (value) element.value = value[1];
        const section = match[2].match(/data-tf-section="([^"]+)"/);
        if (section) element.dataset.tfSection = section[1];
        elements.set(element.id, element);
        this.children.push(element);
      }
      for (const match of html.matchAll(/<button\b([^>]*data-tf-section="([^"]+)"[^>]*)>/gi)) {
        const element = new Element('section-' + match[2]);
        element.dataset.tfSection = match[2];
        elements.set(element.id, element);
        this.children.push(element);
      }
      for (const match of html.matchAll(/<button\b([^>]*data-report-view="([^"]+)"[^>]*)>/gi)) {
        const element = new Element('report-' + match[2]);
        element.dataset.reportView = match[2];
        elements.set(element.id, element);
        this.children.push(element);
      }
    }
    get innerHTML() { return this.html || ''; }
    appendChild(child) { this.children.push(child); if (child.id) elements.set(child.id, child); }
    click() { if (!this.disabled && typeof this.onclick === 'function') return this.onclick({ target: this }); }
  }
  const host = new Element('tab-timetracking-content');
  if (!options.missingHost) elements.set(host.id, host);
  const main = new Element('main');
  const document = {
    readyState: 'complete',
    head: new Element('head'),
    createElement: () => new Element(''),
    getElementById: id => elements.get(id) || null,
    querySelector: selector => selector === 'main' ? main : null,
    querySelectorAll: selector => selector === '[data-tf-section]' ?
      [...elements.values()].filter(element => element.dataset.tfSection) : selector === '[data-report-view]' ?
      [...elements.values()].filter(element => element.dataset.reportView) : []
  };
  const store = new Map();
  const localStorage = { getItem: key => store.get(key) || null, setItem: (key, value) => store.set(key, value) };
  const window = {
    location: { hash: options.route || '#/profile' },
    switchTab(id) {
      const target = elements.get('tab-timetracking-content');
      if (target) { if (id === 'timetracking') target.classList.remove('hidden'); else target.classList.add('hidden'); }
      window.location.hash = id === 'timetracking' ? '#/time-tracking' : '#/profile';
    },
    MTAuth: {
      getUser: () => user,
      onAuthStateChange(listener) { authListener = listener; listener({ user, initialized }); }
    },
    MT_FRONTEND_MODE: options.production ? 'production' : undefined,
    MTOICAssignedPersonnel: {
      async load(userId) {
        calls.push({ type: 'assigned', userId });
        if (options.failAssignments) throw new Error('Assignment read denied');
        return options.assignedProfiles || [{ id: 'assigned-1', role: 'intern', status: 'active' }];
      }
    },
    MTDataService: {
      async logActivity(event) { calls.push({ type: 'activity', event }); },
      async select(table, query) {
        calls.push({ type: 'select', table, query });
        if (options.failSelect === table) throw new Error('RLS denied');
        if (options.failAfterRpc && table === 'attendance' && calls.some(call => call.type === 'rpc')) throw new Error('Refresh failed');
        if (options.failReportRefresh && table === 'daily_reports' && calls.some(call => call.type === 'insert' || call.name === 'review_daily_report')) throw new Error('Report refresh failed');
        if (options.onSelect) await options.onSelect(table, query);
        let data = table === 'attendance' ? rows : table === 'daily_reports' ? reportRows : table === 'footprints' ? footprintRows : table === 'profiles' ? profiles : masterlist;
        if (query.filters && !options.ignoreFilters) data = data.filter(row => query.filters.every(filter =>
          filter.operator === 'in' ? filter.value.includes(row[filter.column]) : row[filter.column] === filter.value));
        return { data: query.range ? data.slice(query.range.from, query.range.to + 1) : data };
      },
      async insert(table, record, query) {
        calls.push({ type: 'insert', table, record, query });
        if (options.failInsert && table === 'daily_reports') throw new Error('Insert denied');
        if (table === 'footprints') {
          if (options.failFootprintInsert) throw new Error('Footprint insert denied');
          footprintRows.unshift({ ...record, id: 'footprint-new', actor_id: user.id, created_at: '2026-01-01T01:00:00Z' });
          return { data: null, error: null };
        }
        const saved = { ...record, id: 'report-new', created_at: '2026-01-01T01:00:00Z' };
        reportRows.unshift(saved);
        return { data: saved, error: null };
      },
      async rpc(name, ...args) {
        calls.push({ type: 'rpc', name, args });
        if (options.failRpc) throw new Error('RPC denied');
        if (options.emptyRpc) return { data: null };
        if (name === 'review_daily_report') {
          const record = reportRows.find(row => row.id === args[0].p_report_id);
          record.status = args[0].p_status;
          record.review_notes = args[0].p_review_notes;
          record.reviewed_by = user.id;
          record.reviewed_at = '2026-01-01T09:00:00Z';
          return { data: null, error: null };
        }
        if (name === 'intern_time_in') {
          const record = { id: 'new', user_id: user.id, attendance_date: today, time_in: '2026-01-01T01:00:00Z', time_out: null, rendered_hours: null };
          rows.unshift(record);
          return { data: record };
        }
        const record = rows.find(row => row.user_id === user.id && !row.time_out);
        record.time_out = '2026-01-01T09:00:00Z';
        record.rendered_hours = '8.00';
        if (options.afterTimeOut) options.afterTimeOut();
        return { data: record };
      }
    }
  };
  vm.runInNewContext(source, {
    window, document, localStorage, Intl, Date, Promise, Number, Object, Array, String, MutationObserver,
    setTimeout: fn => { if (options.delayBoot) boot = fn; else fn(); }, setInterval, clearInterval,
    console: { error: (...args) => logs.push(args) },
    alert: message => logs.push(message)
  });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  async function open() { window.switchTab('timetracking'); await settle(); }
  async function clock(kind, body = 'Test daily report') {
    const report = elements.get(kind === 'in' ? 'mtTfSod' : 'mtTfEod');
    if (report) report.value = body;
    const button = elements.get(kind === 'in' ? 'mtTfTimeIn' : 'mtTfTimeOut');
    return button && button.onclick();
  }
  function button(id) { return elements.get(id); }
  function section(name) { const el = button('section-' + name); assert.ok(el); el.onclick(); }
  function changeUser(next, ready = true) { user = next; initialized = ready; authListener({ user, initialized }); }
  function guardActivate() {
    window.location.hash = '#/time-tracking';
    const target = elements.get('tab-timetracking-content');
    if (target) target.classList.remove('hidden');
  }
  return { window, host, calls, rows, reportRows, footprintRows, logs, open, settle, button, clock, section, changeUser, guardActivate, boot: () => boot() };
}

test('active intern Time In and Time Out use server RPCs and display rendered attendance hours', async () => {
  const ojt = [{ id: 'ojt-1', profile_id: 'user-1', name: 'Test Intern', status: 'Active', required_hours: 200, rendering_hours: 75.5 }];
  const page = createPage('intern', { ojt, afterTimeOut: () => { ojt[0].rendering_hours = 80; } });
  await page.open();
  assert.equal(page.button('mtTfTimeIn').tagName, 'BUTTON');
  assert.equal(page.button('mtTfTimeOut').tagName, 'BUTTON');
  assert.equal(page.button('mtTfTimeIn').disabled, false);
  assert.equal(page.button('mtTfTimeOut').disabled, true);
  await page.button('mtTfTimeOut').click();
  assert.equal(page.calls.filter(call => call.type === 'rpc').length, 0);
  await page.clock('in');
  assert.equal(page.calls.filter(call => call.type === 'rpc')[0].name, 'intern_time_in');
  assert.deepEqual(page.calls.filter(call => call.type === 'rpc')[0].args, []);
  assert.equal(page.button('mtTfTimeIn').disabled, true);
  assert.equal(page.button('mtTfTimeOut').disabled, false);
  assert.match(page.button('mtAttRows').innerHTML, /Jan 1, 2026, 09:00:00 AM/);
  assert.equal(page.button('mtTfTimeOut').tagName, 'BUTTON');
  await page.clock('out');
  assert.equal(page.calls.filter(call => call.type === 'rpc')[1].name, 'intern_time_out');
  assert.deepEqual(page.calls.filter(call => call.type === 'rpc')[1].args, []);
  assert.equal(page.button('mtTfTimeIn').disabled, true);
  assert.equal(page.button('mtTfTimeOut').disabled, true);
  assert.match(page.button('mtAttRows').innerHTML, /8\.00/);
  assert.match(page.button('mtTfSection').innerHTML, /Time Out recorded/);
  assert.equal(page.button('section-hours'), undefined);
  assert.equal(page.calls.filter(call => call.table === 'attendance').length, 3);
  assert.deepEqual(page.logs, []);
});

test('open prior-day session permits only Time Out; completed today prevents another Time In', async () => {
  const open = createPage('intern', { attendance: [{ id: 'old', user_id: 'user-1', attendance_date: '2020-01-01', time_in: '2020-01-01T01:00:00Z', time_out: null }] });
  await open.open();
  assert.equal(open.button('mtTfTimeIn').disabled, true);
  assert.equal(open.button('mtTfTimeOut').disabled, false);
  await open.clock('out');
  assert.equal(open.button('mtTfTimeIn').disabled, false);
  const completed = createPage('intern', { attendance: [{ id: 'today', user_id: 'user-1', attendance_date: today, time_in: '2026-01-01T01:00:00Z', time_out: '2026-01-01T02:00:00Z' }] });
  await completed.open();
  assert.equal(completed.button('mtTfTimeIn').disabled, true);
  assert.equal(completed.button('mtTfTimeOut').disabled, true);
  assert.match(completed.button('mtTfSection').innerHTML, /<button\b[^>]*id="mtTfTimeIn"[^>]*style="[^"]*border:/);
  assert.match(completed.button('mtTfSection').innerHTML, /<button\b[^>]*id="mtTfTimeOut"[^>]*style="[^"]*border:/);
  assert.match(completed.button('mtTfSection').innerHTML, /session is complete\. Time In and Time Out are disabled for today/);
  await completed.button('mtTfTimeIn').click();
  await completed.button('mtTfTimeOut').click();
  assert.equal(completed.calls.filter(call => call.type === 'rpc').length, 0);
});

test('role-specific controls and queries respect the attendance and OJT access contract', async () => {
  for (const role of ['management', 'hr_admin', 'hr_intern', 'oic', 'independent_contractor', 'intern']) {
    const page = createPage(role);
    await page.open();
    if (role === 'independent_contractor') {
      assert.match(page.host.innerHTML, /My Attendance \/ Rendered Hours/);
      assert.doesNotMatch(page.host.innerHTML, /data-tf-section="(?:hours|reports|reminders)"/);
    }
    if (role === 'intern') {
      assert.match(page.host.innerHTML, /Time Tracking \/ Rendered Hours/);
      assert.match(page.host.innerHTML, /data-tf-section="reports"/);
      assert.doesNotMatch(page.host.innerHTML, /data-tf-section="(?:hours|reminders)"/);
    }
    assert.equal(!!page.button('mtTfTimeIn'), role === 'intern', role);
    assert.equal(!!page.button('mtTfTimeOut'), role === 'intern', role);
    const attendance = page.calls.find(call => call.table === 'attendance');
    if (role === 'oic') {
      assert.ok(attendance, 'OIC should read assigned attendance only');
      assert.deepEqual(JSON.parse(JSON.stringify(attendance.query.filters)), [
        { column: 'user_id', operator: 'in', value: ['assigned-1'] }
      ]);
    } else {
      assert.equal(attendance.query.order[0].column, 'attendance_date');
      assert.equal(attendance.query.order[0].ascending, false);
      assert.equal(!!attendance.query.filters, ['intern', 'independent_contractor'].includes(role));
    }
    const ojt = page.calls.find(call => call.table === 'ojt_masterlist');
    assert.equal(!!ojt, role !== 'independent_contractor');
    if (role === 'intern') assert.equal(ojt.query.filters[0].value, 'user-1');
    if (role === 'oic') {
      assert.deepEqual(JSON.parse(JSON.stringify(ojt.query.filters)), [
        { column: 'profile_id', operator: 'in', value: ['assigned-1'] }
      ]);
      page.section('hours');
      assert.match(page.button('mtTfSection').innerHTML, /OJT progress/);
    }
  }
  const inactive = createPage('intern', { status: 'inactive' });
  await inactive.open();
  assert.equal(inactive.button('mtTfTimeIn'), undefined);
  assert.equal(inactive.button('mtTfTimeOut'), undefined);
  assert.equal(inactive.calls.length, 0);
  assert.match(inactive.button('mtTfSection').innerHTML, /active authenticated account/);
});

test('OIC attendance and OJT reads are scoped to active assigned profile IDs', async () => {
  const page = createPage('oic', {
    assignedProfiles: [{ id: 'assigned-profile', role: 'intern', status: 'active' }],
    attendance: [
      { id: 'assigned-attendance', user_id: 'assigned-profile', attendance_date: today, time_in: '2026-01-01T01:00:00Z', time_out: null },
      { id: 'other-attendance', user_id: 'other-profile', attendance_date: today, time_in: '2026-01-01T01:00:00Z', time_out: null }
    ],
    ojt: [
      { id: 'assigned-ojt', profile_id: 'assigned-profile', name: 'Stale Assigned Name', status: 'Active', required_hours: 200, rendering_hours: 50 },
      { id: 'other-ojt', profile_id: 'other-profile', name: 'Other Person', status: 'Active', required_hours: 100, rendering_hours: 20 }
    ],
    profiles: [{ id: 'assigned-profile', full_name: 'Current Assigned Name' }]
  });
  await page.open();
  const attendanceQuery = page.calls.find(call => call.table === 'attendance');
  const ojtQuery = page.calls.find(call => call.table === 'ojt_masterlist');
  assert.deepEqual(JSON.parse(JSON.stringify(attendanceQuery.query.filters)), [
    { column: 'user_id', operator: 'in', value: ['assigned-profile'] }
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(ojtQuery.query.filters)), [
    { column: 'profile_id', operator: 'in', value: ['assigned-profile'] }
  ]);
  assert.match(page.button('mtAttRows').innerHTML, /Current Assigned Name/);
  assert.doesNotMatch(page.button('mtAttRows').innerHTML, /other-profile/);

  const unfiltered = createPage('oic', {
    ignoreFilters: true,
    assignedProfiles: [{ id: 'assigned-profile', role: 'intern', status: 'active' }],
    attendance: [
      { id: 'assigned-attendance', user_id: 'assigned-profile', attendance_date: today, time_in: '2026-01-01T01:00:00Z', time_out: null },
      { id: 'other-attendance', user_id: 'other-profile', attendance_date: today, time_in: '2026-01-01T01:00:00Z', time_out: null }
    ],
    ojt: [
      { id: 'assigned-ojt', profile_id: 'assigned-profile', status: 'Active', required_hours: 200, rendering_hours: 50 },
      { id: 'other-ojt', profile_id: 'other-profile', status: 'Active', required_hours: 100, rendering_hours: 20 }
    ]
  });
  await unfiltered.open();
  assert.match(unfiltered.button('mtTfSection').innerHTML, /outside assigned personnel/);
  assert.doesNotMatch(unfiltered.button('mtTfSection').innerHTML, /Other Person/);

  const unavailable = createPage('oic', { failAssignments: true });
  await unavailable.open();
  assert.equal(unavailable.calls.some(call => call.table === 'attendance' || call.table === 'ojt_masterlist'), false);
  assert.match(unavailable.button('mtTfSection').innerHTML, /Assignment read denied/);
});

test('OIC OJT progress includes linked statuses and names assigned people without masterlist links', async () => {
  const page = createPage('oic', {
    assignedProfiles: [
      { id: 'profile-samantha', full_name: 'Samantha Nicole', role: 'intern', status: 'active', position: 'Marketing Intern' },
      { id: 'profile-von', full_name: 'Von Mark Sara', role: 'independent_contractor', status: 'active', position: 'Production Repacker' }
    ],
    profiles: [
      { id: 'profile-samantha', full_name: 'Samantha Nicole' },
      { id: 'profile-von', full_name: 'Von Mark Sara' }
    ],
    ojt: [{
      id: 'ojt-samantha', profile_id: 'profile-samantha', status: 'For Start',
      required_hours: 240, rendering_hours: 42.5
    }]
  });
  await page.open();
  page.section('hours');
  assert.match(page.button('mtTfSection').innerHTML, /Samantha Nicole/);
  assert.match(page.button('mtTfSection').innerHTML, /Von Mark Sara/);
  assert.match(page.button('mtHoursRows').innerHTML, /For Start/);
  assert.match(page.button('mtHoursRows').innerHTML, /42\.50/);
  assert.match(page.button('mtTfSection').innerHTML, /No linked OJT record/);
  assert.doesNotMatch(page.button('mtHoursRows').innerHTML, /<td>0\.00<\/td>/);
});

test('incomplete attendance is visible and blocks clocking instead of creating duplicates', async () => {
  const page = createPage('intern', {
    attendance: [{
      id: 'broken-open', user_id: 'user-1', attendance_date: today,
      time_in: 'not-a-time', time_out: null, rendered_hours: null
    }]
  });
  await page.open();
  assert.equal(page.button('mtTfTimeIn').disabled, true);
  assert.equal(page.button('mtTfTimeOut').disabled, true);
  assert.match(page.button('mtTfSection').innerHTML, /needs HR review/);
  assert.match(page.button('mtAttRows').innerHTML, /Invalid record/);
  await page.button('mtTfTimeIn').onclick();
  assert.equal(page.calls.filter(call => call.type === 'rpc').length, 0);

  const duplicate = createPage('intern');
  await duplicate.open();
  const timeInButton = duplicate.button('mtTfTimeIn');
  duplicate.button('mtTfSod').value = 'Start of day plan';
  const first = timeInButton.onclick();
  await timeInButton.onclick();
  await first;
  assert.equal(duplicate.calls.filter(call => call.type === 'rpc' && call.name === 'intern_time_in').length, 1);
});

test('Time In and Time Out persist SOD/EOD reports first and block clocks when report persistence fails', async () => {
  const page = createPage();
  await page.open();
  page.button('mtTfSod').value = 'Plan for today';
  await page.button('mtTfTimeIn').onclick();
  const sodInsert = page.calls.findIndex(call => call.type === 'insert' && call.table === 'daily_reports');
  const timeInRpc = page.calls.findIndex(call => call.type === 'rpc' && call.name === 'intern_time_in');
  assert.ok(sodInsert >= 0 && sodInsert < timeInRpc);
  assert.deepEqual(JSON.parse(JSON.stringify(page.calls[sodInsert].record)), {
    user_id: 'user-1', report_date: today, report_type: 'SOD', body: 'Plan for today', status: 'submitted'
  });

  page.button('mtTfEod').value = 'Completed assigned work';
  await page.button('mtTfTimeOut').onclick();
  const eodInsert = page.calls.findIndex(call => call.type === 'insert' && call.table === 'daily_reports' && call.record.report_type === 'EOD');
  const timeOutRpc = page.calls.findIndex(call => call.type === 'rpc' && call.name === 'intern_time_out');
  assert.ok(eodInsert >= 0 && eodInsert < timeOutRpc);
  assert.match(page.button('mtTfSection').innerHTML, /Time Out recorded/);

  const missing = createPage();
  await missing.open();
  await missing.button('mtTfTimeIn').onclick();
  assert.match(missing.button('mtTfSection').innerHTML, /Enter a start-of-day report/);
  assert.equal(missing.calls.filter(call => call.type === 'rpc').length, 0);
  assert.equal(missing.calls.some(call => call.table === 'daily_reports'), false);

  for (const failure of [{ failSelect: 'daily_reports' }, { failInsert: true }]) {
    const failed = createPage('intern', failure);
    await failed.open();
    failed.button('mtTfSod').value = 'Plan';
    await failed.button('mtTfTimeIn').onclick();
    assert.match(failed.button('mtTfSection').innerHTML, /RLS denied|Insert denied/);
    assert.equal(failed.calls.filter(call => call.type === 'rpc').length, 0);
    assert.doesNotMatch(failed.button('mtTfSection').innerHTML, /Time In recorded/);
  }

  const existing = createPage('intern', { reports: [report('submitted-sod', 'user-1', 'SOD')] });
  await existing.open();
  existing.button('mtTfSod').value = 'Retry';
  await existing.button('mtTfTimeIn').onclick();
  assert.equal(existing.calls.filter(call => call.type === 'insert' && call.table === 'daily_reports').length, 0);
  assert.equal(existing.calls.filter(call => call.type === 'rpc' && call.name === 'intern_time_in').length, 1);
});

test('OJT rendered totals use persisted masterlist values without summing attendance again', async () => {
  const page = createPage('management', {
    attendance: [
      { id: 'a1', user_id: 'intern-1', attendance_date: '2026-01-01', time_in: '2026-01-01T01:00:00Z', time_out: '2026-01-01T09:00:00Z', rendered_hours: 8 },
      { id: 'a2', user_id: 'intern-1', attendance_date: '2026-01-02', time_in: '2026-01-02T01:00:00Z', time_out: '2026-01-02T09:00:00Z', rendered_hours: 8 }
    ],
    ojt: [{ id: 'ojt-1', profile_id: 'intern-1', status: 'Active', required_hours: 200, rendering_hours: 75.5 }]
  });
  await page.open();
  page.section('hours');
  assert.match(page.button('mtHoursRows').innerHTML, /75\.50/);
  assert.doesNotMatch(page.button('mtHoursRows').innerHTML, /91\.50/);
});

test('production frontend mounts the persistent attendance and OJT module for its own routes', async () => {
  const page = createPage('intern', {
    production: true,
    ojt: [{ id: 'ojt-1', profile_id: 'user-1', status: 'Active', required_hours: 200, rendering_hours: 83.25 }]
  });
  assert.equal(page.window.MTTimeFootprints.mount(page.host, 'hours'), true);
  await page.window.MTTimeFootprints.refresh();
  assert.ok(page.button('mtHoursRows'), page.host.innerHTML);
  assert.match(page.button('mtHoursRows').innerHTML, /83\.25/);
  assert.match(productionIndexSource, /src="\.\.\/mt-time-footprints\.js\?v=6"/);
  assert.match(frontendSource, /productionOicOjtPage = productionMode && state\.page === "ojt" && state\.role === "oic"/);
  assert.match(frontendSource, /window\.MTOICOjtInformation\.mount\(ojtHost\)/);
  assert.match(frontendSource, /window\.MTTimeFootprints\.mount\(timeHost, state\.page === "ojt" \? "hours" : "time"\)/);

  const ojt = [{ id: 'ojt-1', profile_id: 'user-1', status: 'Active', required_hours: 200, rendering_hours: 75.5 }];
  const clockPage = createPage('intern', {
    production: true,
    ojt,
    afterTimeOut: () => { ojt[0].rendering_hours = 80.25; }
  });
  clockPage.window.MTTimeFootprints.mount(clockPage.host, 'time');
  await clockPage.window.MTTimeFootprints.refresh();
  await clockPage.clock('in');
  await clockPage.clock('out');
  assert.equal(clockPage.calls.filter(call => call.type === 'rpc').length, 2);
  clockPage.window.MTTimeFootprints.mount(clockPage.host, 'hours');
  await clockPage.window.MTTimeFootprints.refresh();
  assert.match(clockPage.button('mtHoursRows').innerHTML, /80\.25/);
});

test('production mount waits for initialized active authentication and loads only its section data', async () => {
  const pending = createPage('intern', { production: true, noUser: true });
  assert.equal(pending.window.MTTimeFootprints.mount(pending.host, 'hours'), true);
  assert.match(pending.button('mtTfSection').innerHTML, /Checking authentication/);
  await pending.window.MTTimeFootprints.refresh();
  assert.equal(pending.calls.filter(call => call.type === 'select' || call.type === 'rpc').length, 0);

  const active = { id: 'user-1', role: 'intern', status: 'active' };
  pending.changeUser(active, false);
  await pending.settle();
  assert.equal(pending.calls.filter(call => call.type === 'select' || call.type === 'rpc').length, 0);
  pending.changeUser(active, true);
  await pending.settle();
  assert.ok(pending.calls.some(call => call.table === 'ojt_masterlist'));
  assert.equal(pending.calls.some(call => call.table === 'attendance' || call.table === 'daily_reports' || call.table === 'footprints'), false);

  for (const account of [null, { id: 'inactive-user', role: 'intern', status: 'inactive' }]) {
    const denied = createPage('intern', { production: true, noUser: true });
    denied.window.MTTimeFootprints.mount(denied.host, 'reports');
    denied.changeUser(account, true);
    await denied.settle();
    assert.match(denied.button('mtTfSection').innerHTML, /active authenticated account is required/);
    assert.equal(denied.calls.filter(call => call.type === 'select' || call.type === 'rpc').length, 0);
  }

  const reports = createPage('hr_admin', { production: true });
  reports.window.MTTimeFootprints.mount(reports.host, 'reports');
  await reports.settle();
  assert.ok(reports.calls.some(call => call.table === 'daily_reports'));
  assert.equal(reports.calls.some(call => call.table === 'attendance' || call.table === 'ojt_masterlist' || call.table === 'footprints'), false);
});

test('production session changes clear and reload data for the newly active account', async () => {
  const page = createPage('intern', {
    production: true,
    attendance: [{ id: 'old-session-record', user_id: 'user-1', attendance_date: today, time_in: '2026-01-01T01:00:00Z', time_out: null }]
  });
  page.window.MTTimeFootprints.mount(page.host, 'time');
  await page.settle();
  assert.match(page.button('mtAttRows').innerHTML, /user-1/);
  page.changeUser({ id: 'user-2', role: 'intern', status: 'active' });
  await page.settle();
  const reads = page.calls.filter(call => call.table === 'attendance');
  assert.equal(reads.length, 2);
  assert.equal(reads[0].query.filters[0].value, 'user-1');
  assert.equal(reads[1].query.filters[0].value, 'user-2');
  assert.doesNotMatch(page.button('mtAttRows').innerHTML, /user-1/);
});

test('load, RPC and empty-result failures are explicit and never fall back to sample attendance', async () => {
  const loadFailure = createPage('intern', { failSelect: 'attendance' });
  await loadFailure.open();
  assert.match(loadFailure.button('mtTfSection').innerHTML, /RLS denied/);
  assert.doesNotMatch(loadFailure.button('mtTfSection').innerHTML, /ATT-1001/);
  assert.equal(loadFailure.button('mtTfTimeIn'), undefined);
  const ojtFailure = createPage('management', { failSelect: 'ojt_masterlist' });
  await ojtFailure.open();
  ojtFailure.section('hours');
  assert.match(ojtFailure.button('mtTfSection').innerHTML, /RLS denied/);
  for (const option of [{ failRpc: true }, { emptyRpc: true }]) {
    const page = createPage('intern', option);
    await page.open();
    await page.clock('in');
    assert.match(page.button('mtTfSection').innerHTML, option.failRpc ? /RPC denied/ : /returned no valid record/);
    assert.doesNotMatch(page.button('mtTfSection').innerHTML, /Time In recorded/);
  }
  const refreshFailure = createPage('intern', { failAfterRpc: true });
  await refreshFailure.open();
  await refreshFailure.clock('in');
  assert.match(refreshFailure.button('mtTfSection').innerHTML, /Time In recorded/);
  assert.match(refreshFailure.button('mtTfSection').innerHTML, /Refresh failed/);
  assert.ok(refreshFailure.button('mtTfRefresh'));
});

test('empty masterlist and missing required hours do not fabricate progress', async () => {
  const empty = createPage('management');
  await empty.open();
  empty.section('hours');
  assert.match(empty.button('mtHoursRows').innerHTML, /No linked OJT masterlist records/);
  const missing = createPage('management', { ojt: [{ id: 'x', profile_id: 'user-1', name: 'Intern', status: 'Active', required_hours: null, rendering_hours: 12 }] });
  await missing.open();
  missing.section('hours');
  assert.match(missing.button('mtHoursRows').innerHTML, /12\.00/);
  assert.match(missing.button('mtHoursRows').innerHTML, /Unavailable/);
});

test('rendered hours filters combine name and eligible status without logging navigation', async () => {
  const ojt = [
    { id: '1', name: 'Alex Active', status: 'Active', required_hours: 100, rendering_hours: 25 },
    { id: '2', name: 'Alex Complete', status: 'Completed', required_hours: 100, rendering_hours: 100 },
    { id: '3', name: 'Alex Pending', status: 'For Start', required_hours: 100, rendering_hours: 0 },
    { id: '4', name: 'Bea Active', status: 'Active', required_hours: 100, rendering_hours: 50 }
  ];
  const page = createPage('management', { ojt });
  await page.open();
  page.section('hours');
  assert.match(page.button('mtHoursRows').innerHTML, /Alex Active/);
  assert.match(page.button('mtHoursRows').innerHTML, /Alex Complete/);
  assert.match(page.button('mtHoursRows').innerHTML, /Alex Pending/);
  page.button('mtHoursSearch').value = 'alex';
  page.button('mtHoursStatus').value = 'Active';
  page.button('mtHoursStatus').onchange();
  assert.match(page.button('mtHoursRows').innerHTML, /Alex Active/);
  assert.doesNotMatch(page.button('mtHoursRows').innerHTML, /Alex Complete|Alex Pending|Bea Active/);
  assert.equal(page.calls.filter(call => call.type === 'activity').length, 0);
});

test('session changes clear previously loaded attendance', async () => {
  const page = createPage('management', { attendance: [{ id: 'a', user_id: 'other', attendance_date: today, time_in: '2026-01-01T01:00:00Z', time_out: null }] });
  await page.open();
  assert.match(page.button('mtAttRows').innerHTML, /other/);
  page.changeUser({ id: 'user-1', role: 'intern', status: 'active' });
  await page.settle();
  assert.doesNotMatch(page.button('mtAttRows').innerHTML, /other/);
});

test('attendance, OJT hours, and reports use current profile names through stable IDs', async () => {
  const page = createPage('management', {
    attendance: [{ id: 'att-1', user_id: 'profile-1', attendance_date: today, time_in: '2026-01-01T01:00:00Z', time_out: null }],
    ojt: [{ id: 'ojt-1', profile_id: 'profile-1', name: 'Stale OJT Name', status: 'Active', required_hours: 200, rendering_hours: 50 }],
    profiles: [{ id: 'profile-1', full_name: 'Current Profile Name' }]
  });
  await page.open();
  assert.match(page.button('mtAttRows').innerHTML, /Current Profile Name/);
  page.section('hours');
  assert.match(page.button('mtHoursRows').innerHTML, /Current Profile Name/);
  assert.doesNotMatch(page.button('mtHoursRows').innerHTML, /Stale OJT Name/);
  const profileQuery = page.calls.find(call => call.table === 'profiles');
  assert.deepEqual(JSON.parse(JSON.stringify(profileQuery.query.filters)), [
    { column: 'id', operator: 'in', value: ['profile-1'] }
  ]);

  const reportPage = createPage('intern', {
    reports: [report('linked-report', 'user-1', 'SOD')],
    profiles: [{ id: 'user-1', full_name: 'Latest Intern Name' }]
  });
  await openReports(reportPage);
  assert.match(reportPage.button('mtReportRows').innerHTML, /Latest Intern Name/);
});

test('pagination includes older open sessions before enabling Time In', async () => {
  const rows = Array.from({ length: 500 }, (_, i) => ({
    id: 'closed-' + i, user_id: 'user-1', attendance_date: '2021-01-01',
    time_in: '2021-01-01T01:00:00Z', time_out: '2021-01-01T02:00:00Z'
  }));
  rows.push({ id: 'old-open', user_id: 'user-1', attendance_date: '2020-01-01', time_in: '2020-01-01T01:00:00Z', time_out: null });
  const page = createPage('intern', { attendance: rows });
  await page.open();
  assert.equal(page.calls.filter(call => call.table === 'attendance').length, 2);
  assert.equal(page.button('mtTfTimeIn').disabled, true);
  assert.equal(page.button('mtTfTimeOut').disabled, false);
});

test('data service permits authenticated attendance reads and passes no RPC arguments', async () => {
  const calls = [];
  const query = {
    select(columns) { calls.push(['select', columns]); return this; },
    eq(column, value) { calls.push(['eq', column, value]); return this; },
    order(column, options) { calls.push(['order', column, options.ascending]); return this; },
    range(from, to) { calls.push(['range', from, to]); return this; },
    then(resolve) { return Promise.resolve({ data: [], error: null }).then(resolve); }
  };
  const window = { MTAuth: { onAuthStateChange: fn => fn({ initialized: true, user: { id: 'user-1', status: 'active' } }) } };
  vm.runInNewContext(serviceSource, { window, Promise, Number, Object, Array, Error });
  window.MTDataService.registerClient({
    from(table) { calls.push(['from', table]); return query; },
    rpc(name, args) { calls.push(['rpc', name, Object.keys(args)]); return Promise.resolve({ data: { id: 'a' }, error: null }); }
  });
  await window.MTDataService.select('attendance', { columns: 'id', filters: [{ column: 'user_id', value: 'user-1' }], order: { column: 'attendance_date', ascending: false }, range: { from: 0, to: 499 } });
  await window.MTDataService.rpc('intern_time_in');
  assert.deepEqual(calls, [['from', 'attendance'], ['select', 'id'], ['eq', 'user_id', 'user-1'], ['order', 'attendance_date', false], ['range', 0, 499], ['rpc', 'intern_time_in', []]]);
});

function report(id, userId, type, status = 'submitted', date = today) {
  return { id, user_id: userId, report_type: type, report_date: date, body: 'Actual report body', status, created_at: '2026-01-01T01:00:00Z', updated_at: '2026-01-01T01:00:00Z', reviewed_by: null, reviewed_at: null, review_notes: null };
}
async function openReports(page) {
  await page.open();
  page.section('reports');
  await page.settle();
}

test('intern sees only live own reports with their real status and timestamps', async () => {
  const page = createPage('intern', { reports: [report('one', 'user-1', 'SOD', 'reviewed'), report('two', 'user-1', 'EOD', 'needs_revision'), report('other', 'other-user', 'SOD')] });
  await openReports(page);
  const query = page.calls.find(call => call.table === 'daily_reports').query;
  assert.equal(query.filters[0].column, 'user_id');
  assert.equal(query.filters[0].value, 'user-1');
  assert.match(page.button('mtReportRows').innerHTML, /Reviewed/);
  assert.match(page.button('mtReportRows').innerHTML, /Needs Revision/);
  assert.match(page.button('mtReportRows').innerHTML, /Jan 1, 2026, 09:00:00 AM/);
  assert.doesNotMatch(page.button('mtReportRows').innerHTML, /other-user|SOD-1001/);
  page.button('report-one').onclick();
  assert.match(page.button('mtTfModalBody').innerHTML, /Actual report body/);
  assert.equal(page.button('mtReportReviewed'), undefined);
});

test('intern submits validated reports and duplicate submissions are blocked', async () => {
  const page = createPage();
  await openReports(page);
  assert.ok(page.button('mtNewSod'));
  assert.ok(page.button('mtNewEod'));
  page.button('mtNewSod').onclick();
  page.button('mtReportText').value = '   ';
  await page.button('mtSaveReport').onclick();
  assert.match(page.button('mtReportFormError').textContent, /report body/);
  assert.equal(page.calls.filter(call => call.type === 'insert').length, 0);
  page.button('mtReportText').value = '  Work plan  ';
  await page.button('mtSaveReport').onclick();
  const insert = page.calls.find(call => call.type === 'insert');
  assert.equal(insert.table, 'daily_reports');
  assert.deepEqual(JSON.parse(JSON.stringify(insert.record)), { user_id: 'user-1', report_date: today, report_type: 'SOD', body: 'Work plan', status: 'submitted' });
  assert.match(page.button('mtTfSection').innerHTML, /SOD report submitted/);
  page.button('mtNewSod').onclick();
  assert.equal(page.button('mtSaveReport').disabled, true);
  assert.match(page.button('mtReportFormError').textContent, /already been submitted/);
  page.button('mtTfModalClose').onclick();
  page.button('mtNewEod').onclick();
  page.button('mtReportText').value = 'Completed work';
  await page.button('mtSaveReport').onclick();
  assert.equal(page.calls.filter(call => call.table === 'daily_reports' && call.type === 'insert')[1].record.report_type, 'EOD');
});

test('fresh duplicate check catches reports created after the list loaded', async () => {
  const page = createPage();
  await openReports(page);
  page.button('mtNewSod').onclick();
  page.button('mtReportText').value = 'Plan';
  page.reportRows.push(report('other-tab', 'user-1', 'SOD'));
  await page.button('mtSaveReport').onclick();
  assert.match(page.button('mtReportFormError').textContent, /already been submitted/);
  assert.equal(page.calls.filter(call => call.type === 'insert').length, 0);
});

test('review controls and RPCs are limited to active authorized roles', async () => {
  for (const role of ['management', 'hr_admin', 'hr_intern', 'oic', 'independent_contractor', 'intern']) {
    const page = createPage(role, { reports: [report('r1', 'user-1', 'SOD')] });
    if (role === 'independent_contractor') {
      await page.open();
      assert.equal(page.button('section-reports'), undefined);
      assert.equal(page.button('section-reminders'), undefined);
      assert.equal(page.calls.some(call => call.table === 'daily_reports'), false);
      continue;
    }
    await openReports(page);
    const review = ['management', 'hr_admin', 'hr_intern'].includes(role);
    const query = page.calls.find(call => call.table === 'daily_reports').query;
    assert.equal(!!query.filters, !review, role);
    assert.equal(!!page.button('mtNewSod'), role === 'intern', role);
    page.button('report-r1').onclick();
    assert.equal(!!page.button('mtReportReviewed'), review, role);
    assert.equal(!!page.button('mtReportRevision'), review, role);
    if (review) {
      page.button('mtReportReviewNotes').value = ' Please revise ';
      await page.button('mtReportRevision').onclick();
      const call = page.calls.find(item => item.name === 'review_daily_report');
      assert.deepEqual(JSON.parse(JSON.stringify(call.args[0])), { p_report_id: 'r1', p_status: 'needs_revision', p_review_notes: 'Please revise' });
      assert.match(page.button('mtReportRows').innerHTML, /Needs Revision/);
      page.button('report-r1').onclick();
      page.button('mtReportReviewNotes').value = ' ';
      await page.button('mtReportReviewed').onclick();
      const calls = page.calls.filter(item => item.name === 'review_daily_report');
      assert.equal(calls[1].args[0].p_status, 'reviewed');
      assert.equal(calls[1].args[0].p_review_notes, null);
      assert.match(page.button('mtReportRows').innerHTML, /Reviewed/);
      page.button('report-r1').onclick();
      assert.match(page.button('mtTfModalBody').innerHTML, /user-1/);
      assert.match(page.button('mtTfModalBody').innerHTML, /Jan 1, 2026, 05:00:00 PM/);
      assert.match(page.button('mtTfModalBody').innerHTML, /No review notes/);
      assert.equal(page.calls.filter(item => item.table === 'daily_reports' && item.type === 'insert').length, 0);
    }
  }
  const inactive = createPage('intern', { status: 'inactive' });
  await openReports(inactive);
  assert.equal(inactive.button('mtNewSod'), undefined);
  assert.match(inactive.button('mtTfSection').innerHTML, /active authenticated account/);
});

test('report load, submission, review and refresh failures are visible', async () => {
  const loadFailure = createPage('intern', { failSelect: 'daily_reports' });
  await openReports(loadFailure);
  assert.match(loadFailure.button('mtTfSection').innerHTML, /RLS denied/);
  assert.doesNotMatch(loadFailure.button('mtTfSection').innerHTML, /SOD-1001/);
  const submitFailure = createPage('intern', { failInsert: true });
  await openReports(submitFailure);
  submitFailure.button('mtNewSod').onclick();
  submitFailure.button('mtReportText').value = 'Plan';
  await submitFailure.button('mtSaveReport').onclick();
  assert.match(submitFailure.button('mtReportFormError').textContent, /Insert denied/);
  assert.equal(submitFailure.button('mtReportText').value, 'Plan');
  const reviewFailure = createPage('hr_admin', { reports: [report('r1', 'user-1', 'EOD')], failRpc: true });
  await openReports(reviewFailure);
  reviewFailure.button('report-r1').onclick();
  reviewFailure.button('mtReportReviewNotes').value = 'Please improve';
  await reviewFailure.button('mtReportReviewed').onclick();
  assert.match(reviewFailure.button('mtReportReviewError').textContent, /RPC denied/);
  assert.equal(reviewFailure.button('mtReportReviewNotes').value, 'Please improve');
  const refreshFailure = createPage('intern', { failReportRefresh: true });
  await openReports(refreshFailure);
  refreshFailure.button('mtNewSod').onclick();
  refreshFailure.button('mtReportText').value = 'Plan';
  await refreshFailure.button('mtSaveReport').onclick();
  assert.match(refreshFailure.button('mtTfSection').innerHTML, /SOD report submitted/);
  assert.match(refreshFailure.button('mtTfSection').innerHTML, /Report refresh failed/);
});

test('late report responses cannot expose the previous session', async () => {
  let release;
  let first = true;
  const gate = new Promise(resolve => { release = resolve; });
  const page = createPage('management', {
    reports: [report('other', 'other-user', 'SOD')],
    onSelect: async table => { if (table === 'daily_reports' && first) { first = false; await gate; } }
  });
  await page.open();
  page.section('reports');
  await page.settle();
  page.changeUser({ id: 'user-1', role: 'intern', status: 'active' });
  await page.settle();
  release();
  await page.settle();
  assert.doesNotMatch(page.button('mtReportRows').innerHTML, /other-user/);
  assert.match(page.button('mtReportRows').innerHTML, /No records/);
});

test('real data service allowlists daily_reports', async () => {
  const query = { select() { return this; }, then(resolve) { return Promise.resolve({ data: [], error: null }).then(resolve); } };
  const window = { MTAuth: { onAuthStateChange: fn => fn({ initialized: true, user: { id: 'user-1', status: 'active' } }) } };
  vm.runInNewContext(serviceSource, { window, Promise, Number, Object, Array, Error });
  let table;
  window.MTDataService.registerClient({ from(name) { table = name; return query; }, rpc() { return Promise.resolve({ data: null, error: null }); } });
  await window.MTDataService.select('daily_reports');
  assert.equal(table, 'daily_reports');
});

test('active route restores after guard runs before the module creates its host', async () => {
  const page = createPage('intern', { missingHost: true, delayBoot: true, route: '#/time-tracking' });
  assert.equal(page.calls.length, 0);
  page.boot();
  await page.settle();
  assert.ok(page.button('mtTfTimeIn'));
  assert.equal(page.window.location.hash, '#/time-tracking');
  assert.equal(page.calls.filter(call => call.table === 'attendance').length, 1);
  assert.equal(page.calls.filter(call => call.table === 'ojt_masterlist').length, 1);
  page.boot();
  await page.settle();
  assert.equal(page.calls.filter(call => call.table === 'attendance').length, 1);
  const defaultPage = createPage('intern', { missingHost: true, delayBoot: true });
  defaultPage.boot();
  await defaultPage.settle();
  assert.equal(defaultPage.window.location.hash, '#/profile');
  assert.equal(defaultPage.calls.length, 0);
});

test('restored authentication and direct guard activation load once without a navigation click', async () => {
  const page = createPage('intern', { noUser: true, route: '#/time-tracking' });
  page.guardActivate();
  await page.settle();
  assert.equal(page.calls.length, 0);
  const user = { id: 'user-1', role: 'intern', status: 'active' };
  page.changeUser(user, false);
  await page.settle();
  assert.equal(page.calls.length, 0);
  page.changeUser(user);
  await page.settle();
  assert.ok(page.button('mtTfTimeIn'));
  page.changeUser(user);
  page.guardActivate();
  page.window.switchTab('timetracking');
  await page.settle();
  assert.equal(page.calls.filter(call => call.table === 'attendance').length, 1);
  assert.equal(page.calls.filter(call => call.table === 'ojt_masterlist').length, 1);
  page.window.switchTab('profile');
  page.guardActivate();
  await page.settle();
  assert.equal(page.calls.filter(call => call.table === 'attendance').length, 2);

  const laterGuard = createPage('intern', { noUser: true, route: '#/time-tracking' });
  laterGuard.changeUser(user);
  assert.equal(laterGuard.calls.length, 0);
  laterGuard.guardActivate();
  await laterGuard.settle();
  assert.ok(laterGuard.button('mtTfTimeIn'));
  assert.equal(laterGuard.calls.filter(call => call.table === 'attendance').length, 1);
});

test('successful attendance, submission and review actions do not duplicate centralized footprints', async () => {
  const intern = createPage();
  await intern.open();
  await intern.clock('in');
  await intern.clock('out');
  intern.section('reports');
  await intern.settle();
  intern.button('mtNewSod').onclick();
  intern.button('mtReportDateInput').value = '2099-12-31';
  intern.button('mtReportDateInput').onchange();
  intern.button('mtReportText').value = 'Private report content';
  await intern.button('mtSaveReport').onclick();
  const writes = intern.calls.filter(call => call.type === 'insert' && call.table === 'footprints');
  assert.deepEqual(writes, []);
  assert.equal(intern.calls.filter(call => call.type === 'rpc' && /^intern_time_/.test(call.name)).length, 2);
  assert.equal(intern.calls.filter(call => call.type === 'insert' && call.table === 'daily_reports').length, 3);
  assert.equal(intern.calls.find(call => call.table === 'daily_reports' && call.type === 'insert' && call.record.body === 'Private report content').query.returning, 'id');
  const reviewer = createPage('hr_admin', { reports: [report('r1', 'user-1', 'EOD')] });
  await openReports(reviewer);
  reviewer.button('report-r1').onclick();
  reviewer.button('mtReportReviewNotes').value = 'Private notes';
  await reviewer.button('mtReportRevision').onclick();
  reviewer.button('report-r1').onclick();
  await reviewer.button('mtReportReviewed').onclick();
  assert.equal(reviewer.calls.filter(call => call.table === 'footprints' && call.type === 'insert').length, 0);
  assert.equal(reviewer.calls.filter(call => call.type === 'rpc' && call.name === 'review_daily_report').length, 2);
});

test('centralized activity logging failures do not change successful primary-action feedback', async () => {
  const intern = createPage('intern', { failFootprintInsert: true });
  await intern.open();
  await intern.clock('in');
  assert.match(intern.button('mtTfSection').innerHTML, /Time In recorded/);
  assert.doesNotMatch(intern.button('mtTfSection').innerHTML, /Activity could not be recorded/);
  assert.equal(intern.calls.filter(call => call.name === 'intern_time_in').length, 1);
  assert.equal(intern.calls.filter(call => call.table === 'footprints').length, 0);
  intern.section('reports');
  await intern.settle();
  intern.button('mtNewEod').onclick();
  intern.button('mtReportText').value = 'Report';
  await intern.button('mtSaveReport').onclick();
  assert.match(intern.button('mtTfSection').innerHTML, /EOD report submitted/);
  assert.doesNotMatch(intern.button('mtTfSection').innerHTML, /Activity could not be recorded/);
  assert.equal(intern.calls.filter(call => call.table === 'daily_reports' && call.type === 'insert').length, 2);
  const reviewer = createPage('management', { reports: [report('r1', 'user-1', 'SOD')], failFootprintInsert: true });
  await openReports(reviewer);
  reviewer.button('report-r1').onclick();
  await reviewer.button('mtReportReviewed').onclick();
  assert.match(reviewer.button('mtTfSection').innerHTML, /Report marked Reviewed/);
  assert.doesNotMatch(reviewer.button('mtTfSection').innerHTML, /Activity could not be recorded/);
  assert.equal(reviewer.calls.filter(call => call.name === 'review_daily_report').length, 1);
  assert.equal(reviewer.calls.filter(call => call.table === 'footprints').length, 0);
  const failure = createPage('intern', { failRpc: true });
  await failure.open();
  await failure.clock('in');
  assert.equal(failure.calls.filter(call => call.table === 'footprints').length, 0);
  assert.match(failure.button('mtTfSection').innerHTML, /SOD report was saved, but attendance was not recorded/);
});

test('footprints scope personal views to the current account and show visible actor names', async () => {
  for (const role of ['management', 'hr_admin', 'hr_intern', 'oic', 'independent_contractor', 'intern']) {
    const page = createPage(role, {
      profiles: [{ id: 'actor-1', full_name: 'Actual Actor' }],
      footprints: [
        { id: 'f1', actor_id: 'actor-1', action: 'time_in', entity_type: 'attendance', entity_id: 'a1', metadata: { origin: '<unsafe>' }, created_at: '2026-01-01T01:00:00Z' },
        { id: 'f2', actor_id: 'user-1', action: 'time_out', entity_type: 'attendance', entity_id: 'a2', metadata: {}, created_at: '2026-01-01T01:00:00Z' }
      ]
    });
    await page.open();
    const systemWide = ['management', 'hr_admin'].includes(role);
    assert.equal(!!page.button('section-footprints'), role !== 'oic', role);
    if (role === 'oic') {
      assert.equal(page.calls.filter(call => call.table === 'footprints').length, 0);
      continue;
    }
    page.section('footprints');
    await page.settle();
    const query = page.calls.find(call => call.table === 'footprints').query;
    if (systemWide) {
      assert.equal(query.filters, undefined);
      assert.match(page.button('mtFootRows').innerHTML, /Actual Actor.*time_in.*attendance.*a1/);
    } else {
      assert.equal(query.filters[0].column, 'actor_id');
      assert.equal(query.filters[0].value, 'user-1');
      assert.match(page.button('mtFootRows').innerHTML, /Test Intern.*time_out.*attendance.*a2/);
      assert.doesNotMatch(page.button('mtFootRows').innerHTML, /Actual Actor|a1/);
    }
    assert.match(page.button('mtFootRows').innerHTML, /Jan 1, 2026, 09:00:00 AM/);
    assert.doesNotMatch(page.button('mtFootRows').innerHTML, /actor-1|&lt;unsafe&gt;/);
    assert.match(page.button('mtTfSection').innerHTML, /not a complete or tamper-proof audit trail/);
    await page.button('mtFootRefresh').onclick();
    assert.equal(page.calls.filter(call => call.table === 'footprints').length, 2);
  }
  const empty = createPage('management');
  await empty.open();
  empty.section('footprints');
  await empty.settle();
  assert.match(empty.button('mtFootRows').innerHTML, /No records/);
  assert.doesNotMatch(empty.button('mtFootRows').innerHTML, /sample|FP-1001/i);
  const denied = createPage('management', { failSelect: 'footprints' });
  await denied.open();
  denied.section('footprints');
  await denied.settle();
  assert.match(denied.button('mtTfSection').innerHTML, /RLS denied/);
  assert.ok(denied.button('mtFootRefresh'));
});

test('personal footprints reject a service response containing another actor', async () => {
  const page = createPage('intern', { ignoreFilters: true, footprints: [
    { id: 'other', actor_id: 'other-user', action: 'login', metadata: {} }
  ] });
  await page.open();
  page.section('footprints');
  await page.settle();
  assert.match(page.button('mtTfSection').innerHTML, /outside your account/);
  assert.doesNotMatch(page.button('mtTfSection').innerHTML, /other-user/);
});

test('late footprint responses cannot expose a previous privileged session', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const page = createPage('management', {
    footprints: [{ id: 'f1', actor_id: 'other', action: 'time_in', entity_type: 'attendance', entity_id: 'a1', metadata: {}, created_at: '2026-01-01T01:00:00Z' }],
    onSelect: table => table === 'footprints' ? gate : undefined
  });
  await page.open();
  page.section('footprints');
  await page.settle();
  page.changeUser({ id: 'user-1', role: 'intern', status: 'active' });
  await page.settle();
  release();
  await page.settle();
  assert.ok(page.button('section-footprints'));
  assert.match(page.button('mtFootRows').innerHTML, /No records/);
  assert.doesNotMatch(page.button('mtFootRows').innerHTML, /other|attendance.*a1/);
});

test('reminders derive only from live visible sources and refresh without simulated records', async () => {
  const attendance = [
    { id: 'a1', user_id: 'user-1', attendance_date: '2026-01-01', time_in: '2026-01-01T01:00:00Z', time_out: null },
    { id: 'a2', user_id: 'other', attendance_date: '2026-01-02', time_in: '2026-01-02T01:00:00Z', time_out: null }
  ];
  const ojt = [
    { id: 'o1', profile_id: 'user-1', name: 'Test Intern', required_hours: 200, rendering_hours: 75 },
    { id: 'o2', profile_id: 'other', name: 'Other Intern', required_hours: 100, rendering_hours: 20 }
  ];
  const reports = [report('r1', 'user-1', 'SOD', 'needs_revision'), report('r2', 'other', 'EOD', 'needs_revision')];
  for (const role of ['intern', 'independent_contractor', 'oic', 'management', 'hr_admin', 'hr_intern']) {
    const page = createPage(role, { attendance, ojt, reports });
    await page.open();
    if (role === 'intern') {
      assert.equal(page.button('section-reminders'), undefined);
      assert.ok(page.button('section-reports'));
      continue;
    }
    if (role === 'independent_contractor') {
      assert.equal(page.button('section-reminders'), undefined);
      assert.equal(page.calls.some(call => call.table === 'daily_reports'), false);
      continue;
    }
    page.section('reminders');
    await page.settle();
    const content = page.button('mtTfSection').innerHTML;
    assert.match(content, /Derived Reminders.*not saved reminders/);
    if (role !== 'oic') assert.match(content, /Open Time In/);
    assert.match(content, /Report needs revision/);
    assert.equal(/other/.test(content) || /Other Intern/.test(content), !['intern', 'independent_contractor', 'oic'].includes(role), role);
    assert.equal(/OJT hours remaining/.test(content), !['oic', 'independent_contractor'].includes(role), role);
    if (role === 'intern') assert.match(content, /125\.00 hours remaining/);
    if (role === 'independent_contractor') assert.match(content, /OJT progress is unavailable/);
    assert.doesNotMatch(content, /Missing SOD|Missing EOD|Overdue|REM-1001/);
    const reads = page.calls.filter(call => call.type === 'select').length;
    await page.button('mtReminderRefresh').onclick();
    assert.ok(page.calls.filter(call => call.type === 'select').length > reads);
    assert.equal(page.calls.filter(call => call.type === 'insert').length, 0);
  }
});

test('footprint and reminder screens show loading, empty and source error states', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const page = createPage('management', { onSelect: table => table === 'footprints' ? gate : undefined });
  await page.open();
  page.section('footprints');
  assert.match(page.button('mtTfSection').innerHTML, /Loading footprints/);
  release();
  await page.settle();
  assert.match(page.button('mtFootRows').innerHTML, /No records/);

  let releaseReports;
  const reportGate = new Promise(resolve => { releaseReports = resolve; });
  const reminders = createPage('management', { onSelect: table => table === 'daily_reports' ? reportGate : undefined });
  await reminders.open();
  reminders.section('reminders');
  assert.match(reminders.button('mtTfSection').innerHTML, /Loading reminder sources/);
  releaseReports();
  await reminders.settle();
  assert.match(reminders.button('mtTfSection').innerHTML, /No records/);
  const denied = createPage('management', { failSelect: 'daily_reports' });
  await denied.open();
  denied.section('reminders');
  await denied.settle();
  assert.match(denied.button('mtTfSection').innerHTML, /Reminders could not be derived: Reports: RLS denied/);
  assert.ok(denied.button('mtReminderRefresh'));
});

test('scripts load after the authenticated data service', () => {
  assert.ok(indexSource.indexOf('src="mt-data-service.js"') < indexSource.indexOf('src="mt-time-footprints.js'));
  assert.ok(indexSource.indexOf('src="mt-auth.js') < indexSource.indexOf('src="mt-time-footprints.js'));
  assert.match(indexSource, /src="mt-time-footprints\.js\?v=6"/);
});
