const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'mt-contracts-documents.js'), 'utf8');
const indexSource = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const authSource = fs.readFileSync(path.join(__dirname, '..', 'mt-auth.js'), 'utf8');
const authWindow = {};
vm.runInNewContext(authSource, { window: authWindow });

function extractFunction(name) {
  const start = indexSource.indexOf('function ' + name + '(');
  assert.notEqual(start, -1, name + ' should exist in the application');
  const end = indexSource.indexOf('\nfunction ', start + 1);
  return indexSource.slice(start, end < 0 ? undefined : end);
}

function legacyTools(role) {
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) {
      const el = {
        hidden: id === 'mt-legacy-document-tools' || id === 'docMakerPanel' || id === 'docPreview',
        dataset: {}, value: '', innerHTML: '', textContent: '', attributes: {},
        classList: {
          add(name) { if (name === 'hidden') el.hidden = true; },
          remove(name) { if (name === 'hidden') el.hidden = false; }
        },
        setAttribute(name, value) { el.attributes[name] = value; }
      };
      elements.set(id, el);
    }
    return elements.get(id);
  }
  const user = { id: 'profile-1', role, status: 'active' };
  const window = {
    MTAuth: {
      getUser: () => user,
      canAccess: authWindow.MTAuth.canAccess
    }
  };
  const context = vm.createContext({ window, document: { getElementById: element } });
  ['canUseLegacyDocumentTools', 'syncLegacyDocumentTools', 'docMaker', 'generateDocPreview']
    .forEach(name => vm.runInContext(extractFunction(name), context));
  return { context, element };
}

function harness(role = 'management', provider = 'supabase') {
  const user = { id: 'profile-hr', role, status: 'active', fullName: 'HR User' };
  const calls = [];
  const profileCalls = [];
  const rows = {
    contracts: [{ id: 'contract-1', profile_id: 'profile-1', title: 'Agreement', contract_type: 'Employment', status: 'draft', starts_on: null, ends_on: null, summary: '' }],
    certificate_records: [{ id: 'certificate-1', profile_id: 'profile-1', certificate_type: 'COC', status: 'pending', certificate_number: null, issued_at: null, note: '' }],
    personnel: [{ id: 'personnel-1', profile_id: 'profile-1', personnel_type: 'employee', details: {} }, { id: 'unlinked', profile_id: null, details: { full_name: 'Unlinked Person' } }],
    profiles: [{ id: 'profile-1', full_name: 'Employee One' }]
  };
  let failure = '';
  let emptyMutation = false;
  let failRefresh = false;
  let gate = null;
  const service = {
    async select(table, options) {
      calls.push({ operation: 'select', table, options });
      if (failure === 'select:' + table) throw new Error('RLS read denied');
      if (gate) await gate;
      let result = rows[table];
      for (const filter of options.filters || []) {
        result = result.filter(row => filter.operator === 'in' ? filter.value.includes(row[filter.column]) : row[filter.column] === filter.value);
      }
      return { data: result.slice(options.range.from, options.range.to + 1).map(row => ({ ...row })) };
    },
    async insert(table, values, options) {
      calls.push({ operation: 'insert', table, values, options });
      if (failure === 'insert:' + table) throw new Error('RLS insert denied');
      if (emptyMutation) return { data: null };
      const row = { ...values, id: 'new-' + table };
      rows[table].push(row);
      if (failRefresh) failure = 'select:' + table;
      return { data: { id: row.id } };
    },
    async update(table, values, options) {
      calls.push({ operation: 'update', table, values, options });
      if (failure === 'update:' + table) throw new Error('RLS update denied');
      if (emptyMutation) return { data: null };
      const row = rows[table].find(item => options.filters.every(filter => item[filter.column] === filter.value));
      if (!row) return { data: null };
      Object.assign(row, values);
      return { data: { id: row.id } };
    }
  };
  const elements = {};
  function element(id) {
    if (!elements[id]) elements[id] = {
      innerHTML: '', textContent: '', value: '', isConnected: true, dataset: {},
      classList: { add() {}, remove() {} },
      querySelectorAll() { return []; }
    };
    return elements[id];
  }
  const document = {
    readyState: 'loading',
    addEventListener() {},
    getElementById(id) {
      if (id === 'tab-history-content') return null;
      if (id === 'mtDocumentHistoryPanel') return elements[id] || null;
      return element(id);
    },
    querySelectorAll() { return []; }
  };
  const window = {
    MTAuth: { getUser: () => user, providerName: () => provider, canAccess: authWindow.MTAuth.canAccess },
    MTDataService: service,
    MTProfileRecords: {
      renderRequirements(container, profileId) {
        profileCalls.push({ container, profileId });
        container.innerHTML = 'Personal requirements';
      }
    },
    __testRender() {}
  };
  const storage = {};
  const localStorage = { getItem(key) { return storage[key] || null; }, setItem(key, value) { storage[key] = value; } };
  const code = source.replace('function render(){', 'function render(){ if(window.__testRender)return window.__testRender();')
    .replace("if(document.readyState==='loading')document.addEventListener", `window.__test={load:load,loadLive:loadLive,render:render,save:saveLiveRecord,renderSection:renderLiveSection,openForm:openLiveForm,demoCertificate:openCertificateForm,demoContract:openContractDetail,snapshot:certificateSnapshot,syncHistory:syncHistory,getLive:function(){return live;},getState:function(){return state;},setSection:function(value){section=value;}};
if(document.readyState==='loading')document.addEventListener`);
  vm.runInNewContext(code, { window, document, localStorage, console: { error() {} }, setTimeout() {}, alert() {} }, { filename: 'mt-contracts-documents.js' });
  window.__test.load();
  return { api: window.__test, user, rows, calls, elements, element, storage, window, profileCalls,
    fail(value) { failure = value; }, emptyMutation(value) { emptyMutation = value; }, failAfterWrite() { failRefresh = true; },
    hold(value) { gate = value; } };
}

