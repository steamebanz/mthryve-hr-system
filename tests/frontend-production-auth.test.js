const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const authSource = read('frontend-only/production-auth.js');
const mtAuthSource = read('mt-auth.js');
const entrySource = read('frontend-only/index.html');
const appSource = read('frontend only/app.js');

function mtAuthHarness(status) {
  const profile = { id: 'blocked', role: 'intern', status };
  let session = { user: { id: profile.id, email: 'blocked@example.com' }, access_token: 'mock-token' };
  const signOutCalls = [];
  const client = {
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      signInWithPassword: async () => ({ data: { session }, error: null }),
      resetPasswordForEmail: async () => ({ data: {}, error: null }),
      updateUser: async values => values.password
        ? { data: { user: { id: profile.id } }, error: null }
        : { data: { user: { id: profile.id, email: values.email } }, error: null },
      signOut: async options => {
        signOutCalls.push(options);
        session = null;
        return { error: null };
      },
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } })
    },
    from: () => ({
      select() { return this; },
      eq() { return this; },
      maybeSingle: async () => ({ data: profile, error: null })
    })
  };
  const context = {
    window: null,
    console,
    Promise,
    setTimeout,
    MT_CONFIG: { authMode: 'production', redirectTo: 'https://example.test/reset' },
    sessionStorage: {
      getItem() { return null; },
      setItem() {},
      removeItem() {}
    }
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(mtAuthSource, context);
  const auth = context.MTAuth;
  const provider = auth.createSupabaseProvider(client, { redirectTo: 'https://example.test/reset' });
  auth.useProvider(provider);
  return { auth, provider, signOutCalls, get session() { return session; } };
}

function element(id) {
  return {
    id,
    textContent: '',
    value: '',
    disabled: false,
    addEventListener(name, handler) { this['on' + name] = handler; },
    classList: {
      add() {},
      remove() {},
      toggle() {}
    }
  };
}

function harness(profile, initializeResult, signInResult) {
  const nodes = {};
  ['auth-gate','auth-form','auth-email','auth-password','auth-error','auth-submit','logout-button'].forEach(id => {
    nodes[id] = element(id);
  });
  let session = initializeResult && initializeResult.ok && profile ? { user: profile } : null;
  let authListener = null;
  let loginCalls = [];
  let initializePromise = null;
  const mtAuth = {
    getSession() { return session; },
    getUser() { return session && session.user ? session.user : null; },
    initialize() {
      initializePromise = Promise.resolve(initializeResult || { ok: true, session: null });
      return initializePromise;
    },
    signIn(credentials) {
      loginCalls.push(credentials);
      if (credentials.password === 'bad') return Promise.resolve({ ok: false, code: 'invalid_credentials', error: 'Invalid email or password.' });
      if (signInResult) {
        session = null;
        if (authListener) authListener({ initialized: true, user: null, error: signInResult.error });
        return Promise.resolve(signInResult);
      }
      session = { user: profile };
      if (authListener) authListener({ initialized: true, user: profile });
      return Promise.resolve({ ok: true, user: profile });
    },
    signOut() {
      session = null;
      if (authListener) authListener({ initialized: true, user: null });
      return Promise.resolve();
    },
    onAuthStateChange(listener) { authListener = listener; listener({ initialized: true, user: session && session.user }); },
    signInPassword: () => {}
  };
  let activateCalls = [];
  let deactivateCalls = 0;
  const document = {
    getElementById(id) { return nodes[id] || null; },
    addEventListener(name, handler) { if (name === 'DOMContentLoaded') handler(); },
    querySelector() { return null; }
  };
  const context = {
    window: null,
    document,
    console,
    Promise,
    setTimeout,
  };
  context.window = context;
  context.MTAuth = mtAuth;
  context.MTFrontendActivate = profileToActivate => activateCalls.push(profileToActivate);
  context.MTFrontendDeactivate = () => { deactivateCalls++; };
  vm.createContext(context);
  vm.runInContext(authSource, context);
  return {
    context,
    nodes,
    activateCalls,
    loginCalls,
    get ready() { return initializePromise; },
    get deactivateCalls() { return deactivateCalls; }
  };
}

test('production entry points to shared auth and contains no role switcher control', () => {
  assert.match(entrySource, /runtime-config\.js/);
  assert.match(entrySource, /mt-auth\.js/);
  assert.match(entrySource, /cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js/);
  assert.match(entrySource, /cloud\.js/);
  assert.match(entrySource, /MT_FRONTEND_MODE = "production"/);
  assert.match(entrySource, /role-switcher/);
  assert.doesNotMatch(entrySource, /<script src="[^"]*app\.js">[\s\S]*role-switcher/);
  assert.match(appSource, /productionMode/);
  assert.match(appSource, /independent_contractor/);
  assert.match(appSource, /saveDemo\(\)[\s\S]*?if \(productionMode\) return/);
});

test('successful login activates the authenticated profile', async () => {
  const profile = { id: 'u1', role: 'hr_admin', status: 'active', fullName: 'Real User', email: 'real@example.com' };
  const app = harness(profile, { ok: true, session: null });
  app.nodes['auth-email'].value = 'real@example.com';
  app.nodes['auth-password'].value = 'good';
  await app.nodes['auth-form'].onsubmit({ preventDefault() {} });
  assert.ok(app.activateCalls.length >= 1);
  assert.equal(app.activateCalls[0].role, 'hr_admin');
  assert.equal(app.activateCalls[0].fullName, 'Real User');
});

