const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'mt-oic-ojt-information.js'), 'utf8');
const appSource = fs.readFileSync(path.join(__dirname, '..', 'frontend only', 'app.js'), 'utf8');
const indexSource = fs.readFileSync(path.join(__dirname, '..', 'frontend-only', 'index.html'), 'utf8');

function createPage(options = {}) {
  const user = options.user || { id: 'oic-1', role: 'oic', status: 'active' };
  const assigned = options.assigned || [];
  const ojtRecords = options.ojt || [];
  const calls = [];
  const elements = new Map();
  const host = {
    set innerHTML(value) {
      this.html = value;
      for (const match of value.matchAll(/\bid="([^"]+)"/g)) {
        if (!elements.has(match[1])) elements.set(match[1], { onclick: null });
      }
    },
    get innerHTML() { return this.html || ''; }
  };
  const window = {
    MTAuth: { getUser: () => user },
    MTOICAssignedPersonnel: {
      async load(userId) {
        calls.push({ type: 'assignment-load', userId });
        if (options.failAssignments) throw new Error('Assignment access denied');
        return assigned;
      }
    },
    MTDataService: {
      async select(table, query) {
        calls.push({ type: 'select', table, query });
        if (options.failOjt) throw new Error('OJT read denied');
        let rows = table === 'ojt_masterlist' ? ojtRecords : [];
        if (query.filters && !options.ignoreFilters) {
          rows = rows.filter(row => query.filters.every(filter =>
            filter.operator === 'in' ? filter.value.includes(row[filter.column]) : row[filter.column] === filter.value));
        }
        return { data: query.range ? rows.slice(query.range.from, query.range.to + 1) : rows };
      }
    }
  };
  const document = { getElementById: id => elements.get(id) || null };
  vm.runInNewContext(source, { window, document, Promise, Array, Object, Number, String, Set });
  return {
    window, host, calls,
    mount() { return window.MTOICOjtInformation.mount(host); },
    async settle() { await new Promise(resolve => setImmediate(resolve)); }
  };
}

test('OIC OJT Information has a distinct production route from Time Tracking', () => {
  assert.match(indexSource, /src="\.\.\/mt-oic-ojt-information\.js\?v=1"/);
  assert.match(appSource, /productionOicOjtPage = productionMode && state\.page === "ojt" && state\.role === "oic"/);
  assert.match(appSource, /window\.MTOICOjtInformation\.mount\(ojtHost\)/);
  assert.match(appSource, /state\.page === "ojt" && state\.role === "intern"/);
});

test('OIC sees linked records for assigned people and explicit missing-link status without fabricated hours', async () => {
  const page = createPage({
    assigned: [
      { id: 'profile-samantha', full_name: 'Samantha Nicole', role: 'intern', status: 'active', position: 'Marketing Intern' },
      { id: 'profile-von', full_name: 'Von Mark Sara', role: 'independent_contractor', status: 'active', position: 'Production Repacker' }
    ],
    ojt: [{
      id: 'ojt-samantha', profile_id: 'profile-samantha', name: 'Stale Masterlist Name',
      status: 'For Start', rendering_hours: '42.50', required_hours: '240'
    }]
  });
  assert.equal(page.mount(), true);
  await page.settle();
  const query = page.calls.find(call => call.table === 'ojt_masterlist').query;
  assert.deepEqual(JSON.parse(JSON.stringify(query.filters)), [
    { column: 'profile_id', operator: 'in', value: ['profile-samantha', 'profile-von'] }
  ]);
  assert.match(page.host.innerHTML, /Samantha Nicole/);
  assert.match(page.host.innerHTML, /Von Mark Sara/);
  assert.match(page.host.innerHTML, /For Start/);
  assert.match(page.host.innerHTML, /42\.50/);
  assert.match(page.host.innerHTML, /No linked OJT record/);
  assert.doesNotMatch(page.host.innerHTML, /Stale Masterlist Name|<td>0\.00<\/td>/);
});

test('missing OJT associations are not replaced with name-matched or fabricated records', async () => {
  const page = createPage({
    assigned: [{ id: 'profile-samantha', full_name: 'Samantha Nicole', role: 'intern', status: 'active' }],
    ojt: [{ id: 'unlinked', profile_id: null, name: 'Samantha Nicole', status: 'Active', rendering_hours: 100, required_hours: 240 }]
  });
  page.mount();
  await page.settle();
  assert.match(page.host.innerHTML, /Samantha Nicole/);
  assert.match(page.host.innerHTML, /No linked OJT record/);
  assert.match(page.host.innerHTML, /No linked OJT masterlist records were found/);
  assert.doesNotMatch(page.host.innerHTML, /100\.00|240\.00/);
});

test('OIC OJT view fails closed if the service returns an unassigned profile record', async () => {
  const page = createPage({
    assigned: [{ id: 'profile-samantha', full_name: 'Samantha Nicole', role: 'intern', status: 'active' }],
    ignoreFilters: true,
    ojt: [
      { id: 'allowed', profile_id: 'profile-samantha', status: 'Active', rendering_hours: 10, required_hours: 100 },
      { id: 'unauthorized', profile_id: 'other-profile', name: 'Other Person', status: 'Active', rendering_hours: 90, required_hours: 100 }
    ]
  });
  page.mount();
  await page.settle();
  assert.match(page.host.innerHTML, /outside assigned personnel/);
  assert.doesNotMatch(page.host.innerHTML, /Other Person|90\.00/);
});

test('inactive OIC does not request assignments or OJT records', async () => {
  const page = createPage({
    user: { id: 'oic-1', role: 'oic', status: 'inactive' },
    assigned: [{ id: 'profile-samantha', full_name: 'Samantha Nicole', role: 'intern', status: 'active' }]
  });
  page.mount();
  await page.settle();
  assert.match(page.host.innerHTML, /active OIC account is required/);
  assert.equal(page.calls.length, 0);
});