const contract = { personnelId: 'personnel-1', title: ' New agreement ', type: 'Employment', status: 'pending_signature', start: '2026-01-01', end: '2026-12-31', summary: ' Summary ' };
const certificate = { personnelId: 'personnel-1', type: 'COE', status: 'issued', number: ' 123 ', issued: '2026-01-01T10:00:00+08:00', note: ' Note ' };
const plain = value => JSON.parse(JSON.stringify(value));

test('Management documents source exposes exactly the unified four-tab module', () => {
  assert.match(source, /\['contracts','Contracts'\]/);
  assert.match(source, /\['certificates','Certificates'\]/);
  assert.match(source, /\['generate','Generate Documents'\]/);
  assert.match(source, /\['templates','Templates'\]/);
  assert.doesNotMatch(source, /\['signatures','Pending Signatures'\]/);
  assert.match(source, /renderDocumentGenerator/);
  assert.match(source, /renderDocumentTemplates/);
});

test('request History removes the document activity panel without deleting document history', () => {
  const h = harness();
  const panel = h.element('mtDocumentHistoryPanel');
  let removed = false;
  panel.remove = () => { removed = true; };
  h.api.getState().history.push({ activity: 'Existing document activity' });
  h.api.syncHistory();
  assert.equal(removed, true);
  assert.equal(h.api.getState().history.length, 1);
});

test('Management and HR Admin load records and retain management controls', async () => {
  for (const role of ['management', 'hr_admin']) {
    const h = harness(role);
    assert.equal(await h.api.loadLive(), true);
    const live = h.api.getLive();
    assert.equal(live.contracts[0].title, 'Agreement');
    assert.equal(live.profiles[0].full_name, 'Employee One');
    const host = { innerHTML: '', querySelectorAll() { return []; } };
    h.api.renderSection(host);
    assert.match(h.element('mtLiveRows').innerHTML, /Employee One/);
    assert.match(host.innerHTML, /Create contract/);
    assert.match(h.element('mtLiveRows').innerHTML, /data-live-edit/);
    h.api.setSection('certificates');
    h.api.renderSection(host);
    assert.match(host.innerHTML, /Create certificate/);
    h.api.openForm('contract', null);
    assert.match(h.element('mtDocModalBody').innerHTML, /Unlinked Person \(no linked profile\)/);
    assert.match(h.element('mtDocModalBody').innerHTML, /disabled/);
  }
});

