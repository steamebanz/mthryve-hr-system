const ALLOWED_ROLES = new Set([
  'management',
  'hr_admin',
  'hr_intern',
  'oic',
  'independent_contractor',
  'intern'
]);

function response(statusCode, body) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify(body)
  };
}

async function readJson(fetchFn, url, options) {
  const result = await fetchFn(url, options);
  let data = null;
  try { data = await result.json(); } catch (_) {}
  if (!result.ok) {
    const message = data && (data.msg || data.message || data.error_description || data.error);
    const error = new Error(message || 'Supabase account operation failed.');
    error.statusCode = result.status;
    error.supabaseCode = data && data.code || null;
    throw error;
  }
  return data;
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function isEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function safeDiagnosticValue(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(value)
    ? value
    : undefined;
}

function inspectCallerRequestUrl(url) {
  try {
    const parsed = new URL(url);
    return {
      requestHost: parsed.host || null,
      requestUrlSyntaxValid: true,
      requestUrlValid: parsed.protocol === 'https:' &&
        Boolean(parsed.hostname) &&
        !parsed.username &&
        !parsed.password &&
        parsed.pathname === '/auth/v1/user' &&
        !parsed.search &&
        !parsed.hash
    };
  } catch (_) {
    return { requestHost: null, requestUrlSyntaxValid: false, requestUrlValid: false };
  }
}

function callerFetchDiagnostics(error, url) {
  const causes = [];
  let cause = error && error.cause;
  for (let depth = 0; cause && depth < 4; depth++) {
    causes.push(cause);
    if (Array.isArray(cause.errors)) causes.push.apply(causes, cause.errors.slice(0, 3));
    cause = cause.cause;
  }
  const codes = [error && error.code].concat(causes.map(item => item && item.code));
  const causeCode = codes.slice(1).map(safeDiagnosticValue).find(Boolean);
  const code = safeDiagnosticValue(error && error.code);
  const name = safeDiagnosticValue(error && error.name) || 'Unknown';
  const causeName = causes.map(item => safeDiagnosticValue(item && item.name)).find(Boolean);
  const request = inspectCallerRequestUrl(url);
  const diagnosticCode = code || causeCode || '';
  let failureType = 'fetch_error';
  if (!request.requestUrlValid || diagnosticCode === 'ERR_INVALID_URL') failureType = 'invalid_url';
  else if (/^(ENOTFOUND|EAI_AGAIN|EAI_FAIL)$/.test(diagnosticCode)) failureType = 'dns';
  else if (/TLS|SSL|CERT|SELF_SIGNED|UNABLE_TO_VERIFY|DEPTH_ZERO/i.test(diagnosticCode)) failureType = 'tls';
  else if (/TIMEOUT|ETIMEDOUT/i.test(diagnosticCode) || name === 'TimeoutError' || name === 'AbortError') failureType = 'timeout';
  else if (/^(ECONNREFUSED|ECONNRESET|EHOSTUNREACH|ENETUNREACH|UND_ERR_SOCKET|UND_ERR_CONNECT)$/.test(diagnosticCode)) failureType = 'connectivity';
  return {
    errorName: name,
    errorCode: code,
    causeName,
    causeCode,
    failureType,
    supabaseUrlConfigured: true,
    requestHost: request.requestHost,
    requestUrlSyntaxValid: request.requestUrlSyntaxValid,
    requestUrlValid: request.requestUrlValid
  };
}

function sanitizeDiagnosticMessage(error, sensitiveValues) {
  let message = error && error.message ? String(error.message) : 'Unknown operation error.';
  (sensitiveValues || []).filter(value => typeof value === 'string' && value.length > 0)
    .sort((left, right) => right.length - left.length)
    .forEach(value => {
      const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      message = message.replace(new RegExp(escaped, 'gi'), '[redacted]');
    });
  return message
    .replace(/\bBearer\s+[^\s,;]+/gi, 'Bearer [redacted]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted-email]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted-token]')
    .replace(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi, '[redacted-id]')
    .replace(/\b(password|secret|service[-_ ]?role[-_ ]?key|authorization|access[-_ ]?token|refresh[-_ ]?token)\s*[:=]\s*["']?[^,\s;"'}]+/gi, '$1=[redacted]')
    .slice(0, 300);
}

function logDiagnostic(stage, outcome, error, options) {
  options = options || {};
  const entry = {
    event: 'account_management_diagnostic',
    stage,
    outcome
  };
  if (options.operation) entry.operation = options.operation;
  const statusCode = error && (error.statusCode || error.status);
  if (typeof statusCode === 'number') entry.httpStatus = statusCode;
  const supabaseCode = error && (error.supabaseCode || error.code);
  if (typeof supabaseCode === 'string' && /^[A-Za-z0-9_.-]{1,48}$/.test(supabaseCode)) {
    entry.supabaseCode = supabaseCode;
  }
  if (error && error.callerFetchDiagnostic) {
    Object.assign(entry, error.callerFetchDiagnostic);
    entry.message = 'Supabase caller authentication fetch failed.';
  } else if (error) {
    entry.message = sanitizeDiagnosticMessage(error, options.sensitiveValues);
  }
  if (options.supabaseUrlConfigured !== undefined) {
    entry.supabaseUrlConfigured = options.supabaseUrlConfigured;
  }
  if (options.requestUrlDiagnostics) Object.assign(entry, options.requestUrlDiagnostics);
  console.info(JSON.stringify(entry));
}

async function attemptCompensation(callback, options) {
  try {
    await callback();
    if (options && options.log) options.log('rollback', 'succeeded', null, options.operation);
    return true;
  } catch (error) {
    if (options && options.log) options.log('rollback', 'failed', error, options.operation);
    return false;
  }
}

function reconciliationRequired() {
  return response(500, {
    error: 'The account operation failed and account data may require reconciliation.'
  });
}

function safeCompensationFailure(originalMessage, compensationMessage) {
  return response(500, {
    error: originalMessage + ' ' + compensationMessage
  });
}

exports.handler = async event => {
  if (event.httpMethod !== 'POST') return response(405, { error: 'POST only' });

  let currentStage = 'configuration';
  const supabaseUrl = String(process.env.SUPABASE_URL || '').replace(/\/$/, '');
  const anonKey = process.env.SUPABASE_ANON_KEY || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const callerAuthUrl = supabaseUrl + '/auth/v1/user';
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    logDiagnostic('configuration', 'failed', new Error('Required server configuration is unavailable.'), {
      supabaseUrlConfigured: Boolean(supabaseUrl),
      requestUrlDiagnostics: inspectCallerRequestUrl(callerAuthUrl)
    });
    return response(503, { error: 'Account management is not configured on the server.' });
  }

  const token = String(event.headers && (event.headers.authorization || event.headers.Authorization) || '')
    .replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    logDiagnostic('caller_authentication', 'rejected', new Error('Authentication token was not provided.'));
    return response(401, { error: 'Authentication is required.' });
  }

  let payload;
  try { payload = JSON.parse(event.body || '{}'); }
  catch (_) {
    logDiagnostic('request_validation', 'rejected', new Error('Request body is not valid JSON.'));
    return response(400, { error: 'Invalid account-management request.' });
  }
  const action = String(payload.action || '');

  const fetchFn = global.fetch;
  if (typeof fetchFn !== 'function') {
    logDiagnostic('configuration', 'failed', new Error('Server request support is unavailable.'));
    return response(503, { error: 'Server account management is unavailable.' });
  }

  const sensitiveValues = [token, anonKey, serviceRoleKey, payload.email, payload.full_name, payload.password];
  const logOperation = (stage, outcome, error, operation) => {
    logDiagnostic(stage, outcome, error, { operation, sensitiveValues });
  };

  try {
    currentStage = 'caller_authentication';
    const authHeaders = { apikey: anonKey, Authorization: 'Bearer ' + token };
    let authUser;
    try {
      authUser = await readJson(fetchFn, callerAuthUrl, { headers: authHeaders });
    } catch (error) {
      if (!Number.isInteger(error.statusCode)) {
        error.callerFetchDiagnostic = callerFetchDiagnostics(error, callerAuthUrl);
      }
      throw error;
    }
    if (!authUser || !authUser.id) {
      logOperation(currentStage, 'rejected', new Error('Authenticated user response did not contain an account id.'));
      return response(401, { error: 'Authentication is required.' });
    }
    sensitiveValues.push(authUser.id);
    logOperation(currentStage, 'succeeded');

    const adminHeaders = {
      apikey: serviceRoleKey,
      Authorization: 'Bearer ' + serviceRoleKey,
      'Content-Type': 'application/json'
    };
    currentStage = 'management_profile_lookup';
    const callerRows = await readJson(fetchFn,
      supabaseUrl + '/rest/v1/profiles?select=id,email,full_name,role,status&id=eq.' + encodeURIComponent(authUser.id),
      { headers: adminHeaders });
    const caller = Array.isArray(callerRows) ? callerRows[0] : null;
    const selfAction = action === 'update-own-profile' || action === 'sync-own-email';
    const personnelAction = action === 'update-personnel-profile';
    const authorized = caller && caller.status === 'active' && ALLOWED_ROLES.has(caller.role) && (
      caller.role === 'management' ||
      selfAction ||
      (personnelAction && caller.role === 'hr_admin')
    );
    if (!authorized) {
      logOperation(currentStage, 'rejected', new Error('Caller profile is absent or not an active Management profile.'));
      return response(403, { error: 'The account operation is not authorized.' });
    }
    if (caller.email) sensitiveValues.push(caller.email);
    if (caller.full_name) sensitiveValues.push(caller.full_name);
    logOperation(currentStage, 'succeeded');

    if (action === 'update-own-profile') {
      currentStage = 'self_profile_update';
      const unexpectedFields = Object.keys(payload).filter(key =>
        key !== 'action' && key !== 'full_name'
      );
      if (unexpectedFields.length || payload.full_name === undefined) {
        return response(400, { error: 'Only your own full name can be changed through this operation.' });
      }
      const fullName = String(payload.full_name || '').trim();
      if (!fullName) return response(400, { error: 'Full name is required.' });
      const updated = await readJson(fetchFn,
        supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(authUser.id),
        {
          method: 'PATCH',
          headers: Object.assign({}, adminHeaders, { Prefer: 'return=representation' }),
          body: JSON.stringify({ full_name: fullName })
        });
      const profile = Array.isArray(updated) ? updated[0] : updated;
      if (!profile) return response(404, { error: 'Your profile could not be updated.' });
      return response(200, { ok: true, profile });
    }

    if (action === 'sync-own-email') {
      currentStage = 'self_email_sync';
      const email = normalizeEmail(authUser.email);
      if (!isEmail(email)) return response(400, { error: 'The authenticated email address could not be verified.' });
      if (normalizeEmail(caller.email) === email) return response(200, { ok: true, profile: caller });
      const updated = await readJson(fetchFn,
        supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(authUser.id),
        {
          method: 'PATCH',
          headers: Object.assign({}, adminHeaders, { Prefer: 'return=representation' }),
          body: JSON.stringify({ email })
        });
      const profile = Array.isArray(updated) ? updated[0] : updated;
      if (!profile) return response(404, { error: 'Your profile email could not be synchronized.' });
      return response(200, { ok: true, profile });
    }

    if (action === 'update-personnel-profile') {
      currentStage = 'personnel_profile_update';
      const targetProfileId = String(payload.target_profile_id || '').trim();
      if (!targetProfileId) return response(400, { error: 'A target personnel profile is required.' });
      const targetRows = await readJson(fetchFn,
        supabaseUrl + '/rest/v1/profiles?select=id,role&id=eq.' + encodeURIComponent(targetProfileId),
        { headers: adminHeaders });
      const target = Array.isArray(targetRows) ? targetRows[0] : null;
      if (!target) return response(404, { error: 'Personnel profile not found.' });
      if (caller.role === 'hr_admin' && (target.role === 'management' || targetProfileId === caller.id)) {
        return response(403, { error: 'HR Admin cannot change this personnel assignment.' });
      }
      const allowedFields = new Set(['action', 'target_profile_id', 'full_name', 'department_id', 'position']);
      if (Object.keys(payload).some(key => !allowedFields.has(key))) {
        return response(403, { error: 'This personnel operation cannot change account access or identity fields.' });
      }
      const profileValues = {};
      if (payload.full_name !== undefined) {
        const fullName = String(payload.full_name || '').trim();
        if (!fullName) return response(400, { error: 'Full name is required.' });
        profileValues.full_name = fullName;
      }
      if (payload.department_id !== undefined) {
        const departmentId = payload.department_id ? String(payload.department_id) : null;
        if (departmentId) {
          const departments = await readJson(fetchFn,
            supabaseUrl + '/rest/v1/departments?select=id&id=eq.' + encodeURIComponent(departmentId),
            { headers: adminHeaders });
          if (!Array.isArray(departments) || !departments.some(item => String(item.id) === departmentId)) {
            return response(400, { error: 'Choose an existing department.' });
          }
        }
        profileValues.department_id = departmentId;
      }
      if (payload.position !== undefined) {
        profileValues.position = payload.position == null ? '' : String(payload.position).trim();
      }
      if (!Object.keys(profileValues).length) return response(400, { error: 'No personnel changes were provided.' });
      const updated = await readJson(fetchFn,
        supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(targetProfileId),
        {
          method: 'PATCH',
          headers: Object.assign({}, adminHeaders, { Prefer: 'return=representation' }),
          body: JSON.stringify(profileValues)
        });
      const profile = Array.isArray(updated) ? updated[0] : updated;
      if (!profile) return response(404, { error: 'Personnel profile could not be updated.' });
      return response(200, { ok: true, profile });
    }

    if (caller.role !== 'management') {
      return response(403, { error: 'Only Management can manage account lifecycle and access.' });
    }
    if (action === 'create') {
      const email = normalizeEmail(payload.email);
      const password = String(payload.password || '');
      const fullName = String(payload.full_name || '').trim();
      const role = String(payload.role || '');
      const status = String(payload.status || 'pending');
      const departmentId = payload.department_id ? String(payload.department_id) : null;
      const position = payload.position == null ? null : String(payload.position).trim() || null;

      if (!isEmail(email)) return response(400, { error: 'Enter a valid email address.' });
      if (password.length < 8) return response(400, { error: 'Password must contain at least 8 characters.' });
      if (!fullName) return response(400, { error: 'Full name is required.' });
      if (!ALLOWED_ROLES.has(role)) return response(400, { error: 'Choose a supported account role.' });
      if (!['pending', 'active'].includes(status)) {
        return response(400, { error: 'New accounts must start pending or active.' });
      }

      currentStage = 'profile_duplicate_check';
      const profileDuplicates = await readJson(fetchFn,
        supabaseUrl + '/rest/v1/profiles?select=id,email&email=eq.' + encodeURIComponent(email),
        { headers: adminHeaders });
      if (Array.isArray(profileDuplicates) && profileDuplicates.length) {
        logOperation(currentStage, 'rejected', new Error('A profile already uses the requested email address.'));
        return response(409, { error: 'A personnel profile already uses this email address.' });
      }
      logOperation(currentStage, 'succeeded');

      currentStage = 'auth_duplicate_check';
      const authUsers = await readJson(fetchFn,
        supabaseUrl + '/auth/v1/admin/users?page=1&per_page=1000',
        { headers: adminHeaders });
      const users = authUsers && Array.isArray(authUsers.users) ? authUsers.users : [];
      if (users.some(user => normalizeEmail(user.email) === email)) {
        logOperation(currentStage, 'rejected', new Error('An authentication account already uses the requested email address.'));
        return response(409, { error: 'An authentication account already uses this email address.' });
      }
      logOperation(currentStage, 'succeeded');

      currentStage = 'auth_user_create';
      const created = await readJson(fetchFn, supabaseUrl + '/auth/v1/admin/users', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: fullName, role, department_id: departmentId, position, status }
        })
      });
      if (!created || !created.id) {
        const error = new Error('The authentication account response did not contain an account id.');
        error.code = 'AUTH_USER_ID_MISSING';
        throw error;
      }
      sensitiveValues.push(created.id);
      logOperation(currentStage, 'succeeded');

      let savedProfile = null;
      let existingProfile = null;
      let endpointCreateAttempted = false;
      let profileStage = 'profile_lookup';
      try {
        currentStage = profileStage;
        const existingProfiles = await readJson(fetchFn,
          supabaseUrl + '/rest/v1/profiles?select=id,email,full_name,role,status,department_id,position,created_at,updated_at&id=eq.' + encodeURIComponent(created.id),
          { headers: adminHeaders });
        existingProfile = Array.isArray(existingProfiles) ? existingProfiles[0] : null;
        logOperation(profileStage, 'succeeded');
        const profileValues = {
          email,
          full_name: fullName,
          role,
          status,
          department_id: departmentId,
          position
        };

        if (existingProfile) {
          profileStage = 'profile_link';
          currentStage = profileStage;
          savedProfile = await readJson(fetchFn,
            supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(created.id),
            {
              method: 'PATCH',
              headers: Object.assign({}, adminHeaders, { Prefer: 'return=representation' }),
              body: JSON.stringify(profileValues)
            });
          savedProfile = Array.isArray(savedProfile) ? savedProfile[0] : savedProfile;
        } else {
            profileStage = 'profile_create';
            currentStage = profileStage;
          endpointCreateAttempted = true;
          savedProfile = await readJson(fetchFn, supabaseUrl + '/rest/v1/profiles', {
            method: 'POST',
            headers: Object.assign({}, adminHeaders, { Prefer: 'return=representation' }),
            body: JSON.stringify(Object.assign({ id: created.id }, profileValues))
          });
          savedProfile = Array.isArray(savedProfile) ? savedProfile[0] : savedProfile;
        }
        logOperation(profileStage, 'succeeded');
      } catch (linkError) {
        logOperation(profileStage, 'failed', linkError);
        currentStage = 'rollback';
        const authDeleted = await attemptCompensation(async () => {
          await readJson(fetchFn, supabaseUrl + '/auth/v1/admin/users/' + encodeURIComponent(created.id), {
          method: 'DELETE',
          headers: adminHeaders
          });
        }, { log: logOperation, operation: 'auth_user_delete' });

        let profileDeleted = true;
        if (!existingProfile && endpointCreateAttempted) {
          profileDeleted = await attemptCompensation(async () => {
          await readJson(fetchFn,
            supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(created.id),
            { method: 'DELETE', headers: adminHeaders });
          }, { log: logOperation, operation: 'profile_delete' });
        } else if (!existingProfile) {
          let cleanupRows = null;
          profileDeleted = await attemptCompensation(async () => {
            cleanupRows = await readJson(fetchFn,
              supabaseUrl + '/rest/v1/profiles?select=id&id=eq.' + encodeURIComponent(created.id),
              { headers: adminHeaders });
            if (!Array.isArray(cleanupRows)) throw new Error('The profile cleanup lookup returned an unexpected response.');
          }, { log: logOperation, operation: 'profile_lookup' });
          if (profileDeleted && Array.isArray(cleanupRows) && cleanupRows.length) {
            profileDeleted = await attemptCompensation(async () => {
              await readJson(fetchFn,
                supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(created.id),
                { method: 'DELETE', headers: adminHeaders });
            }, { log: logOperation, operation: 'profile_delete' });
          }
        } else {
          logOperation('rollback', 'succeeded', null, 'existing_profile_preserved');
        }

        if (!authDeleted || (!profileDeleted && !existingProfile)) {
          return reconciliationRequired();
        }
        if (existingProfile) {
          return safeCompensationFailure(
            'The authentication account could not be linked.',
            'The newly created account was cleaned up and the existing personnel profile was preserved.'
          );
        }
        return safeCompensationFailure(
          'The authentication account could not be linked.',
          'The account and any profile created for it were cleaned up.'
        );
      }

      if (!savedProfile) {
        const missingProfileError = new Error('The profile operation returned no saved row.');
        missingProfileError.code = 'PROFILE_RESPONSE_EMPTY';
        logOperation(profileStage, 'failed', missingProfileError);
        currentStage = 'rollback';
        const authDeleted = await attemptCompensation(async () => {
          await readJson(fetchFn, supabaseUrl + '/auth/v1/admin/users/' + encodeURIComponent(created.id), {
          method: 'DELETE',
          headers: adminHeaders
          });
        }, { log: logOperation, operation: 'auth_user_delete' });

        let profileDeleted = true;
        if (!existingProfile && endpointCreateAttempted) {
          profileDeleted = await attemptCompensation(async () => {
          await readJson(fetchFn,
            supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(created.id),
            { method: 'DELETE', headers: adminHeaders });
          }, { log: logOperation, operation: 'profile_delete' });
        } else if (existingProfile) {
          logOperation('rollback', 'succeeded', null, 'existing_profile_preserved');
        }
        if (!authDeleted || !profileDeleted) return reconciliationRequired();
        if (existingProfile) {
          return safeCompensationFailure(
            'The authentication account could not be linked.',
            'The newly created account was cleaned up and the existing personnel profile was preserved.'
          );
        }
        return safeCompensationFailure(
          'The authentication account could not be linked.',
          'The account and any profile created for it were cleaned up.'
        );
      }
      return response(201, { ok: true, profile: savedProfile });
    }

    const targetProfileId = String(payload.target_profile_id || '').trim();
    if (!targetProfileId) return response(400, { error: 'A target personnel profile is required.' });

    const targetRows = await readJson(fetchFn,
      supabaseUrl + '/rest/v1/profiles?select=id,email,full_name,role,status,department_id,position&id=eq.' + encodeURIComponent(targetProfileId),
      { headers: adminHeaders });
    const target = Array.isArray(targetRows) ? targetRows[0] : null;
    if (!target) return response(404, { error: 'Personnel profile not found.' });

    if (action === 'set-status') {
      const status = String(payload.status || '');
      if (!['pending', 'active', 'suspended', 'inactive'].includes(status)) {
        return response(400, { error: 'Choose a supported account status.' });
      }
      await readJson(fetchFn,
        supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(targetProfileId),
        {
          method: 'PATCH',
          headers: Object.assign({}, adminHeaders, { Prefer: 'return=representation' }),
          body: JSON.stringify({ status })
        });

      const banDuration = status === 'suspended' || status === 'inactive' ? '876000h' : 'none';
      try {
        await readJson(fetchFn,
          supabaseUrl + '/auth/v1/admin/users/' + encodeURIComponent(targetProfileId),
          {
            method: 'PUT',
            headers: adminHeaders,
            body: JSON.stringify({ ban_duration: banDuration })
          });
      } catch (authError) {
        const profileRestored = await attemptCompensation(async () => {
          await readJson(fetchFn,
            supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(targetProfileId),
            {
              method: 'PATCH',
              headers: adminHeaders,
              body: JSON.stringify({ status: target.status })
            });
        });
        if (!profileRestored) return reconciliationRequired();
        return safeCompensationFailure(
          'The account status update failed.',
          'The previous profile status was restored.'
        );
      }
      return response(200, { ok: true, profile_id: targetProfileId, status });
    }

    if (action === 'update-profile') {
      const profileValues = {};
      let emailAuthUpdated = false;
      let previousEmail = target.email || null;
      if (payload.full_name !== undefined) {
        const fullName = String(payload.full_name || '').trim();
        if (!fullName) return response(400, { error: 'Full name is required.' });
        profileValues.full_name = fullName;
      }
      if (payload.role !== undefined) {
        if (!ALLOWED_ROLES.has(String(payload.role))) return response(400, { error: 'Choose a supported account role.' });
        profileValues.role = String(payload.role);
      }
      if (payload.status !== undefined) {
        if (!['pending', 'active', 'suspended', 'inactive'].includes(String(payload.status))) {
          return response(400, { error: 'Choose a supported account status.' });
        }
        profileValues.status = String(payload.status);
      }
      if (payload.department_id !== undefined) {
        profileValues.department_id = payload.department_id ? String(payload.department_id) : null;
      }
      if (payload.position !== undefined) {
        profileValues.position = payload.position == null ? '' : String(payload.position).trim();
      }
      if (payload.email !== undefined) {
        const email = normalizeEmail(payload.email);
        if (!isEmail(email)) return response(400, { error: 'Enter a valid email address.' });
        const profileDuplicates = await readJson(fetchFn,
          supabaseUrl + '/rest/v1/profiles?select=id&email=eq.' + encodeURIComponent(email),
          { headers: adminHeaders });
        if (Array.isArray(profileDuplicates) && profileDuplicates.some(row => row.id !== targetProfileId)) {
          return response(409, { error: 'Another personnel profile already uses this email address.' });
        }
        profileValues.email = email;
        await readJson(fetchFn,
          supabaseUrl + '/auth/v1/admin/users/' + encodeURIComponent(targetProfileId),
          {
            method: 'PUT',
            headers: adminHeaders,
            body: JSON.stringify({ email, email_confirm: true })
          });
        emailAuthUpdated = true;
      }

      if (!Object.keys(profileValues).length) return response(400, { error: 'No profile changes were provided.' });
      let updated;
      try {
        updated = await readJson(fetchFn,
          supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(targetProfileId),
          {
            method: 'PATCH',
            headers: Object.assign({}, adminHeaders, { Prefer: 'return=representation' }),
            body: JSON.stringify(profileValues)
          });
      } catch (profileError) {
        let emailRestored = true;
        if (emailAuthUpdated && previousEmail) {
          emailRestored = await attemptCompensation(async () => {
            await readJson(fetchFn,
              supabaseUrl + '/auth/v1/admin/users/' + encodeURIComponent(targetProfileId),
              {
                method: 'PUT',
                headers: adminHeaders,
                body: JSON.stringify({ email: previousEmail, email_confirm: true })
              });
          });
        }
        if (!emailRestored) return reconciliationRequired();
        if (emailAuthUpdated) {
          return safeCompensationFailure(
            'The profile update failed.',
            'The previous authentication email was restored.'
          );
        }
        return safeCompensationFailure(
          'The profile update failed.',
          'No account identity change was applied.'
        );
      }
      if (profileValues.status !== undefined) {
        const banDuration = profileValues.status === 'suspended' || profileValues.status === 'inactive'
          ? '876000h'
          : 'none';
        try {
          await readJson(fetchFn,
            supabaseUrl + '/auth/v1/admin/users/' + encodeURIComponent(targetProfileId),
            {
              method: 'PUT',
              headers: adminHeaders,
              body: JSON.stringify({ ban_duration: banDuration })
            });
        } catch (authError) {
          const profileRestored = await attemptCompensation(async () => {
            await readJson(fetchFn,
              supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(targetProfileId),
              {
                method: 'PATCH',
                headers: adminHeaders,
                body: JSON.stringify({ status: target.status })
              });
          });
          let emailRestored = true;
          if (emailAuthUpdated && previousEmail) {
            emailRestored = await attemptCompensation(async () => {
              await readJson(fetchFn,
                supabaseUrl + '/auth/v1/admin/users/' + encodeURIComponent(targetProfileId),
                {
                  method: 'PUT',
                  headers: adminHeaders,
                  body: JSON.stringify({ email: previousEmail, email_confirm: true })
                });
            });
          }
          const banRestored = await attemptCompensation(async () => {
            await readJson(fetchFn,
              supabaseUrl + '/auth/v1/admin/users/' + encodeURIComponent(targetProfileId),
              {
                method: 'PUT',
                headers: adminHeaders,
                body: JSON.stringify({
                  ban_duration: target.status === 'suspended' || target.status === 'inactive' ? '876000h' : 'none'
                })
              });
          });
          if (!profileRestored || !emailRestored || !banRestored) return reconciliationRequired();
          return safeCompensationFailure(
            'The profile status update failed.',
            'The previous profile status and authentication settings were restored.'
          );
        }
      }
      return response(200, { ok: true, profile: Array.isArray(updated) ? updated[0] : updated });
    }

    return response(400, { error: 'Unsupported account-management action.' });
  } catch (error) {
    logOperation(currentStage, 'failed', error);
    if (error.statusCode === 401) return response(401, { error: 'Authentication is required.' });
    if (error.statusCode === 403) return response(403, { error: 'The account operation is not authorized.' });
    if (error.statusCode === 409) return response(409, { error: 'The account operation could not be completed.' });
    if (typeof error.statusCode === 'number' && error.statusCode >= 400 && error.statusCode < 500) {
      return response(error.statusCode, { error: 'The account operation could not be completed.' });
    }
    return response(500, { error: 'The account operation could not be completed.' });
  }
}
