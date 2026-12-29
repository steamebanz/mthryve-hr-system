const test = require('node:test');
const assert = require('node:assert/strict');
const { handler } = require('../netlify/functions/account-management');

function jsonResponse(status, data) {
  return { ok: status >= 200 && status < 300, status, async json() { return data; } };
}

function createHarness(callerProfile, routes) {
  const originalFetch = global.fetch;
  const originalEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY
  };
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'publishable-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test-key';
  global.fetch = async (url, options) => {
    const method = options && options.method ? options.method : 'GET';
    if (url.endsWith('/auth/v1/user')) {
      return jsonResponse(200, { id: 'manager-1', email: 'manager@example.test' });
    }
    if (url.includes('/rest/v1/profiles') && url.includes('id=eq.manager-1')) {
      return jsonResponse(200, [callerProfile]);
    }
    return routes(url, method, options);
  };
  return () => {
    global.fetch = originalFetch;
    Object.entries(originalEnv).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  };
}

function event(payload) {
  return {
    httpMethod: 'POST',
    headers: { authorization: 'Bearer mock-access-token' },
    body: JSON.stringify(payload)
  };
}

test('account creation requires authentication and Management authorization', async () => {
  const originalFetch = global.fetch;
  const originalEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY
  };
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'publishable-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test-key';
  try {
    global.fetch = async () => jsonResponse(401, { message: 'Invalid JWT' });
    let result = await handler({ ...event({ action: 'create' }), headers: {} });
    assert.equal(result.statusCode, 401);

    const restore = createHarness(
      { id: 'manager-1', role: 'hr_admin', status: 'active' },
      () => jsonResponse(200, [])
    );
    try {
      result = await handler(event({ action: 'create' }));
      assert.equal(result.statusCode, 403);
    } finally {
      restore();
    }
  } finally {
    global.fetch = originalFetch;
    Object.entries(originalEnv).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});

test('account creation creates a linked pending profile and prevents duplicate email', async () => {
  const restore = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url, method, options) => {
      if (url.includes('/rest/v1/profiles') && url.includes('email=eq.new')) {
        return jsonResponse(200, []);
      }
      if (url.includes('/auth/v1/admin/users?page=')) return jsonResponse(200, { users: [] });
      if (url.endsWith('/auth/v1/admin/users') && method === 'POST') {
        return jsonResponse(200, { id: 'person-1', email: 'new@example.test' });
      }
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.person-1') && method === 'GET') {
        return jsonResponse(200, []);
      }
      if (url.endsWith('/rest/v1/profiles') && method === 'POST') {
        const body = JSON.parse(options.body);
        return jsonResponse(201, [{ ...body, status: body.status || 'pending' }]);
      }
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const created = await handler(event({
      action: 'create',
      email: 'new@example.test',
      password: 'secure-password',
      full_name: 'New Person',
      role: 'intern',
      status: 'pending',
      department_id: 'dept-1',
      position: 'Intern'
    }));
    assert.equal(created.statusCode, 201);
    const body = JSON.parse(created.body);
    assert.equal(body.profile.id, 'person-1');
    assert.equal(body.profile.status, 'pending');
  } finally {
    restore();
  }

  const duplicate = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url) => url.includes('/rest/v1/profiles') && url.includes('email=eq.duplicate')
      ? jsonResponse(200, [{ id: 'existing-1', email: 'duplicate@example.test' }])
      : jsonResponse(200, [])
  );
  try {
    const result = await handler(event({
      action: 'create',
      email: 'duplicate@example.test',
      password: 'secure-password',
      full_name: 'Duplicate Person',
      role: 'intern',
      status: 'pending'
    }));
    assert.equal(result.statusCode, 409);
  } finally {
    duplicate();
  }
});