test('invalid credentials show a user-friendly login error', async () => {
  const profile = { id: 'u1', role: 'intern', status: 'active', email: 'real@example.com' };
  const app = harness(profile, { ok: true, session: null });
  app.nodes['auth-email'].value = 'real@example.com';
  app.nodes['auth-password'].value = 'bad';
  await app.nodes['auth-form'].onsubmit({ preventDefault() {} });
  assert.equal(app.nodes['auth-error'].textContent, 'Invalid email or password.');
});

test('session restoration activates only active profiles', () => {
  for (const profile of [
    { id:'u1', role:'management', status:'active' },
    { id:'u2', role:'hr_admin', status:'active' },
    { id:'u3', role:'hr_intern', status:'active' },
    { id:'u4', role:'oic', status:'active' },
    { id:'u5', role:'independent_contractor', status:'active' },
    { id:'u6', role:'intern', status:'active' }
  ]) {
    const app = harness(profile, { ok:true, user:profile });
    assert.equal(app.activateCalls.length, 1, profile.role);
  }

});

const statusErrors = {
  pending: 'Your account is pending Management approval.',
  suspended: 'Access to your account is suspended. Contact Management.',
  inactive: 'This account is inactive. Contact Management.'
};

for (const [status, error] of Object.entries(statusErrors)) {
  test(`MTAuth rejects ${status} accounts at sign-in and clears the local session`, async () => {
    const app = mtAuthHarness(status);
    const result = await app.auth.signIn({ email: 'blocked@example.com', password: 'mock-password' });
    assert.equal(result.ok, false);
    assert.equal(result.code, status);
    assert.equal(result.error, error);
    assert.equal(app.auth.getSession(), null);
    assert.equal(app.provider.restore('blocked'), null);
    assert.equal(app.session, null);
    assert.equal(app.signOutCalls.length, 1);
    assert.equal(app.signOutCalls[0].scope, 'local');
  });

  test(`MTAuth rejects restored ${status} sessions and clears the local session`, async () => {
    const app = mtAuthHarness(status);
    const result = await app.auth.initialize();
    assert.equal(result.ok, false);
    assert.equal(result.code, status);
    assert.equal(result.error, error);
    assert.equal(app.auth.getSession(), null);
    assert.equal(app.provider.restore('blocked'), null);
    assert.equal(app.session, null);
    assert.equal(app.signOutCalls.length, 1);
    assert.equal(app.signOutCalls[0].scope, 'local');
  });

  test(`production frontend keeps ${status} accounts out and explains the denial`, async () => {
    const profile = { id: 'blocked', role: 'intern', status };
    const restored = harness(profile, { ok: false, code: status, error });
    await restored.ready;
    assert.equal(restored.activateCalls.length, 0);
    assert.ok(restored.deactivateCalls > 0);
    assert.equal(restored.nodes['auth-error'].textContent, error);

    const login = harness(null, { ok: true, session: null }, { ok: false, code: status, error });
    await login.ready;
    login.nodes['auth-email'].value = 'blocked@example.com';
    login.nodes['auth-password'].value = 'mock-password';
    await login.nodes['auth-form'].onsubmit({ preventDefault() {} });
    assert.equal(login.activateCalls.length, 0);
    assert.ok(login.deactivateCalls > 0);
    assert.equal(login.nodes['auth-error'].textContent, error);
  });
}

test('MTAuth connects password recovery and authenticated password changes', async () => {
  const app = mtAuthHarness('active');
  const recovery = await app.auth.resetPassword('person@example.test');
  assert.equal(recovery.ok, true);

  const weak = await app.auth.changePassword('short');
  assert.equal(weak.ok, false);
  assert.equal(weak.code, 'weak_password');

  const changed = await app.auth.changePassword('long-enough-password');
  assert.equal(changed.ok, true);
  assert.equal(changed.message, 'Password changed successfully.');

  const email = await app.auth.updateEmail('new-address@example.test');
  assert.equal(email.ok, true);
});

test('missing profile, unknown role, and logout keep the production gate locked', () => {
  const missing = harness(null, { ok:false, code:'profile_missing', error:'Missing profile' });
  assert.equal(missing.activateCalls.length, 0);
  const unknown = harness({ id:'u', role:'not-a-role', status:'active' }, { ok:true, user:{ id:'u', role:'not-a-role', status:'active' } });
  assert.equal(unknown.activateCalls.length, 0);

  const profile = { id:'u', role:'management', status:'active' };
  const app = harness(profile, { ok:true, user:profile });
  app.nodes['logout-button'].onclick();
  assert.equal(app.context.MTAuth.getSession(), null);
});

test('all role mappings normalize contractor and reject role switching', () => {
  const vmContext = { window:{}, document:{ addEventListener() {} } };
  vmContext.window = vmContext;
  vm.createContext(vmContext);
  vm.runInContext(authSource, vmContext);
  const auth = vmContext.MTNewFrontendAuth;
  const expected = {
    management:'Management',
    hr_admin:'HR Admin',
    hr_intern:'HR Intern',
    oic:'OIC',
    independent_contractor:'Independent Contractor',
    contractor:'Independent Contractor',
    intern:'General Intern'
  };
  for (const [role, label] of Object.entries(expected)) {
    const normalized = auth.normalizeRole(role);
    assert.equal(auth.roleLabels[normalized], normalized === 'contractor' ? 'Independent Contractor' : label);
  }
  assert.equal(auth.canUseProductionDemo(), false);
  assert.match(appSource, /if \(productionMode\) \{\s*event\.preventDefault\(\);/);
});
