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

async function attemptCompensation(callback) {
  try {
    await callback();
    return true;
  } catch (_) {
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

  const supabaseUrl = String(process.env.SUPABASE_URL || '').replace(/\/$/, '');
  const anonKey = process.env.SUPABASE_ANON_KEY || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return response(503, { error: 'Account management is not configured on the server.' });
  }

  const token = String(event.headers && (event.headers.authorization || event.headers.Authorization) || '')
    .replace(/^Bearer\s+/i, '').trim();
  if (!token) return response(401, { error: 'Authentication is required.' });

  let payload;
  try { payload = JSON.parse(event.body || '{}'); }
  catch (_) { return response(400, { error: 'Invalid account-management request.' }); }

  const fetchFn = global.fetch;
  if (typeof fetchFn !== 'function') return response(503, { error: 'Server account management is unavailable.' });

  try {
    const authHeaders = { apikey: anonKey, Authorization: 'Bearer ' + token };
    const authUser = await readJson(fetchFn, supabaseUrl + '/auth/v1/user', { headers: authHeaders });
    if (!authUser || !authUser.id) return response(401, { error: 'Authentication is required.' });

    const adminHeaders = {
      apikey: serviceRoleKey,
      Authorization: 'Bearer ' + serviceRoleKey,
      'Content-Type': 'application/json'
    };
    const callerRows = await readJson(fetchFn,
      supabaseUrl + '/rest/v1/profiles?select=id,email,full_name,role,status&id=eq.' + encodeURIComponent(authUser.id),
      { headers: adminHeaders });
    const caller = Array.isArray(callerRows) ? callerRows[0] : null;
    if (!caller || caller.status !== 'active' || caller.role !== 'management') {
      return response(403, { error: 'Only active Management accounts can manage accounts.' });
    }

    const action = String(payload.action || '');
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

      const profileDuplicates = await readJson(fetchFn,
        supabaseUrl + '/rest/v1/profiles?select=id,email&email=eq.' + encodeURIComponent(email),
        { headers: adminHeaders });
      if (Array.isArray(profileDuplicates) && profileDuplicates.length) {
        return response(409, { error: 'A personnel profile already uses this email address.' });
      }

      const authUsers = await readJson(fetchFn,
        supabaseUrl + '/auth/v1/admin/users?page=1&per_page=1000',
        { headers: adminHeaders });
      const users = authUsers && Array.isArray(authUsers.users) ? authUsers.users : [];
      if (users.some(user => normalizeEmail(user.email) === email)) {
        return response(409, { error: 'An authentication account already uses this email address.' });
      }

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
      if (!created || !created.id) throw new Error('The authentication account was not created.');

      let savedProfile = null;
      let existingProfile = null;
      let endpointCreateAttempted = false;
      try {
        const existingProfiles = await readJson(fetchFn,
          supabaseUrl + '/rest/v1/profiles?select=id,email,full_name,role,status,department_id,position,created_at,updated_at&id=eq.' + encodeURIComponent(created.id),
          { headers: adminHeaders });
        existingProfile = Array.isArray(existingProfiles) ? existingProfiles[0] : null;
        const profileValues = {
          email,
          full_name: fullName,
          role,
          status,
          department_id: departmentId,
          position
        };

        if (existingProfile) {
          savedProfile = await readJson(fetchFn,
            supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(created.id),
            {
              method: 'PATCH',
              headers: Object.assign({}, adminHeaders, { Prefer: 'return=representation' }),
              body: JSON.stringify(profileValues)
            });
          savedProfile = Array.isArray(savedProfile) ? savedProfile[0] : savedProfile;
        } else {
          endpointCreateAttempted = true;
          savedProfile = await readJson(fetchFn, supabaseUrl + '/rest/v1/profiles', {
            method: 'POST',
            headers: Object.assign({}, adminHeaders, { Prefer: 'return=representation' }),
            body: JSON.stringify(Object.assign({ id: created.id }, profileValues))
          });
          savedProfile = Array.isArray(savedProfile) ? savedProfile[0] : savedProfile;
        }
      } catch (linkError) {
        const authDeleted = await attemptCompensation(async () => {
          await readJson(fetchFn, supabaseUrl + '/auth/v1/admin/users/' + encodeURIComponent(created.id), {
          method: 'DELETE',
          headers: adminHeaders
          });
        });

        let profileDeleted = true;
        if (!existingProfile && endpointCreateAttempted) {
          profileDeleted = await attemptCompensation(async () => {
          await readJson(fetchFn,
            supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(created.id),
            { method: 'DELETE', headers: adminHeaders });
          });
        } else if (!existingProfile) {
          const profileLookup = await attemptCompensation(async () => {
          const rows = await readJson(fetchFn,
            supabaseUrl + '/rest/v1/profiles?select=id&id=eq.' + encodeURIComponent(created.id),
            { headers: adminHeaders });
          if (Array.isArray(rows) && rows.length) {
            await readJson(fetchFn,
              supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(created.id),
              { method: 'DELETE', headers: adminHeaders });
          }
          });
          profileDeleted = profileLookup;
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
        const authDeleted = await attemptCompensation(async () => {
          await readJson(fetchFn, supabaseUrl + '/auth/v1/admin/users/' + encodeURIComponent(created.id), {
          method: 'DELETE',
          headers: adminHeaders
          });
        });

        let profileDeleted = true;
        if (!existingProfile && endpointCreateAttempted) {
          profileDeleted = await attemptCompensation(async () => {
          await readJson(fetchFn,
            supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(created.id),
            { method: 'DELETE', headers: adminHeaders });
          });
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
    if (error.statusCode === 401) return response(401, { error: 'Authentication is required.' });
    if (error.statusCode === 403) return response(403, { error: 'The account operation is not authorized.' });
    if (error.statusCode === 409) return response(409, { error: error.message });
    if (typeof error.statusCode === 'number' && error.statusCode >= 400 && error.statusCode < 500) {
      return response(error.statusCode, { error: 'The account operation could not be completed.' });
    }
    return response(500, { error: 'The account operation could not be completed.' });
  }
}
