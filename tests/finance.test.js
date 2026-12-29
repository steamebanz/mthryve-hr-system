const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'mt-finance.js'), 'utf8')
  .replace('function boot(){', 'window.__financeActions={openForm:openForm,saveRecord:saveRecord,changeStatusOrDelete:changeStatusOrDelete};\nfunction boot(){');
const authSource = fs.readFileSync(path.join(__dirname, '..', 'mt-auth.js'), 'utf8');
const sharedSource = fs.readFileSync(path.join(__dirname, '..', 'mt-finance-announcements.js'), 'utf8');
const indexSource = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));

function record(id, profileId, status) {
  return {
    id, profile_id: profileId, period_start: '2026-11-01', period_end: '2026-11-15',
    description: 'Service fee', amount: '1250.75', currency: 'PHP', status,
    published_at: status === 'draft' ? null : '2026-11-16T00:00:00Z',
    created_by: 'hr', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z'
  };
}

function createPage(role = 'management', options = {}) {
  let current = options.noUser ? null : { id: 'user-1', role, status: options.status || 'active', fullName: 'Own Profile' };
  let listener;
  const elements = new Map(), observers = new Map(), calls = [];
  const rows = options.rows || [];
  const profiles = options.profiles || [{ id: 'user-1', full_name: 'Own Profile' }, { id: 'other', full_name: 'Other Profile' }];
  const errors = [];
  const notify = el => (observers.get(el) || []).forEach(fn => fn());
  class MutationObserver {
    constructor(callback) { this.callback = callback; }
    observe(el) { observers.set(el, [...(observers.get(el) || []), this.callback]); }
  }
  class Element {
    constructor(id, tagName = '') {
      this.id = id; this.tagName = tagName.toUpperCase(); this.dataset = {}; this.children = [];
      this.listeners = {}; this.value = ''; this.disabled = false; this.hidden = id === 'tab-finance-content';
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
    parse(html) {
      for (const match of html.matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/gi)) {
        const attrs = match[2], id = (attrs.match(/\bid="([^"]+)"/) || [])[1];
        if (!id && !/\bdata-finance-/.test(attrs)) continue;
        const child = new Element(id || '', match[1]);
        child.parentNode = this;
        child.disabled = /\bdisabled\b/.test(attrs);
        child.value = (attrs.match(/\bvalue="([^"]*)"/) || [,''])[1];
        for (const data of attrs.matchAll(/\bdata-([a-z-]+)="([^"]*)"/g)) {
          child.dataset[data[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = data[2];
        }
        if (id) elements.set(id, child);
        this.children.push(child);
      }
    }
    set innerHTML(html) { this.clear(); this.html = html; this.parse(html); }
    get innerHTML() { return this.html || ''; }
    appendChild(child) { child.parentNode = this; this.children.push(child); if (child.id) elements.set(child.id, child); }
    insertAdjacentHTML(where, html) { this.parse(html); }
    addEventListener(type, fn) { (this.listeners[type] || (this.listeners[type] = [])).push(fn); }
    contains(child) { for (let node = child; node; node = node.parentNode) if (node === this) return true; return false; }
    closest(selector) { return selector === 'button' && this.tagName === 'BUTTON' ? this : null; }
    click() {
      if (this.disabled) return;
      const event = { target: this, preventDefault() {} };
      let result;
      for (let node = this; node; node = node.parentNode) {
        for (const fn of node.listeners.click || []) result = fn(event);
      }
      return result;
    }
  }
  const main = new Element('main'), host = new Element('tab-finance-content', 'section');
  host.hidden = !options.initialVisible;
  main.appendChild(host);
  const document = {
    readyState: 'complete',
    querySelector: value => value === 'main' ? main : null,
    getElementById: id => elements.get(id) || null,
    createElement: tag => new Element('', tag)
  };
  const api = {
    async select(table, query) {
      calls.push({ type: 'select', table, query });
      if (options.failSelect === table) throw new Error('RLS denied');
      if (options.onSelect) await options.onSelect(table);
      let data = table === 'profiles' ? profiles : rows;
      if (query.filters && !options.ignoreFilters) data = data.filter(row => query.filters.every(f => row[f.column] === f.value));
      if (query.range) data = data.slice(query.range.from, query.range.to + 1);
      return { data: plain(data) };
    },
    async insert(table, data, query) {
      calls.push({ type: 'insert', table, data: plain(data), query: plain(query) });
      if (options.failInsert) throw new Error('Insert denied');
      const next = { ...plain(data), id: 'new-id', published_at: null, created_at: 'server-time', updated_at: 'server-time' };
      rows.push(next);
      return { data: { id: next.id } };
    },
    async update(table, data, query) {
      calls.push({ type: 'update', table, data: plain(data), query: plain(query) });
      if (options.failUpdate) throw new Error('Update denied');
      const row = rows.find(item => query.filters.every(f => item[f.column] === f.value));
      if (!row) return { data: null };
      Object.assign(row, plain(data));
      return { data: { id: row.id } };
    },
    async delete(table, query) {
      calls.push({ type: 'delete', table, query: plain(query) });
      const index = rows.findIndex(item => query.filters.every(f => item[f.column] === f.value));
      if (index < 0) return { data: null };
      const removed = rows.splice(index, 1)[0];
      return { data: { id: removed.id } };
    }
  };
  const window = {
    location: { hash: '#/profile' },
    switchTab(id) { if (id === 'finance') host.classList.remove('hidden'); else host.classList.add('hidden'); },
    MTAuth: { getUser: () => current, onAuthStateChange(fn) { listener = fn; fn({ initialized: options.initialized !== false, user: current }); } },
    MTDataService: api
  };
  vm.runInNewContext(source, {
    window, document, MutationObserver, Promise, Date, Number, Object, Array, String,
    setTimeout: fn => fn(), confirm: () => true, alert: message => errors.push(message)
  });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const find = (key, value) => [...host.children, ...(elements.get('mtFinanceBody')?.children || [])]
    .find(el => el.dataset[key] === value);
  async function open() { window.switchTab('finance'); await settle(); }
  function changeUser(next) { current = next; listener({ initialized: true, user: current }); }
  function setForm(values) {
    for (const [id, value] of Object.entries(values)) elements.get(id).value = value;
  }
  async function submit() { return elements.get('mtFinanceForm').onsubmit({ preventDefault() {} }); }
  return { window, document, host, calls, rows, profiles, errors, settle, open, find, changeUser, setForm, submit, el: id => elements.get(id) };
}

const validForm = {
  mtFinanceProfile: 'other', mtFinanceStart: '2026-11-01', mtFinanceEnd: '2026-11-15',
  mtFinanceDescription: '  Consulting fee  ', mtFinanceAmount: '1250.75', mtFinanceCurrency: 'PHP'
};

test('Management and HR Admin can manage Finance; HR Intern sees only their own published records', async () => {
  const authWindow = {};
  vm.runInNewContext(authSource, { window: authWindow });
  for (const role of ['management', 'hr_admin']) {
    assert.equal(authWindow.MTAuth.canAccess(role, 'finance'), true, role);
    const page = createPage(role, {
      rows: [record('own', 'user-1', 'published'), record('own-draft', 'user-1', 'draft'), record('other-published', 'other', 'published')],
      ignoreFilters: true
    });
    await page.open();
    const read = page.calls.find(call => call.table === 'finance_records');
    assert.match(read.query.columns, /(?:^|,)amount::text(?:,|$)/);
    assert.equal(!!read.query.filters, false, role);
    assert.deepEqual([...page.host.innerHTML.matchAll(/data-finance-section="([^"]+)"/g)].map(match => match[1]), ['overview']);
    assert.ok(page.find('financeAction', 'create'));
    assert.ok(page.calls.some(call => call.table === 'profiles'));
    assert.match(page.el('mtFinanceBody').innerHTML, /p9-stat/);
    assert.ok(page.find('financeEdit', 'own-draft'));
    assert.ok(page.find('financeVoid', 'own'));
  }
  const intern = createPage('hr_intern', {
    rows: [record('own', 'user-1', 'published'), record('own-draft', 'user-1', 'draft'), record('other-published', 'other', 'published')],
    ignoreFilters: true
  });
  assert.equal(authWindow.MTAuth.canAccess('hr_intern', 'finance'), true);
  await intern.open();
  const read = intern.calls.find(call => call.table === 'finance_records');
  assert.deepEqual(plain(read.query.filters), [
    { column: 'profile_id', value: 'user-1' },
    { column: 'status', value: 'published' }
  ]);
  assert.equal(intern.find('financeAction', 'create'), undefined);
  assert.equal(intern.find('financeEdit', 'own'), undefined);
  assert.equal(intern.find('financeDelete', 'own'), undefined);
  assert.equal(intern.find('financeVoid', 'own'), undefined);
  assert.ok(intern.find('financeView', 'own'));
  assert.equal(intern.find('financeView', 'own-draft'), undefined);
  assert.equal(intern.find('financeView', 'other-published'), undefined);
  assert.equal(intern.calls.some(call => call.table === 'profiles'), false);

  const writeCount = intern.calls.filter(call => ['insert', 'update', 'delete'].includes(call.type)).length;
  intern.window.__financeActions.openForm(null);
  await intern.window.__financeActions.saveRecord(null);
  await intern.window.__financeActions.changeStatusOrDelete('own', 'void');
  await intern.window.__financeActions.changeStatusOrDelete('own', 'delete');
  assert.equal(intern.calls.filter(call => ['insert', 'update', 'delete'].includes(call.type)).length, writeCount);
  assert.equal(intern.el('mtFinanceForm'), undefined);

  const inactive = createPage('intern', { status: 'inactive' });
  await inactive.open();
  assert.equal(inactive.calls.length, 0);
  assert.match(inactive.host.innerHTML, /active authorized account/);
});

test('General Intern cannot access Finance directly or read its records', async () => {
  const authWindow = {};
  vm.runInNewContext(authSource, { window: authWindow });
  assert.equal(authWindow.MTAuth.canAccess('intern', 'finance'), false);
  const page = createPage('intern');
  await page.open();
  assert.equal(page.calls.length, 0);
  assert.match(page.host.innerHTML, /active authorized account is required/);
});

test('OIC cannot read Finance records even when the finance module is invoked directly', async () => {
  const page = createPage('oic');
  await page.open();
  assert.equal(page.calls.length, 0);
  assert.match(page.host.innerHTML, /active authorized account is required/);
});

test('Independent Contractors cannot access Finance directly or read its records', async () => {
  const authWindow = {};
  vm.runInNewContext(authSource, { window: authWindow });
  assert.equal(authWindow.MTAuth.canAccess('independent_contractor', 'finance'), false);
  const page = createPage('independent_contractor');
  await page.open();
  assert.equal(page.calls.length, 0);
  assert.match(page.host.innerHTML, /active authorized account is required/);
});

test('create draft uses verified fields and persists through a fresh page load', async () => {
  const rows = [];
  const page = createPage('management', { rows });
  await page.open();
  page.find('financeAction', 'create').click();
  page.setForm({ ...validForm, mtFinanceAmount: '123456789012345678.12345' });
  await page.submit();
  const insert = page.calls.find(call => call.type === 'insert');
  assert.deepEqual(insert.data, {
    profile_id: 'other', period_start: '2026-11-01', period_end: '2026-11-15',
    description: 'Consulting fee', amount: '123456789012345678.12345', currency: 'PHP', status: 'draft'
  });
  assert.equal('published_at' in insert.data, false);
  assert.equal('created_by' in insert.data, false);
  assert.match(page.host.innerHTML, /Draft finance record created/);
  const reloaded = createPage('management', { rows });
  await reloaded.open();
  assert.ok(reloaded.find('financeView', 'new-id'));
  assert.match(reloaded.el('mtFinanceBody').innerHTML, /Php 123,456,789,012,345,678\.12345/);
  assert.doesNotMatch(reloaded.el('mtFinanceBody').innerHTML, /gross|deductions|net pay|allowance/i);
});

test('employee choices show names, disambiguate duplicates, and submit the selected profile ID', async () => {
  const first = '11111111-1111-4111-8111-111111111111';
  const second = '22222222-2222-4222-8222-222222222222';
  const profiles = [
    { id: first, full_name: 'Alex Smith', email: 'alex.one@example.test' },
    { id: second, full_name: 'Alex Smith', email: 'alex.two@example.test' },
    { id: 'nameless', full_name: '  ' },
    { id: 'ambiguous-1', full_name: 'Sam Lee' },
    { id: 'ambiguous-2', full_name: 'Sam Lee' }
  ];
  const page = createPage('management', { profiles });
  await page.open();
  assert.equal(page.calls.find(call => call.table === 'profiles').query.columns, 'id,full_name,email,role,status');
  page.find('financeAction', 'create').click();
  const form = page.el('mtFinanceModalBody').innerHTML;
  const labels = [...form.matchAll(/<option\b[^>]*>([^<]*)<\/option>/g)].map(match => match[1]);
  assert.deepEqual(labels, ['Select an employee', 'Alex Smith (alex.one@example.test)', 'Alex Smith (alex.two@example.test)']);
  assert.match(form, /Some employees are unavailable/);
  page.setForm({ ...validForm, mtFinanceProfile: 'nameless' });
  await page.submit();
  assert.match(page.el('mtFinanceFormError').textContent, /Select an available employee/);
  page.setForm({ ...validForm, mtFinanceProfile: second });
  await page.submit();
  assert.equal(page.calls.find(call => call.type === 'insert').data.profile_id, second);
});

test('active HR personnel can be selected and ordinary amounts display without losing precision', async () => {
  const profiles = [
    { id: 'hr', full_name: 'HR Employee', role: 'hr_admin', status: 'active' },
    { id: 'inactive', full_name: 'Inactive Employee', role: 'employee', status: 'inactive' }
  ];
  const page = createPage('management', { profiles, rows: [{ ...record('draft-hr', 'hr', 'draft'), amount: '1500' }] });
  await page.open();
  assert.match(page.el('mtFinanceBody').innerHTML, /Php 1,500\.00/);
  page.find('financeAction', 'create').click();
  assert.match(page.el('mtFinanceModalBody').innerHTML, /value="hr"[^>]*>HR Employee/);
  assert.doesNotMatch(page.el('mtFinanceModalBody').innerHTML, />Inactive Employee<\/option>/);
  page.setForm({ ...validForm, mtFinanceProfile: 'hr' });
  await page.submit();
  assert.equal(page.calls.find(call => call.type === 'insert').data.profile_id, 'hr');
});

test('unavailable employee names never reveal IDs or select a replacement automatically', async () => {
  const missing = '33333333-3333-4333-8333-333333333333';
  const page = createPage('hr_admin', {
    rows: [record('draft-1', missing, 'draft')],
    profiles: [{ id: 'other', full_name: 'Other Employee' }]
  });
  await page.open();
  assert.match(page.el('mtFinanceBody').innerHTML, /Employee name unavailable/);
  assert.doesNotMatch(page.el('mtFinanceBody').innerHTML, new RegExp(missing));
  page.find('financeView', 'draft-1').click();
  assert.match(page.el('mtFinanceModalBody').innerHTML, /Employee name unavailable/);
  assert.doesNotMatch(page.el('mtFinanceModalBody').innerHTML, new RegExp(missing));
  page.find('financeEdit', 'draft-1').click();
  assert.match(page.el('mtFinanceModalBody').innerHTML, /<option value="" selected>Select an employee<\/option>/);
  assert.match(page.el('mtFinanceModalBody').innerHTML, /current employee is unavailable/i);
  page.setForm({ ...validForm, mtFinanceProfile: '' });
  await page.submit();
  assert.match(page.el('mtFinanceFormError').textContent, /Select an available employee/);
  assert.equal(page.calls.some(call => call.type === 'update'), false);
});

test('draft edit and delete, published edit and void preserve publication timestamp', async () => {
  const rows = [record('draft-1', 'user-1', 'draft'), record('published-1', 'other', 'published'), record('void-1', 'other', 'void')];
  const page = createPage('hr_admin', { rows });
  await page.open();
  page.find('financeEdit', 'draft-1').click();
  page.setForm(validForm);
  await page.submit();
  let update = page.calls.find(call => call.type === 'update');
  assert.deepEqual(update.query.filters, [{ column: 'id', value: 'draft-1' }, { column: 'status', value: 'draft' }]);
  assert.equal(update.data.profile_id, 'other');
  assert.equal('status' in update.data, false);
  page.find('financeDelete', 'draft-1').click();
  await page.settle();
  const deleted = page.calls.find(call => call.type === 'delete');
  assert.deepEqual(deleted.query.filters, [{ column: 'id', value: 'draft-1' }, { column: 'status', value: 'draft' }]);
  page.find('financeEdit', 'published-1').click();
  page.setForm(validForm);
  await page.submit();
  update = page.calls.filter(call => call.type === 'update')[1];
  assert.equal(update.query.filters[1].value, 'published');
  assert.equal('published_at' in update.data, false);
  page.find('financeVoid', 'published-1').click();
  await page.settle();
  update = page.calls.filter(call => call.type === 'update')[2];
  assert.deepEqual(update.data, { status: 'void' });
  assert.equal(rows.find(row => row.id === 'published-1').published_at, '2026-11-16T00:00:00Z');
  assert.equal(page.find('financeEdit', 'published-1'), undefined);
  assert.equal(page.find('financeDelete', 'published-1'), undefined);
  assert.equal(page.find('financeEdit', 'void-1'), undefined);
  assert.equal(page.find('financeVoid', 'void-1'), undefined);
});

test('publication remains blocked and stale status changes cannot be overwritten', async () => {
  const rows = [record('draft-1', 'user-1', 'draft')];
  const page = createPage('management', { rows });
  await page.open();
  assert.match(page.host.innerHTML, /trusted server-side publication operation/);
  assert.match(page.el('mtFinanceBody').innerHTML, /disabled title="Trusted publication operation is not configured"/);
  assert.equal(page.calls.filter(call => call.type === 'update').length, 0);
  rows[0].status = 'published';
  page.find('financeDelete', 'draft-1').click();
  await page.settle();
  assert.equal(rows.length, 1);
  assert.match(page.host.innerHTML, /change could not be confirmed/);
});

test('validation, loading failures and mutation failures are explicit', async () => {
  const denied = createPage('management', { failSelect: 'finance_records' });
  await denied.open();
  assert.match(denied.host.innerHTML, /RLS denied/);
  assert.equal(denied.find('financeAction', 'create'), undefined);
  const page = createPage('management', { failInsert: true });
  await page.open();
  page.find('financeAction', 'create').click();
  page.setForm({ ...validForm, mtFinanceProfile: 'not-a-profile' });
  await page.submit();
  assert.match(page.el('mtFinanceFormError').textContent, /Select an available employee/);
  page.setForm({ ...validForm, mtFinanceEnd: '2026-10-01' });
  await page.submit();
  assert.match(page.el('mtFinanceFormError').textContent, /valid period/);
  page.setForm({ ...validForm, mtFinanceAmount: '-1' });
  await page.submit();
  assert.match(page.el('mtFinanceFormError').textContent, /non-negative/);
  page.setForm(validForm);
  await page.submit();
  assert.match(page.el('mtFinanceFormError').textContent, /Insert denied/);
  assert.equal(page.el('mtFinanceDescription').value, validForm.mtFinanceDescription);
});

test('rejects numeric responses that could already have lost amount precision', async () => {
  const row = record('unsafe', 'user-1', 'published');
  row.amount = 123456789012345680;
  const page = createPage('management', { rows: [row] });
  await page.open();
  assert.match(page.host.innerHTML, /precision loss/);
  assert.equal(page.find('financeView', 'unsafe'), undefined);
});

test('late privileged reads cannot expose data after a session change', async () => {
  let release, blocked = true;
  const gate = new Promise(resolve => { release = resolve; });
  const page = createPage('management', {
    rows: [record('other', 'other', 'draft')],
    onSelect: async table => { if (table === 'finance_records' && blocked) { blocked = false; await gate; } }
  });
  await page.open();
  assert.match(page.host.innerHTML, /Loading finance records/);
  page.changeUser({ id: 'user-1', role: 'intern', status: 'active' });
  await page.settle();
  release();
  await page.settle();
  assert.doesNotMatch(page.host.innerHTML, /other|Service fee/);
  assert.match(page.host.innerHTML, /An active authorized account is required/);
});

test('active Finance waits for restored authentication and initializes only once', async () => {
  const page = createPage('management', { noUser: true, initialized: false, initialVisible: true });
  await page.settle();
  assert.equal(page.calls.length, 0);
  const restored = { id: 'user-1', role: 'management', status: 'active' };
  page.changeUser(restored);
  await page.settle();
  assert.equal(page.calls.filter(call => call.table === 'finance_records').length, 1);
  assert.equal(page.calls.filter(call => call.table === 'profiles').length, 1);
  page.changeUser(restored);
  await page.open();
  assert.equal(page.calls.length, 2);
});

test('Finance does not use simulated storage and loads after its dependencies', () => {
  assert.doesNotMatch(source, /localStorage|PAY-2026|deductionDetails|gross pay/i);
  assert.doesNotMatch(sharedSource, /var payroll=\[|state\.payroll/);
  assert.ok(indexSource.indexOf('src="mt-data-service.js"') < indexSource.indexOf('src="mt-finance.js'));
  assert.ok(indexSource.indexOf('src="mt-finance.js') < indexSource.indexOf('src="mt-access-control.js'));
});
