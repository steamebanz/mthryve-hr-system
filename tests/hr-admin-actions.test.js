const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const modulesSource = fs.readFileSync(path.join(__dirname, '..', 'modules.js'), 'utf8');

function makeElement(id) {
  return {
    id,
    innerHTML: '',
    value: '',
    disabled: false,
    onclick: null,
    oninput: null,
    onsubmit: null,
    focus() {},
    insertAdjacentHTML(position, html) { this.innerHTML += html; }
  };
}

function setup(role, profileRows, personnelRows) {
  const user = { id: 'manager-1', role, status: 'active' };
  const host = makeElement('tab-hr-content');
  let overlay = null;
  host.appendChild = node => { overlay = node; };
  host.contains = node => overlay === node;
  const elements = {
    mlQ: makeElement('mlQ'),
    mlT: makeElement('mlT'),
    accountEditCancel: makeElement('accountEditCancel'),
    accountEditCancelBottom: makeElement('accountEditCancelBottom'),
    accountEditFeedback: makeElement('accountEditFeedback'),
    accountProfileDetails: makeElement('accountProfileDetails'),
    accountRequirements: makeElement('accountRequirements'),
    accountBack: makeElement('accountBack'),
    activateOjtAccount: makeElement('activateOjtAccount')
  };
  const submit = makeElement('accountEditSubmit');
  const form = {
    onsubmit: null,
    querySelector(selector) { return selector === 'button[type="submit"]' ? submit : null; }
  };
  const profile = profileRows || [{
    id: 'person-1',
    email: 'person@example.test',
    full_name: 'Sample Person',
    role: 'intern',
    status: 'active',
    department_id: 'dept-1',
    position: 'Intern',
    created_at: '2026-01-01',
    departments: { name: 'HR and Admin' }
  }];
  const selectCalls = [];
  let profileSelectOptions = null;
  let personnelSelectOptions = null;
  const rpcCalls = [];
  const profileComponents = [];
  const document = {
    createElement() {
      return {
        innerHTML: '', className: '', addEventListener(name, handler) { this[name] = handler; },
        querySelector() { return { focus() {} }; }, querySelectorAll() { return []; },
        remove() { if (overlay === this) overlay = null; }
      };
    },
    getElementById(id) {
      const markup = host.innerHTML + (overlay ? overlay.innerHTML : '');
      if (id === 'tab-hr-content') return host;
      if (id === 'accountEditForm') return markup.includes('id="accountEditForm"') ? form : null;
      if (id === 'accountEditFeedback' && !markup.includes('id="accountEditFeedback"')) return null;
      if (id === 'accountEditCancel' && !markup.includes('id="accountEditCancel"')) return null;
      if (id === 'accountEditCancelBottom' && !markup.includes('id="accountEditCancelBottom"')) return null;
      if (id === 'mlQ' || id === 'mlT') return host.innerHTML.includes('id="' + id + '"') ? elements[id] : null;
      if (['accountProfileDetails', 'accountRequirements'].includes(id)) {
        return host.innerHTML.includes('id="' + id + '"') ? elements[id] : null;
      }
      return elements[id] || null;
    }
  };
  const window = {
    MTAuth: {
      providerName: () => 'supabase',
      getUser: () => user,
      onAuthStateChange() {}
    },
    MTProfileRecords: {
      renderDetails(container, profileId) { profileComponents.push(['details', profileId]); },
      renderRequirements(container, profileId) { profileComponents.push(['requirements', profileId]); }
    },
    MTDataService: {
      async select(table, options) {
        selectCalls.push(table);
        if (table === 'profiles') {
          profileSelectOptions = options;
          return { data: profile, error: null };
        }
        if (table === 'personnel') {
          personnelSelectOptions = options;
          return { data: personnelRows || [], error: null };
        }
        if (table === 'departments') return { data: [{ id: 'dept-1', name: 'HR and Admin' }], error: null };
        throw new Error('Unexpected table: ' + table);
      },
      async rpc(name, args) {
        rpcCalls.push({ name, args });
        return { data: null, error: null };
      },
      async accountManagement(payload) {
        rpcCalls.push({ name: 'account-management', args: payload });
        return { ok: true };
      }
    },
    confirm: () => true,
    addEventListener() {}
  };
  class TestFormData {
    get(name) {
      return {
        assigned_role: 'intern',
        assigned_status: 'active',
        assigned_department_id: 'dept-1',
        assigned_position: 'Updated Intern',
        assigned_full_name: 'Sample Person',
        assigned_email: 'person@example.test'
      }[name];
    }
  }
  vm.runInNewContext(modulesSource, {
    window,
    document,
    FormData: TestFormData,
    setTimeout,
    clearTimeout,
    alert() {},
    confirm() { return true; }
  });
  return { window, host, user, form, elements, selectCalls, profileSelectOptions: () => profileSelectOptions, personnelSelectOptions: () => personnelSelectOptions, rpcCalls, profileComponents, getOverlay: () => overlay };
}