test('employees only load their own records and cannot render or execute management', async () => {
  for (const role of ['independent_contractor']) {
    const h = harness(role);
    h.user.id = 'profile-1';
    h.rows.contracts.push({ id: 'other', profile_id: 'other' });
    await h.api.loadLive();
    assert.deepEqual(Array.from(h.api.getLive().contracts, r => r.id), ['contract-1']);
    assert.equal(h.calls.some(c => c.table === 'personnel' || c.table === 'profiles'), false);
    assert.deepEqual(plain(h.calls.find(c => c.table === 'contracts').options.filters), [{ column: 'profile_id', value: 'profile-1' }]);
    const host = { innerHTML: '', querySelectorAll() { return []; } };
    h.api.renderSection(host);
    assert.doesNotMatch(host.innerHTML + h.element('mtLiveRows').innerHTML, /data-live-edit|Create contract/);
    h.api.setSection('certificates');
    h.api.renderSection(host);
    assert.doesNotMatch(host.innerHTML + h.element('mtLiveRows').innerHTML, /data-live-edit|Create certificate/);
    await assert.rejects(h.api.save('contract', null, contract), /active HR session/);
    assert.equal(h.calls.some(c => c.operation !== 'select'), false);
  }
});

test('Intern My Requirements & Documents uses the signed-in profile and never loads Contracts & Certificates', async () => {
  const h = harness('intern');
  h.user.id = 'profile-1';
  h.window.__testRender = null;
  h.api.render();
  assert.match(h.element('mt-phase7-documents').innerHTML, /My Requirements &amp; Documents/);
  assert.doesNotMatch(h.element('mt-phase7-documents').innerHTML, /Contracts &amp; Certificates|My Contracts|My Certificates/);
  assert.equal(h.profileCalls[0].profileId, 'profile-1');
  assert.equal(await h.api.loadLive(), false);
  assert.equal(h.calls.length, 0);
});

test('Independent Contractors cannot see or invoke legacy document tools directly', () => {
  const h = legacyTools('independent_contractor');
  assert.equal(h.context.syncLegacyDocumentTools(), false);
  assert.equal(h.element('mt-legacy-document-tools').hidden, true);
  assert.equal(h.context.docMaker('contract'), false);
  assert.equal(h.context.generateDocPreview(), false);
  assert.equal(h.element('docMakerPanel').hidden, true);
  assert.equal(h.element('docPreview').innerHTML, '');
});

test('HR Intern cannot load or manage Contracts & Certificates directly', async () => {
  const h = harness('hr_intern');
  assert.equal(await h.api.loadLive(), false);
  assert.equal(h.calls.length, 0);
  await assert.rejects(h.api.save('contract', null, contract), /active HR session/);
  assert.equal(h.calls.some(c => c.operation !== 'select'), false);
});

test('Management uses only the unified document module; HR Admin retains its authorized compatibility tools', () => {
  const management = legacyTools('management');
  assert.equal(management.context.syncLegacyDocumentTools(), false);
  assert.equal(management.element('mt-legacy-document-tools').hidden, true);
  assert.equal(management.context.docMaker('contract'), false);

  for (const role of ['hr_admin']) {
    const h = legacyTools(role);
    assert.equal(h.context.syncLegacyDocumentTools(), true, role);
    assert.equal(h.element('mt-legacy-document-tools').hidden, false, role);
    h.context.docMaker('contract');
    assert.equal(h.element('docMakerPanel').hidden, false, role);
    assert.equal(h.element('docMakerPanel').dataset.type, 'contract', role);
    h.context.generateDocPreview();
    assert.match(h.element('docPreview').innerHTML, /INDEPENDENT CONTRACTOR AGREEMENT/, role);
  }
});

