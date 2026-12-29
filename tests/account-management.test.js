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

async function captureDiagnostics(run) {
  const originalInfo = console.info;
  const entries = [];
  console.info = value => entries.push(JSON.parse(value));
  try {
    return { result: await run(), entries };
  } finally {
    console.info = originalInfo;
  }
}

test('caller authentication fetch failures log safe URL and network diagnostics', async () => {
  const originalFetch = global.fetch;
  const originalEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY
  };
  const secretValues = [
    'https://project-secret.supabase.test/',
    'anon-secret-value',
    'service-secret-value',
    'caller-token-secret',
    'private.person@example.test',
    'private-password'
  ];
  const scenarios = [
    { type: 'dns', code: 'ENOTFOUND' },
    { type: 'tls', code: 'CERT_HAS_EXPIRED' },
    { type: 'timeout', code: 'UND_ERR_CONNECT_TIMEOUT' },
    { type: 'connectivity', code: 'ECONNRESET' },
    { type: 'fetch_error', code: 'SAFE_UNKNOWN_CODE' },
    { type: 'invalid_url', code: 'ERR_INVALID_URL', url: 'not a URL' },
    { type: 'invalid_url', code: 'ERR_INVALID_URL', url: 'http://project-secret.supabase.test' }
  ];

  try {
    process.env.SUPABASE_URL = secretValues[0];
    process.env.SUPABASE_ANON_KEY = secretValues[1];
    process.env.SUPABASE_SERVICE_ROLE_KEY = secretValues[2];
    for (const scenario of scenarios) {
      let requestedUrl = null;
      const fetchError = new TypeError(scenario.type === 'invalid_url' ? 'Invalid URL' : 'fetch failed');
      fetchError.cause = Object.assign(new Error('Sensitive cause data: ' + secretValues.join(' ')), { code: scenario.code });
      if (scenario.code === 'ERR_INVALID_URL') fetchError.code = scenario.code;
      global.fetch = async url => {
        requestedUrl = url;
        throw fetchError;
      };
      if (scenario.url) process.env.SUPABASE_URL = scenario.url;
      else process.env.SUPABASE_URL = secretValues[0];

      const { result, entries } = await captureDiagnostics(() => handler({
        httpMethod: 'POST',
        headers: { authorization: 'Bearer ' + secretValues[3] },
        body: JSON.stringify({
          action: 'create',
          email: secretValues[4],
          password: secretValues[5],
          full_name: 'Private Person'
        })
      }));
      assert.equal(result.statusCode, 500);
      assert.equal(JSON.parse(result.body).error, 'The account operation could not be completed.');
      const record = entries.find(entry => entry.stage === 'caller_authentication' && entry.outcome === 'failed');
      assert.ok(record, `${scenario.type} diagnostic event`);
      assert.equal(record.failureType, scenario.type);
      assert.equal(record.errorName, 'TypeError');
      assert.equal(record.causeName, 'Error');
      assert.equal(record.causeCode, scenario.code);
      assert.equal(record.supabaseUrlConfigured, true);
      assert.equal(record.requestUrlSyntaxValid, scenario.url !== 'not a URL');
      assert.equal(record.requestUrlValid, scenario.type !== 'invalid_url');
      assert.equal(record.requestHost, scenario.url === 'not a URL' ? null : 'project-secret.supabase.test');
      assert.equal(record.message, 'Supabase caller authentication fetch failed.');
      assert.ok(requestedUrl);
      if (scenario.type !== 'invalid_url') {
        assert.equal(requestedUrl, 'https://project-secret.supabase.test/auth/v1/user');
      } else if (scenario.url === 'not a URL') {
        assert.equal(requestedUrl, 'not a URL/auth/v1/user');
      } else {
        assert.equal(requestedUrl, 'http://project-secret.supabase.test/auth/v1/user');
      }
      const serialized = JSON.stringify({ entries, result });
      for (const secret of secretValues) assert.equal(serialized.includes(secret), false, `${scenario.type} must not log secrets`);
      assert.equal(serialized.includes('Private Person'), false);
      assert.equal(serialized.includes('Sensitive cause data'), false);
      assert.equal(Object.prototype.hasOwnProperty.call(record, 'requestUrl'), false);
      assert.equal(Object.prototype.hasOwnProperty.call(record, 'authorization'), false);
    }
  } finally {
    global.fetch = originalFetch;
    Object.entries(originalEnv).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});

