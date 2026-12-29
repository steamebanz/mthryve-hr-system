(function () {
  'use strict';

  var REQUESTS_KEY = 'mt_frontend_requests_v1';
  var REQUEST_STATUSES = ['draft', 'submitted', 'under_review', 'approved', 'rejected', 'cancelled'];
  var SUBMIT_ROLES = ['oic', 'independent_contractor', 'intern'];
  var REVIEW_ROLES = ['management', 'hr_admin', 'hr_intern'];
  var SELECTED_CATEGORY = 'Leave of Absence';
  var NAV_CLASS = 'nav-item w-full flex items-center px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors hover:bg-thryve-800 hover:text-white text-slate-300';
  var CATEGORY_DATA = [
    {
      name: 'Leave of Absence',
      fields: [
        { name: 'leaveType', label: 'Leave type', type: 'select', required: true, options: ['Vacation', 'Sick leave', 'Emergency', 'Unpaid leave', 'Other'] },
        { name: 'startDate', label: 'Start date', type: 'date', required: true },
        { name: 'endDate', label: 'End date', type: 'date', required: true },
        { name: 'reason', label: 'Reason', type: 'textarea', required: true }
      ]
    },
    {
      name: 'Overtime',
      fields: [
        { name: 'workDate', label: 'Date of overtime', type: 'date', required: true },
        { name: 'startTime', label: 'Start time', type: 'time', required: true },
        { name: 'endTime', label: 'End time', type: 'time', required: true },
        { name: 'hours', label: 'Total overtime hours', type: 'number', required: true, min: 0.25, step: 0.25 },
        { name: 'reason', label: 'Reason / work to be completed', type: 'textarea', required: true }
      ]
    },
    {
      name: 'Undertime',
      fields: [
        { name: 'workDate', label: 'Date of undertime', type: 'date', required: true },
        { name: 'time', label: 'Time leaving', type: 'time', required: true },
        { name: 'hours', label: 'Undertime hours', type: 'number', required: true, min: 0.25, step: 0.25 },
        { name: 'reason', label: 'Reason', type: 'textarea', required: true }
      ]
    },
    {
      name: 'Payroll Disputes',
      fields: [
        { name: 'payPeriod', label: 'Pay period', type: 'month', required: true },
        { name: 'disputeType', label: 'Dispute type', type: 'select', required: true, options: ['Missing pay', 'Incorrect hours', 'Incorrect deduction', 'Other'] },
        { name: 'amount', label: 'Amount in dispute (optional)', type: 'number', min: 0, step: 0.01 },
        { name: 'details', label: 'Details', type: 'textarea', required: true }
      ]
    },
    {
      name: 'No In & Out',
      fields: [
        { name: 'attendanceDate', label: 'Date of attendance', type: 'date', required: true },
        { name: 'missingPunch', label: 'Missing time record', type: 'select', required: true, options: ['Time in', 'Time out', 'Both time in and out'] },
        { name: 'timeIn', label: 'Time in (if known)', type: 'time' },
        { name: 'timeOut', label: 'Time out (if known)', type: 'time' },
        { name: 'reason', label: 'Explanation', type: 'textarea', required: true }
      ]
    },
    {
      name: 'Accountability',
      fields: [
        { name: 'itemName', label: 'Item / asset', type: 'text', required: true },
        { name: 'assetReference', label: 'Asset reference (if available)', type: 'text' },
        { name: 'issueType', label: 'Accountability type', type: 'select', required: true, options: ['Issuance', 'Return', 'Damage', 'Loss', 'Other'] },
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'details', label: 'Details', type: 'textarea', required: true }
      ]
    },
    {
      name: 'Equipment Requisition',
      fields: [
        { name: 'department', label: 'Department', type: 'text', required: true },
        { name: 'equipment', label: 'Equipment needed', type: 'text', required: true },
        { name: 'quantity', label: 'Quantity', type: 'number', required: true, min: 1, step: 1 },
        { name: 'requiredDate', label: 'Required date', type: 'date', required: true },
        { name: 'projectAssignment', label: 'Project or assignment', type: 'text' },
        { name: 'reason', label: 'Reason for request', type: 'textarea', required: true }
      ]
    },
    {
      name: 'Manpower Requisition',
      fields: [
        { name: 'department', label: 'Department', type: 'text', required: true },
        { name: 'position', label: 'Position needed', type: 'text', required: true },
        { name: 'personnelCount', label: 'Number of personnel required', type: 'number', required: true, min: 1, step: 1 },
        { name: 'requestedPersonnel', label: 'Requested personnel (if applicable)', type: 'text' },
        { name: 'reason', label: 'Reason', type: 'textarea', required: true },
        { name: 'projectAssignment', label: 'Project or assignment', type: 'text', required: true },
        { name: 'requiredDate', label: 'Required date', type: 'date', required: true },
        { name: 'duration', label: 'Duration (if applicable)', type: 'text' }
      ]
    }
  ];

  var MANAGEMENT_PAGES = {
    teamoverview: 'Team Overview',
    reports: 'Reports'
  };
  var historyFilters = { search: '', category: '', status: '' };
  var manpowerFilters = { search: '', department: '', position: '' };
  var expandedRequestId = '';
  var requestState = {
    status: 'idle',
    requests: [],
    historyByRequest: {},
    error: '',
    historyError: '',
    historyNotice: ''
  };
  var requestLoadSequence = 0;
  var requestActionPending = false;
  var main;
  var nav;
  var requestHost;
  var historyHost;
  var manpowerHost;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[char];
    });
  }

  function getRole() {
    // The authenticated session is the only trusted source of the role.
    var user = window.MTAuth && window.MTAuth.getUser();
    return user ? user.role : '';
  }

  function isManagement() {
    return getRole() === 'management';
  }

  function canOpenManagementPage(id) {
    if (id !== 'reports') return isManagement();
    return !!(window.MTAuth && typeof window.MTAuth.canAccess === 'function' && window.MTAuth.canAccess(getRole(), 'reports'));
  }

  function sessionUserId() {
    var user = window.MTAuth && window.MTAuth.getUser();
    return user ? user.id : '';
  }

  function isDemoMode() {
    return !!(window.MTAuth && window.MTAuth.providerName() === 'demo');
  }

  function isSupabaseMode() {
    return !!(window.MTAuth && window.MTAuth.providerName() === 'supabase');
  }

  function canSubmitRole(role) {
    return SUBMIT_ROLES.indexOf(role) !== -1;
  }

  function canReviewRole(role) {
    return REVIEW_ROLES.indexOf(role) !== -1;
  }

  function canCancelRole(role) {
    return role === 'intern';
  }

  function dataService() {
    var service = window.MTDataService;
    if (!service || typeof service.select !== 'function' ||
        typeof service.insert !== 'function' || typeof service.update !== 'function') {
      throw new Error('The authenticated Request Hub data service is unavailable.');
    }
    return service;
  }

  function buildRequestPayload(user, category, fields) {
    if (typeof category === 'string') {
      category = CATEGORY_DATA.find(function (item) { return item.name === category; });
    }
    if (!user || !user.id || !canSubmitRole(user.role)) {
      throw new Error('Your account is not permitted to submit Request Hub requests.');
    }
    if (!category || !category.name || CATEGORY_DATA.indexOf(category) === -1) {
      throw new Error('Select a supported request category.');
    }
    return {
      requested_by: user.id,
      request_type: category.name,
      status: 'submitted',
      subject: category.name,
      details: fields,
      reviewed_by: null,
      reviewed_at: null
    };
  }

  function buildReviewUpdate(user, request, status, timestamp) {
    if (!user || !user.id || !canReviewRole(user.role)) {
      throw new Error('Your account is not permitted to review requests.');
    }
    if (!request || !request.id || ['submitted', 'approved', 'rejected'].indexOf(status) === -1) {
      throw new Error('The requested review status is not supported.');
    }
    var isDecision = status === 'approved' || status === 'rejected';
    return {
      status: status,
      reviewed_by: isDecision ? user.id : null,
      reviewed_at: isDecision ? timestamp : null,
      updated_at: timestamp
    };
  }

  function mapRequestRow(row) {
    return {
      id: row.id,
      shortId: row.short_id || (window.MTShortIds ? window.MTShortIds.displayId(row, 'request') : 'REQ-' + String(row.id || '').slice(0, 8)),
      category: row.request_type,
      subject: row.subject,
      submittedAt: row.created_at,
      ownerId: row.requested_by,
      status: row.status,
      fields: row.details || {},
      reviewedBy: row.reviewed_by,
      reviewedAt: row.reviewed_at,
      updatedAt: row.updated_at
    };
  }

  function mapDemoRequest(request) {
    var status = request.status;
    if (status === 'Pending') status = 'submitted';
    else if (status === 'Approved') status = 'approved';
    else if (status === 'Rejected') status = 'rejected';
    return {
      id: request.id,
      shortId: request.shortId || request.short_id || null,
      category: request.category,
      subject: request.subject || request.category,
      submittedAt: request.submittedAt,
      ownerId: request.ownerId,
      ownerName: request.ownerName || '',
      status: status || 'submitted',
      fields: request.fields || {},
      reviewedBy: request.reviewedBy || null,
      reviewedAt: request.reviewedAt || null,
      updatedAt: request.updatedAt || null,
      demoHistory: Array.isArray(request.history) ? request.history : []
    };
  }

  async function loadProductionRequests() {
    var result = await dataService().select('requests', {
      columns: 'id,short_id,requested_by,request_type,status,subject,details,reviewed_by,reviewed_at,created_at,updated_at',
      order: { column: 'created_at', ascending: false }
    });
    return (result.data || []).map(mapRequestRow);
  }

  async function submitProductionRequest(user, category, fields) {
    var result = await dataService().insert('requests', buildRequestPayload(user, category, fields), {
      returning: '*',
      single: true
    });
    if (!result.data) throw new Error('The request service did not return the submitted request.');
    return mapRequestRow(result.data);
  }

  async function reviewProductionRequest(user, request, status, timestamp) {
    var result = await dataService().update('requests', buildReviewUpdate(user, request, status, timestamp), {
      filters: [
        { column: 'id', value: request.id },
        { column: 'status', value: request.status }
      ],
      returning: '*',
      single: true
    });
    if (!result.data) throw new Error('The request service did not return the reviewed request.');
    return mapRequestRow(result.data);
  }

  function buildCancelUpdate(user, request, timestamp) {
    if (!user || !user.id || !canCancelRole(user.role)) {
      throw new Error('Your account is not permitted to cancel requests.');
    }
    if (!request || !request.id || ['submitted', 'under_review'].indexOf(request.status) === -1) {
      throw new Error('Only submitted or under-review requests can be cancelled.');
    }
    return {
      status: 'cancelled',
      reviewed_by: null,
      reviewed_at: null,
      updated_at: timestamp
    };
  }

  async function cancelProductionRequest(user, request, timestamp) {
    var result = await dataService().update('requests', buildCancelUpdate(user, request, timestamp), {
      filters: [
        { column: 'id', value: request.id },
        { column: 'requested_by', value: user.id },
        { column: 'status', value: request.status }
      ],
      returning: '*',
      single: true
    });
    if (!result.data) throw new Error('The request service did not return the cancelled request.');
    return mapRequestRow(result.data);
  }

  async function loadProductionHistory(requests) {
    if (!requests.length) return {};
    var ids = requests.map(function (request) { return request.id; });
    var result = await dataService().select('request_history', {
      columns: 'id,request_id,changed_by,from_status,to_status,note,created_at',
      filters: [{ column: 'request_id', operator: 'in', value: ids }],
      order: { column: 'created_at', ascending: true }
    });
    var grouped = {};
    (result.data || []).forEach(function (entry) {
      if (!grouped[entry.request_id]) grouped[entry.request_id] = [];
      grouped[entry.request_id].push(entry);
    });
    return grouped;
  }

  function requestHubApi() {
    return {
      categories: function () {
        return CATEGORY_DATA.map(function (category) { return category.name; });
      },
      statuses: REQUEST_STATUSES.slice(),
      canSubmit: canSubmitRole,
      canReview: canReviewRole,
      canCancel: canCancelRole,
      buildRequestPayload: buildRequestPayload,
      buildReviewUpdate: buildReviewUpdate,
      buildCancelUpdate: buildCancelUpdate,
      mapRequest: mapRequestRow,
      historyNote: historyNote,
      loadRequests: loadProductionRequests,
      submitRequest: submitProductionRequest,
      reviewRequest: reviewProductionRequest,
      cancelRequest: cancelProductionRequest,
      loadHistory: loadProductionHistory
    };
  }
  window.MTRequestHub = requestHubApi();

  // Demo records remain isolated; production never reads or writes this key.
  function visibleRequests(requests) {
    if (!isDemoMode() || canReviewRole(getRole())) return requests;
    var id = sessionUserId();
    return requests.filter(function (request) {
      return id && request.ownerId === id;
    });
  }

  function readRequests() {
    if (!isDemoMode()) return [];
    var raw = localStorage.getItem(REQUESTS_KEY);
    if (!raw) return [];
    var requests = JSON.parse(raw);
    if (!Array.isArray(requests)) {
      throw new Error('Saved request data is not a list.');
    }
    requests.forEach(function (request) {
      if (!request || typeof request.id !== 'string' || typeof request.category !== 'string' ||
          !request.fields || typeof request.fields !== 'object') {
        throw new Error('Saved request data is incomplete. Clear the damaged demo request entry before continuing.');
      }
    });
    return requests;
  }

  function saveRequests(requests) {
    if (!isDemoMode()) throw new Error('Browser request storage is disabled outside demo mode.');
    localStorage.setItem(REQUESTS_KEY, JSON.stringify(requests));
  }

  function messageHtml(message, type) {
    if (!message) return '';
    var classes = type === 'error'
      ? 'border-rose-200 bg-rose-50 text-rose-800'
      : 'border-emerald-200 bg-emerald-50 text-emerald-800';
    return '<div class="mt-4 rounded-xl border p-3 text-xs" role="status">' +
      '<span class="' + classes + ' block rounded-lg px-3 py-2">' + escapeHtml(message) + '</span></div>';
  }

  function ensurePage(id) {
    var page = document.getElementById('tab-' + id + '-content');
    if (page) return page;
    page = document.createElement('section');
    page.id = 'tab-' + id + '-content';
    page.className = 'tab-content space-y-6 hidden';
    page.setAttribute('data-mt-frontend-page', id);
    main.appendChild(page);
    return page;
  }

  function createNavButton(id, label, icon, route) {
    var button = document.createElement('button');
    button.type = 'button';
    button.id = id;
    button.className = NAV_CLASS;
    button.innerHTML = '<i class="fa-solid ' + icon + ' w-5 text-center mr-3 text-base text-thryve-500" aria-hidden="true"></i>' +
      '<span>' + escapeHtml(label) + '</span>';
    button.onclick = function () {
      window.switchTab(route);
    };
    return button;
  }

  function setNavLabel(button, label, icon) {
    if (!button) return;
    button.className = NAV_CLASS;
    button.hidden = false;
    button.style.display = '';
    button.removeAttribute('data-modes');
    button.querySelectorAll('.ml-auto:not([data-mt-request-badge])').forEach(function (badge) {
      badge.remove();
    });
    var iconEl = button.querySelector('i');
    if (!iconEl) {
      iconEl = document.createElement('i');
      iconEl.setAttribute('aria-hidden', 'true');
      button.insertBefore(iconEl, button.firstChild);
    }
    iconEl.className = 'fa-solid ' + icon + ' w-5 text-center mr-3 text-base text-thryve-500';
    var labelEl = button.querySelector('span');
    if (!labelEl) {
      labelEl = document.createElement('span');
      button.appendChild(labelEl);
    }
    labelEl.textContent = label;
  }

  function pruneExcludedNavigation() {
    var excludedIds = ['nav-liveops', 'nav-creatives', 'nav-ecommerce', 'nav-chat', 'nav-messenger'];
    nav.querySelectorAll('.nav-item, button[onclick*="switchTab"], a').forEach(function (item) {
      var label = (item.textContent || '').replace(/\s+/g, ' ').trim();
      var id = item.id || '';
      if (excludedIds.indexOf(id) !== -1 || /^(mykatalk|messenger|chat)$/i.test(label) ||
          /^(live operations|creatives media|e-?commerce ops|e-?commerce)$/i.test(label)) {
        item.remove();
      }
    });
  }

  function ensureNavigation() {
    pruneExcludedNavigation();

    var requestButton = document.getElementById('nav-requests');
    if (!requestButton || !nav.contains(requestButton)) {
      requestButton = createNavButton('nav-requests', 'Request Hub', 'fa-file-signature', 'requests');
    } else {
      setNavLabel(requestButton, 'Request Hub', 'fa-file-signature');
      requestButton.onclick = function () {
        window.switchTab('requests');
      };
    }

    var profileButton = document.getElementById('nav-eprofile') || document.getElementById('nav-profile');
    if (!profileButton || !nav.contains(profileButton)) {
      profileButton = createNavButton('nav-eprofile', 'Profile', 'fa-id-card', 'eprofile');
    } else {
      profileButton.id = 'nav-eprofile';
      setNavLabel(profileButton, 'Profile', 'fa-id-card');
      profileButton.onclick = function () {
        window.switchTab('eprofile');
      };
    }

    var historyButton = document.getElementById('nav-history');
    if (!historyButton || !nav.contains(historyButton)) {
      historyButton = createNavButton('nav-history', 'History', 'fa-clock-rotate-left', 'history');
    }
    nav.insertBefore(requestButton, nav.querySelector('#nav-requests') || null);
    nav.insertBefore(profileButton, requestButton.nextSibling);
    nav.insertBefore(historyButton, profileButton.nextSibling);

    var managementHeading = nav.querySelector('[data-mt-frontend-heading="management"]');
    if (!managementHeading) {
      managementHeading = document.createElement('div');
      managementHeading.setAttribute('data-mt-frontend-heading', 'management');
      managementHeading.className = 'pt-4 px-3 pb-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider';
      managementHeading.textContent = 'Management';
    }
    managementHeading.hidden = !isManagement() && !canOpenManagementPage('reports');
    nav.appendChild(managementHeading);

    Object.keys(MANAGEMENT_PAGES).forEach(function (id) {
      var buttonId = 'nav-' + id;
      var button = document.getElementById(buttonId);
      if (!button || !nav.contains(button)) {
        button = createNavButton(buttonId, MANAGEMENT_PAGES[id], 'fa-chart-column', id);
      } else {
        setNavLabel(button, MANAGEMENT_PAGES[id], 'fa-chart-column');
      }
      button.hidden = !canOpenManagementPage(id);
      nav.appendChild(button);
    });

    nav.querySelectorAll('.nav-item').forEach(function (button) {
      var label = button.querySelector('span:not([data-mt-request-badge])');
      var accessibleName = label ? label.textContent.trim() : button.textContent.trim();
      if (accessibleName) {
        button.setAttribute('aria-label', accessibleName);
        button.setAttribute('title', accessibleName);
      }
    });
  }

  function addAccessNotice() {
    var notice = document.getElementById('mtFrontendAccessNotice');
    if (!notice) {
      notice = document.createElement('div');
      notice.id = 'mtFrontendAccessNotice';
      notice.className = 'hidden mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900';
      notice.setAttribute('role', 'status');
      main.insertBefore(notice, main.firstChild);
    }
    notice.textContent = 'Management pages are available to management accounts in this interface.';
    notice.classList.remove('hidden');
  }

  function fieldMarkup(field) {
    var required = field.required ? ' required aria-required="true"' : '';
    var min = field.min != null ? ' min="' + escapeHtml(field.min) + '"' : '';
    var step = field.step != null ? ' step="' + escapeHtml(field.step) + '"' : '';
    var controlClass = 'mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-thryve-500 focus:outline-none focus:ring-2 focus:ring-thryve-500/20';
    var label = '<span class="text-xs font-semibold text-slate-700">' + escapeHtml(field.label) +
      (field.required ? ' <span class="text-rose-600" aria-hidden="true">*</span><span class="sr-only"> required</span>' : '') +
      '</span>';
    var control;
    if (field.type === 'select') {
      control = '<select class="' + controlClass + '" name="' + escapeHtml(field.name) + '"' + required + '>' +
        '<option value="">Select ' + escapeHtml(field.label.toLowerCase()) + '</option>' +
        field.options.map(function (option) {
          return '<option value="' + escapeHtml(option) + '">' + escapeHtml(option) + '</option>';
        }).join('') + '</select>';
    } else if (field.type === 'textarea') {
      control = '<textarea class="' + controlClass + '" name="' + escapeHtml(field.name) + '" rows="3"' + required + '></textarea>';
    } else {
      control = '<input class="' + controlClass + '" type="' + escapeHtml(field.type || 'text') + '" name="' +
        escapeHtml(field.name) + '"' + min + step + required + '>';
    }
    return '<label class="block">' + label + control + '</label>';
  }

  function categoryFor(name) {
    return CATEGORY_DATA.find(function (category) {
      return category.name === name;
    }) || CATEGORY_DATA[0];
  }

  function requestCountLabel() {
    if (requestState.status === 'loading') return 'Loading requests…';
    if (requestState.status === 'error') return 'Request list unavailable';
    return requestState.requests.length + ' requests available';
  }

  function updateRequestCount() {
    var count = requestHost && requestHost.querySelector('[data-mt-request-count]');
    if (count) count.textContent = requestCountLabel();
  }

  function demoHistory(requests) {
    var grouped = {};
    requests.forEach(function (request) {
      grouped[request.id] = request.demoHistory;
    });
    return grouped;
  }

  async function refreshRequestData() {
    var sequence = ++requestLoadSequence;
    var ownerId = sessionUserId();
    requestState.status = 'loading';
    requestState.error = '';
    requestState.historyError = '';
    requestState.historyNotice = '';
    updateRequestCount();
    renderHistoryTable();

    try {
      var requests;
      var history = {};
      var historyError = '';
      if (isDemoMode()) {
        requests = visibleRequests(readRequests()).map(mapDemoRequest);
        history = demoHistory(requests);
      } else {
        requests = await loadProductionRequests();
        try {
          history = await loadProductionHistory(requests);
        } catch (error) {
          historyError = error.message || 'Request history could not be loaded.';
        }
      }
      if (sequence !== requestLoadSequence || ownerId !== sessionUserId()) return { ok: false, stale: true };
      requestState.requests = requests;
      requestState.historyByRequest = history;
      requestState.status = 'ready';
      requestState.historyError = historyError;
    } catch (error) {
      if (sequence !== requestLoadSequence || ownerId !== sessionUserId()) return { ok: false, stale: true };
      requestState.requests = [];
      requestState.historyByRequest = {};
      requestState.status = 'error';
      requestState.error = error.message || 'Requests could not be loaded.';
    }

    updateRequestCount();
    renderHistoryTable();
    updateRequestBadge(requestState.requests);
    return {
      ok: requestState.status === 'ready',
      error: requestState.error,
      historyError: requestState.historyError
    };
  }

  function renderRequestHub(feedback) {
    var currentCategory = categoryFor(SELECTED_CATEGORY);
    var demo = isDemoMode();
    var production = isSupabaseMode();
    var submissionMarkup = canSubmitRole(getRole())
      ? '<section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-labelledby="requestCategoryTitle">' +
        '<div class="mb-3 flex items-center justify-between gap-3"><h2 id="requestCategoryTitle" class="text-sm font-bold text-slate-900">1. Select request category</h2>' +
        '<span data-mt-request-count class="text-[10px] text-slate-500" aria-live="polite">' + escapeHtml(requestCountLabel()) + '</span></div>' +
        '<div class="grid grid-cols-2 gap-2 sm:grid-cols-4">' +
        CATEGORY_DATA.map(function (category) {
          var selected = category.name === currentCategory.name;
          return '<button type="button" class="rounded-xl border px-3 py-3 text-left text-xs font-semibold transition ' +
            (selected ? 'border-thryve-600 bg-thryve-50 text-thryve-900 shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:border-thryve-500') +
            '" data-request-category="' + escapeHtml(category.name) + '" aria-pressed="' + String(selected) + '">' +
            escapeHtml(category.name) + '</button>';
        }).join('') +
        '</div></section>' +
        '<section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-labelledby="requestFormTitle">' +
        '<div class="mb-4"><h2 id="requestFormTitle" class="text-sm font-bold text-slate-900">2. Request details</h2>' +
        '<p class="mt-1 text-[11px] text-slate-500">Fields marked <span class="font-bold text-rose-600">*</span> are required.</p></div>' +
        '<form id="mtFrontendRequestForm" novalidate>' +
          '<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">' + currentCategory.fields.map(fieldMarkup).join('') + '</div>' +
          '<div class="mt-5 flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">' +
            '<button type="button" id="mtRequestHistoryLink" class="text-left text-xs font-bold text-thryve-700 hover:underline">View request history</button>' +
            '<button type="submit" class="inline-flex items-center justify-center gap-2 rounded-xl bg-thryve-800 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-thryve-900 focus:outline-none focus:ring-2 focus:ring-thryve-500 focus:ring-offset-2">' +
            '<i class="fa-solid fa-paper-plane" aria-hidden="true"></i> Submit request</button>' +
          '</div>' +
        '</form></section>'
      : (getRole() === 'management'
        ? '<div class="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700">Review pending requests and recorded outcomes below.</div>'
        : '<div class="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700">Request submission is available to OIC, Independent Contractor and General Intern accounts. Use History to review requests.</div>');
    requestHost.innerHTML =
      '<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">' +
        '<div><h1 class="text-xl font-extrabold text-slate-900">' + (['independent_contractor', 'intern'].indexOf(getRole()) >= 0 ? 'My Requests & History' : 'Request Hub') + '</h1>' +
        '<p class="mt-1 text-xs text-slate-500">Choose a request type and complete its required details.</p></div>' +
        '<span class="inline-flex w-fit items-center gap-2 rounded-full border ' + (demo ? 'border-amber-200 bg-amber-50 text-amber-900' : production ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900') + ' px-3 py-1.5 text-[10px] font-bold">' +
        (demo ? '<i class="fa-solid fa-flask" aria-hidden="true"></i> Isolated demo data' : production ? '<i class="fa-solid fa-cloud" aria-hidden="true"></i> Request system' : 'Request service unavailable') + '</span></div>' +
      (getRole() === 'management' ? '' :
        '<div class="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900" role="note">' +
        (demo ? 'Demo requests are stored only in this browser and are separate from production records.' : production ? 'Requests are visible according to your account permissions.' : 'Secure request storage is unavailable. Requests cannot be submitted or loaded in this session.') +
        '</div>') +
      (requestState.error ? messageHtml('Requests could not be loaded: ' + requestState.error, 'error') : '') +
      (feedback ? messageHtml(feedback.text, feedback.type) : '') +
      submissionMarkup;

    requestHost.querySelectorAll('[data-request-category]').forEach(function (button) {
      button.addEventListener('click', function () {
        SELECTED_CATEGORY = button.getAttribute('data-request-category');
        renderRequestHub();
      });
    });
    var historyLink = requestHost.querySelector('#mtRequestHistoryLink');
    if (historyLink) {
      historyLink.addEventListener('click', function () {
        window.switchTab('history');
      });
    }
    var requestForm = requestHost.querySelector('#mtFrontendRequestForm');
    if (requestForm) requestForm.addEventListener('submit', submitRequest);
    updateRequestBadge(requestState.requests);
  }

  async function submitRequest(event) {
    event.preventDefault();
    var form = event.currentTarget;
    if (!form.reportValidity()) return;

    var category = categoryFor(SELECTED_CATEGORY);
    var fields = {};
    new FormData(form).forEach(function (value, key) {
      fields[key] = String(value).trim();
    });

    if (fields.startDate && fields.endDate && fields.endDate < fields.startDate) {
      renderRequestHub({ type: 'error', text: 'The leave end date must be on or after the start date.' });
      return;
    }

    var user = window.MTAuth && window.MTAuth.getUser();
    if (!user || !canSubmitRole(user.role)) {
      renderRequestHub({ type: 'error', text: 'Your account is not permitted to submit requests.' });
      return;
    }
    var button = form.querySelector('button[type="submit"]');
    if (requestActionPending) return;
    requestActionPending = true;
    if (button) button.disabled = true;
    try {
      var request;
      if (isDemoMode()) {
        var records = readRequests();
        var nextRequestNumber = records.reduce(function (highest, record) {
          var match = /^REQ-(\d{4})$/.exec(record.shortId || record.id || '');
          return match ? Math.max(highest, Number(match[1])) : highest;
        }, 0);
        request = {
          id: 'DEMO-' + Date.now().toString(36).toUpperCase(),
          shortId: 'REQ-' + String(nextRequestNumber + 1).padStart(4, '0'),
          category: category.name,
          subject: category.name,
          submittedAt: new Date().toISOString(),
          ownerId: user.id,
          ownerName: user.fullName || '',
          status: 'submitted',
          fields: fields,
          reviewedBy: null,
          reviewedAt: null,
          allocated: 0,
          history: []
        };
        records.unshift(request);
        saveRequests(records);
        request = mapDemoRequest(request);
      } else {
        request = await submitProductionRequest(user, category, fields);
      }
      renderRequestHub({ type: 'success', text: 'Request ' + request.id + ' was submitted.' });
      var refreshed = await refreshRequestData();
      if (!refreshed.ok && !refreshed.stale) {
        renderRequestHub({
          type: 'error',
          text: 'Request ' + request.id + ' was submitted, but the request list could not be refreshed: ' + refreshed.error
        });
      } else if (refreshed.historyError) {
        renderRequestHub({
          type: 'error',
          text: 'Request ' + request.id + ' was submitted, but request history could not be loaded: ' + refreshed.historyError
        });
      }
    } catch (error) {
      renderRequestHub({ type: 'error', text: 'The request was not submitted: ' + error.message });
    } finally {
      requestActionPending = false;
      if (button && button.isConnected) button.disabled = false;
    }
  }

  function updateRequestBadge(requests) {
    var button = document.getElementById('nav-requests');
    if (!button) return;
    var badge = button.querySelector('[data-mt-request-badge]');
    var pending = requests.filter(function (request) {
      return request.status === 'submitted';
    }).length;
    if (!pending) {
      if (badge) badge.remove();
      return;
    }
    if (!badge) {
      badge = document.createElement('span');
      badge.setAttribute('data-mt-request-badge', '');
      badge.className = 'ml-auto rounded-full border border-amber-500/30 bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-400';
      badge.setAttribute('aria-label', pending + ' submitted requests');
      button.appendChild(badge);
    }
    badge.textContent = String(pending);
    badge.setAttribute('aria-label', pending + ' submitted requests');
  }

  function setupHistoryPage() {
    historyHost.innerHTML =
      '<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">' +
        '<div><h1 class="text-xl font-extrabold text-slate-900">' + (['independent_contractor', 'intern'].indexOf(getRole()) >= 0 ? 'My Requests & History' : 'Request History') + '</h1>' +
        '<p class="mt-1 text-xs text-slate-500">Review request status, details and recorded status changes.</p></div>' +
        '<span class="inline-flex w-fit items-center gap-2 rounded-full border ' + (isDemoMode() ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900') + ' px-3 py-1.5 text-[10px] font-bold">' +
        (isDemoMode() ? 'Isolated demo history' : 'Request history') + '</span>' +
      '</div>' +
      '<section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">' +
        '<div class="grid grid-cols-1 gap-3 md:grid-cols-3">' +
          '<label class="block"><span class="text-xs font-semibold text-slate-700">Search requests</span>' +
            '<input id="mtHistorySearch" type="search" class="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" placeholder="ID, category, or details"></label>' +
          '<label class="block"><span class="text-xs font-semibold text-slate-700">Category</span>' +
            '<select id="mtHistoryCategory" class="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm">' +
              '<option value="">All categories</option>' + CATEGORY_DATA.map(function (category) {
                return '<option value="' + escapeHtml(category.name) + '">' + escapeHtml(category.name) + '</option>';
              }).join('') +
            '</select></label>' +
          '<label class="block"><span class="text-xs font-semibold text-slate-700">Status</span>' +
            '<select id="mtHistoryStatus" class="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm">' +
              '<option value="">All statuses</option>' + REQUEST_STATUSES.map(function (status) {
                var labels={submitted:'Submitted',under_review:'Under Review',approved:'Approved',rejected:'Rejected',cancelled:'Cancelled',draft:'Draft'};
                return '<option value="' + escapeHtml(status) + '">' + escapeHtml(labels[status]||status) + '</option>';
              }).join('') +
            '</select></label>' +
        '</div>' +
        '<div class="mt-4 overflow-x-auto rounded-xl border border-slate-200">' +
          '<table class="w-full min-w-[700px] text-left text-xs"><thead class="bg-slate-50 text-[10px] uppercase text-slate-500">' +
            '<tr><th class="p-3">Request ID</th><th class="p-3">Category</th><th class="p-3">Submission date</th><th class="p-3">Status</th><th class="p-3 text-right">Details</th></tr>' +
          '</thead><tbody id="mtHistoryRows" class="divide-y divide-slate-100"></tbody></table>' +
        '</div><div id="mtHistoryStorageError"></div>' +
      '</section>';

    historyHost.querySelector('#mtHistorySearch').addEventListener('input', function (event) {
      historyFilters.search = event.target.value.trim().toLowerCase();
      renderHistoryTable();
    });
    historyHost.querySelector('#mtHistoryCategory').addEventListener('change', function (event) {
      historyFilters.category = event.target.value;
      renderHistoryTable();
    });
    historyHost.querySelector('#mtHistoryStatus').addEventListener('change', function (event) {
      historyFilters.status = event.target.value;
      renderHistoryTable();
    });
    historyHost.querySelector('#mtHistoryRows').addEventListener('click', async function (event) {
      var cancel = event.target.closest('[data-cancel-request]');
      if (cancel) {
        if (!canCancelRole(getRole()) || requestActionPending) return;
        var cancelTarget = requestState.requests.find(function (item) {
          return item.id === cancel.getAttribute('data-cancel-request');
        });
        if (!cancelTarget || ['submitted', 'under_review'].indexOf(cancelTarget.status) === -1) {
          requestState.historyError = 'Only submitted or under-review requests can be cancelled.';
          renderHistoryTable();
          return;
        }
        if (!window.confirm('Cancel this request?')) return;
        var cancelUser = window.MTAuth && window.MTAuth.getUser();
        var cancelTimestamp = new Date().toISOString();
        requestActionPending = true;
        cancel.disabled = true;
        try {
          if (isDemoMode()) {
            var cancelRows = readRequests();
            var cancelDemoTarget = cancelRows.find(function (item) { return item.id === cancelTarget.id; });
            if (!cancelDemoTarget) throw new Error('The demo request was not found.');
            var previousStatus = cancelTarget.status;
            cancelDemoTarget.status = 'cancelled';
            cancelDemoTarget.reviewedBy = null;
            cancelDemoTarget.reviewedAt = null;
            cancelDemoTarget.updatedAt = cancelTimestamp;
            cancelDemoTarget.history = Array.isArray(cancelDemoTarget.history) ? cancelDemoTarget.history : [];
            cancelDemoTarget.history.push({
              id: 'DEMO-HISTORY-' + Date.now().toString(36).toUpperCase(),
              request_id: cancelDemoTarget.id,
              changed_by: cancelUser.id,
              from_status: previousStatus,
              to_status: 'cancelled',
              note: 'Cancelled by requester.',
              created_at: cancelTimestamp
            });
            saveRequests(cancelRows);
          } else {
            await cancelProductionRequest(cancelUser, cancelTarget, cancelTimestamp);
          }
          requestState.historyError = '';
          var cancelRefreshed = await refreshRequestData();
          if (!cancelRefreshed.ok && !cancelRefreshed.stale) {
            requestState.historyError = 'The cancellation was saved, but request data could not be refreshed: ' + cancelRefreshed.error;
          } else if (cancelRefreshed.ok) {
            requestState.historyNotice = 'The request was cancelled.';
          }
        } catch (error) {
          requestState.historyError = 'The request was not cancelled: ' + error.message;
        } finally {
          requestActionPending = false;
          renderHistoryTable();
        }
        return;
      }
      var review = event.target.closest('[data-review-status]');
      if (review) {
        if (!canReviewRole(getRole()) || requestActionPending) return;
        var target = requestState.requests.find(function (item) {
          return item.id === review.getAttribute('data-review-id');
        });
        if (!target) {
          requestState.historyError = 'The request could not be found in the current list. Refresh and try again.';
          renderHistoryTable();
          return;
        }
        var user = window.MTAuth && window.MTAuth.getUser();
        var nextStatus = review.getAttribute('data-review-status');
        var timestamp = new Date().toISOString();
        requestActionPending = true;
        review.disabled = true;
        try {
          if (isDemoMode()) {
            var all = readRequests();
            var demoTarget = all.find(function (item) { return item.id === target.id; });
            if (!demoTarget) throw new Error('The demo request was not found.');
            var update = buildReviewUpdate(user, target, nextStatus, timestamp);
            var previousStatus = target.status;
            demoTarget.status = update.status;
            demoTarget.reviewedBy = update.reviewed_by;
            demoTarget.reviewedAt = update.reviewed_at;
            demoTarget.updatedAt = update.updated_at;
            demoTarget.history = Array.isArray(demoTarget.history) ? demoTarget.history : [];
            demoTarget.history.push({
              id: 'DEMO-HISTORY-' + Date.now().toString(36).toUpperCase(),
              request_id: demoTarget.id,
              changed_by: user.id,
              from_status: previousStatus,
              to_status: update.status,
              note: null,
              created_at: timestamp
            });
            saveRequests(all);
          } else {
            await reviewProductionRequest(user, target, nextStatus, timestamp);
          }
          requestState.historyError = '';
          var refreshed = await refreshRequestData();
          if (!refreshed.ok && !refreshed.stale) {
            requestState.historyError = 'The review was saved, but request data could not be refreshed: ' + refreshed.error;
          } else if (refreshed.historyError) {
            requestState.historyError = 'The review was saved, but request history could not be refreshed: ' + refreshed.historyError;
          } else if (refreshed.ok) {
            requestState.historyNotice = 'The request review was saved.';
          }
        } catch (error) {
          requestState.historyError = 'The review was not saved: ' + error.message;
        } finally {
          requestActionPending = false;
          renderHistoryTable();
        }
        return;
      }
      var button = event.target.closest('[data-history-details]');
      if (!button) return;
      var id = button.getAttribute('data-history-details');
      expandedRequestId = expandedRequestId === id ? '' : id;
      renderHistoryTable();
    });
    renderHistoryTable();
  }

  function formatDate(value) {
    var date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Not available' : date.toLocaleString();
  }

  function historyNote(note) {
    return note == null || note === '' ? 'No history note was recorded.' : String(note);
  }

  function detailMarkup(request) {
    var category = categoryFor(request.category);
    var fieldLabels = {};
    category.fields.forEach(function (field) {
      fieldLabels[field.name] = field.label;
    });
    var fields = Object.keys(request.fields || {});
    if (!fields.length) {
      return '<p class="text-slate-500">No additional details were saved.</p>';
    }
    return '<dl class="grid grid-cols-1 gap-2 sm:grid-cols-2">' + fields.map(function (key) {
      return '<div><dt class="font-semibold text-slate-500">' + escapeHtml(fieldLabels[key] || key) +
        '</dt><dd class="mt-0.5 whitespace-pre-wrap break-words text-slate-800">' +
        escapeHtml(request.fields[key] == null || request.fields[key] === '' ? 'Not provided' : request.fields[key]) + '</dd></div>';
    }).join('') + '</dl>';
  }

  function renderHistoryTable() {
    if (!historyHost || !historyHost.querySelector('#mtHistoryRows')) return;
    var body = historyHost.querySelector('#mtHistoryRows');
    var errorBox = historyHost.querySelector('#mtHistoryStorageError');
    errorBox.innerHTML = requestState.historyError
    ? messageHtml(requestState.historyError, 'error')
    : requestState.historyNotice
      ? messageHtml(requestState.historyNotice, 'success')
      : '';
    if (requestState.status === 'loading' || requestState.status === 'idle') {
      body.innerHTML = '<tr><td colspan="5" class="p-6 text-center text-xs text-slate-500" role="status">Loading requests…</td></tr>';
      return;
    }
    if (requestState.status === 'error') {
      body.innerHTML = '<tr><td colspan="5" class="p-6 text-center text-xs text-rose-700">Requests could not be loaded.</td></tr>';
      return;
    }
    var requests = requestState.requests;
    var filtered = requests.filter(function (request) {
      var searchable = [request.id, request.subject, request.category, request.status, request.ownerId, request.reviewedBy]
        .concat(Object.keys(request.fields || {}).map(function (key) { return request.fields[key]; }))
        .join(' ').toLowerCase();
      return (!historyFilters.search || searchable.indexOf(historyFilters.search) !== -1) &&
        (!historyFilters.category || request.category === historyFilters.category) &&
        (!historyFilters.status || request.status === historyFilters.status);
    }).sort(function (a, b) {
      return String(b.submittedAt || '').localeCompare(String(a.submittedAt || ''));
    });

    if (!filtered.length) {
      var empty = requests.length
        ? 'No requests match the selected search and filters.'
        : 'No requests are available for this account.';
      body.innerHTML = '<tr><td colspan="5" class="p-8 text-center"><div class="mx-auto max-w-md">' +
        '<div class="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500"><i class="fa-regular fa-folder-open" aria-hidden="true"></i></div>' +
        '<p class="text-sm font-bold text-slate-700">Nothing to show</p><p class="mt-1 text-xs text-slate-500">' + escapeHtml(empty) + '</p>' +
        '</div></td></tr>';
      return;
    }

    body.innerHTML = filtered.map(function (request) {
      var expanded = expandedRequestId === request.id;
      var statusClass = request.status === 'approved'
        ? 'bg-emerald-100 text-emerald-800'
        : request.status === 'rejected'
          ? 'bg-rose-100 text-rose-800'
          : 'bg-amber-100 text-amber-800';
      var statusLabels={submitted:'Submitted',under_review:'Under Review',approved:'Approved',rejected:'Rejected',cancelled:'Cancelled',draft:'Draft'};
      var history = requestState.historyByRequest[request.id] || [];
      var historyMarkup = history.length
        ? '<ol class="mt-2 space-y-2">' + history.map(function (entry) {
          return '<li class="rounded-lg border border-slate-200 bg-white p-2">' +
            '<div class="font-semibold text-slate-700">' + escapeHtml(entry.from_status || 'Created') + ' → ' + escapeHtml(entry.to_status) + '</div>' +
            '<div class="mt-1 text-[10px] text-slate-500">' + escapeHtml(formatDate(entry.created_at)) +
            (entry.changed_by ? ' · Changed by ' + escapeHtml(entry.changed_by) : ' · Changed by system') + '</div>' +
            '<div class="mt-1 whitespace-pre-wrap">' + escapeHtml(historyNote(entry.note)) + '</div>' +
            '</li>';
        }).join('') + '</ol>'
        : '<p class="mt-2 text-slate-500">' + (requestState.historyError ? 'Request history is unavailable.' : 'No status changes are available.') + '</p>';
      return '<tr class="align-top">' +
        '<td class="p-3 font-mono font-bold text-slate-700">' + escapeHtml(request.shortId || request.id) + '</td>' +
        '<td class="p-3 font-semibold text-slate-800">' + escapeHtml(request.category) + '</td>' +
        '<td class="p-3 text-slate-600">' + escapeHtml(formatDate(request.submittedAt)) + '</td>' +
        '<td class="p-3"><span class="rounded-full px-2.5 py-1 text-[10px] font-bold ' + statusClass +
          '">' + escapeHtml(statusLabels[request.status]||request.status) + '</span>' +
          (request.reviewedBy ? '<div class="mt-1 text-[10px] text-slate-500">Reviewer: ' + escapeHtml(request.reviewedBy) +
            (request.reviewedAt ? '<br>' + escapeHtml(formatDate(request.reviewedAt)) : '') + '</div>' : '') + '</td>' +
        '<td class="p-3 text-right"><button type="button" class="rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-bold text-thryve-800 hover:bg-slate-50" data-history-details="' +
        escapeHtml(request.id) + '" aria-expanded="' + String(expanded) + '">' + (expanded ? 'Hide details' : 'View details') + '</button></td></tr>' +
        (expanded ? '<tr><td colspan="5" class="bg-slate-50 p-4 text-xs"><div class="mb-3 font-bold text-slate-800">Request details</div>' +
          '<p class="mb-3 text-slate-600">Requested by <span class="font-semibold">' + escapeHtml(request.ownerName || 'Account holder') + '</span></p>' +
          detailMarkup(request) +
          '<div class="mt-4 border-t border-slate-200 pt-3"><h3 class="font-bold text-slate-800">Status history</h3>' + historyMarkup + '</div>' +
          (canCancelRole(getRole()) && ['submitted','under_review'].indexOf(request.status) !== -1
            ? '<div class="mt-4 border-t border-slate-200 pt-3"><button type="button" data-cancel-request="' + escapeHtml(request.id) +
              '" class="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50">Cancel Request</button></div>'
            : '') +
          (canReviewRole(getRole()) ? '<div class="mt-4 flex flex-wrap gap-2 border-t border-slate-200 pt-3">' +
            [
              { status: 'approved', label: 'Approve' },
              { status: 'rejected', label: 'Reject' },
              { status: 'submitted', label: 'Reset to submitted' }
            ].map(function (action) {
              return '<button type="button" data-review-id="' + escapeHtml(request.id) + '" data-review-status="' + action.status +
                '" class="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-thryve-800 hover:bg-slate-100"' +
                (request.status === action.status ? ' disabled' : '') + '>' + action.label + '</button>';
            }).join('') + '</div>' : '') +
          '</td></tr>' : '');
    }).join('');
  }

  function setupTeamOverview() {
    var page = ensurePage('teamoverview');
    page.innerHTML =
      '<div><h1 class="text-xl font-extrabold text-slate-900">Team Overview</h1>' +
      '<p class="mt-1 text-xs text-slate-500">Management view of personnel and department records.</p></div>' +
      '<div class="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900" role="note">' +
      'Frontend-only view. No personnel records are loaded or inferred here.' +
      '</div>' +
      '<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">' +
        '<div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p class="text-[11px] font-semibold uppercase text-slate-500">Personnel records</p><p class="mt-2 text-2xl font-black text-slate-800">Not available</p><p class="mt-1 text-[10px] text-slate-500">Not available in this view</p></div>' +
        '<div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p class="text-[11px] font-semibold uppercase text-slate-500">Department information</p><p class="mt-2 text-2xl font-black text-slate-800">Not available</p><p class="mt-1 text-[10px] text-slate-500">Not available in this view</p></div>' +
        '<div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p class="text-[11px] font-semibold uppercase text-slate-500">Demo manpower requests</p><p id="mtTeamManpowerCount" class="mt-2 text-2xl font-black text-slate-800">0</p><p class="mt-1 text-[10px] text-slate-500">Saved only in this browser</p></div>' +
      '</div>' +
      '<section class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">' +
        '<div class="border-b border-slate-100 p-4"><h2 class="text-sm font-bold text-slate-900">Personnel overview</h2>' +
        '<p class="mt-1 text-[11px] text-slate-500">Name, department, position and status will appear when personnel data is available.</p></div>' +
        '<div class="overflow-x-auto"><table class="w-full min-w-[600px] text-left text-xs"><thead class="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th class="p-3">Personnel</th><th class="p-3">Department</th><th class="p-3">Position</th><th class="p-3">Status</th></tr></thead>' +
        '<tbody><tr><td colspan="4" class="p-8 text-center text-xs text-slate-500">No personnel data is available for this frontend view.</td></tr></tbody></table></div>' +
      '</section>';
    renderManagementPages();
  }

  function setupCertificatePage(type, id) {
    var page = ensurePage(id);
    var title = type + ' Reports';
    page.innerHTML =
      '<div><h1 class="text-xl font-extrabold text-slate-900">' + escapeHtml(title) + '</h1>' +
      '<p class="mt-1 text-xs text-slate-500">' + (type === 'COC' ? 'Certificate of Completion reporting.' : 'Certificate of Employment reporting.') + '</p></div>' +
      '<div class="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900" role="note">' +
      'Frontend-only report preview. No personnel records or certificate data are loaded.' +
      '</div>' +
      '<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">' +
        '<div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p class="text-[11px] font-semibold uppercase text-slate-500">Records shown</p><p class="mt-2 text-2xl font-black text-slate-800" data-report-count>0</p></div>' +
        '<div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p class="text-[11px] font-semibold uppercase text-slate-500">Report source</p><p class="mt-2 text-sm font-bold text-slate-800">Frontend preview</p></div>' +
        '<div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p class="text-[11px] font-semibold uppercase text-slate-500">Company records</p><p class="mt-2 text-sm font-bold text-slate-800">Not displayed</p></div>' +
      '</div>' +
      '<section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">' +
        '<div class="mb-4 grid grid-cols-1 gap-3 md:grid-cols-2">' +
          '<label><span class="text-xs font-semibold text-slate-700">Search reports</span><input type="search" data-report-search class="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" placeholder="Search report ID or status"></label>' +
          '<label><span class="text-xs font-semibold text-slate-700">Status</span><select data-report-status class="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"><option value="">All statuses</option><option>Pending</option><option>Ready</option><option>Completed</option></select></label>' +
        '</div>' +
        '<div class="overflow-x-auto rounded-xl border border-slate-200"><table class="w-full min-w-[620px] text-left text-xs"><thead class="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th class="p-3">Report ID</th><th class="p-3">Certificate</th><th class="p-3">Department</th><th class="p-3">Date</th><th class="p-3">Status</th></tr></thead>' +
        '<tbody data-report-rows></tbody></table></div>' +
      '</section>';
    var search = page.querySelector('[data-report-search]');
    var status = page.querySelector('[data-report-status]');
    var rows = page.querySelector('[data-report-rows]');
    function render() {
      var query = search.value.trim().toLowerCase();
      var statusFilter = status.value;
      var entries = [];
      var results = entries.filter(function (entry) {
        return (!query || (entry.id + ' ' + entry.status).toLowerCase().indexOf(query) !== -1) &&
          (!statusFilter || entry.status === statusFilter);
      });
      page.querySelector('[data-report-count]').textContent = String(results.length);
      rows.innerHTML = results.length
        ? results.map(function (entry) {
          return '<tr class="border-t border-slate-100"><td class="p-3 font-mono">' + escapeHtml(entry.id) +
            '</td><td class="p-3">' + escapeHtml(type) + '</td><td class="p-3">' + escapeHtml(entry.department || 'Not available') +
            '</td><td class="p-3">' + escapeHtml(entry.date || 'Not available') + '</td><td class="p-3">' + escapeHtml(entry.status) + '</td></tr>';
        }).join('')
        : '<tr><td colspan="5" class="p-8 text-center text-xs text-slate-500">No ' + escapeHtml(type) +
          ' report records match. This frontend preview contains no certificate records.</td></tr>';
    }
    search.addEventListener('input', render);
    status.addEventListener('change', render);
    render();
  }

  function setupManpowerPage() {
    manpowerHost = ensurePage('manpowerreports');
    manpowerHost.innerHTML =
      '<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">' +
        '<div><h1 class="text-xl font-extrabold text-slate-900">Manpower Reports</h1>' +
        '<p class="mt-1 text-xs text-slate-500">Review simulated requisitions and manage local allocation previews.</p></div>' +
        '<span class="inline-flex w-fit items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[10px] font-bold text-amber-900">Browser-only demo data</span></div>' +
      '<div class="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900" role="note">' +
      'Only Manpower Requisition forms submitted in this browser appear here. Allocation edits do not update a company system.' +
      '</div>' +
      '<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">' +
        '<div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p class="text-[10px] font-semibold uppercase text-slate-500">Requisitions</p><p id="mtManpowerRequestCount" class="mt-2 text-2xl font-black text-slate-800">0</p></div>' +
        '<div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p class="text-[10px] font-semibold uppercase text-slate-500">Personnel requested</p><p id="mtManpowerRequestedCount" class="mt-2 text-2xl font-black text-slate-800">0</p></div>' +
        '<div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p class="text-[10px] font-semibold uppercase text-slate-500">Allocated (demo)</p><p id="mtManpowerAllocatedCount" class="mt-2 text-2xl font-black text-slate-800">0</p></div>' +
        '<div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p class="text-[10px] font-semibold uppercase text-slate-500">Still requested</p><p id="mtManpowerOpenCount" class="mt-2 text-2xl font-black text-slate-800">0</p></div>' +
      '</div>' +
      '<div class="grid grid-cols-1 gap-4 xl:grid-cols-2">' +
        '<section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><h2 class="text-sm font-bold text-slate-900">Department breakdown</h2><div class="mt-3 overflow-x-auto"><table class="w-full text-left text-xs"><thead class="text-[10px] uppercase text-slate-500"><tr><th class="py-2">Department</th><th class="py-2">Positions</th><th class="py-2">Requested</th><th class="py-2">Allocated</th></tr></thead><tbody id="mtManpowerDepartmentRows"></tbody></table></div></section>' +
        '<section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><h2 class="text-sm font-bold text-slate-900">Position breakdown</h2><div class="mt-3 overflow-x-auto"><table class="w-full text-left text-xs"><thead class="text-[10px] uppercase text-slate-500"><tr><th class="py-2">Position</th><th class="py-2">Department</th><th class="py-2">Requested</th><th class="py-2">Allocated</th></tr></thead><tbody id="mtManpowerPositionRows"></tbody></table></div></section>' +
      '</div>' +
      '<section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><div class="mb-4"><h2 class="text-sm font-bold text-slate-900">Requisition and allocation</h2>' +
        '<p class="mt-1 text-[11px] text-slate-500">Set a local allocation count up to the number requested.</p></div>' +
        '<div class="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">' +
          '<label><span class="text-xs font-semibold text-slate-700">Search</span><input id="mtManpowerSearch" type="search" class="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" placeholder="Department, position, or request ID"></label>' +
          '<label><span class="text-xs font-semibold text-slate-700">Department</span><select id="mtManpowerDepartmentFilter" class="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"><option value="">All departments</option></select></label>' +
          '<label><span class="text-xs font-semibold text-slate-700">Position</span><select id="mtManpowerPositionFilter" class="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"><option value="">All positions</option></select></label>' +
        '</div>' +
        '<div id="mtManpowerFeedback"></div>' +
        '<div class="overflow-x-auto rounded-xl border border-slate-200"><table class="w-full min-w-[920px] text-left text-xs"><thead class="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th class="p-3">Request</th><th class="p-3">Department</th><th class="p-3">Position</th><th class="p-3">Requested</th><th class="p-3">Project / assignment</th><th class="p-3">Required date / duration</th><th class="p-3">Allocated</th><th class="p-3">Action</th></tr></thead><tbody id="mtManpowerRows"></tbody></table></div>' +
      '</section>';

    manpowerHost.querySelector('#mtManpowerSearch').addEventListener('input', function (event) {
      manpowerFilters.search = event.target.value.trim().toLowerCase();
      renderManpowerTables();
    });
    manpowerHost.querySelector('#mtManpowerDepartmentFilter').addEventListener('change', function (event) {
      manpowerFilters.department = event.target.value;
      renderManpowerTables();
    });
    manpowerHost.querySelector('#mtManpowerPositionFilter').addEventListener('change', function (event) {
      manpowerFilters.position = event.target.value;
      renderManpowerTables();
    });
    manpowerHost.querySelector('#mtManpowerRows').addEventListener('click', saveAllocation);
    renderManpowerTables();
  }

  function requestDepartment(request) {
    return String(request.fields.department || 'Not specified');
  }

  function requestPosition(request) {
    return String(request.fields.position || 'Not specified');
  }

  function renderGroupedRows(requests, type) {
    var groups = {};
    requests.forEach(function (request) {
      var key = type === 'department' ? requestDepartment(request) : requestPosition(request);
      var group = groups[key] || (groups[key] = { key: key, requested: 0, allocated: 0, departments: {}, positions: {} });
      group.requested += Number(request.fields.personnelCount) || 0;
      group.allocated += Number(request.allocated) || 0;
      group.departments[requestDepartment(request)] = true;
      group.positions[requestPosition(request)] = true;
    });
    var values = Object.keys(groups).map(function (key) { return groups[key]; });
    if (!values.length) {
      return '<tr><td colspan="4" class="py-4 text-center text-xs text-slate-500">No simulated manpower requests yet.</td></tr>';
    }
    return values.map(function (group) {
      return '<tr class="border-t border-slate-100"><td class="py-2 pr-2">' + escapeHtml(group.key) +
        '</td><td class="py-2 pr-2">' + escapeHtml(type === 'department' ? String(Object.keys(group.positions).length) : Object.keys(group.departments).join(', ')) +
        '</td><td class="py-2 pr-2">' + group.requested + '</td><td class="py-2">' + group.allocated + '</td></tr>';
    }).join('');
  }

  function renderManpowerTables() {
    if (!manpowerHost || !manpowerHost.querySelector('#mtManpowerRows')) return;
    var allRequests;
    try {
      allRequests = readRequests().filter(function (request) {
        return request.category === 'Manpower Requisition';
      });
      manpowerHost.querySelector('#mtManpowerFeedback').innerHTML = '';
    } catch (error) {
      allRequests = [];
      manpowerHost.querySelector('#mtManpowerFeedback').innerHTML = messageHtml('Saved manpower requests could not be read: ' + error.message, 'error');
    }
    var requested = allRequests.reduce(function (sum, request) {
      return sum + (Number(request.fields.personnelCount) || 0);
    }, 0);
    var allocated = allRequests.reduce(function (sum, request) {
      return sum + (Number(request.allocated) || 0);
    }, 0);
    manpowerHost.querySelector('#mtManpowerRequestCount').textContent = String(allRequests.length);
    manpowerHost.querySelector('#mtManpowerRequestedCount').textContent = String(requested);
    manpowerHost.querySelector('#mtManpowerAllocatedCount').textContent = String(allocated);
    manpowerHost.querySelector('#mtManpowerOpenCount').textContent = String(Math.max(requested - allocated, 0));
    var teamCount = document.getElementById('mtTeamManpowerCount');
    if (teamCount) teamCount.textContent = String(allRequests.length);

    manpowerHost.querySelector('#mtManpowerDepartmentRows').innerHTML = renderGroupedRows(allRequests, 'department');
    manpowerHost.querySelector('#mtManpowerPositionRows').innerHTML = renderGroupedRows(allRequests, 'position');

    var departmentSelect = manpowerHost.querySelector('#mtManpowerDepartmentFilter');
    var positionSelect = manpowerHost.querySelector('#mtManpowerPositionFilter');
    var departments = Array.from(new Set(allRequests.map(requestDepartment))).sort();
    var positions = Array.from(new Set(allRequests.map(requestPosition))).sort();
    departmentSelect.innerHTML = '<option value="">All departments</option>' + departments.map(function (value) {
      return '<option value="' + escapeHtml(value) + '">' + escapeHtml(value) + '</option>';
    }).join('');
    positionSelect.innerHTML = '<option value="">All positions</option>' + positions.map(function (value) {
      return '<option value="' + escapeHtml(value) + '">' + escapeHtml(value) + '</option>';
    }).join('');
    departmentSelect.value = departments.indexOf(manpowerFilters.department) !== -1 ? manpowerFilters.department : '';
    positionSelect.value = positions.indexOf(manpowerFilters.position) !== -1 ? manpowerFilters.position : '';

    var query = manpowerFilters.search;
    var filtered = allRequests.filter(function (request) {
      var searchable = [request.id, requestDepartment(request), requestPosition(request), request.fields.projectAssignment || '']
        .join(' ').toLowerCase();
      return (!query || searchable.indexOf(query) !== -1) &&
        (!manpowerFilters.department || requestDepartment(request) === manpowerFilters.department) &&
        (!manpowerFilters.position || requestPosition(request) === manpowerFilters.position);
    });
    var body = manpowerHost.querySelector('#mtManpowerRows');
    if (!filtered.length) {
      body.innerHTML = '<tr><td colspan="8" class="p-8 text-center text-xs text-slate-500">' +
        (allRequests.length ? 'No requisitions match the selected search and filters.' : 'No simulated manpower requisitions yet. Submit a Manpower Requisition in Request Hub to preview this report.') +
        '</td></tr>';
      return;
    }
    body.innerHTML = filtered.map(function (request) {
      var details = request.fields;
      var count = Number(details.personnelCount) || 0;
      var dateDuration = [details.requiredDate, details.duration].filter(Boolean).join(' / ') || 'Not available';
      return '<tr class="border-t border-slate-100 align-top">' +
        '<td class="p-3 font-mono font-bold">' + escapeHtml(request.shortId || 'REQS-' + String(request.id || '').slice(0, 8)) + '</td>' +
        '<td class="p-3">' + escapeHtml(requestDepartment(request)) + '</td>' +
        '<td class="p-3">' + escapeHtml(requestPosition(request)) + '</td>' +
        '<td class="p-3">' + count + '</td>' +
        '<td class="p-3">' + escapeHtml(details.projectAssignment || 'Not provided') + '</td>' +
        '<td class="p-3">' + escapeHtml(dateDuration) + '</td>' +
        '<td class="p-3"><input type="number" min="0" max="' + count + '" step="1" value="' + (Number(request.allocated) || 0) +
        '" aria-label="Allocated personnel for ' + escapeHtml(request.id) + '" data-allocation-count class="w-20 rounded-lg border border-slate-200 px-2 py-1.5"></td>' +
        '<td class="p-3"><button type="button" data-save-allocation="' + escapeHtml(request.id) +
        '" class="rounded-lg bg-thryve-800 px-3 py-1.5 text-[10px] font-bold text-white hover:bg-thryve-900">Save allocation</button></td></tr>';
    }).join('');
  }

  function saveAllocation(event) {
    var button = event.target.closest('[data-save-allocation]');
    if (!button) return;
    var row = button.closest('tr');
    var input = row.querySelector('[data-allocation-count]');
    var count = Number(input.value);
    var max = Number(input.max);
    var feedback = manpowerHost.querySelector('#mtManpowerFeedback');
    if (!Number.isInteger(count) || count < 0 || count > max) {
      feedback.innerHTML = messageHtml('Enter a whole-number allocation from 0 to ' + max + '.', 'error');
      input.focus();
      return;
    }
    try {
      var requests = readRequests();
      var request = requests.find(function (item) {
        return item.id === button.getAttribute('data-save-allocation');
      });
      if (!request) throw new Error('The requisition was not found in local demo history.');
      request.allocated = count;
      saveRequests(requests);
      feedback.innerHTML = messageHtml('Allocation saved in this browser only.', 'success');
      renderManpowerTables();
      renderHistoryTable();
    } catch (error) {
      feedback.innerHTML = messageHtml('The allocation was not saved: ' + error.message, 'error');
    }
  }

  function renderManagementPages() {
    var teamCount = document.getElementById('mtTeamManpowerCount');
    if (!teamCount) return;
    try {
      teamCount.textContent = String(readRequests().filter(function (request) {
        return request.category === 'Manpower Requisition';
      }).length);
    } catch (error) {
      teamCount.textContent = 'Not available';
    }
    renderManpowerTables();
  }

  function updateBreadcrumb(id) {
    var titles = {
      eprofile: 'Profile',
      requests: 'Request Hub',
      history: 'History',
      teamoverview: MANAGEMENT_PAGES.teamoverview,
      reports: MANAGEMENT_PAGES.reports,
      cocreports: MANAGEMENT_PAGES.reports,
      coereports: MANAGEMENT_PAGES.reports,
      manpowerreports: MANAGEMENT_PAGES.reports
    };
    if (getRole() === 'independent_contractor') {
      titles.eprofile = 'My Profile';
      titles.requests = 'My Requests & History';
      titles.history = 'My Requests & History';
    }
    var breadcrumb = document.getElementById('currentBreadcrumb');
    if (breadcrumb && titles[id]) breadcrumb.textContent = titles[id];
  }

  function hookNavigation() {
    if (window.__mtFrontendOptimizationSwitch) return;
    window.__mtFrontendOptimizationSwitch = true;
    var previousSwitchTab = window.switchTab;
    window.switchTab = function (id) {
      var target = id === 'profile' ? 'eprofile' : id;
      if (id === 'cocreports' || id === 'coereports' || id === 'manpowerreports') target = 'reports';
      if (Object.prototype.hasOwnProperty.call(MANAGEMENT_PAGES, target) && !canOpenManagementPage(target)) {
        addAccessNotice();
        return;
      }
      if (typeof previousSwitchTab === 'function') {
        previousSwitchTab(target);
      } else {
        document.querySelectorAll('.tab-content').forEach(function (page) {
          page.classList.add('hidden');
        });
        var targetPage = document.getElementById('tab-' + target + '-content');
        if (targetPage) targetPage.classList.remove('hidden');
      }
      updateBreadcrumb(target);
      var notice = document.getElementById('mtFrontendAccessNotice');
      if (notice) notice.classList.add('hidden');
      if (target === 'requests' || target === 'history') refreshRequestData();
    };

    if (typeof window.rebuildSidebar === 'function' && !window.__mtFrontendOptimizationSidebar) {
      window.__mtFrontendOptimizationSidebar = true;
      var previousRebuildSidebar = window.rebuildSidebar;
      window.rebuildSidebar = function () {
        var result = previousRebuildSidebar.apply(this, arguments);
        ensureNavigation();
        return result;
      };
    }
  }

  function boot() {
    main = document.querySelector('main');
    nav = document.querySelector('aside nav');
    if (!main || !nav) {
      throw new Error('The M-Thryve main area and sidebar navigation are required.');
    }

    requestHost = ensurePage('requests');
    ensurePage('eprofile');
    historyHost = ensurePage('history');
    setupTeamOverview();
    setupCertificatePage('COC', 'cocreports');
    setupCertificatePage('COE', 'coereports');
    setupManpowerPage();
    setupHistoryPage();
    renderRequestHub();
    ensureNavigation();
    hookNavigation();
    refreshRequestData();

    window.addEventListener('load', ensureNavigation, { once: true });

    if (typeof window.openRequestModal === 'function') {
      window.openRequestModal = function (type) {
        var aliases = { PTO: 'Leave of Absence', 'Half Day': 'Undertime', OT: 'Overtime', Payslip: 'Payroll Disputes' };
        var requested = aliases[type] || type;
        if (CATEGORY_DATA.some(function (category) { return category.name === requested; })) {
          SELECTED_CATEGORY = requested;
        }
        window.switchTab('requests');
        renderRequestHub();
      };
    }

    window.mtFrontendRequestCategories = CATEGORY_DATA.map(function (category) {
      return category.name;
    });
    window.mtFrontendRefresh = function () {
      renderRequestHub();
      return refreshRequestData();
    };
    window.mtFrontendSessionChanged = function () {
      historyFilters = { search: '', category: '', status: '' };
      expandedRequestId = '';
      requestState.requests = [];
      requestState.historyByRequest = {};
      requestState.status = 'idle';
      requestState.error = '';
      requestState.historyError = '';
      requestState.historyNotice = '';
      renderRequestHub();
      return refreshRequestData();
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