test('account creation prevents duplicate authentication accounts', async () => {
  const restore = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url) => {
      if (url.includes('/rest/v1/profiles') && url.includes('email=eq.duplicate')) return jsonResponse(200, []);
      if (url.includes('/auth/v1/admin/users?page=')) {
        return jsonResponse(200, { users: [{ id: 'existing-auth', email: 'duplicate@example.test' }] });
      }
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const result = await handler(event({
      action: 'create',
      email: 'duplicate@example.test',
      password: 'secure-password',
      full_name: 'Duplicate Person',
      role: 'intern',
      status: 'active'
    }));
    assert.equal(result.statusCode, 409);
  } finally {
    restore();
  }
});

test('account creation rolls back the authentication account when profile linking fails', async () => {
  let deletedAuthUser = false;
  const restore = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url, method) => {
      if (url.includes('/rest/v1/profiles') && url.includes('email=eq.rollback')) return jsonResponse(200, []);
      if (url.includes('/auth/v1/admin/users?page=')) return jsonResponse(200, { users: [] });
      if (url.endsWith('/auth/v1/admin/users') && method === 'POST') {
        return jsonResponse(200, { id: 'rollback-auth', email: 'rollback@example.test' });
      }
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.rollback-auth') && method === 'GET') {
        return jsonResponse(200, []);
      }
      if (url.endsWith('/rest/v1/profiles') && method === 'POST') {
        return jsonResponse(500, { message: 'Profile insert failed' });
      }
      if (url.includes('/auth/v1/admin/users/rollback-auth') && method === 'DELETE') {
        deletedAuthUser = true;
        return jsonResponse(200, {});
      }
      if (url.includes('/rest/v1/profiles') && method === 'DELETE') {
        return jsonResponse(204, {});
      }
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const result = await handler(event({
      action: 'create',
      email: 'rollback@example.test',
      password: 'secure-password',
      full_name: 'Rollback Person',
      role: 'intern',
      status: 'pending'
    }));
    assert.equal(result.statusCode, 500);
    assert.equal(deletedAuthUser, true);
  } finally {
    restore();
  }
});

test('account creation preserves a trigger-created profile and deletes the new Auth account', async () => {
  let profileDeleteCalls = 0;
  const restore = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url, method) => {
      if (url.includes('/rest/v1/profiles') && url.includes('email=eq.trigger')) return jsonResponse(200, []);
      if (url.includes('/auth/v1/admin/users?page=')) return jsonResponse(200, { users: [] });
      if (url.endsWith('/auth/v1/admin/users') && method === 'POST') {
        return jsonResponse(200, { id: 'trigger-auth', email: 'trigger@example.test' });
      }
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.trigger-auth') && method === 'GET') {
        return jsonResponse(200, [{ id: 'trigger-auth', email: 'trigger@example.test' }]);
      }
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.trigger-auth') && method === 'PATCH') {
        return jsonResponse(500, { message: 'Trigger profile link failed' });
      }
      if (url.includes('/auth/v1/admin/users/trigger-auth') && method === 'DELETE') {
        return jsonResponse(200, {});
      }
      if (url.includes('/rest/v1/profiles') && method === 'DELETE') {
        profileDeleteCalls++;
        return jsonResponse(204, {});
      }
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const result = await handler(event({
      action: 'create',
      email: 'trigger@example.test',
      password: 'secure-password',
      full_name: 'Trigger Person',
      role: 'intern',
      status: 'pending'
    }));
    assert.equal(result.statusCode, 500);
    assert.equal(profileDeleteCalls, 0);
    assert.match(JSON.parse(result.body).error, /existing personnel profile was preserved/i);
  } finally {
    restore();
  }
});

