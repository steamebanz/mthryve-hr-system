const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const scripts = ['mt-ui-polish2.js', 'mt-docs-in-requests.js'].map(file =>
  fs.readFileSync(path.join(__dirname, '..', file), 'utf8'));

function harness(role) {
  const nav = { style: {}, closest() { return {}; } };
  let hidden = true;
  const tab = {
    style: {},
    classList: {
      contains(name) { return name === 'hidden' && hidden; },
      add(name) { if (name === 'hidden') hidden = true; },
      remove(name) { if (name === 'hidden') hidden = false; }
    }
  };
  const calls = [], alerts = [], domListeners = [], loadListeners = [], timers = [];
  const document = {
    readyState: 'loading',
    getElementById(id) { return id === 'tab-documents-content' ? tab : null; },
    querySelector() { return null; },
    querySelectorAll(selector) { return selector.includes('#nav-documents') ? [nav] : []; },
    addEventListener(name, fn) { if (name === 'DOMContentLoaded') domListeners.push(fn); }
  };
  const window = {
    currentRole: () => role,
    switchTab(id) { calls.push(id); hidden = id !== 'documents'; },
    rebuildSidebar() { calls.push('rebuild'); },
    addEventListener(name, fn) { if (name === 'load') loadListeners.push(fn); }
  };
  const context = {
    document, window, localStorage: { getItem() { return null; } },
    console: { log() {} }, alert(message) { alerts.push(message); },
    setTimeout(fn) { timers.push(fn); }
  };
  scripts.forEach(source => vm.runInNewContext(source, context));
  function flush() { while (timers.length) timers.shift()(); }
  domListeners.forEach(fn => fn());
  loadListeners.forEach(fn => fn());
  flush();
  return { nav, tab, window, calls, alerts, flush, isHidden: () => hidden };
}

test('legacy wrappers do not hide documents or redirect roles allowed by the current policy', () => {
  for (const role of ['management', 'intern_admin', 'oic', 'employee', 'intern']) {
    const h = harness(role);
    assert.notEqual(h.nav.style.display, 'none', role);
    h.window.switchTab('documents');
    h.flush();
    assert.notEqual(h.nav.style.display, 'none', role);
    assert.equal(h.isHidden(), false, role);
    assert.deepEqual(h.calls, ['documents'], role);
    assert.deepEqual(h.alerts, [], role);

    h.window.rebuildSidebar();
    h.flush();
    assert.notEqual(h.nav.style.display, 'none', role);
    assert.deepEqual(h.calls, ['documents', 'rebuild'], role);

    h.window.switchTab('requests');
    h.flush();
    assert.equal(h.isHidden(), true, role);
    assert.notEqual(h.tab.style.display, 'block', role);
  }
});

test('documents visibility remains governed by the existing page policy', () => {
  const window = {};
  const source = fs.readFileSync(path.join(__dirname, '..', 'mt-auth.js'), 'utf8');
  vm.runInNewContext(source, { window });
  for (const role of ['management', 'hr_admin', 'independent_contractor', 'intern']) {
    assert.equal(window.MTAuth.canAccess(role, 'documents'), true, role);
  }
  assert.equal(window.MTAuth.canAccess('hr_intern', 'documents'), false);
  assert.equal(window.MTAuth.canAccess('oic', 'documents'), false);
  assert.equal(window.MTAuth.canAccess('unrecognized_role', 'documents'), false);
});
