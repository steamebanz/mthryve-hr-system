const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const requestHubSource = fs.readFileSync(
  path.join(__dirname, '..', 'mt-frontend-optimization.js'),
  'utf8'
);
const authSource = fs.readFileSync(path.join(__dirname, '..', 'mt-auth.js'), 'utf8');

function createRequestHub(role = 'oic') {
  const window = {
    MTAuth: {
      providerName: () => 'supabase',
      getUser: () => ({ id: 'user-1', role })
    }
  };
  const document = {
    readyState: 'loading',
    addEventListener() {}
  };
  const localStorage = {
    getItem() { throw new Error('Production request flow must not read localStorage.'); },
    setItem() { throw new Error('Production request flow must not write localStorage.'); }
  };
  vm.runInNewContext(requestHubSource, { window, document, localStorage });
  return { window, api: window.MTRequestHub };
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function authenticatedRoles() {
  const window = { MT_CONFIG: { authMode: 'demo' } };
  vm.runInNewContext(authSource, { window });
  return window.MTAuth;
}

test('all six roles can open Request Hub and History; submission and review roles follow policy', () => {
  const { api } = createRequestHub();
  const auth = authenticatedRoles();
  const roles = ['management', 'hr_admin', 'hr_intern', 'oic', 'independent_contractor', 'intern'];

  for (const role of roles) {
    assert.equal(auth.canAccess(role, 'requests'), true, role);
    assert.equal(auth.canAccess(role, 'history'), true, role);
    assert.equal(api.canSubmit(role), ['oic', 'independent_contractor', 'intern'].includes(role), role);
    assert.equal(api.canReview(role), ['management', 'hr_admin', 'hr_intern'].includes(role), role);
  }
});

test('submission maps category and form fields to the verified request columns', async () => {
  const { window, api } = createRequestHub();
  const calls = [];
  const expectedRow = {
    id: 'request-1',
    requested_by: 'user-1',
    request_type: 'Overtime',
    status: 'submitted',
    subject: 'Overtime',
    details: { workDate: '2026-12-10', startTime: '18:00', endTime: '20:00', hours: '2', reason: 'Release work' },
    reviewed_by: null,
    reviewed_at: null,
    created_at: '2026-12-07T01:00:00Z',
    updated_at: '2026-12-07T01:00:00Z'
  };
  window.MTDataService = {
    async insert(table, record, options) {
      calls.push({ table, record: plain(record), options: plain(options) });
      return { data: expectedRow };
    },
    async select() { return { data: [] }; },
    async update() { return { data: null }; }
  };

  const result = await api.submitRequest(
    { id: 'user-1', role: 'oic' },
    'Overtime',
    expectedRow.details
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0].table, 'requests');
  assert.deepEqual(calls[0].record, {
    requested_by: 'user-1',
    request_type: 'Overtime',
    status: 'submitted',
    subject: 'Overtime',
    details: expectedRow.details,
    reviewed_by: null,
    reviewed_at: null
  });
  assert.deepEqual(calls[0].options, { returning: '*', single: true });
  assert.equal(Object.hasOwn(calls[0].record, 'created_at'), false);
  assert.equal(result.id, 'request-1');
});

test('request loading relies on returned RLS rows instead of client-side owner filtering', async () => {
  const { window, api } = createRequestHub('independent_contractor');
  const ownerRequest = { id: 'owned', request_type: 'Leave of Absence', requested_by: 'user-1', status: 'submitted', details: {} };
  const otherRequest = { id: 'other', request_type: 'Overtime', requested_by: 'user-2', status: 'submitted', details: {} };
  let visibleRows = [ownerRequest];
  const calls = [];
  window.MTDataService = {
    async select(table, options) {
      calls.push({ table, options: plain(options) });
      return { data: visibleRows };
    },
    async insert() { return { data: null }; },
    async update() { return { data: null }; }
  };

  const ownerResults = plain(await api.loadRequests());
  assert.equal(ownerResults.length, 1);
  assert.equal(ownerResults[0].ownerId, 'user-1');
  assert.equal(ownerResults[0].category, 'Leave of Absence');
  assert.equal(calls[0].table, 'requests');
  assert.equal(Object.hasOwn(calls[0].options, 'filters'), false);

  visibleRows = [ownerRequest, otherRequest];
  const reviewerResults = plain(await api.loadRequests());
  assert.equal(reviewerResults.length, 2);
  assert.deepEqual(reviewerResults.map(request => request.id), ['owned', 'other']);
  assert.equal(calls.length, 2);
  assert.equal(Object.hasOwn(calls[1].options, 'filters'), false);
});

