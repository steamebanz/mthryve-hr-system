(function (window, document) {
  'use strict';

  var ROLE = 'oic';
  var ELIGIBLE_ROLES = ['intern', 'independent_contractor'];
  var sequence = 0;
  var productionHost = null;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function host() {
    return productionHost || document.getElementById('tab-assignedpersonnel-content');
  }

  function activeUser() {
    var user = window.MTAuth && window.MTAuth.getUser && window.MTAuth.getUser();
    return user && user.id && user.role === ROLE && user.status === 'active' ? user : null;
  }

  function requireSameUser(userId) {
    var user = activeUser();
    if (!user || user.id !== userId) throw new Error('The active session changed while assignments were loading.');
  }

  function dataService() {
    if (!window.MTDataService || typeof window.MTDataService.select !== 'function') {
      throw new Error('The authenticated data service is unavailable.');
    }
    return window.MTDataService;
  }

  function message(text, isError) {
    var target = host();
    if (!target) return;
    target.innerHTML = '<section class="rounded-2xl border border-slate-200 bg-white p-5">' +
      '<h1 class="text-xl font-extrabold text-slate-900">Assigned Personnel</h1>' +
      '<p class="mt-3 text-sm ' + (isError ? 'text-rose-700' : 'text-slate-500') +
      '" role="' + (isError ? 'alert' : 'status') + '">' + escapeHtml(text) + '</p>' +
      (isError ? '<button id="mtOicAssignedRetry" type="button" class="mt-3 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Retry</button>' : '') +
      '</section>';
    var retry = document.getElementById('mtOicAssignedRetry');
    if (retry) retry.onclick = render;
  }

  function renderRows(rows) {
    var target = host();
    if (!target) return;
    target.innerHTML = '<section class="rounded-2xl border border-slate-200 bg-white p-5">' +
      '<div class="mb-4"><h1 class="text-xl font-extrabold text-slate-900">Assigned Personnel</h1>' +
      '<p class="mt-1 text-xs text-slate-500">Active interns and independent contractors assigned to you.</p></div>' +
      (rows.length ? '<div class="grid gap-3 md:grid-cols-2">' + rows.map(function (profile) {
        return '<article class="rounded-xl border border-slate-200 p-4">' +
          '<h2 class="font-bold text-slate-900">' + escapeHtml(profile.full_name || 'Name unavailable') + '</h2>' +
          '<p class="mt-1 text-xs text-slate-600">' + escapeHtml(profile.position || 'Position unavailable') + '</p>' +
          '<p class="mt-2 text-xs text-slate-500">' + escapeHtml(profile.email || 'Email unavailable') + '</p>' +
          '<p class="mt-2 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">' +
          escapeHtml(profile.role === 'intern' ? 'Intern' : 'Independent Contractor') + '</p></article>';
      }).join('') + '</div>' :
        '<p class="rounded-xl bg-slate-50 p-4 text-sm text-slate-500" role="status">No active personnel are currently assigned to you.</p>') +
      '</section>';
  }

  async function load(expectedUserId) {
    var user = activeUser();
    if (!user) throw new Error('An active OIC account is required to view assigned personnel.');
    if (expectedUserId && user.id !== expectedUserId) {
      throw new Error('The active session changed before assignments were loaded.');
    }

    var assignmentsResult = await dataService().select('oic_personnel_assignments', {
      columns: 'oic_profile_id,personnel_profile_id,active',
      filters: [
        { column: 'oic_profile_id', value: user.id },
        { column: 'active', value: true }
      ]
    });
    requireSameUser(user.id);
    if (!assignmentsResult || !Array.isArray(assignmentsResult.data)) {
      throw new Error('The assignment query returned an invalid response.');
    }

    var profileIds = Array.from(new Set(assignmentsResult.data
      .filter(function (assignment) {
        return assignment.oic_profile_id === user.id && assignment.active === true;
      })
      .map(function (assignment) { return assignment.personnel_profile_id; })
      .filter(Boolean)));
    if (!profileIds.length) return [];

    var profilesResult = await dataService().select('profiles', {
      columns: 'id,full_name,email,role,status,position',
      filters: [
        { column: 'id', operator: 'in', value: profileIds },
        { column: 'role', operator: 'in', value: ELIGIBLE_ROLES },
        { column: 'status', value: 'active' }
      ],
      order: { column: 'full_name' }
    });
    requireSameUser(user.id);
    if (!profilesResult || !Array.isArray(profilesResult.data)) {
      throw new Error('The assigned profile query returned an invalid response.');
    }

    return profilesResult.data.filter(function (profile) {
      return profileIds.indexOf(profile.id) >= 0 &&
        ELIGIBLE_ROLES.indexOf(profile.role) >= 0 &&
        profile.status === 'active';
    });
  }

  async function render() {
    var target = host();
    if (!target) return;
    var request = ++sequence;
    var owner = activeUser();
    message('Loading assigned personnel...', false);
    try {
      var rows = await load(owner && owner.id);
      var current = activeUser();
      if (request === sequence && owner && current && current.id === owner.id) renderRows(rows);
    } catch (error) {
      if (request === sequence) {
        console.error('[OIC Assigned Personnel] Unable to load assignments:', error);
        message(error && error.message ? error.message : 'Assigned personnel could not be loaded.', true);
      }
    }
  }

  function mount(target) {
    if (!target) return false;
    productionHost = target;
    render();
    return true;
  }

  function unmount(target) {
    if (!target || target === productionHost) {
      productionHost = null;
      sequence++;
    }
  }

  window.MTOICAssignedPersonnel = Object.freeze({
    render: render,
    load: load,
    mount: mount,
    unmount: unmount
  });
})(window, document);