test('missing Supabase URL is identified without logging configuration values', async () => {
  const originalFetch = global.fetch;
  const originalEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY
  };
  let fetchCalled = false;
  try {
    delete process.env.SUPABASE_URL;
    process.env.SUPABASE_ANON_KEY = 'anon-secret-value';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-secret-value';
    global.fetch = async () => { fetchCalled = true; throw new Error('Should not be called'); };
    const { result, entries } = await captureDiagnostics(() => handler(event({ action: 'create' })));
    assert.equal(result.statusCode, 503);
    assert.equal(fetchCalled, false);
    const configFailure = entries.find(entry => entry.stage === 'configuration' && entry.outcome === 'failed');
    assert.ok(configFailure);
    assert.equal(configFailure.supabaseUrlConfigured, false);
    assert.equal(configFailure.requestUrlSyntaxValid, false);
    assert.equal(configFailure.requestUrlValid, false);
    assert.equal(configFailure.requestHost, null);
    assert.equal(JSON.stringify({ result, entries }).includes('anon-secret-value'), false);
    assert.equal(JSON.stringify({ result, entries }).includes('service-secret-value'), false);
  } finally {
    global.fetch = originalFetch;
    Object.entries(originalEnv).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});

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
    const unauthenticated = await captureDiagnostics(() => handler({ ...event({ action: 'create' }), headers: {} }));
    let result = unauthenticated.result;
    assert.equal(result.statusCode, 401);
    assert.ok(unauthenticated.entries.some(entry => entry.stage === 'caller_authentication' && entry.outcome === 'rejected'));

    const restore = createHarness(
      { id: 'manager-1', role: 'hr_admin', status: 'active' },
      () => jsonResponse(200, [])
    );
    try {
      const unauthorized = await captureDiagnostics(() => handler(event({ action: 'create' })));
      result = unauthorized.result;
      assert.equal(result.statusCode, 403);
      assert.ok(unauthorized.entries.some(entry => entry.stage === 'management_profile_lookup' && entry.outcome === 'rejected'));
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

test('account creation emits sanitized stage diagnostics for failures', async () => {
  const failureCases = [
    {
      stage: 'profile_duplicate_check',
      route(url) {
        if (url.includes('/rest/v1/profiles') && url.includes('email=eq.failure')) {
          return jsonResponse(500, { message: 'Sensitive failure detail', code: 'TEST_FAILURE' });
        }
      }
    },
    {
      stage: 'auth_duplicate_check',
      route(url) {
        if (url.includes('/rest/v1/profiles') && url.includes('email=eq.failure')) return jsonResponse(200, []);
        if (url.includes('/auth/v1/admin/users?page=')) {
          return jsonResponse(500, { message: 'Sensitive failure detail', code: 'TEST_FAILURE' });
        }
      }
    },
    {
      stage: 'auth_user_create',
      route(url, method) {
        if (url.includes('/rest/v1/profiles') && url.includes('email=eq.failure')) return jsonResponse(200, []);
        if (url.includes('/auth/v1/admin/users?page=')) return jsonResponse(200, { users: [] });
        if (url.endsWith('/auth/v1/admin/users') && method === 'POST') {
          return jsonResponse(500, {
            message: 'failure for failure@example.test password=super-secret authorization=Bearer mock-access-token service_role_key=service-role-test-key New Person',
            code: 'TEST_FAILURE'
          });
        }
      }
    },
    {
      stage: 'profile_lookup',
      route(url, method) {
        if (url.includes('/rest/v1/profiles') && url.includes('email=eq.failure')) return jsonResponse(200, []);
        if (url.includes('/auth/v1/admin/users?page=')) return jsonResponse(200, { users: [] });
        if (url.endsWith('/auth/v1/admin/users') && method === 'POST') return jsonResponse(200, { id: 'created-user' });
        if (url.includes('/rest/v1/profiles') && url.includes('id=eq.created-user') && url.includes('select=id,email')) {
          return jsonResponse(500, { message: 'Sensitive failure detail', code: 'TEST_FAILURE' });
        }
        if (url.includes('/rest/v1/profiles') && url.includes('id=eq.created-user') && url.includes('select=id')) {
          return jsonResponse(200, []);
        }
        if (url.includes('/auth/v1/admin/users/created-user') && method === 'DELETE') return jsonResponse(200, {});
      }
    },
    {
      stage: 'profile_create',
      route(url, method) {
        if (url.includes('/rest/v1/profiles') && url.includes('email=eq.failure')) return jsonResponse(200, []);
        if (url.includes('/auth/v1/admin/users?page=')) return jsonResponse(200, { users: [] });
        if (url.endsWith('/auth/v1/admin/users') && method === 'POST') return jsonResponse(200, { id: 'created-user' });
        if (url.includes('/rest/v1/profiles') && url.includes('id=eq.created-user') && method === 'GET') return jsonResponse(200, []);
        if (url.endsWith('/rest/v1/profiles') && method === 'POST') {
          return jsonResponse(500, { message: 'Sensitive failure detail', code: 'TEST_FAILURE' });
        }
        if (url.includes('/auth/v1/admin/users/created-user') && method === 'DELETE') return jsonResponse(200, {});
        if (url.includes('/rest/v1/profiles') && method === 'DELETE') return jsonResponse(204, {});
      }
    },
    {
      stage: 'profile_link',
      route(url, method) {
        if (url.includes('/rest/v1/profiles') && url.includes('email=eq.failure')) return jsonResponse(200, []);
        if (url.includes('/auth/v1/admin/users?page=')) return jsonResponse(200, { users: [] });
        if (url.endsWith('/auth/v1/admin/users') && method === 'POST') return jsonResponse(200, { id: 'created-user' });
        if (url.includes('/rest/v1/profiles') && url.includes('id=eq.created-user') && method === 'GET') {
          return jsonResponse(200, [{ id: 'created-user', email: 'failure@example.test', full_name: 'New Person' }]);
        }
        if (url.includes('/rest/v1/profiles') && url.includes('id=eq.created-user') && method === 'PATCH') {
          return jsonResponse(500, { message: 'Sensitive failure detail', code: 'TEST_FAILURE' });
        }
        if (url.includes('/auth/v1/admin/users/created-user') && method === 'DELETE') return jsonResponse(200, {});
      }
    }
  ];

  for (const failureCase of failureCases) {
    const restore = createHarness(
      { id: 'manager-1', role: 'management', status: 'active' },
      (url, method, options) => failureCase.route(url, method, options) || jsonResponse(404, { message: 'Unexpected mocked route' })
    );
    try {
      const { result, entries } = await captureDiagnostics(() => handler(event({
        action: 'create',
        email: 'failure@example.test',
        password: 'super-secret',
        full_name: 'New Person',
        role: 'intern',
        status: 'pending'
      })));
      assert.equal(result.statusCode, 500, failureCase.stage);
      const failure = entries.find(entry => entry.stage === failureCase.stage && entry.outcome === 'failed');
      assert.ok(failure, `${failureCase.stage} failure diagnostic was not emitted`);
      assert.equal(failure.httpStatus, 500);
      assert.equal(failure.supabaseCode, 'TEST_FAILURE');
      assert.equal(entries.every(entry => entry.event === 'account_management_diagnostic'), true);
      if (failureCase.stage === 'profile_create') {
        assert.ok(entries.some(entry => entry.stage === 'rollback' && entry.operation === 'auth_user_delete' && entry.outcome === 'succeeded'));
        assert.ok(entries.some(entry => entry.stage === 'rollback' && entry.operation === 'profile_delete' && entry.outcome === 'succeeded'));
      }
      const serialized = JSON.stringify({ entries, result });
      for (const secret of [
        'failure@example.test',
        'super-secret',
        'mock-access-token',
        'service-role-test-key',
        'New Person'
      ]) {
        assert.equal(serialized.includes(secret), false, `${secret} must not appear in logs or response`);
      }
    } finally {
      restore();
    }
  }
});

test('account creation reports rollback failure in diagnostics without exposing it to the caller', async () => {
  const restore = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url, method) => {
      if (url.includes('/rest/v1/profiles') && url.includes('email=eq.rollback-diagnostic')) return jsonResponse(200, []);
      if (url.includes('/auth/v1/admin/users?page=')) return jsonResponse(200, { users: [] });
      if (url.endsWith('/auth/v1/admin/users') && method === 'POST') return jsonResponse(200, { id: 'rollback-user' });
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.rollback-user') && method === 'GET') return jsonResponse(200, []);
      if (url.endsWith('/rest/v1/profiles') && method === 'POST') {
        return jsonResponse(500, { message: 'Profile insert failed', code: 'PROFILE_INSERT_FAILED' });
      }
      if (url.includes('/auth/v1/admin/users/rollback-user') && method === 'DELETE') {
        return jsonResponse(500, { message: 'service-role-test-key cleanup error', code: 'AUTH_DELETE_FAILED' });
      }
      if (url.includes('/rest/v1/profiles') && method === 'DELETE') return jsonResponse(204, {});
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const { result, entries } = await captureDiagnostics(() => handler(event({
      action: 'create',
      email: 'rollback-diagnostic@example.test',
      password: 'secure-password',
      full_name: 'Rollback Diagnostic',
      role: 'intern',
      status: 'pending'
    })));
    assert.equal(result.statusCode, 500);
    assert.match(JSON.parse(result.body).error, /may require reconciliation/i);
    assert.doesNotMatch(result.body, /AUTH_DELETE_FAILED|service-role-test-key|Rollback Diagnostic/);
    const rollbackFailure = entries.find(entry =>
      entry.stage === 'rollback' &&
      entry.operation === 'auth_user_delete' &&
      entry.outcome === 'failed'
    );
    assert.ok(rollbackFailure);
    assert.equal(rollbackFailure.httpStatus, 500);
    assert.equal(rollbackFailure.supabaseCode, 'AUTH_DELETE_FAILED');
    assert.equal(JSON.stringify(entries).includes('service-role-test-key'), false);
    assert.equal(JSON.stringify(entries).includes('rollback-diagnostic@example.test'), false);
    assert.equal(JSON.stringify(entries).includes('Rollback Diagnostic'), false);
  } finally {
    restore();
  }
});