function buttonTarget(dataset) {
  const button = { dataset, disabled: false, inserted: '' };
  button.insertAdjacentHTML = (position, html) => { button.inserted += html; };
  button.closest = selector => selector === 'button' ? button : null;
  return button;
}

function countMatches(text, regex) {
  return [...text.matchAll(regex)].length;
}

test('Management edits from a modal without leaving the masterlist', async () => {
  const { window, host, form, rpcCalls, selectCalls, profileSelectOptions, getOverlay } = setup('management');
  await window.MTHR.render();

  assert.equal(countMatches(host.innerHTML, /data-edit-account-id=/g), 1);
  assert.match(host.innerHTML, /<td class="py-2 font-semibold">Sample Person<\/td>/);
  assert.doesNotMatch(host.innerHTML, /data-view-account-id=/);
  assert.match(profileSelectOptions().columns, /(?:^|,)full_name(?:,|$)/);
  await host.onclick({ target: buttonTarget({ editAccountId: 'person-1' }) });

  assert.match(getOverlay().innerHTML, /role="dialog"/);
  assert.match(getOverlay().innerHTML, /id="accountEditForm"/);
  assert.match(getOverlay().innerHTML, /Edit Account: Sample Person/);
  assert.match(getOverlay().className, /bg-slate-950\/65/);
  assert.match(getOverlay().className, /backdrop-blur-sm/);
  assert.match(getOverlay().innerHTML, /shadow-2xl ring-1 ring-black\/10/);
  assert.match(getOverlay().innerHTML, /focus:ring-2/);
  assert.match(host.innerHTML, /data-edit-account-id=/);
  assert.doesNotMatch(host.innerHTML, /Account Details &amp; Requirements/);
  await form.onsubmit({ preventDefault() {} });

  assert.deepEqual(JSON.parse(JSON.stringify(rpcCalls)), [{
    name: 'account-management',
    args: {
      action: 'update-profile',
      target_profile_id: 'person-1',
      full_name: 'Sample Person',
      email: 'person@example.test',
      role: 'intern',
      status: 'active',
      department_id: 'dept-1',
      position: 'Updated Intern'
    }
  }]);
  assert.equal(selectCalls.filter(table => table === 'profiles').length, 2);
  assert.match(host.innerHTML, /Account changes saved successfully/);
  assert.doesNotMatch(host.innerHTML, /data-view-account-id=/);
  assert.equal(countMatches(host.innerHTML, /data-edit-account-id=/g), 1);
});

test('missing full name stays explicit and is never inferred from the email address', async () => {
  const profile = [{
    id: 'person-2',
    email: 'registered.person@example.test',
    full_name: ' ',
    role: 'intern',
    status: 'active',
    department_id: 'dept-1',
    position: 'Intern',
    departments: { name: 'HR and Admin' }
  }];
  const { window, host, getOverlay } = setup('management', profile);
  await window.MTHR.render();
  assert.match(host.innerHTML, /<td class="py-2 font-semibold">Unnamed account<\/td>/);
  assert.doesNotMatch(host.innerHTML, /<td class="py-2 font-semibold">registered\.person@example\.test<\/td>/);

  await host.onclick({ target: buttonTarget({ editAccountId: 'person-2' }) });
  assert.match(getOverlay().innerHTML, /Edit Account: Unnamed account/);
  assert.doesNotMatch(getOverlay().innerHTML, /Edit Account: registered\.person@example\.test/);
  assert.match(getOverlay().innerHTML, /name="assigned_full_name"[^>]*value=""/);
});

test('Account Management uses the linked personnel details name when profiles.full_name is blank', async () => {
  const profile = [{
    id: 'person-3',
    email: 'linked.person@example.test',
    full_name: '',
    role: 'intern',
    status: 'active',
    department_id: 'dept-1',
    position: 'Intern',
    departments: { name: 'HR and Admin' }
  }];
  const personnel = [
    { id: 'personnel-other', profile_id: 'unrelated-profile', details: { full_name: 'Wrong Person' } },
    { id: 'personnel-linked', profile_id: 'person-3', details: { full_name: 'Linked Personnel Name' } }
  ];
  const { window, host, selectCalls, personnelSelectOptions, getOverlay } = setup('management', profile, personnel);
  await window.MTHR.render();
  assert.ok(selectCalls.includes('personnel'));
  assert.deepEqual(JSON.parse(JSON.stringify(personnelSelectOptions().filters)), [
    { column: 'profile_id', operator: 'in', value: ['person-3'] }
  ]);
  assert.match(host.innerHTML, /<td class="py-2 font-semibold">Linked Personnel Name<\/td>/);
  await host.onclick({ target: buttonTarget({ editAccountId: 'person-3' }) });
  assert.match(getOverlay().innerHTML, /Edit Account: Linked Personnel Name/);
  assert.match(getOverlay().innerHTML, /name="assigned_full_name"[^>]*value="Linked Personnel Name"/);
  assert.doesNotMatch(host.innerHTML, /Wrong Person/);
});