test('HR Intern cannot invoke legacy document actions directly', () => {
  const h = legacyTools('hr_intern');
  assert.equal(h.context.syncLegacyDocumentTools(), false);
  assert.equal(h.element('mt-legacy-document-tools').hidden, true);
  assert.equal(h.context.docMaker('contract'), false);
  assert.equal(h.context.generateDocPreview(), false);
  assert.equal(h.element('docMakerPanel').hidden, true);
  assert.equal(h.element('docPreview').innerHTML, '');
});

test('OIC cannot load contracts or certificates outside an assigned-personnel scope', async () => {
  const h = harness('oic');
  assert.equal(await h.api.loadLive(), false);
  assert.equal(h.calls.length, 0);
  const host = { innerHTML: '', querySelectorAll() { return []; } };
  h.api.renderSection(host);
  assert.match(host.innerHTML, /active session is required/);
});

test('creates both record types with linked profile IDs and only confirmed fields', async () => {
  const h = harness();
  await h.api.loadLive();
  await h.api.save('contract', null, contract);
  await h.api.save('certificate', null, certificate);
  const inserts = h.calls.filter(c => c.operation === 'insert');
  assert.deepEqual(plain(inserts[0].values), { profile_id: 'profile-1', title: 'New agreement', contract_type: 'Employment', status: 'pending_signature', starts_on: '2026-01-01', ends_on: '2026-12-31', summary: 'Summary' });
  assert.deepEqual(plain(inserts[1].values), { profile_id: 'profile-1', certificate_type: 'COE', status: 'issued', certificate_number: '123', issued_at: '2026-01-01T10:00:00+08:00', note: 'Note' });
  assert.equal(h.api.getLive().certificates.length, 2);
  assert.match(h.api.getLive().message, /Created certificate/);
});

test('updates each record and status without changing profile, with updated_at and refreshed data', async () => {
  const h = harness();
  await h.api.loadLive();
  for (const status of ['draft', 'pending_signature', 'active', 'expired', 'terminated']) {
    await h.api.save('contract', h.api.getLive().contracts[0], { ...contract, status, start: '', end: '' });
    assert.equal(h.api.getLive().contracts[0].status, status);
  }
  for (const status of ['pending', 'issued', 'revoked']) {
    await h.api.save('certificate', h.api.getLive().certificates[0], { ...certificate, status, issued: '', number: '' });
    assert.equal(h.api.getLive().certificates[0].status, status);
  }
  const updates = h.calls.filter(c => c.operation === 'update');
  assert.equal(updates.length, 8);
  for (const update of updates) {
    assert.equal('profile_id' in update.values, false);
    assert.match(update.values.updated_at, /^\d{4}-\d\d-\d\dT/);
    assert.deepEqual(plain(update.options.filters), [{ column: 'id', value: update.table === 'contracts' ? 'contract-1' : 'certificate-1' }]);
  }
});

test('rejects invalid input and unlinked personnel before any writes', async () => {
  const h = harness();
  await h.api.loadLive();
  for (const input of [
    { ...contract, personnelId: 'unlinked' }, { ...contract, personnelId: 'profile-1' },
    { ...contract, title: ' ' }, { ...contract, type: '' }, { ...contract, status: 'Active' },
    { ...contract, start: '2026-02-30' }, { ...contract, start: '2026-12-31', end: '2026-01-01' }
  ]) await assert.rejects(h.api.save('contract', null, input));
  for (const input of [
    { ...certificate, type: 'other' }, { ...certificate, status: 'Generated' },
    { ...certificate, issued: '2026-02-30T10:00:00Z' }, { ...certificate, issued: '2026-01-01T10:00' }
  ]) await assert.rejects(h.api.save('certificate', null, input));
  assert.equal(h.calls.some(c => c.operation !== 'select'), false);
});

