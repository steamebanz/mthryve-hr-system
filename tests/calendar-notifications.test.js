const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const enhancement = index.match(/\/\* ========== ThryveOne ENHANCEMENTS[\s\S]*?(?=<\/script>)/)[0];
const core = fs.readFileSync(path.join(root, 'thryveone-core.js'), 'utf8');
const oct6 = fs.readFileSync(path.join(root, 'mt-enhance-oct6.js'), 'utf8');
const roles = ['management', 'hr_admin', 'hr_intern', 'oic', 'independent_contractor', 'intern'];

function harness(user) {
  const handlers = {};
  const timers = [];
  const elements = {};
  const element = () => ({
    innerHTML: '', textContent: '', dataset: {}, style: {}, children: [], listeners: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    querySelector() { return null; }, querySelectorAll() { return []; },
    closest() { return null; },
    addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); },
    appendChild(child) { this.children.push(child); if (child.id) elements[child.id] = child; }
  });
  const calendar = elements['tab-schedule-content'] = element();
  calendar.innerHTML = 'Live event calendar';
  const cell = element();
  calendar.querySelectorAll = selector => selector === 'td' ? [cell] : [];
  const list = elements.notifList = element();
  const badge = elements.notifBadge = element();
  const panel = elements.notifPanel = element();
  const main = element();
  const document = {
    readyState: 'loading', head: element(), body: element(),
    getElementById(id) { return elements[id] || null; },
    querySelector(selector) { return selector === 'main' ? main : null; },
    querySelectorAll(selector) { return selector === '.tab-content' ? [calendar] : []; },
    createElement: element,
    addEventListener(name, fn) { (handlers['document:' + name] ||= []).push(fn); }
  };
  let current = user;
  let authListener;
  const context = {
    document, console,
    localStorage: {
      getItem(key) {
        if (key === 'mt_demo_role') return 'management';
        if (key === 'mt_notifs') return '[{"title":"old sample","roles":["management"]}]';
        return null;
      },
      setItem() {}
    },
    MTAuth: {
      getUser: () => current,
      providerName: () => 'supabase',
      onAuthStateChange(fn) { authListener = fn; fn({ user: current, initialized: true }); }
    },
    switchTab() {},
    addEventListener(name, fn) { (handlers['window:' + name] ||= []).push(fn); },
    setTimeout(fn, delay) { timers.push({ fn, delay }); },
    setInterval() {},
    alert() {}, prompt() { throw new Error('A calendar edit prompt should not be installed'); }
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(enhancement, context);
  vm.runInContext(core, context);
  vm.runInContext(oct6, context);
  return {
    context, calendar, cell, list, badge, panel,
    fire(name) { (handlers[name] || []).forEach(fn => fn()); },
    runTimers() {
      while (timers.length) timers.shift().fn();
    },
    setUser(user) { current = user; if (authListener) authListener({ user, initialized: true }); }
  };
}

test('legacy calendar layers do not replace live events or install schedule edits for any role', () => {
  const initialCalendar = index.match(/<div id="tab-schedule-content"[\s\S]*?(?=<!-- ==================== TAB: DOCUMENTS)/)[0];
  assert.doesNotMatch(initialCalendar, /<table|Maria Santos|Christian Cruz|Morning \(6A-3P\)/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'mt-batch5.js'), 'utf8'), /showCalendarRemindersSheet|Monthly All-Hands|Townhall @ 3:00 PM/);
  for (const role of roles) {
    const app = harness({ id: role, role, status: 'active' });
    app.fire('document:DOMContentLoaded');
    app.context.switchTab('schedule');
    app.runTimers();
    assert.equal(app.calendar.innerHTML, 'Live event calendar', role);
    assert.equal(app.calendar.children.length, 0, role);
    assert.equal((app.cell.listeners.click || []).length, 0, role);
  }
});

test('notifications fail closed and filter panel, badge and read actions by authenticated role', () => {
  const app = harness(null);
  app.fire('document:DOMContentLoaded');
  app.fire('window:load');
  for (const role of roles) {
    app.setUser({ id: 'user-' + role, role, status: 'active' });
    assert.equal(app.context.__mtNotifs.length, 0, 'notifications are cleared when the account changes');
    const records = roles.map(target => ({ title: target, msg: target, roles: [target], read: false }));
    records.push({ title: 'untargeted', msg: 'not visible', read: false });
    records.push({ title: 'legacy alias', msg: 'not visible', roles: ['intern_admin'], read: false });
    app.context.__mtNotifs = records;
    app.context.renderNotifList();
    assert.equal(app.badge.textContent, 1, role);
    assert.match(app.list.innerHTML, new RegExp('>' + role + '<'));
    for (const other of roles.filter(value => value !== role)) {
      assert.doesNotMatch(app.list.innerHTML, new RegExp('>' + other + '<'));
    }
    assert.doesNotMatch(app.list.innerHTML, /untargeted|legacy alias/);
    app.context.markAllNotifsRead();
    assert.equal(records.find(record => record.title === role).read, true);
    assert.equal(records.filter(record => record.read).length, 1);
    assert.equal(app.badge.style.display, 'none');
  }
  app.context.__mtNotifs = [{ title: '<script>unsafe</script>', roles: ['intern'], read: false }];
  app.context.renderNotifList();
  assert.match(app.list.innerHTML, /&lt;script&gt;unsafe&lt;\/script&gt;/);
  app.context.markNotifRead(0);
  assert.equal(app.context.__mtNotifs[0].read, true);
  app.setUser(null);
  assert.equal(app.context.__mtNotifs.length, 0);
  app.context.__mtNotifs = [{ title: 'private', roles: ['management'], read: false }];
  app.context.renderNotifList();
  assert.doesNotMatch(app.list.innerHTML, /private/);
  assert.match(app.list.innerHTML, /not connected to a verified live feed/);
  assert.equal(app.badge.style.display, 'none');
  app.setUser({ id: 'inactive', role: 'management', status: 'inactive' });
  app.context.__mtNotifs = [{ title: 'private', roles: ['management'], read: false }];
  app.context.renderNotifList();
  assert.doesNotMatch(app.list.innerHTML, /private/);
});

test('legacy sample notification storage is not used by the loaded notification layers', () => {
  for (const file of ['index.html', 'mt-batch4.js', 'mt-batch5.js', 'mt-batch6.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, file), 'utf8'), /mt_notifs(?:_seeded)?/);
  }
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'mt-batch5.js'), 'utf8'), /killDuplicateNotif/);
});
