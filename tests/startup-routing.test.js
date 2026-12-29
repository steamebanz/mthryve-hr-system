const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const index = read('index.html');
const legacyStartup = index.match(/<!-- ===== ADD-ON 2:[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];
const accessSource = read('mt-access-control.js');
const authSource = read('mt-auth.js');
const cloudSource = read('cloud.js');
const roles = ['management', 'hr_admin', 'hr_intern', 'oic', 'independent_contractor', 'intern'];

function policy() {
  const window = {};
  vm.runInNewContext(authSource, { window });
  return window.MTAuth;
}

function page(role, hash) {
  const events = {};
  const timers = [];
  const nodes = {};
  const calls = [];
  let user = null;
  let resolveInitialization;
  let authListener;
  function element(id = '') {
    const classes = new Set(['hidden']);
    return {
      id, style: {}, dataset: {}, textContent: '', innerHTML: '', value: '', disabled: false,
      classList: {
        add(...names) { names.forEach(name => classes.add(name)); },
        remove(...names) { names.forEach(name => classes.delete(name)); },
        contains(name) { return classes.has(name); },
        toggle(name, force) {
          if (force === undefined ? !classes.has(name) : force) classes.add(name);
          else classes.delete(name);
        }
      },
      setAttribute() {}, removeAttribute() {}, querySelector() { return null; },
      querySelectorAll() { return []; }, appendChild(child) { if (child.id) nodes[child.id] = child; },
      cloneNode() { return element(); }, after() {}, reset() {}, focus() {}, remove() { delete nodes[this.id]; },
      addEventListener(name, fn) { this['on' + name] = fn; }
    };
  }
  for (const id of ['authContainer', 'appContainer', 'tab-home-content', 'nav-home', 'nav-requests',
    'userNameDisplay', 'userRoleDisplay', 'userAvatar', 'currentBreadcrumb', 'requestsTableBody',
    'loginForm', 'loginSubmit', 'loginUsername', 'loginPassword']) nodes[id] = element(id);
  nodes.userAvatar.parentElement = element();
  nodes['tab-home-content'].parentNode = element();
  nodes['tab-home-content'].parentNode.appendChild = () => {};
  nodes.requestsTableBody.rows = [];
  nodes.loginUsername.value = 'test@example.com';
  nodes.loginPassword.value = 'password';
  const tabs = ['dashboard', 'eprofile', 'assignedpersonnel', 'schedule', 'timetracking', 'reports'].map(id => element('tab-' + id + '-content'));
  nodes['tab-dashboard-content'] = tabs.find(tab => tab.id === 'tab-dashboard-content');
  const assignedRenders = [];
  const document = {
    readyState: 'loading', body: element(),
    getElementById(id) { return nodes[id] || null; },
    createElement() { return element(); },
    querySelector() { return null; },
    querySelectorAll(selector) { return selector === '.tab-content' || selector === '.tab-content[id]' ? tabs : []; },
    addEventListener(name, fn) { (events['document:' + name] ||= []).push(fn); }
  };
  const location = { hash, pathname: '/index.html', search: '' };
  const profile = { id: 'user-' + role, role, status: 'active', fullName: 'Test User' };
  const permissions = policy();
  const auth = {
    providerName: () => 'supabase',
    canAccess: permissions.canAccess,
    roleLabel: permissions.roleLabel,
    getUser: () => user,
    getSession: () => user && { user },
    onAuthStateChange(fn) { authListener = fn; fn({ initialized: false, user: null }); },
    initialize() { return new Promise(resolve => { resolveInitialization = resolve; }); },
    signIn() { user = profile; authListener({ initialized: true, user }); return Promise.resolve({ ok: true, user }); },
    signOut() { user = null; authListener({ initialized: true, user: null }); return Promise.resolve(); }
  };
  const context = {
    document, location, MTAuth: auth, currentUser: {}, requestsData: [],
    MTOICAssignedPersonnel: { render() { assignedRenders.push(true); } },
    renderRequests() {},
    switchTab(id) { calls.push(id); },
    enterDemoLogin() {},
    history: { replaceState(_state, _title, url) { location.hash = url.startsWith('#') ? url : ''; } },
    localStorage: { getItem() { return null; }, setItem() {} },
    addEventListener(name, fn) { (events['window:' + name] ||= []).push(fn); },
    setTimeout(fn) { timers.push(fn); return timers.length; },
    clearTimeout() {}, console: { log() {}, error() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    alert() {}, Date
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(legacyStartup, context);
  vm.runInContext(accessSource, context);
  const flush = () => { while (timers.length) timers.shift()(); };
  return {
    context, location, nodes, tabs, calls, assignedRenders, flush,
    ready() { (events['document:DOMContentLoaded'] || []).forEach(fn => fn()); },
    load() {
      document.readyState = 'complete';
      (events['window:load'] || []).forEach(fn => fn());
      flush();
    },
    restore() {
      user = profile;
      authListener({ initialized: true, user });
      resolveInitialization({ ok: true, user });
    },
    noSession() {
      authListener({ initialized: true, user: null });
      resolveInitialization({ ok: true, session: null });
    }
  };
}

async function settle() {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

test('Management profile and document navigation use the corrected UI sources', () => {
  assert.doesNotMatch(accessSource, /mx-auto max-w-5xl/);
  assert.match(accessSource, /w-full min-w-0 space-y-5/);
  assert.match(accessSource, /Full Name/);
  assert.doesNotMatch(accessSource, /item\.id !== 'requests'/);
  assert.doesNotMatch(accessSource, /item\.id !== 'history'/);
  assert.doesNotMatch(accessSource, /Request Hub is not available for the Management account/);
  assert.doesNotMatch(accessSource, /item\.id !== 'dashboard'/);
  assert.match(accessSource, /\['dashboard', 'eprofile', 'ojt', 'timetracking', 'documents', 'requests', 'history', 'hub'\]/);
});

test('refresh keeps authorized Calendar and Time Tracking routes across auth restoration order', async () => {
  for (const role of roles) {
    for (const [hash, id] of [['#/schedule', 'schedule'], ['#/time-tracking', 'timetracking']]) {
      for (const authFirst of [true, false]) {
        const app = page(role, hash);
        app.ready();
        if (authFirst) { app.restore(); await settle(); }
        app.load();
        if (!authFirst) {
          assert.equal(app.calls.length, 0, 'protected route ran before authentication');
          assert.equal(app.location.hash, hash);
          app.restore();
        }
        await settle();
        app.flush();
        if (role === 'oic' && id === 'timetracking') {
          assert.equal(app.location.hash, '#/profile');
          assert.deepEqual(app.calls, ['eprofile']);
          continue;
        }
        if (role === 'intern' && id === 'schedule') {
          assert.equal(app.location.hash, '#/profile');
          assert.deepEqual(app.calls, ['eprofile']);
          continue;
        }
        assert.equal(app.location.hash, hash, role);
        assert.deepEqual(app.calls, [id], role);
        assert.equal(app.tabs.find(tab => tab.id === 'tab-' + id + '-content').classList.contains('hidden'), false);
      }
    }
  }
});

test('restricted and invalid restored routes go to Profile; sign-in and logout retain their normal default', async () => {
  for (const role of roles) {
    const app = page(role, '#/team-overview');
    app.ready();
    app.restore();
    await settle();
    app.load();
    await settle();
    app.flush();
    if (role === 'management') {
      assert.equal(app.location.hash, '#/team-overview');
      assert.deepEqual(app.calls, ['teamoverview']);
    } else {
      assert.equal(app.location.hash, '#/profile');
      assert.deepEqual(app.calls, ['eprofile']);
      assert.match(app.nodes.mtAccessNotice.textContent, /Access denied/);
    }
  }
  const invalid = page('intern', '#/does-not-exist');
  invalid.ready();
  invalid.restore();
  await settle();
  invalid.load();
  await settle();
  invalid.flush();
  assert.equal(invalid.location.hash, '#/profile');
  assert.match(invalid.nodes.mtAccessNotice.textContent, /Page not found/);

  const login = page('intern', '#/schedule');
  login.ready();
  login.load();
  login.noSession();
  await settle();
  assert.equal(login.nodes.appContainer.style.display, 'none');
  login.nodes.loginForm.onsubmit({ preventDefault() {} });
  await settle();
  assert.equal(login.location.hash, '#/profile');
  await login.context.mtLogout();
  assert.equal(login.location.hash, '');
  assert.equal(login.nodes.appContainer.style.display, 'none');
});

test('only OIC can open and render Assigned Personnel', async () => {
  const oic = page('oic', '#/assigned-personnel');
  oic.ready();
  oic.restore();
  await settle();
  oic.load();
  await settle();
  oic.flush();
  assert.equal(oic.location.hash, '#/assigned-personnel');
  assert.deepEqual(oic.calls, ['assignedpersonnel']);
  assert.equal(oic.assignedRenders.length, 1);
  assert.equal(oic.tabs.find(tab => tab.id === 'tab-assignedpersonnel-content').classList.contains('hidden'), false);

  const manager = page('management', '#/assigned-personnel');
  manager.ready();
  manager.restore();
  await settle();
  manager.load();
  await settle();
  manager.flush();
  assert.equal(manager.location.hash, '#/profile');
  assert.deepEqual(manager.assignedRenders, []);
});

test('Independent Contractor Dashboard uses the authenticated profile and leaves Profile as the default', async () => {
  const contractor = page('independent_contractor', '#/dashboard');
  contractor.ready();
  contractor.restore();
  await settle();
  contractor.load();
  await settle();
  contractor.flush();
  assert.equal(contractor.location.hash, '#/dashboard');
  assert.deepEqual(contractor.calls, ['dashboard']);
  assert.equal(contractor.tabs.find(tab => tab.id === 'tab-dashboard-content').classList.contains('hidden'), false);
  assert.match(contractor.nodes['tab-dashboard-content'].innerHTML, /Welcome, Test User/);
  assert.match(contractor.nodes['tab-dashboard-content'].innerHTML, /My Requests &amp; History/);

  const landing = page('independent_contractor', '');
  landing.ready();
  landing.restore();
  await settle();
  landing.load();
  await settle();
  landing.flush();
  assert.equal(landing.location.hash, '#/profile');
  assert.deepEqual(landing.calls, ['eprofile']);
});

test('General Intern Dashboard renders personal workspace shortcuts and Profile remains the default', async () => {
  const intern = page('intern', '#/dashboard');
  intern.ready();
  intern.restore();
  await settle();
  intern.load();
  await settle();
  intern.flush();
  assert.equal(intern.location.hash, '#/dashboard');
  assert.deepEqual(intern.calls, ['dashboard']);
  assert.match(intern.nodes['tab-dashboard-content'].innerHTML, /Welcome, Test User/);
  assert.match(intern.nodes['tab-dashboard-content'].innerHTML, /My OJT Progress/);
  assert.match(intern.nodes['tab-dashboard-content'].innerHTML, /My Requirements &amp; Documents/);

  const landing = page('intern', '');
  landing.ready();
  landing.restore();
  await settle();
  landing.load();
  await settle();
  landing.flush();
  assert.equal(landing.location.hash, '#/profile');
  assert.deepEqual(landing.calls, ['eprofile']);
});

test('cloud startup registers the required bridge without querying a database', () => {
  for (const role of roles) {
    let listener;
    let registered;
    const client = { from() { throw new Error('Unexpected database access'); } };
    const user = { id: role, role, status: 'active', fullName: 'Test User' };
    const document = {
      head: { appendChild() {} },
      createElement() { return { style: {} }; },
      getElementById() { return null; }
    };
    const window = {
      MT_CONFIG: { url: 'https://example.invalid', anonKey: 'mock', enableLegacyCloudModules: false },
      localStorage: { removeItem() {} },
      sessionStorage: {},
      supabase: { createClient() { return client; } },
      MTDataService: { registerClient(value) { registered = value; } },
      MTAuth: {
        createSupabaseProvider(value) { assert.equal(value, client); return {}; },
        useProvider() {},
        onAuthStateChange(fn) { listener = fn; fn({ initialized: true, user }); }
      },
      addEventListener() {}
    };
    vm.runInNewContext(cloudSource, { window, document, URL, Date, console });
    assert.equal(registered, client);
    assert.ok(window.__MT);
    assert.equal(window.__MT.me.role, role);
    assert.equal(window.__MT.me.full_name, 'Test User');
    assert.equal(window.__MT.sb, null);
    assert.equal(typeof window.__MT.LS.get, 'function');
    assert.ok(window.__MT.DEF.intern);
    listener({ initialized: true, user: null });
    assert.equal(window.__MT.me, null);
  }
});

test('legacy role previews cannot mutate the restored bridge in production', () => {
  for (const provider of ['supabase', 'demo']) {
    let boot;
    const writes = [];
    const mode = {
      dataset: {}, options: [{ value: 'prev_oic' }, { value: 'emp' }],
      addEventListener(name, fn) { this[name] = fn; }
    };
    const document = {
      readyState: 'loading',
      getElementById(id) { return id === 'modeSel' ? mode : null; },
      querySelector() { return null; }, querySelectorAll() { return []; },
      addEventListener(name, fn) { if (name === 'DOMContentLoaded') boot = fn; }
    };
    const context = {
      document, MTAuth: { providerName: () => provider },
      __MT: { me: { role: 'intern' } },
      localStorage: { getItem() { return null; }, setItem(...args) { writes.push(args); } },
      setTimeout() {}, console: { log() {}, warn() {} }, alert() {}
    };
    context.window = context;
    vm.runInNewContext(read('thryveone-core.js'), context);
    boot();
    context.setThryveRole('management');
    assert.equal(context.__MT.me.role, provider === 'demo' ? 'management' : 'intern');
    assert.equal(writes.length, provider === 'demo' ? 1 : 0);
    assert.equal(typeof mode.change, provider === 'demo' ? 'function' : 'undefined');
  }
});