test('account creation reports reconciliation when Auth deletion fails', async () => {
  const restore = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url, method) => {
      if (url.includes('/rest/v1/profiles') && url.includes('email=eq.delete-fail')) return jsonResponse(200, []);
      if (url.includes('/auth/v1/admin/users?page=')) return jsonResponse(200, { users: [] });
      if (url.endsWith('/auth/v1/admin/users') && method === 'POST') {
        return jsonResponse(200, { id: 'delete-fail-auth', email: 'delete-fail@example.test' });
      }
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.delete-fail-auth') && method === 'GET') {
        return jsonResponse(200, []);
      }
      if (url.endsWith('/rest/v1/profiles') && method === 'POST') {
        return jsonResponse(500, { message: 'Profile insert failed' });
      }
      if (url.includes('/auth/v1/admin/users/delete-fail-auth') && method === 'DELETE') {
        return jsonResponse(500, { message: 'Sensitive Auth deletion detail' });
      }
      if (url.includes('/rest/v1/profiles') && method === 'DELETE') {
        return jsonResponse(204, {});
      }
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const result = await handler(event({
      action: 'create',
      email: 'delete-fail@example.test',
      password: 'secure-password',
      full_name: 'Delete Failure',
      role: 'intern',
      status: 'pending'
    }));
    assert.equal(result.statusCode, 500);
    const body = JSON.parse(result.body);
    assert.match(body.error, /may require reconciliation/i);
    assert.doesNotMatch(body.error, /Sensitive Auth|service-role|password/i);
  } finally {
    restore();
  }
});

test('account creation reports reconciliation when profile cleanup fails', async () => {
  const restore = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url, method) => {
      if (url.includes('/rest/v1/profiles') && url.includes('email=eq.cleanup-fail')) return jsonResponse(200, []);
      if (url.includes('/auth/v1/admin/users?page=')) return jsonResponse(200, { users: [] });
      if (url.endsWith('/auth/v1/admin/users') && method === 'POST') {
        return jsonResponse(200, { id: 'cleanup-fail-auth', email: 'cleanup-fail@example.test' });
      }
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.cleanup-fail-auth') && method === 'GET') {
        return jsonResponse(200, []);
      }
      if (url.endsWith('/rest/v1/profiles') && method === 'POST') {
        return jsonResponse(500, { message: 'Profile insert failed' });
      }
      if (url.includes('/auth/v1/admin/users/cleanup-fail-auth') && method === 'DELETE') {
        return jsonResponse(200, {});
      }
      if (url.includes('/rest/v1/profiles') && method === 'DELETE') {
        return jsonResponse(500, { message: 'Sensitive profile cleanup detail' });
      }
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const result = await handler(event({
      action: 'create',
      email: 'cleanup-fail@example.test',
      password: 'secure-password',
      full_name: 'Cleanup Failure',
      role: 'intern',
      status: 'pending'
    }));
    assert.equal(result.statusCode, 500);
    const body = JSON.parse(result.body);
    assert.match(body.error, /may require reconciliation/i);
    assert.doesNotMatch(body.error, /Sensitive profile|service-role|password/i);
  } finally {
    restore();
  }
});

for (const status of ['active', 'suspended', 'inactive', 'pending']) {
  test(`account status change persists ${status}`, async () => {
    const calls = [];
    const restore = createHarness(
      { id: 'manager-1', role: 'management', status: 'active' },
      (url, method, options) => {
        if (url.includes('/rest/v1/profiles') && url.includes('id=eq.person-1') && method === 'GET') {
          return jsonResponse(200, [{ id: 'person-1', role: 'intern', status: 'active' }]);
        }
        if (url.includes('/rest/v1/profiles') && method === 'PATCH') {
          calls.push(['profile-status', JSON.parse(options.body).status]);
          return jsonResponse(200, [{ id: 'person-1', status: JSON.parse(options.body).status }]);
        }
        if (url.includes('/auth/v1/admin/users/person-1') && method === 'PUT') {
          calls.push(['auth-ban', JSON.parse(options.body).ban_duration]);
          return jsonResponse(200, { id: 'person-1' });
        }
        return jsonResponse(404, { message: 'Unexpected mocked route' });
      }
    );
    try {
      const result = await handler(event({
        action: 'set-status',
        target_profile_id: 'person-1',
        status
      }));
      assert.equal(result.statusCode, 200);
      assert.ok(calls.some(call => call[0] === 'profile-status' && call[1] === status));
      assert.ok(calls.some(call => call[0] === 'auth-ban'));
    } finally {
      restore();
    }
  });
}