test('RLS and empty mutation failures remain visible and do not claim success', async () => {
  const h = harness();
  h.fail('select:contracts');
  assert.equal(await h.api.loadLive(), false);
  assert.match(h.api.getLive().error, /RLS read denied/);
  h.fail('');
  await h.api.loadLive();
  h.fail('insert:certificate_records');
  await assert.rejects(h.api.save('certificate', null, certificate), /RLS insert denied/);
  h.fail('update:contracts');
  await assert.rejects(h.api.save('contract', h.api.getLive().contracts[0], contract), /RLS update denied/);
  h.fail('');
  h.emptyMutation(true);
  await assert.rejects(h.api.save('contract', h.api.getLive().contracts[0], contract), /not saved/);
  assert.equal(h.api.getLive().message, '');
});

test('empty record lists render explicit empty state', async () => {
  const h = harness();
  h.rows.contracts = [];
  h.rows.certificate_records = [];
  await h.api.loadLive();
  const host = { innerHTML: '', querySelectorAll() { return []; } };
  h.api.renderSection(host);
  assert.match(h.element('mtLiveRows').innerHTML, /No records match/);
  h.api.setSection('certificates');
  h.api.renderSection(host);
  assert.match(h.element('mtLiveRows').innerHTML, /No records match/);
});

test('reports do not expose a previous role or session and refresh failure reports a successful save', async () => {
  const h = harness();
  await h.api.loadLive();
  assert.equal(h.api.snapshot().records[0].personnelName, 'Employee One');
  h.user.role = 'independent_contractor';
  assert.equal(h.api.snapshot().records.length, 0);
  h.user.role = 'management';
  h.failAfterWrite();
  await h.api.save('certificate', null, certificate);
  assert.match(h.api.getLive().message, /Created certificate/);
  assert.match(h.api.getLive().error, /RLS read denied/);
  const host = { innerHTML: '', querySelectorAll() { return []; } };
  h.api.renderSection(host);
  assert.match(host.innerHTML, /Created certificate.*RLS read denied/);
});

test('a late response from a previous user cannot replace the current records', async () => {
  const h = harness();
  let release;
  h.hold(new Promise(resolve => { release = resolve; }));
  const first = h.api.loadLive();
  await Promise.resolve();
  h.user.id = 'profile-2';
  h.user.role = 'independent_contractor';
  h.api.load();
  h.hold(null);
  await h.api.loadLive();
  release();
  assert.equal(await first, false);
  assert.equal(h.api.getLive().owner, 'profile-2');
  assert.equal(h.api.getLive().contracts.length, 0);
});

test('demo certificate creation inserts and ready-for-signature avoids lowercase errors', () => {
  const h = harness('management', 'demo');
  h.api.demoCertificate(null);
  h.element('mtCertPerson').value = 'ic1';
  h.element('mtCertFormType').value = 'COE';
  h.element('mtCertForm').onsubmit({ preventDefault() {} });
  assert.equal(h.api.getState().certificates.length, 3);
  assert.equal(h.api.getState().certificates[0].type, 'COE');
  h.api.demoContract('CON-1001');
  h.element('mtCReady').onclick();
  assert.equal(h.api.getState().contracts[0].status, 'Pending Signature');
});

test('legacy unified certificate reports use the shared source', () => {
  const file = 'mt-unified-reports.js';
  const snapshot = { status: 'ready', records: [{ id: 'cert', type: 'COE', personnelName: 'Employee One', status: 'issued', issueDate: '2026-02-01T10:00:00+00:00' }] };
  const document = { readyState: 'loading', addEventListener() {} };
  const window = { MTDocumentRecords: { certificates: () => snapshot } };
  const marker = "if(document.readyState==='loading')document.addEventListener";
  const code = fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replace(marker, 'window.__test={rows:coeRows};\n' + marker);
  vm.runInNewContext(code, { window, document, setTimeout() {} }, { filename: file });
  const rows = window.__test.rows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, 'cert');
  assert.equal(rows[0].name, 'Employee One');
  assert.equal(rows[0].status, 'issued');
  assert.equal(rows[0].issue, '2026-02-01');
});