test('production Account Management renders in its supplied host only for Management', async () => {
  const manager = setup('management');
  await manager.window.MTHR.renderAccountManagement(manager.host);
  assert.match(manager.host.innerHTML, /Account Management/);
  assert.match(manager.host.innerHTML, /id="createAccountButton"/);
  assert.match(manager.host.innerHTML, /data-suspend-account-id="person-1"/);

  const hrAdmin = setup('hr_admin');
  await hrAdmin.window.MTHR.renderAccountManagement(hrAdmin.host);
  assert.match(hrAdmin.host.innerHTML, /Management access is required/);
  assert.doesNotMatch(hrAdmin.host.innerHTML, /createAccountButton|data-(?:suspend|deactivate|reactivate|activate)-account-id/);
  assert.equal(hrAdmin.selectCalls.includes('profiles'), false);
});

test('cancelling account edit closes the modal without saving or replacing the masterlist', async () => {
  const { window, host, elements, rpcCalls, getOverlay } = setup('management');
  await window.MTHR.render();
  const masterlist = host.innerHTML;
  await host.onclick({ target: buttonTarget({ editAccountId: 'person-1' }) });
  assert.ok(getOverlay());
  elements.accountEditCancelBottom.onclick();
  assert.equal(getOverlay(), null);
  assert.equal(host.innerHTML, masterlist);
  assert.equal(rpcCalls.length, 0);
  await host.onclick({ target: buttonTarget({ editAccountId: 'person-1' }) });
  let prevented = false;
  getOverlay().keydown({ key: 'Escape', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(getOverlay(), null);
});

test('HR Admin and HR Intern retain read-only account access and requirement review', async () => {
  for (const role of ['hr_admin', 'hr_intern']) {
    const { window, host, profileComponents } = setup(role);
    await window.MTHR.render();
    assert.equal(countMatches(host.innerHTML, /data-view-account-id=/g), 1, role);
    assert.doesNotMatch(host.innerHTML, /data-edit-account-id=/, role);

    await host.onclick({ target: buttonTarget({ viewAccountId: 'person-1' }) });
    assert.match(host.innerHTML, /Account Details & Requirements/, role);
    assert.doesNotMatch(host.innerHTML, /id="editAccount"/, role);
    assert.deepEqual(profileComponents, [
      ['details', 'person-1'],
      ['requirements', 'person-1']
    ]);

    await host.onclick({ target: buttonTarget({ editAccountId: 'person-1' }) });
    assert.doesNotMatch(host.innerHTML, /id="accountEditForm"/, role);
  }
});

test('roles outside the existing HR account access policy cannot view or edit accounts', async () => {
  const { window, host, selectCalls } = setup('oic');
  await window.MTHR.render();

  assert.match(host.innerHTML, /HR access is required to view account profiles/);
  assert.doesNotMatch(host.innerHTML, /data-edit-account-id=|data-view-account-id=/);
  assert.equal(selectCalls.includes('profiles'), false);
});

test('Management retains the pending OJT activation action without a View-to-Edit detour', async () => {
  const profiles = [
    {
      id: 'person-1', email: 'person@example.test', full_name: 'Sample Person',
      role: 'intern', status: 'active', department_id: 'dept-1',
      position: 'Intern', created_at: '2026-01-01', departments: { name: 'HR and Admin' }
    },
    {
      id: 'pending-1', email: 'pending@example.test', full_name: 'Pending Intern',
      role: 'intern', status: 'pending', department_id: 'dept-1',
      position: 'Intern', created_at: '2026-01-02', departments: { name: 'HR and Admin' }
    }
  ];
  const { window, host, rpcCalls } = setup('management', profiles);
  await window.MTHR.render();
  assert.equal(countMatches(host.innerHTML, /data-edit-account-id=/g), 2);
  assert.equal(countMatches(host.innerHTML, /data-activate-account-id=/g), 1);
  assert.doesNotMatch(host.innerHTML, /data-view-account-id=/);

  const activation = buttonTarget({ activateAccountId: 'pending-1' });
  await host.onclick({ target: activation });
  assert.deepEqual(JSON.parse(JSON.stringify(rpcCalls)), [{
    name: 'account-management',
    args: { action: 'set-status', target_profile_id: 'pending-1', status: 'active' }
  }]);
});