test('status change rolls profile status back when Auth ban/update fails', async () => {
  let profileRollbackStatus = null;
  const restore = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url, method, options) => {
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.person-1') && method === 'GET') {
        return jsonResponse(200, [{ id: 'person-1', role: 'intern', status: 'active' }]);
      }
      if (url.includes('/rest/v1/profiles') && method === 'PATCH') {
        const body = JSON.parse(options.body);
        if (body.status === 'suspended') {
          profileRollbackStatus = body.status;
          return jsonResponse(200, [{ id: 'person-1', status: 'suspended' }]);
        }
        if (body.status === 'active') {
          profileRollbackStatus = body.status;
          return jsonResponse(200, [{ id: 'person-1', status: 'active' }]);
        }
      }
      if (url.includes('/auth/v1/admin/users/person-1') && method === 'PUT') {
        return jsonResponse(500, { message: 'Auth update failed' });
      }
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const result = await handler(event({
      action: 'set-status',
      target_profile_id: 'person-1',
      status: 'suspended'
    }));
    assert.equal(result.statusCode, 500);
    assert.equal(profileRollbackStatus, 'active');
  } finally {
    restore();
  }
});

test('status change reports reconciliation when status compensation fails', async () => {
  let statusPatchCount = 0;
  const restore = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url, method, options) => {
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.person-1') && method === 'GET') {
        return jsonResponse(200, [{ id: 'person-1', role: 'intern', status: 'active' }]);
      }
      if (url.includes('/rest/v1/profiles') && method === 'PATCH') {
        statusPatchCount++;
        if (statusPatchCount === 1) return jsonResponse(200, [{ id: 'person-1', status: 'suspended' }]);
        return jsonResponse(500, { message: 'Sensitive compensation detail' });
      }
      if (url.includes('/auth/v1/admin/users/person-1') && method === 'PUT') {
        return jsonResponse(500, { message: 'Sensitive Auth status detail' });
      }
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const result = await handler(event({
      action: 'set-status',
      target_profile_id: 'person-1',
      status: 'suspended'
    }));
    assert.equal(result.statusCode, 500);
    const body = JSON.parse(result.body);
    assert.match(body.error, /may require reconciliation/i);
    assert.doesNotMatch(body.error, /Sensitive|service-role|password/i);
  } finally {
    restore();
  }
});

test('profile status update reports successful rollback when Auth status update fails', async () => {
  const profileStatuses = [];
  const authBanUpdates = [];
  const restore = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url, method, options) => {
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.person-1') && method === 'GET') {
        return jsonResponse(200, [{ id: 'person-1', role: 'intern', status: 'active' }]);
      }
      if (url.includes('/rest/v1/profiles') && method === 'PATCH') {
        const status = JSON.parse(options.body).status;
        profileStatuses.push(status);
        return jsonResponse(200, [{ id: 'person-1', status }]);
      }
      if (url.includes('/auth/v1/admin/users/person-1') && method === 'PUT') {
        authBanUpdates.push(JSON.parse(options.body).ban_duration);
        if (authBanUpdates.length === 1) {
          return jsonResponse(500, { message: 'Sensitive Auth status detail' });
        }
        return jsonResponse(200, { id: 'person-1' });
      }
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const result = await handler(event({
      action: 'update-profile',
      target_profile_id: 'person-1',
      status: 'suspended'
    }));
    assert.equal(result.statusCode, 500);
    assert.deepEqual(profileStatuses, ['suspended', 'active']);
    assert.ok(authBanUpdates.includes('876000h'));
    assert.ok(authBanUpdates.includes('none'));
    assert.match(JSON.parse(result.body).error, /previous profile status and authentication settings were restored/i);
  } finally {
    restore();
  }
});

