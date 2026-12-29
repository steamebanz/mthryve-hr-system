(function (window) {
  'use strict';

  var TABLES = [
    'announcement_acknowledgements', 'announcements', 'applicants', 'attendance', 'ats_applications',
    'ats_application_history', 'calendar_events',
    'certificate_records', 'contracts', 'daily_reports', 'departments', 'finance_records', 'footprints',
    'manpower_records', 'ojt_application_documents', 'ojt_application_history',
    'ojt_applications', 'ojt_masterlist', 'ojt_onboarding_history',
    'ojt_onboarding_records', 'ojt_onboarding_requirements',
    'ojt_onboarding_submissions', 'ojt_onboarding_template_items',
    'ojt_onboarding_templates', 'oic_personnel_assignments', 'personnel', 'personnel_assignments', 'personnel_events',
    'profile_details', 'profile_requirements', 'profiles', 'recruitment_records',
    'request_history', 'requests'
  ];
  var FILTER_METHODS = {
    eq: 'eq', neq: 'neq', gt: 'gt', gte: 'gte', lt: 'lt', lte: 'lte',
    like: 'like', ilike: 'ilike', is: 'is', contains: 'contains',
    containedBy: 'containedBy', overlaps: 'overlaps'
  };
  var auth = window.MTAuth;
  var authState = { initialized: false, user: null, error: null };
  var authGeneration = 0;
  var client = null;

  function makeError(source) {
    if (source && source.name === 'MTDataServiceError') return source;

    source = source || {};
    var status = typeof source.status === 'number' ? source.status :
      (typeof source.statusCode === 'number' ? source.statusCode : null);
    var originalCode = source.code || null;
    var message = source.message || 'The Supabase data operation failed.';
    var code = originalCode || 'SUPABASE_ERROR';

    if (status === 401 || originalCode === 'PGRST301' || /jwt.*expired|token.*expired/i.test(message)) {
      code = 'AUTH_EXPIRED';
    } else if (status === 403 || originalCode === '42501') {
      code = 'PERMISSION_DENIED';
    } else if (/network|fetch|offline|failed to connect/i.test(message)) {
      code = 'NETWORK_ERROR';
    }

    var error = new Error(message);
    error.name = 'MTDataServiceError';
    error.code = code;
    error.supabaseCode = originalCode;
    error.details = source.details || null;
    error.hint = source.hint || null;
    error.status = status;
    error.original = source;
    return error;
  }

  function fail(code, message) {
    var error = makeError({ code: code, message: message });
    throw error;
  }

  function requireClient() {
    if (!client) fail('CLIENT_UNAVAILABLE', 'The shared Supabase client is not available.');
    return client;
  }

  function requireAccess() {
    requireClient();
    if (!auth || !authState.initialized) {
      fail('AUTH_NOT_INITIALIZED', 'Wait for authentication to finish restoring before accessing data.');
    }
    if (!authState.user || authState.user.status !== 'active') {
      fail('AUTH_REQUIRED', 'An active authenticated session is required to access data.');
    }
  }

  var activityDiagnostics = [];
  var recentActivity = {};

  function currentActivityActor() {
    if (!authState.initialized || !authState.user || !authState.user.id || !authState.user.role) return null;
    if (authState.user.status !== 'active') return null;
    return { id: authState.user.id, role: authState.user.role };
  }

  function isSensitiveKey(key) {
    return /password|passwd|secret|token|refresh|credential|authorization|cookie|session|private_key|api_key/i.test(String(key || ''));
  }

  function sanitizeActivityMetadata(value, depth, output, size) {
    if (depth > 3 || Object.keys(output).length >= 16) return size;
    if (value === null || typeof value === 'number' || typeof value === 'boolean') return size;
    if (typeof value === 'string') return size;
    if (Array.isArray(value)) {
      value.slice(0, 8).forEach(function (item) {
        if (item && typeof item === 'object') return;
        size = sanitizeActivityMetadata(item, depth + 1, output, size);
      });
      return size;
    }
    if (typeof value === 'object') {
      Object.keys(value).slice(0, 24).forEach(function (key) {
        if (isSensitiveKey(key) || Object.keys(output).length >= 16) return;
        var item = value[key];
        if (item === null || typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
          var text = typeof item === 'string' ? item.slice(0, 160) : item;
          var projected = String(key).slice(0, 64);
          if (!/body|notes|description|content|payload|email|phone|address/i.test(projected)) {
            output[projected] = text;
            size++;
          }
        }
      });
    }
    return size;
  }

  function sanitizeMetadata(metadata) {
    var safe = {};
    sanitizeActivityMetadata(metadata || {}, 0, safe, 0);
    var result = JSON.stringify(safe);
    if (result.length > 4096) result = result.slice(0, 4093) + '...';
    try { return JSON.parse(result); } catch (error) { return {}; }
  }

  function normalizeAction(action) {
    var normalized = String(action || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '');
    return normalized || 'operation';
  }

  function tableModule(table) {
    var modules = {
      attendance: 'Attendance', daily_reports: 'SOD/EOD', footprints: 'Footprints',
      applicants: 'Recruitment', ats_applications: 'Recruitment', recruitment_records: 'Recruitment',
      personnel: 'Personnel', manpower_records: 'Personnel', profile_details: 'Profile',
      ojt_applications: 'OJT Applications', ojt_application_history: 'OJT Applications',
      ojt_masterlist: 'OJT Masterlist', ojt_onboarding_records: 'OJT',
      contracts: 'Contracts', certificate_records: 'Certificates',
      requests: 'Request Hub', request_history: 'Request Hub',
      finance_records: 'Finance', announcements: 'Announcements', calendar_events: 'Event Calendar',
      oic_personnel_assignments: 'OIC', profiles: 'Administrative Accounts'
    };
    return modules[table] || 'Application';
  }

  function entityIdFromPayload(payload, options) {
    if (payload && typeof payload === 'object' && payload.id != null) return String(payload.id);
    if (payload && typeof payload === 'object' && payload.entity_id != null) return String(payload.entity_id);
    if (options && Array.isArray(options.filters)) {
      var idFilter = options.filters.find(function (filter) { return filter && filter.column === 'id'; });
      if (idFilter) return String(idFilter.value);
    }
    return null;
  }

  function recordActivity(event) {
    var actor = currentActivityActor();
    if (!actor || event && event.actorRequired !== false) {
      // Authentication and security denials are only recorded with an established actor.
      if (!actor) return Promise.resolve(false);
    }
    var action = normalizeAction(event.action);
    var moduleName = String(event.module || 'Application').slice(0, 80);
    var entityType = event.entityType ? String(event.entityType).slice(0, 80) : null;
    var entityId = event.entityId == null ? null : String(event.entityId).slice(0, 128);
    var result = event.result === 'denied' || event.result === 'failed' ? event.result : 'success';
    var metadata = sanitizeMetadata(Object.assign({}, event.metadata || {}, {
      actor_role: actor.role,
      module: moduleName,
      description: String(event.description || '').slice(0, 500),
      result: result
    }));
    var key = [actor.id, actor.role, action, moduleName, entityId || '', result, JSON.stringify(metadata)].join('|');
    var now = Date.now();
    if (recentActivity[key] && now - recentActivity[key] < 2000) return Promise.resolve(false);
    recentActivity[key] = now;
    var record = {
      actor_id: actor.id,
      action: action,
      entity_type: entityType,
      entity_id: entityId,
      metadata: metadata
    };
    if (typeof event.createdAt === 'string') metadata.created_at = event.createdAt;
    return execute(client.from('footprints').insert(record)).then(function (response) {
      if (response && response.error) throw response.error;
      return true;
    }).catch(function (error) {
      if (activityDiagnostics.length >= 50) activityDiagnostics.shift();
      activityDiagnostics.push({
        at: new Date().toISOString(),
        code: error && (error.code || error.supabaseCode) || 'FOOTPRINT_WRITE_FAILED',
        action: action,
        module: moduleName
      });
      return false;
    });
  }

  function instrumentMutation(table, operation, payload, options, outcome, error) {
    if (table === 'footprints') return Promise.resolve(false);
    var normalizedOperation = operation === 'delete' ? 'delete' : operation === 'update' ? 'update' : operation === 'upsert' ? 'upsert' : 'create';
    var actionMap = {
      create: 'record.create',
      update: 'record.update',
      upsert: 'record.update',
      delete: 'record.delete'
    };
    var action = actionMap[normalizedOperation];
    var entityId = entityIdFromPayload(payload && payload.id ? payload : payload, options);
    var failed = !!error;
    var denied = failed && (error.code === 'PERMISSION_DENIED' || error.status === 403 || error.code === '42501');
    if (denied) action = 'access.denied';
    else if (failed) action = 'record.' + normalizedOperation + '.failed';
    var metadata = { operation: normalizedOperation, table: table };
    if (outcome && outcome.data && outcome.data.id != null) entityId = String(outcome.data.id);
    if (outcome && Array.isArray(outcome.data) && outcome.data[0] && outcome.data[0].id != null) entityId = String(outcome.data[0].id);
    return recordActivity({
      action: action,
      module: tableModule(table),
      entityType: table,
      entityId: entityId,
      description: (denied ? 'Authorization denied for ' : failed ? 'Mutation failed for ' : 'Mutation completed for ') + table,
      result: denied ? 'denied' : failed ? 'failed' : 'success',
      metadata: metadata
    });
  }

  function rpcAction(functionName) {
    var names = {
      intern_time_in: 'attendance.time_in',
      intern_time_out: 'attendance.time_out',
      review_daily_report: 'sod_eod.review'
    };
    return names[functionName] || normalizeAction(functionName);
  }

  function assertTable(table) {
    if (typeof table !== 'string' || TABLES.indexOf(table) === -1) {
      fail('INVALID_TABLE', 'The requested table is not in the supported Supabase table list.');
    }
  }

  function assertFilters(filters, operation) {
    if (!Array.isArray(filters) || filters.length === 0) {
      fail('FILTER_REQUIRED', operation + ' requires at least one filter.');
    }
  }

  function applyFilters(query, filters) {
    if (filters === undefined) return query;
    if (!Array.isArray(filters)) fail('INVALID_ARGUMENT', 'filters must be an array.');

    filters.forEach(function (filter) {
      var operator = filter && filter.operator || 'eq';
      if (!filter || typeof filter.column !== 'string' || !filter.column ||
          (operator !== 'in' && !Object.prototype.hasOwnProperty.call(FILTER_METHODS, operator)) ||
          !Object.prototype.hasOwnProperty.call(filter, 'value')) {
        fail('INVALID_ARGUMENT', 'Each filter needs a column, supported operator, and value.');
      }

      if (operator === 'in') {
        if (!Array.isArray(filter.value)) fail('INVALID_ARGUMENT', 'The in filter requires an array value.');
        query = query.in(filter.column, filter.value);
      } else {
        query = query[FILTER_METHODS[operator]](filter.column, filter.value);
      }
    });
    return query;
  }

  function applyOrder(query, order) {
    if (order === undefined) return query;
    var orders = Array.isArray(order) ? order : [order];
    orders.forEach(function (item) {
      if (!item || typeof item.column !== 'string' || !item.column) {
        fail('INVALID_ARGUMENT', 'Each order option needs a column.');
      }
      var options = { ascending: item.ascending !== false };
      if (typeof item.nullsFirst === 'boolean') options.nullsFirst = item.nullsFirst;
      query = query.order(item.column, options);
    });
    return query;
  }

  function applyPagination(query, options) {
    var hasRange = options.range !== undefined;
    var hasOffset = options.offset !== undefined;
    var hasLimit = options.limit !== undefined;

    if (hasRange && (hasOffset || hasLimit)) {
      fail('INVALID_ARGUMENT', 'Use range or limit/offset pagination, not both.');
    }
    if (hasRange) {
      var range = options.range;
      if (!range || !Number.isInteger(range.from) || !Number.isInteger(range.to) ||
          range.from < 0 || range.to < range.from) {
        fail('INVALID_ARGUMENT', 'range needs non-negative from/to integers with to >= from.');
      }
      return query.range(range.from, range.to);
    }
    if (hasOffset && !hasLimit) {
      fail('INVALID_ARGUMENT', 'offset requires limit.');
    }
    if (hasLimit) {
      if (!Number.isInteger(options.limit) || options.limit < 1) {
        fail('INVALID_ARGUMENT', 'limit must be a positive integer.');
      }
      if (hasOffset) {
        if (!Number.isInteger(options.offset) || options.offset < 0) {
          fail('INVALID_ARGUMENT', 'offset must be a non-negative integer.');
        }
        return query.range(options.offset, options.offset + options.limit - 1);
      }
      return query.limit(options.limit);
    }
    return query;
  }

  function applyReturning(query, options) {
    var single = options.single === true;
    var maybeSingle = options.maybeSingle === true;
    if (single && maybeSingle) fail('INVALID_ARGUMENT', 'Choose single or maybeSingle, not both.');

    var returning = options.returning;
    if (!returning) {
      if (single || maybeSingle) fail('INVALID_ARGUMENT', 'single retrieval requires returning data.');
      return query;
    }

    var columns = typeof returning === 'string' ? returning : (options.columns || '*');
    query = query.select(columns);
    if (single) return query.single();
    if (maybeSingle) return query.maybeSingle();
    return query;
  }

  async function execute(query) {
    requireAccess();
    try {
      var response = await query;
      if (response.error) throw makeError(response.error);
      return {
        data: response.data,
        error: null,
        count: response.count === undefined ? null : response.count,
        status: response.status === undefined ? null : response.status
      };
    } catch (error) {
      throw makeError(error);
    }
  }

  function mutationConfig(options) {
    var config = {};
    if (options.count !== undefined) config.count = options.count;
    return config;
  }

  var service = {
    registerClient: function (sharedClient) {
      if (!sharedClient || typeof sharedClient.from !== 'function' ||
          typeof sharedClient.rpc !== 'function') {
        fail('INVALID_CLIENT', 'A valid shared Supabase client is required.');
      }
      if (client && client !== sharedClient) {
        fail('CLIENT_ALREADY_REGISTERED', 'The data service cannot replace the shared Supabase client.');
      }
      client = sharedClient;
    },

    select: function (table, options) {
      requireAccess();
      assertTable(table);
      options = options || {};
      if (options.single && options.maybeSingle) {
        fail('INVALID_ARGUMENT', 'Choose single or maybeSingle, not both.');
      }
      var selectOptions = {};
      if (options.count !== undefined) selectOptions.count = options.count;
      if (options.head === true) selectOptions.head = true;
      var query = client.from(table).select(options.columns || '*', selectOptions);
      query = applyFilters(query, options.filters);
      query = applyOrder(query, options.order);
      query = applyPagination(query, options);
      if (options.single) query = query.single();
      else if (options.maybeSingle) query = query.maybeSingle();
      return execute(query);
    },

    insert: function (table, records, options) {
      requireAccess();
      assertTable(table);
      options = options || {};
      var query = client.from(table).insert(records, mutationConfig(options));
      query = applyReturning(query, options);
      return execute(query).then(function (result) {
        instrumentMutation(table, 'insert', records, options, result);
        return result;
      }, function (error) {
        instrumentMutation(table, 'insert', records, options, null, error);
        throw error;
      });
    },

    update: function (table, values, options) {
      requireAccess();
      assertTable(table);
      options = options || {};
      assertFilters(options.filters, 'update');
      var query = client.from(table).update(values, mutationConfig(options));
      query = applyFilters(query, options.filters);
      query = applyReturning(query, options);
      return execute(query).then(function (result) {
        instrumentMutation(table, 'update', values, options, result);
        return result;
      }, function (error) {
        instrumentMutation(table, 'update', values, options, null, error);
        throw error;
      });
    },

    delete: function (table, options) {
      requireAccess();
      assertTable(table);
      options = options || {};
      assertFilters(options.filters, 'delete');
      var query = client.from(table).delete(mutationConfig(options));
      query = applyFilters(query, options.filters);
      query = applyReturning(query, options);
      return execute(query).then(function (result) {
        instrumentMutation(table, 'delete', null, options, result);
        return result;
      }, function (error) {
        instrumentMutation(table, 'delete', null, options, null, error);
        throw error;
      });
    },

    upsert: function (table, records, options) {
      requireAccess();
      assertTable(table);
      options = options || {};
      var config = mutationConfig(options);
      if (options.onConflict !== undefined) config.onConflict = options.onConflict;
      if (options.ignoreDuplicates !== undefined) config.ignoreDuplicates = options.ignoreDuplicates;
      var query = client.from(table).upsert(records, config);
      query = applyReturning(query, options);
      return execute(query).then(function (result) {
        instrumentMutation(table, 'upsert', records, options, result);
        return result;
      }, function (error) {
        instrumentMutation(table, 'upsert', records, options, null, error);
        throw error;
      });
    },

    rpc: function (functionName, args) {
      requireAccess();
      if (typeof functionName !== 'string' || !functionName) {
        fail('INVALID_ARGUMENT', 'A database function name is required.');
      }
      return execute(client.rpc(functionName, args === undefined ? {} : args)).then(function (result) {
        var table = /attendance/.test(functionName) ? 'attendance' : /daily_report/.test(functionName) ? 'daily_reports' : 'application';
        var entityId = args && (args.p_report_id || args.report_id || args.id) ? String(args.p_report_id || args.report_id || args.id) : null;
        if (result && result.data && result.data.id != null) entityId = String(result.data.id);
        recordActivity({
          action: rpcAction(functionName),
          module: tableModule(table),
          entityType: table,
          entityId: entityId,
          description: 'Operation ' + functionName + ' completed.',
          result: 'success',
          metadata: { operation: 'rpc', function: functionName }
        });
        return result;
      }, function (error) {
        var denied = error.code === 'PERMISSION_DENIED' || error.status === 403;
        recordActivity({
          action: denied ? 'access.denied' : rpcAction(functionName) + '.failed',
          module: 'Application',
          entityType: 'application',
          entityId: null,
          description: denied ? 'Authorization denied for ' + functionName : 'Operation failed for ' + functionName,
          result: denied ? 'denied' : 'failed',
          metadata: { operation: 'rpc', function: functionName }
        });
        throw error;
      });
    },

    accountManagement: async function (payload) {
      requireAccess();
      if (!client.auth || typeof client.auth.getSession !== 'function') {
        fail('AUTH_UNAVAILABLE', 'The authenticated session is unavailable.');
      }
      var userId = authState.user.id;
      var role = authState.user.role;
      var generation = authGeneration;
      var sessionResult = await client.auth.getSession();
      if (sessionResult.error) throw makeError(sessionResult.error);
      var session = sessionResult.data && sessionResult.data.session;
      requireAccess();
      if (!session || !session.access_token || !session.user || session.user.id !== userId ||
          authState.user.id !== userId || authState.user.role !== role || authGeneration !== generation) {
        fail('AUTH_REQUIRED', 'The authenticated session changed. Sign in again.');
      }
      var response = await fetch('/.netlify/functions/account-management', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + session.access_token
        },
        body: JSON.stringify(payload || {})
      });
      var data;
      try { data = await response.json(); }
      catch (error) { fail('ACCOUNT_MANAGEMENT_ERROR', 'The account-management service returned an invalid response.'); }
      requireAccess();
      if (authState.user.id !== userId || authState.user.role !== role || authGeneration !== generation) {
        fail('AUTH_REQUIRED', 'The authenticated session changed.');
      }
      if (!response.ok) {
        fail('ACCOUNT_MANAGEMENT_ERROR', data && data.error || 'The account-management request failed.');
      }
      recordActivity({
        action: 'account.' + String(payload && payload.action || 'operation').replace(/[^a-z0-9]+/gi, '.').toLowerCase(),
        module: 'Administrative Accounts',
        entityType: 'profile',
        entityId: payload && payload.target_profile_id ? String(payload.target_profile_id) : null,
        description: 'Production account-management operation completed.',
        result: 'success',
        metadata: { operation: 'account_management' }
      });
      return data;
    },

    logActivity: function (event) {
      requireAccess();
      return recordActivity(Object.assign({
        action: 'module.open',
        module: 'Application',
        entityType: null,
        entityId: null,
        description: '',
        result: 'success',
        metadata: {}
      }, event || {}));
    },

    logAccessDenied: function (pageId, reason) {
      return recordActivity({
        action: 'access.denied',
        module: 'Navigation',
        entityType: 'page',
        entityId: pageId ? String(pageId).slice(0, 128) : null,
        description: 'Restricted page access denied.',
        result: 'denied',
        metadata: { reason: String(reason || '').slice(0, 160) }
      });
    },

    getActivityDiagnostics: function () {
      return activityDiagnostics.slice();
    },

    sheetsIntegration: async function (payload) {
      requireAccess();
      var userId = authState.user.id;
      var role = authState.user.role;
      var generation = authGeneration;
      if (!client.auth || typeof client.auth.getSession !== 'function') {
        fail('AUTH_UNAVAILABLE', 'The authenticated session is unavailable.');
      }
      var sessionResult = await client.auth.getSession();
      if (sessionResult.error) throw makeError(sessionResult.error);
      var session = sessionResult.data && sessionResult.data.session;
      requireAccess();
      if (!session || !session.access_token || !session.user || session.user.id !== userId ||
          authState.user.id !== userId || authState.user.role !== role || authGeneration !== generation) {
        fail('AUTH_REQUIRED', 'The authenticated session changed. Sign in again.');
      }
      var response = await fetch('/.netlify/functions/sheets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify(payload)
      });
      var data;
      try { data = await response.json(); }
      catch (error) { fail('INTEGRATION_ERROR', 'The integration returned an invalid response.'); }
      requireAccess();
      if (authState.user.id !== userId || authState.user.role !== role || authGeneration !== generation) fail('AUTH_REQUIRED', 'The authenticated session changed.');
      if (!response.ok) fail('INTEGRATION_ERROR', data && data.error || 'The integration request failed.');
      return data;
    },

    storage: function (bucket) {
      requireAccess();
      if (bucket !== 'ojt-onboarding-documents') {
        fail('INVALID_BUCKET', 'The requested storage bucket is not supported.');
      }
      if (!client.storage || typeof client.storage.from !== 'function') {
        fail('STORAGE_UNAVAILABLE', 'The shared Supabase Storage client is not available.');
      }
      return client.storage.from(bucket);
    }
  };

  if (auth && typeof auth.onAuthStateChange === 'function') {
    auth.onAuthStateChange(function (state) {
      var nextUser = state && state.user;
      if (!state || !state.initialized || !nextUser || !authState.user ||
          nextUser.id !== authState.user.id || nextUser.role !== authState.user.role ||
          nextUser.status !== authState.user.status) authGeneration++;
      authState = {
        initialized: !!(state && state.initialized),
        user: state && state.user ? state.user : null,
        error: state && state.error ? state.error : null
      };
    });
  }

  window.MTDataService = service;
})(window);