test('review updates only the request row with verified status and reviewer metadata', async () => {
  const { window, api } = createRequestHub();
  const calls = [];
  const request = { id: 'request-1', status: 'submitted' };
  window.MTDataService = {
    async select() { return { data: [] }; },
    async update(table, values, options) {
      calls.push({ table, values: plain(values), options: plain(options) });
      return { data: { id: request.id, ...values } };
    },
    async insert() {
      throw new Error('Review must rely on the database trigger for history.');
    }
  };

  const approved = await api.reviewRequest(
    { id: 'reviewer-1', role: 'hr_admin' },
    request,
    'approved',
    '2026-12-07T02:00:00.000Z'
  );

  assert.equal(approved.status, 'approved');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].table, 'requests');
  assert.deepEqual(calls[0].values, {
    status: 'approved',
    reviewed_by: 'reviewer-1',
    reviewed_at: '2026-12-07T02:00:00.000Z',
    updated_at: '2026-12-07T02:00:00.000Z'
  });
  assert.deepEqual(calls[0].options.filters, [
    { column: 'id', value: 'request-1' },
    { column: 'status', value: 'submitted' }
  ]);
  assert.equal(calls[0].options.returning, '*');
  assert.equal(calls[0].options.single, true);
});

test('reject and reset transitions set or clear review metadata consistently', () => {
  const { api } = createRequestHub();
  const reviewer = { id: 'reviewer-2', role: 'hr_intern' };

  assert.deepEqual(plain(api.buildReviewUpdate(reviewer, { id: 'r1' }, 'rejected', 't1')), {
    status: 'rejected',
    reviewed_by: 'reviewer-2',
    reviewed_at: 't1',
    updated_at: 't1'
  });
  assert.deepEqual(plain(api.buildReviewUpdate(reviewer, { id: 'r1' }, 'submitted', 't2')), {
    status: 'submitted',
    reviewed_by: null,
    reviewed_at: null,
    updated_at: 't2'
  });
  assert.throws(() => api.buildReviewUpdate(reviewer, { id: 'r1' }, 'Pending', 't3'), /not supported/);
  assert.throws(() => api.buildReviewUpdate({ id: 'user-1', role: 'oic' }, { id: 'r1' }, 'approved', 't4'), /not permitted/);
});

test('history loads from request_history and exposes null notes without writing history rows', async () => {
  const { window, api } = createRequestHub();
  const calls = [];
  window.MTDataService = {
    async select(table, options) {
      calls.push({ table, options: plain(options) });
      return {
        data: [{
          id: 'history-1',
          request_id: 'request-1',
          changed_by: 'reviewer-1',
          from_status: 'submitted',
          to_status: 'approved',
          note: null,
          created_at: '2026-12-07T02:00:00Z'
        }]
      };
    },
    async insert() { return { data: null }; },
    async update() { return { data: null }; }
  };

  const history = await api.loadHistory([{ id: 'request-1' }]);
  assert.equal(calls[0].table, 'request_history');
  assert.deepEqual(calls[0].options.filters, [{
    column: 'request_id',
    operator: 'in',
    value: ['request-1']
  }]);
  assert.equal(history['request-1'][0].note, null);
  assert.equal(api.historyNote(history['request-1'][0].note), 'No history note was recorded.');
  assert.equal(api.historyNote('Reviewed'), 'Reviewed');
  assert.deepEqual(plain(await api.loadHistory([])), {});
});

test('request and history service failures propagate for visible error handling', async () => {
  const { window, api } = createRequestHub();
  const failure = Object.assign(new Error('RLS denied access'), { code: 'PERMISSION_DENIED' });
  window.MTDataService = {
    async select() { throw failure; },
    async insert() { throw failure; },
    async update() { throw failure; }
  };

  await assert.rejects(api.loadRequests(), /RLS denied access/);
  await assert.rejects(api.loadHistory([{ id: 'request-1' }]), /RLS denied access/);
  await assert.rejects(api.submitRequest({ id: 'user-1', role: 'intern' }, 'Accountability', {}), /RLS denied access/);
  await assert.rejects(
    api.reviewRequest({ id: 'reviewer-1', role: 'management' }, { id: 'r1', status: 'submitted' }, 'rejected', 't1'),
    /RLS denied access/
  );
});