test('authorized profile updates persist and reject duplicate emails', async () => {
  const restore = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url, method, options) => {
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.person-1') && method === 'GET') {
        return jsonResponse(200, [{ id: 'person-1', email: 'old@example.test', role: 'intern', status: 'active' }]);
      }
      if (url.includes('/rest/v1/profiles') && url.includes('email=eq.new') && method === 'GET') {
        return jsonResponse(200, []);
      }
      if (url.includes('/auth/v1/admin/users/person-1') && method === 'PUT') {
        return jsonResponse(200, { id: 'person-1' });
      }
      if (url.includes('/rest/v1/profiles') && method === 'PATCH') {
        return jsonResponse(200, [{ id: 'person-1', ...JSON.parse(options.body) }]);
      }
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const updated = await handler(event({
      action: 'update-profile',
      target_profile_id: 'person-1',
      full_name: 'Updated Person',
      email: 'new@example.test',
      role: 'hr_intern',
      status: 'active',
      department_id: 'dept-2',
      position: 'HR Intern'
    }));
    assert.equal(updated.statusCode, 200);
  } finally {
    restore();
  }

  const duplicate = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url, method) => {
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.person-1') && method === 'GET') {
        return jsonResponse(200, [{ id: 'person-1', email: 'old@example.test' }]);
      }
      if (url.includes('/rest/v1/profiles') && url.includes('email=eq.taken')) {
        return jsonResponse(200, [{ id: 'person-2', email: 'taken@example.test' }]);
      }
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const result = await handler(event({
      action: 'update-profile',
      target_profile_id: 'person-1',
      email: 'taken@example.test'
    }));
    assert.equal(result.statusCode, 409);
  } finally {
    duplicate();
  }
});

test('profile update restores the prior authentication email if profile persistence fails', async () => {
  const authEmailUpdates = [];
  const restore = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url, method, options) => {
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.person-1') && method === 'GET') {
        return jsonResponse(200, [{
          id: 'person-1',
          email: 'old@example.test',
          full_name: 'Old Name',
          role: 'intern',
          status: 'active',
          department_id: 'dept-1',
          position: 'Intern'
        }]);
      }
      if (url.includes('/rest/v1/profiles') && url.includes('email=eq.new') && method === 'GET') {
        return jsonResponse(200, []);
      }
      if (url.includes('/auth/v1/admin/users/person-1') && method === 'PUT') {
        authEmailUpdates.push(JSON.parse(options.body).email);
        return jsonResponse(200, { id: 'person-1' });
      }
      if (url.includes('/rest/v1/profiles') && method === 'PATCH') {
        return jsonResponse(500, { message: 'Profile persistence failed' });
      }
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const result = await handler(event({
      action: 'update-profile',
      target_profile_id: 'person-1',
      email: 'new@example.test'
    }));
    assert.equal(result.statusCode, 500);
    assert.deepEqual(authEmailUpdates, ['new@example.test', 'old@example.test']);
  } finally {
    restore();
  }
});

test('profile update reports reconciliation when email compensation fails', async () => {
  const authEmailUpdates = [];
  const restore = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url, method, options) => {
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.person-1') && method === 'GET') {
        return jsonResponse(200, [{
          id: 'person-1',
          email: 'old@example.test',
          full_name: 'Old Name',
          role: 'intern',
          status: 'active',
          department_id: 'dept-1',
          position: 'Intern'
        }]);
      }
      if (url.includes('/rest/v1/profiles') && url.includes('email=eq.new') && method === 'GET') {
        return jsonResponse(200, []);
      }
      if (url.includes('/auth/v1/admin/users/person-1') && method === 'PUT') {
        const email = JSON.parse(options.body).email;
        authEmailUpdates.push(email);
        if (email === 'old@example.test') {
          return jsonResponse(500, { message: 'Sensitive email rollback detail' });
        }
        return jsonResponse(200, { id: 'person-1' });
      }
      if (url.includes('/rest/v1/profiles') && method === 'PATCH') {
        return jsonResponse(500, { message: 'Sensitive profile persistence detail' });
      }
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const result = await handler(event({
      action: 'update-profile',
      target_profile_id: 'person-1',
      email: 'new@example.test'
    }));
    assert.equal(result.statusCode, 500);
    const body = JSON.parse(result.body);
    assert.deepEqual(authEmailUpdates, ['new@example.test', 'old@example.test']);
    assert.match(body.error, /may require reconciliation/i);
    assert.doesNotMatch(body.error, /Sensitive|service-role|password/i);
  } finally {
    restore();
  }
});