test('successful account creation retains its response and logs successful stages', async () => {
  const restore = createHarness(
    { id: 'manager-1', role: 'management', status: 'active' },
    (url, method, options) => {
      if (url.includes('/rest/v1/profiles') && url.includes('email=eq.success')) return jsonResponse(200, []);
      if (url.includes('/auth/v1/admin/users?page=')) return jsonResponse(200, { users: [] });
      if (url.endsWith('/auth/v1/admin/users') && method === 'POST') return jsonResponse(200, { id: 'success-user' });
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.success-user') && method === 'GET') return jsonResponse(200, []);
      if (url.endsWith('/rest/v1/profiles') && method === 'POST') {
        return jsonResponse(201, [{ id: 'success-user', email: 'success@example.test', status: 'pending' }]);
      }
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const { result, entries } = await captureDiagnostics(() => handler(event({
      action: 'create',
      email: 'success@example.test',
      password: 'secure-password',
      full_name: 'Success Person',
      role: 'intern',
      status: 'pending'
    })));
    assert.equal(result.statusCode, 201);
    assert.equal(JSON.parse(result.body).profile.id, 'success-user');
    for (const stage of ['auth_user_create', 'profile_lookup', 'profile_create']) {
      assert.ok(entries.some(entry => entry.stage === stage && entry.outcome === 'succeeded'), `${stage} success diagnostic`);
    }
    assert.equal(JSON.stringify(entries).includes('success@example.test'), false);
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

test('self-service profile updates require an active user with a supported role', async () => {
  let profilePatchCount = 0;
  const restore = createHarness(
    { id: 'manager-1', role: 'unsupported_role', status: 'active' },
    (url, method) => {
      if (url.includes('/rest/v1/profiles') && method === 'PATCH') profilePatchCount++;
      return jsonResponse(200, []);
    }
  );
  try {
    const result = await handler(event({ action: 'update-own-profile', full_name: 'Changed Name' }));
    assert.equal(result.statusCode, 403);
    assert.equal(profilePatchCount, 0);
  } finally {
    restore();
  }
});

test('personnel profile updates restrict HR Admin fields and preserve assignment values', async () => {
  let profilePatch = null;
  const restore = createHarness(
    { id: 'manager-1', role: 'hr_admin', status: 'active' },
    (url, method, options) => {
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.person-1') && method === 'GET') {
        return jsonResponse(200, [{ id: 'person-1', role: 'intern' }]);
      }
      if (url.includes('/rest/v1/departments') && url.includes('id=eq.dept-2')) {
        return jsonResponse(200, [{ id: 'dept-2' }]);
      }
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.person-1') && method === 'PATCH') {
        profilePatch = JSON.parse(options.body);
        return jsonResponse(200, [{ id: 'person-1', ...profilePatch }]);
      }
      return jsonResponse(404, { message: 'Unexpected mocked route' });
    }
  );
  try {
    const privilegeChange = await handler(event({
      action: 'update-personnel-profile',
      target_profile_id: 'person-1',
      full_name: 'New Name',
      role: 'management'
    }));
    assert.equal(privilegeChange.statusCode, 403);
    assert.equal(profilePatch, null);

    const updated = await handler(event({
      action: 'update-personnel-profile',
      target_profile_id: 'person-1',
      full_name: 'New Name',
      department_id: 'dept-2',
      position: 'Analyst'
    }));
    assert.equal(updated.statusCode, 200);
    assert.deepEqual(profilePatch, {
      full_name: 'New Name',
      department_id: 'dept-2',
      position: 'Analyst'
    });
  } finally {
    restore();
  }
});

test('HR Intern cannot use the personnel update operation', async () => {
  let targetLookups = 0;
  const restore = createHarness(
    { id: 'manager-1', role: 'hr_intern', status: 'active' },
    (url, method) => {
      if (url.includes('/rest/v1/profiles') && url.includes('id=eq.person-1') && method === 'GET') {
        targetLookups++;
      }
      return jsonResponse(200, []);
    }
  );
  try {
    const result = await handler(event({
      action: 'update-personnel-profile',
      target_profile_id: 'person-1',
      full_name: 'New Name'
    }));
    assert.equal(result.statusCode, 403);
    assert.equal(targetLookups, 0);
  } finally {
    restore();
  }
});
