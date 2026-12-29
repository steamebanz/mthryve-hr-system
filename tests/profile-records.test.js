const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'mt-profile-records.js'), 'utf8');

function createHarness() {
  const user = {
    id: 'person-1',
    role: 'intern',
    status: 'active',
    fullName: 'Original Name',
    full_name: 'Original Name',
    email: 'person@example.test'
  };
  const details = {
    profile_id: user.id,
    contact_number: '555-0101',
    birth_date: '2000-01-01',
    home_address: 'One Main Street',
    emergency_name: 'Emergency Contact',
    emergency_relationship: 'Parent',
    emergency_contact: '555-0102'
  };
  const accountCalls = [];
  const detailUpdates = [];
  const form = {
    elements: {
      full_name: { value: 'Updated Name' },
      email: { value: user.email },
      contact_number: { value: details.contact_number },
      birth_date: { value: details.birth_date },
      home_address: { value: details.home_address },
      emergency_name: { value: details.emergency_name },
      emergency_relationship: { value: details.emergency_relationship },
      emergency_contact: { value: details.emergency_contact }
    },
    querySelector(selector) {
      if (selector === 'button[type="submit"]') return submit;
      if (selector === '[data-profile-details-feedback]') return feedback;
      if (selector === '[data-profile-details-cancel]') return cancel;
      return null;
    }
  };
  const feedback = { innerHTML: '' };
  const submit = { disabled: false };
  const cancel = { onclick: null };
  const attributes = {};
  const container = {
    innerHTML: '',
    isConnected: true,
    setAttribute(name, value) { attributes[name] = value; },
    getAttribute(name) { return attributes[name] || null; },
    querySelector(selector) {
      return selector === '[data-mt-profile-details-form]' ? form : null;
    },
    querySelectorAll() { return []; },
    closest() { return null; }
  };
  const window = {
    MTAuth: {
      providerName() { return 'supabase'; },
      getUser() { return user; }
    },
    MTDataService: {
      async accountManagement(payload) {
        accountCalls.push(payload);
        if (payload.action === 'update-own-profile') {
          user.fullName = payload.full_name;
          user.full_name = payload.full_name;
        }
        return { profile: { id: user.id, email: user.email } };
      },
      async select(table) {
        assert.equal(table, 'profile_details');
        return { data: { ...details } };
      },
      async update(table, values) {
        assert.equal(table, 'profile_details');
        detailUpdates.push(values);
        Object.assign(details, values);
        return { data: { ...details } };
      },
      async insert() {
        throw new Error('An existing detail row should be updated.');
      }
    }
  };

  vm.runInNewContext(source, { window, Array, Object, String, Error, Date });
  return { window, user, details, accountCalls, detailUpdates, container, form };
}

test('personal details persist permitted values and update only the caller full name', async () => {
  const harness = createHarness();
  await harness.window.MTProfileRecords.renderDetails(harness.container, 'person-1');

  assert.match(harness.container.innerHTML, /Edit personal details/);
  assert.doesNotMatch(harness.container.innerHTML, /name="role"|name="status"/);
  await harness.form.onsubmit({ preventDefault() {} });

  assert.equal(harness.details.contact_number, '555-0101');
  assert.equal(harness.user.fullName, 'Updated Name');
  assert.deepEqual(JSON.parse(JSON.stringify(harness.detailUpdates.map(({ updated_at, ...values }) => values))), [{
    contact_number: '555-0101',
    birth_date: '2000-01-01',
    home_address: 'One Main Street',
    emergency_name: 'Emergency Contact',
    emergency_relationship: 'Parent',
    emergency_contact: '555-0102'
  }]);
  assert.deepEqual(JSON.parse(JSON.stringify(harness.accountCalls.filter(call => call.action === 'update-own-profile'))), [{
    action: 'update-own-profile',
    full_name: 'Updated Name'
  }]);
  assert.match(harness.container.innerHTML, /Personal details saved successfully/);
});
