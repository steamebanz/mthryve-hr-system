const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const rendererSource = fs.readFileSync(path.join(root, 'mt-personnel-management.js'), 'utf8');

function createContainer() {
  const attributes = {};
  const elements = {
    '[data-personnel-search]': { value: '', oninput: null },
    '[data-personnel-status]': { value: 'all', onchange: null },
    '[data-personnel-rows]': { innerHTML: '' },
    '[data-personnel-retry]': null
  };
  return {
    isConnected: true,
    innerHTML: '',
    onclick: null,
    setAttribute(name, value) { attributes[name] = value; },
    getAttribute(name) { return attributes[name] || null; },
    querySelector(selector) { return elements[selector] || null; }
  };
}

async function renderWith(user, responses) {
  const calls = [];
  const window = {
    MTAuth: { getUser() { return user; } },
    MTDataService: {
      async select(table, options) {
        calls.push({ table, options });
        const response = responses[table];
        if (response instanceof Error) throw response;
        return { data: response || [] };
      }
    }
  };
  vm.runInNewContext(rendererSource, { window, Map, Set, Array, Object, String, Error });
  const container = createContainer();
  await window.MTPersonnelManagement.render(container);
  return { container, calls };
}

test('personnel rows use linked personnel details only when profile full name is missing', async () => {
  const { container, calls } = await renderWith(
    { id: 'hr-1', role: 'hr_admin', status: 'active' },
    {
      profiles: [
        { id: 'linked-1', full_name: '', email: 'person@example.test', role: 'intern', status: 'active' },
        { id: 'linked-2', full_name: '', email: 'unmatched@example.test', role: 'intern', status: 'active' },
        { id: 'profile-3', full_name: 'Profile Name', email: 'profile@example.test', role: 'intern', status: 'active' }
      ],
      personnel: [
        { profile_id: 'linked-1', details: { full_name: 'Linked Personnel Name' } },
        { profile_id: 'linked-2', details: { full_name: 'One Possible Name' } },
        { profile_id: 'linked-2', details: { full_name: 'Another Possible Name' } }
      ]
    }
  );

  assert.deepEqual(calls.map(call => call.table), ['profiles', 'personnel']);
  assert.match(container.innerHTML, /<td class="py-2 font-semibold">Linked Personnel Name<\/td>/);
  assert.match(container.innerHTML, /<td class="py-2 font-semibold">Name unavailable<\/td>/);
  assert.match(container.innerHTML, /<td class="py-2 font-semibold">Profile Name<\/td>/);
  assert.doesNotMatch(container.innerHTML, /<td class="py-2 font-semibold">person@example\.test<\/td>/);
});

test('HR Intern can view authorized personnel but gets no edit controls', async () => {
  const { container } = await renderWith(
    { id: 'hr-intern-1', role: 'hr_intern', status: 'active' },
    { profiles: [{ id: 'person-1', full_name: 'Person', email: 'person@example.test', role: 'intern', status: 'active' }] }
  );

  assert.match(container.innerHTML, /Person/);
  assert.match(container.innerHTML, /data-personnel-view="person-1"/);
  assert.doesNotMatch(container.innerHTML, /data-personnel-edit=/);
});

test('HR Admin edit controls exclude self and Management profiles', async () => {
  const { container } = await renderWith(
    { id: 'hr-admin-1', role: 'hr_admin', status: 'active' },
    {
      profiles: [
        { id: 'hr-admin-1', full_name: 'HR Admin', role: 'hr_admin', status: 'active' },
        { id: 'manager-1', full_name: 'Manager', role: 'management', status: 'active' },
        { id: 'intern-1', full_name: 'Intern', role: 'intern', status: 'active' }
      ]
    }
  );

  assert.equal((container.innerHTML.match(/data-personnel-edit=/g) || []).length, 1);
  assert.match(container.innerHTML, /data-personnel-edit="intern-1"/);
  assert.doesNotMatch(container.innerHTML, /data-personnel-edit="hr-admin-1"/);
  assert.doesNotMatch(container.innerHTML, /data-personnel-edit="manager-1"/);
});

test('unauthorized roles cannot load Personnel Management data', async () => {
  const { container, calls } = await renderWith(
    { id: 'intern-1', role: 'intern', status: 'active' },
    { profiles: [{ id: 'person-1', full_name: 'Person', role: 'intern', status: 'active' }] }
  );

  assert.match(container.innerHTML, /not authorized/i);
  assert.deepEqual(calls, []);
});
