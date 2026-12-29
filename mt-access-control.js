/*
 * MThryve access control, login wiring and Profile page (loaded last).
 *
 * FRONTEND DEMONSTRATION ONLY. Every check here runs in the browser and can be bypassed by anyone with
 * developer tools. It is a usability layer, not a security boundary. Real enforcement must be done
 * server-side (Supabase Auth + Row Level Security). See README.txt / PROJECT-HANDOVER.md.
 */
(function () {
  'use strict';

  var Auth = window.MTAuth;
  if (!Auth) { console.error('[MT] mt-auth.js must load before mt-access-control.js'); return; }

  var DEFAULT_PAGE = 'eprofile';
  var ROUTES = {
    dashboard: '#/dashboard',
    eprofile: '#/profile',
    assignedpersonnel: '#/assigned-personnel',
    requests: '#/requests',
    history: '#/history',
    schedule: '#/schedule',
    hub: '#/announcements',
    documents: '#/documents',
    hr: '#/hr-admin',
    teamoverview: '#/team-overview',
    ojt: '#/ojt-information',
    manpowerats: '#/current-manpower',
    reports: '#/reports',
    timetracking: '#/time-tracking',
    finance: '#/finance',
    cocreports: '#/reports',
    coereports: '#/reports',
    manpowerreports: '#/reports'
  };
  var NAV_ITEMS = [
    { id: 'dashboard', label: 'Dashboard', icon: 'fa-house', group: 'main' },
    { id: 'eprofile', label: 'Profile', icon: 'fa-user', group: 'main' },
    { id: 'assignedpersonnel', label: 'Assigned Personnel', icon: 'fa-people-group', group: 'main' },
    { id: 'requests', label: 'Request Hub', icon: 'fa-inbox', group: 'main' },
    { id: 'history', label: 'History', icon: 'fa-clock-rotate-left', group: 'main' },
    { id: 'schedule', label: 'Event Calendar', icon: 'fa-calendar-days', group: 'main' },
    { id: 'hub', label: 'Announcements', icon: 'fa-bullhorn', group: 'main' },
    { id: 'documents', label: 'Contracts & Certificates', icon: 'fa-file-contract', group: 'main' },
    { id: 'hr', label: 'HR & Admin', icon: 'fa-users-gear', group: 'management' },
    { id: 'teamoverview', label: 'Team Overview', icon: 'fa-people-group', group: 'management' },
    { id: 'ojt', label: 'OJT Information', icon: 'fa-user-graduate', group: 'management' },
    { id: 'manpowerats', label: 'Current Manpower & ATS', icon: 'fa-briefcase', group: 'management' },
    { id: 'reports', label: 'Reports', icon: 'fa-chart-column', group: 'management' },
    { id: 'timetracking', label: 'Time Tracking & Footprints', icon: 'fa-clock', group: 'main' },
    { id: 'finance', label: 'Finance & Payslips', icon: 'fa-coins', group: 'main' }
  ];
  var LEGACY_ROLE = {
    management: { demo: 'management', mode: 'admin' },
    hr_admin: { demo: 'intern_admin', mode: 'admin' },
    hr_intern: { demo: 'intern_admin', mode: 'intern' },
    oic: { demo: 'oic', mode: 'admin' },
    independent_contractor: { demo: 'employee', mode: 'emp' },
    intern: { demo: 'intern', mode: 'intern' }
  };

  function $(id) { return document.getElementById(id); }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function slugToPage(hash) {
    for (var id in ROUTES) if (ROUTES[id] === hash) return id;
    return null;
  }
  function currentUser() { return Auth.getUser(); }

  /* ---------- legacy role keys (read by older layers) ---------- */
  function syncLegacyRole(user) {
    var map = user && LEGACY_ROLE[user.role];
    if (!map) return;
    try {
      localStorage.setItem('mt_demo_role', map.demo);
      localStorage.setItem('mt_mode', map.mode);
    } catch (e) { /* storage unavailable */ }
  }

  /* ---------- cleanup of removed UI ---------- */
  var REMOVED_SELECTORS = ['#mtBackBtn', '#mtMattFab', '#mtMattPanel', '#mtMsgBubbles', '#mtKatalkPopup', '#mtGlobalPost', '#modeSel'];
  function cleanup() {
    REMOVED_SELECTORS.forEach(function (selector) {
      document.querySelectorAll(selector).forEach(function (node) { node.remove(); });
    });
    ['tab-ai-content', 'tab-chat-content'].forEach(function (id) {
      var node = $(id);
      if (node) node.remove();
    });
    // Legacy add-ons create duplicate tab containers; keep the first of each id.
    var seen = {};
    document.querySelectorAll('.tab-content[id]').forEach(function (el) {
      if (seen[el.id]) el.remove(); else seen[el.id] = true;
    });
    var user = currentUser();
    if (user) {
      var management = user.role === 'management';
      ['resignQueue', 'reqDocsSection'].forEach(function (id) {
        var panel = $(id);
        if (panel) {
          panel.style.display = 'none';
          panel.setAttribute('aria-hidden', 'true');
        }
      });
    }
  }

  /* ---------- navigation ---------- */
  var navObserver = null;
  var navBusy = false;
  // Legacy add-ons clone #nav-home in their window "load" handlers; leave the nav alone until they ran.
  var loadDone = false;
  window.addEventListener('load', function () { loadDone = true; });

  function expectedNav(user) {
    var items = NAV_ITEMS.filter(function (item) { return Auth.canAccess(user.role, item.id); });
    if (user.role !== 'independent_contractor' && user.role !== 'intern') return items;

    var labels = user.role === 'intern' ? {
      eprofile: 'My Profile',
      ojt: 'My OJT Progress',
      timetracking: 'Time Tracking / Rendered Hours',
      documents: 'My Requirements & Documents',
      requests: 'My Requests & History',
      history: 'History',
      hub: 'Announcements & Notifications'
    } : {
      eprofile: 'My Profile',
      requests: 'My Requests & History',
      hub: 'Announcements & Notifications',
      documents: 'My Documents',
      timetracking: 'Time Tracking'
    };
    var order = user.role === 'intern' ?
      ['dashboard', 'eprofile', 'ojt', 'timetracking', 'documents', 'requests', 'history', 'hub'] :
      ['dashboard', 'eprofile', 'timetracking', 'documents', 'requests', 'hub'];
    return order.map(function (id) {
      var item = items.find(function (candidate) { return candidate.id === id; });
      return item ? Object.assign({}, item, { label: labels[id] || item.label }) : null;
    }).filter(Boolean);
  }

  function renderContractorDashboard() {
    var host = $('tab-dashboard-content');
    var user = currentUser();
    var contractor = user && user.role === 'independent_contractor';
    if (!host) return;
    if (!user || (!contractor && user.role !== 'intern') || user.status !== 'active') {
      host.innerHTML = '<p class="text-xs text-rose-700" role="alert">An active authorized account is required to view this dashboard.</p>';
      return;
    }

    var details = [];
    if (user.position) details.push(esc(user.position));
    if (user.email) details.push(esc(user.email));
    var links = contractor ? [
      { id: 'timetracking', label: 'Time Tracking', icon: 'fa-clock' },
      { id: 'documents', label: 'My Documents', icon: 'fa-file-contract' },
      { id: 'requests', label: 'My Requests & History', icon: 'fa-inbox' },
      { id: 'hub', label: 'Announcements & Notifications', icon: 'fa-bullhorn' }
    ] : [
      { id: 'ojt', label: 'My OJT Progress', icon: 'fa-user-graduate' },
      { id: 'timetracking', label: 'Time Tracking / Rendered Hours', icon: 'fa-clock' },
      { id: 'documents', label: 'My Requirements & Documents', icon: 'fa-file-lines' },
      { id: 'requests', label: 'My Requests & History', icon: 'fa-inbox' },
      { id: 'hub', label: 'Announcements & Notifications', icon: 'fa-bullhorn' }
    ];
    host.innerHTML = '<section class="rounded-2xl border border-slate-200 bg-white p-5">' +
      '<h1 class="text-xl font-extrabold text-slate-900">Dashboard</h1>' +
      '<p class="mt-2 text-sm text-slate-700">' +
      (user.fullName ? 'Welcome, ' + esc(user.fullName) + '.' :
        contractor ? 'Your Independent Contractor workspace.' : 'Your General Intern workspace.') + '</p>' +
      (details.length ? '<p class="mt-1 text-xs text-slate-500">' + details.join(' · ') + '</p>' : '') +
      '<h2 class="mt-6 mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">Workspace shortcuts</h2>' +
      '<div class="grid gap-3 sm:grid-cols-2">' + links.map(function (link) {
        return '<button type="button" data-contractor-route="' + link.id +
          '" class="flex items-center gap-3 rounded-xl border border-slate-200 p-4 text-left text-sm font-semibold text-slate-800 hover:border-emerald-500">' +
          '<i class="fa-solid ' + link.icon + ' text-emerald-700" aria-hidden="true"></i>' + esc(link.label) + '</button>';
      }).join('') + '</div></section>';
    host.querySelectorAll('[data-contractor-route]').forEach(function (button) {
      button.addEventListener('click', function () { window.switchTab(button.getAttribute('data-contractor-route')); });
    });
  }

  function navSignature(nav) {
    return Array.prototype.map.call(nav.children, function (child) { return child.id || child.getAttribute('data-mt-nav-heading') || '?'; }).join('|');
  }

  function renderNav() {
    var nav = document.querySelector('aside nav');
    var user = currentUser();
    if (!nav || !user || navBusy || !loadDone) return;
    var items = expectedNav(user);
    var expected = [];
    var lastGroup = '';
    items.forEach(function (item) {
      if (item.group !== lastGroup) { expected.push('h-' + item.group); lastGroup = item.group; }
      expected.push('nav-' + item.id);
    });
    if (navSignature(nav) === expected.join('|').replace(/h-/g, 'h-')) {
      var same = true;
      expected.forEach(function (key, index) {
        var child = nav.children[index];
        var childKey = child.id || ('h-' + child.getAttribute('data-mt-nav-heading'));
        if (childKey !== key) same = false;
      });
      if (same) return;
    }
    navBusy = true;
    if (navObserver) navObserver.disconnect();
    nav.innerHTML = '';
    lastGroup = '';
    items.forEach(function (item) {
      if (item.group !== lastGroup) {
        var heading = document.createElement('div');
        heading.setAttribute('data-mt-nav-heading', item.group);
        heading.className = 'px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-400/90';
        heading.textContent = item.group === 'main' ? 'Main Navigation' : 'Management';
        nav.appendChild(heading);
        lastGroup = item.group;
      }
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'nav-' + item.id;
      btn.setAttribute('aria-label', item.label);
      btn.title = item.label;
      btn.className = 'nav-item w-full flex items-center px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors hover:bg-thryve-800 hover:text-white text-slate-300';
      btn.innerHTML = '<i class="fa-solid ' + item.icon + ' w-5 text-center mr-3 text-base text-thryve-500" aria-hidden="true"></i><span>' + esc(item.label) + '</span>';
      btn.addEventListener('click', function () { window.switchTab(item.id); });
      nav.appendChild(btn);
    });
    navBusy = false;
    markActiveNav(activePage);
    observeNav();
  }

  function observeNav() {
    var nav = document.querySelector('aside nav');
    if (!nav) return;
    if (!navObserver) navObserver = new MutationObserver(function () { renderNav(); });
    navObserver.observe(nav, { childList: true });
  }

  var activePage = null;
  function markActiveNav(id) {
    document.querySelectorAll('aside nav .nav-item').forEach(function (btn) {
      var on = btn.id === 'nav-' + id;
      btn.className = 'nav-item w-full flex items-center px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ' +
        (on ? 'bg-thryve-800 text-white' : 'hover:bg-thryve-800 hover:text-white text-slate-300');
      if (on) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
    });
  }

  /* ---------- user info in header / sidebar ---------- */
  function initials(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }
  function syncUserInfo() {
    var user = currentUser();
    if (!user) return;
    if ($('userNameDisplay')) $('userNameDisplay').textContent = user.fullName;
    if ($('userRoleDisplay')) $('userRoleDisplay').textContent = Auth.roleLabel(user.role);
    if ($('userAvatar')) $('userAvatar').textContent = initials(user.fullName);
    if ($('workspaceRole')) $('workspaceRole').textContent = Auth.roleLabel(user.role);
  }

  /* ---------- access-denied notice ---------- */
  function showNotice(message) {
    var host = document.querySelector('main') || document.body;
    var notice = $('mtAccessNotice');
    if (!notice) {
      notice = document.createElement('div');
      notice.id = 'mtAccessNotice';
      notice.setAttribute('role', 'alert');
      notice.className = 'fixed top-4 left-1/2 -translate-x-1/2 z-[60] max-w-md rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 shadow-lg';
      document.body.appendChild(notice);
    }
    notice.textContent = message;
    notice.style.display = '';
    clearTimeout(showNotice.timer);
    showNotice.timer = setTimeout(function () { notice.style.display = 'none'; }, 5000);
    return host;
  }

  /* ---------- route guard ---------- */
  var innerSwitchTab = window.switchTab;
  var routing = false;

  function setHash(id) {
    var next = ROUTES[id];
    if (next && location.hash !== next) {
      try { history.replaceState(null, '', next); } catch (e) { location.hash = next; }
    }
  }

  function guardedSwitchTab(requested) {
    var user = currentUser();
    if (!user) { showLogin(); return; }
    if (requested === 'cocreports' || requested === 'coereports' || requested === 'manpowerreports') requested = 'reports';
    var id = requested === 'profile' || requested === 'home' || !requested ? DEFAULT_PAGE : requested;
    if (!Auth.canAccess(user.role, id)) {
      showNotice('Access denied: your role does not have permission to open that page.');
      id = DEFAULT_PAGE;
    }
    syncLegacyRole(user);
    if (id === 'hr') {
      if (window.MTHR && typeof window.MTHR.render === 'function') window.MTHR.render();
      else {
        var hrHost = $('tab-hr-content');
        if (hrHost) hrHost.innerHTML = '<p class="text-xs text-rose-700" role="alert">HR &amp; Admin could not be loaded. Refresh the page and try again.</p>';
      }
    }
    if (id === 'assignedpersonnel') {
      if (window.MTOICAssignedPersonnel && typeof window.MTOICAssignedPersonnel.render === 'function') {
        window.MTOICAssignedPersonnel.render();
      } else {
        var assignedHost = $('tab-assignedpersonnel-content');
        if (assignedHost) assignedHost.innerHTML = '<p class="text-xs text-rose-700" role="alert">Assigned Personnel could not be loaded. Refresh the page and try again.</p>';
      }
    }
    if (id === 'dashboard') renderContractorDashboard();
    if (typeof innerSwitchTab === 'function') {
      try { innerSwitchTab(id); } catch (error) { console.error('[MT] switchTab failed', error); }
    }
    activePage = id;
    // Some layers re-show content areas; make sure only the authorised page is visible.
    document.querySelectorAll('.tab-content').forEach(function (el) {
      var show = el.id === 'tab-' + id + '-content';
      el.classList.toggle('hidden', !show);
    });
    renderNav();
    markActiveNav(id);
    setHash(id);
    var crumb = $('currentBreadcrumb');
    var activeItem = expectedNav(user).find(function (item) { return item.id === id; });
    if (crumb && activeItem) crumb.textContent = activeItem.label;
    if (id === DEFAULT_PAGE) renderProfile();

    cleanup();
  }
  window.switchTab = guardedSwitchTab;

  function routeFromHash() {
    if (!currentUser() || routing) return;
    routing = true;
    var id = slugToPage(location.hash) || (location.hash ? null : DEFAULT_PAGE);
    if (id === null) {
      showNotice('Page not found. Showing your Profile.');
      id = DEFAULT_PAGE;
    }
    if (id !== activePage || !slugToPage(location.hash)) guardedSwitchTab(id);
    routing = false;
  }
  window.addEventListener('hashchange', routeFromHash);

  /* ---------- Profile ---------- */
  var profileObserver = null;
  var rendering = false;

  function isDemoMode() { return Auth.providerName() === 'demo'; }
  function profileKey(user) { return 'mt_profile_v2:' + user.id; }
  function readEdits(user) {
    if (!isDemoMode()) return {};
    try { return JSON.parse(localStorage.getItem(profileKey(user)) || '{}') || {}; } catch (e) { return {}; }
  }
  function writeEdits(user, edits) {
    if (!isDemoMode()) return false;
    try { localStorage.setItem(profileKey(user), JSON.stringify(edits)); return true; } catch (e) { return false; }
  }
  function hrRecord(user) {
    if (!isDemoMode() || !user.personId) return {};
    try {
      var all = JSON.parse(localStorage.getItem('mt_hr_records') || '{}') || {};
      return all[user.personId] || {};
    } catch (e) { return {}; }
  }
  function listOf(a, b) { return (Array.isArray(a) ? a : []).concat(Array.isArray(b) ? b : []); }

  function field(label, value) {
    return '<div class="rounded-xl bg-slate-50/70 p-3"><div class="text-[10px] font-bold uppercase tracking-wide text-slate-500">' + esc(label) +
      '</div><div class="mt-1 text-sm ' + (value ? 'font-semibold text-slate-800' : 'text-slate-400 italic') + '">' + (value ? esc(value) : 'Not provided') + '</div></div>';
  }
  function section(id, icon, title, body) {
    var tab = id === 'mtProfPersonal' ? 'overview' : id === 'mtProfRequirements' ? 'requirements' : id === 'mtProfContracts' ? 'records' : 'performance';
    var hidden = tab === 'overview' ? '' : ' hidden';
    return '<section id="' + id + '" data-profile-tab="' + tab + '" class="rounded-2xl bg-white p-5 shadow-sm' + hidden + '" aria-labelledby="' + id + 'Title">' +
      '<h3 id="' + id + 'Title" class="mb-3 flex items-center text-sm font-bold text-thryve-800"><i class="fa-solid ' + icon + ' mr-2 text-thryve-600" aria-hidden="true"></i>' + esc(title) + '</h3>' + body + '</section>';
  }
  function emptyState(text) {
    return '<p class="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">' + esc(text) + '</p>';
  }
  function itemLine(item, tone) {
    if (typeof item === 'string') item = { title: item };
    var title = item.title || item.name || item.reason || item.violation || 'Untitled record';
    var meta = [item.status, item.date || (item.at ? String(item.at).slice(0, 10) : ''), item.action, item.points != null ? item.points + ' pts' : '']
      .filter(Boolean).join(' · ');
    return '<li class="rounded-xl border border-slate-100 p-3 text-xs ' + (tone || '') + '"><div class="font-semibold text-slate-800">' + esc(title) + '</div>' +
      (item.details || item.description ? '<div class="mt-0.5 text-slate-600">' + esc(item.details || item.description) + '</div>' : '') +
      (meta ? '<div class="mt-0.5 text-[11px] text-slate-500">' + esc(meta) + '</div>' : '') + '</li>';
  }
  function listBlock(items, emptyText, tone) {
    return items.length ? '<ul class="space-y-2">' + items.map(function (i) { return itemLine(i, tone); }).join('') + '</ul>' : emptyState(emptyText);
  }

  function renderProfile() {
    var host = $('tab-eprofile-content');
    var user = currentUser();
    if (!host || !user || rendering) return;
    if (host.querySelector('[data-mt-profile="' + user.id + '"]')) return;
    rendering = true;
    if (profileObserver) profileObserver.disconnect();

    var demoMode = isDemoMode();
    var edits = readEdits(user);
    var hr = hrRecord(user);
    var email = edits.email != null ? edits.email : user.email;
    var profileName = edits.name != null ? edits.name : (typeof user.fullName === 'string' ? user.fullName.trim() : '');
    if (!profileName || (user.email && profileName.toLowerCase() === String(user.email).trim().toLowerCase())) profileName = 'Name unavailable';
    var contact = edits.contact != null ? edits.contact : user.contact;
    var statusLabels = { pending: 'Pending', active: 'Active', suspended: 'Suspended', inactive: 'Inactive' };
    var statusLabel = statusLabels[user.status] || 'Unverified';
    var contracts = listOf(user.contracts);
    var projects = listOf(user.projects);
    var merits = listOf(user.merits, hr.merits);
    var demerits = listOf(user.demerits, hr.demerits);
    var infractions = listOf(hr.infractions);
    var internProfile = user.role === 'intern';
    var profileEditForm = demoMode
      ? '<details id="mtProfileEditor"><summary class="mt-3 cursor-pointer text-xs font-bold text-thryve-800">Edit contact details</summary><form id="mtProfileForm" class="mt-4 grid gap-2 border-t border-slate-100 pt-4 sm:grid-cols-2" novalidate>' +
          '<label class="text-[11px] font-semibold text-slate-600 sm:col-span-2">Full Name<input name="name" type="text" value="' + esc(profileName === 'Name unavailable' ? '' : profileName) + '" required class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"></label>' +
          '<label class="text-[11px] font-semibold text-slate-600">Email<input name="email" type="email" value="' + esc(email) + '" class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"></label>' +
          '<label class="text-[11px] font-semibold text-slate-600">Contact number<input name="contact" type="tel" value="' + esc(contact) + '" class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"></label>' +
          '<label class="text-[11px] font-semibold text-slate-600">Birth date<input name="birthDate" type="date" value="' + esc(edits.birthDate || '') + '" class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"></label>' +
          '<label class="text-[11px] font-semibold text-slate-600 sm:col-span-2">Address<textarea name="address" rows="2" class="mt-1 w-full resize-none rounded-lg border border-slate-200 px-2.5 py-2 text-xs">' + esc(edits.address || '') + '</textarea></label>' +
          '<label class="text-[11px] font-semibold text-slate-600">Emergency contact name<input name="emergencyName" type="text" value="' + esc(edits.emergencyName || '') + '" required class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"></label>' +
          '<label class="text-[11px] font-semibold text-slate-600">Emergency relationship<input name="emergencyRelationship" type="text" value="' + esc(edits.emergencyRelationship || '') + '" required class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"></label>' +
          '<label class="text-[11px] font-semibold text-slate-600">Emergency contact number<input name="emergencyPhone" type="tel" value="' + esc(edits.emergencyPhone || '') + '" required class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"></label>' +
          '<div class="flex items-center gap-3 sm:col-span-2"><button type="submit" class="rounded-lg bg-thryve-800 px-3 py-2 text-xs font-bold text-white hover:bg-thryve-700">Save Changes</button>' +
          '<button type="button" id="mtProfileCancel" class="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700">Cancel</button>' +
          '<span id="mtProfileMsg" class="text-[11px] text-slate-500" role="status">Demo profile changes are saved on this device only.</span></div></form></details>'
      : '<p class="mt-4 border-t border-slate-100 pt-4 text-[11px] text-slate-500">Profile updates are managed by Management. Contact Management to request a change.</p>';
    if (!demoMode) {
      profileEditForm = '<p class="mt-4 border-t border-slate-100 pt-4 text-[11px] text-slate-500">Email, full name, department, position, role, and account status remain linked to your account profile.</p>';
    }

    host.innerHTML = '<div data-mt-profile="' + esc(user.id) + '" class="w-full min-w-0 space-y-5 p-1">' +
      '<div class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">' +
        '<div class="h-24 bg-gradient-to-r from-thryve-800 to-thryve-600"></div>' +
        '<div class="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">' +
          '<div class="-mt-14 flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-4 border-white bg-thryve-800 text-2xl font-bold text-white shadow">' + esc(initials(profileName)) + '</div>' +
          '<div class="min-w-0"><h2 data-profile-header-name class="truncate text-xl font-bold text-slate-900">' + esc(profileName) + '</h2>' +
          '<p class="text-xs text-slate-500">' + (user.position && user.position !== Auth.roleLabel(user.role) ? esc(user.position) + ' · ' : '') + '<span class="rounded-full bg-thryve-800 px-2 py-0.5 text-[10px] font-bold text-white">' + esc(Auth.roleLabel(user.role)) + '</span> <span class="rounded-full bg-thryve-50 px-2 py-0.5 text-[10px] font-bold text-thryve-800">' + esc(statusLabel) + '</span></p></div>' +
        '</div></div>' +
      '<div class="flex flex-wrap gap-1 border-b border-slate-100" role="tablist" aria-label="Profile sections">' +
        '<button type="button" class="mtProfileTab rounded-t-lg px-3 py-2 text-xs font-bold text-thryve-800 border-b-2 border-thryve-700" data-profile-tab="overview" role="tab" aria-selected="true">Overview</button>' +
        (internProfile ? '' : '<button type="button" class="mtProfileTab rounded-t-lg px-3 py-2 text-xs font-bold text-slate-500" data-profile-tab="requirements" role="tab" aria-selected="false">Requirements</button>') +
        (internProfile ? '' : '<button type="button" class="mtProfileTab rounded-t-lg px-3 py-2 text-xs font-bold text-slate-500" data-profile-tab="records" role="tab" aria-selected="false">Contracts & Records</button>') +
        (internProfile ? '' : '<button type="button" class="mtProfileTab rounded-t-lg px-3 py-2 text-xs font-bold text-slate-500" data-profile-tab="performance" role="tab" aria-selected="false">Merits & Demerits</button>') +
      '</div>' +
      '<div class="w-full space-y-5">' +
        section('mtProfPersonal', 'fa-id-card', 'Personal Information',
          '<div class="grid w-full gap-2 sm:grid-cols-2 xl:grid-cols-4">' + '<div data-profile-full-name class="rounded-xl bg-slate-50/70 p-3"><div class="text-[10px] font-bold uppercase tracking-wide text-slate-500">Full Name</div><div class="mt-1 text-sm font-semibold text-slate-800">' + esc(profileName) + '</div></div>' + '<div data-profile-email class="rounded-xl bg-slate-50/70 p-3"><div class="text-[10px] font-bold uppercase tracking-wide text-slate-500">Email Address</div><div class="mt-1 text-sm font-semibold text-slate-800">' + esc(email) + '</div></div>' + (demoMode ? field('Contact Information', contact) : '') +
          (demoMode ? field('Birth Date', edits.birthDate) + field('Address', edits.address) +
            field('Emergency Contact', [edits.emergencyName, edits.emergencyRelationship, edits.emergencyPhone].filter(Boolean).join(' · ')) : '') +
          field('Department', user.department) + field('Position', user.position) + field('Role', Auth.roleLabel(user.role)) +
          field('Account Status', statusLabel) + '</div>' +
          (demoMode ? '' : '<div id="mtProfileDetailsMount" class="mt-3"><p class="text-xs text-slate-500" role="status">Loading personal details...</p></div>') + profileEditForm) +
        (internProfile ? '' : section('mtProfRequirements', 'fa-list-check', 'Profile Requirements',
          demoMode
            ? emptyState('Profile requirements are not connected in demo mode.')
            : '<div id="mtProfileRequirementsMount"><p class="text-xs text-slate-500" role="status">Loading profile requirements...</p></div>')) +
        (internProfile ? '' : section('mtProfContracts', 'fa-file-contract', 'Contracts / Assigned Projects',
          demoMode
            ? '<h4 class="mb-2 text-[11px] font-bold uppercase text-slate-500">Contracts</h4>' + listBlock(contracts, 'No contract information is on record for your account.') +
              '<h4 class="mb-2 mt-4 text-[11px] font-bold uppercase text-slate-500">Assigned projects</h4>' + listBlock(projects, 'You have no assigned projects yet.')
            : emptyState('Contract and project data are not connected to the verified profile schema.'))) +
        (internProfile ? '' : section('mtProfMerits', 'fa-award', 'Merits',
          demoMode ? listBlock(merits, 'No merits, recognitions or achievements recorded yet.', 'bg-emerald-50/40') :
            emptyState('Merit records are not connected to the verified profile schema.'))) +
        (internProfile ? '' : section('mtProfDemerits', 'fa-triangle-exclamation', 'Demerits',
          demoMode ? listBlock(demerits.concat(infractions), 'No demerits or disciplinary records. Nothing to show.', 'bg-rose-50/40') :
            emptyState('Demerit records are not connected to the verified profile schema.'))) +
      '</div></div>';

    host.querySelectorAll('.mtProfileTab').forEach(function(tab){
      tab.addEventListener('click', function(){
        var selected=tab.dataset.profileTab;
        host.querySelectorAll('.mtProfileTab').forEach(function(candidate){
          var active=candidate===tab;
          candidate.classList.toggle('text-thryve-800',active);
          candidate.classList.toggle('border-b-2',active);
          candidate.classList.toggle('border-thryve-700',active);
          candidate.classList.toggle('text-slate-500',!active);
          candidate.setAttribute('aria-selected',active?'true':'false');
        });
        host.querySelectorAll('[data-profile-tab][id]').forEach(function(panel){
          panel.classList.toggle('hidden',panel.dataset.profileTab!==selected);
        });
      });
    });

    if (!demoMode) {
      if (window.MTProfileRecords) {
        window.MTProfileRecords.renderDetails($('mtProfileDetailsMount'), user.id);
        if (!internProfile) window.MTProfileRecords.renderRequirements($('mtProfileRequirementsMount'), user.id);
      } else {
        $('mtProfileDetailsMount').innerHTML = '<p class="text-xs text-rose-700" role="alert">Personal details are unavailable because the profile data service did not load.</p>';
        $('mtProfileRequirementsMount').innerHTML = '<p class="text-xs text-rose-700" role="alert">Requirements are unavailable because the profile data service did not load.</p>';
      }
    }

    var form = $('mtProfileForm');
    var cancelProfile = $('mtProfileCancel');
    if (form && cancelProfile) cancelProfile.addEventListener('click', function () {
      form.reset();
      $('mtProfileEditor').open = false;
    });
    if (form) form.addEventListener('submit', function (event) {
      event.preventDefault();
      var msg = $('mtProfileMsg');
      var nameValue = form.elements.name ? form.elements.name.value.trim() : '';
      if (!nameValue) {
        msg.textContent = 'Full Name is required.'; msg.className = 'text-[11px] text-rose-600'; return;
      }
      var emailValue = form.elements.email.value.trim();
      if (emailValue && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) {
        msg.textContent = 'Enter a valid email address.'; msg.className = 'text-[11px] text-rose-600'; return;
      }
      var requiredDemoValues = [
        form.elements.contact.value.trim(),
        form.elements.birthDate ? form.elements.birthDate.value : '',
        form.elements.address.value.trim(),
        form.elements.emergencyName.value.trim(),
        form.elements.emergencyRelationship.value.trim(),
        form.elements.emergencyPhone.value.trim()
      ];
      if (requiredDemoValues.some(function (value) { return !value; })) {
        msg.textContent = 'Complete contact, birth date, address and emergency contact fields.';
        msg.className = 'text-[11px] text-rose-600';
        return;
      }
      var saved = writeEdits(user, {
        name: nameValue,
        email: emailValue,
        contact: form.elements.contact.value.trim(),
        birthDate: form.elements.birthDate ? form.elements.birthDate.value : '',
        address: form.elements.address ? form.elements.address.value.trim() : '',
        emergencyName: form.elements.emergencyName ? form.elements.emergencyName.value.trim() : '',
        emergencyRelationship: form.elements.emergencyRelationship ? form.elements.emergencyRelationship.value.trim() : '',
        emergencyPhone: form.elements.emergencyPhone ? form.elements.emergencyPhone.value.trim() : ''
      });
      if (!saved) { msg.textContent = 'Could not save in this browser.'; msg.className = 'text-[11px] text-rose-600'; return; }
      user.fullName = nameValue;
      host.querySelector('[data-mt-profile]').remove();
      renderProfile();
    });

    rendering = false;
    if (!profileObserver) {
      profileObserver = new MutationObserver(function () {
        if (!host.querySelector('[data-mt-profile]') && currentUser()) setTimeout(renderProfile, 0);
      });
    }
    profileObserver.observe(host, { childList: true });
  }
  window.MTProfile = { render: renderProfile };

  /* ---------- login / session ---------- */
  function showLogin() {
    var app = $('appContainer');
    var auth = $('authContainer');
    if (app) app.style.display = 'none';
    if (auth) {
      auth.classList.remove('hidden', 'opacity-0', 'pointer-events-none');
      auth.style.display = '';
      auth.style.opacity = '';
      auth.style.pointerEvents = '';
    }
  }

  function enterApp() {
    if (typeof window.enterDemoLogin === 'function') window.enterDemoLogin();
    var app = $('appContainer');
    if (app) { app.style.display = ''; app.classList.remove('hidden'); }
    syncLegacyRole(currentUser());
    syncUserInfo();
    if (typeof window.mtFrontendSessionChanged === 'function') window.mtFrontendSessionChanged();
    renderNav();
    var id = slugToPage(location.hash);
    if (!id && location.hash) showNotice('Page not found. Showing your Profile.');
    guardedSwitchTab(id || DEFAULT_PAGE);
    syncUserInfo();
    setText('loginError', '');
  }

  function resetToLogin() {
    if (typeof window.mtFrontendSessionChanged === 'function') window.mtFrontendSessionChanged();
    activePage = null;
    if (profileObserver) profileObserver.disconnect();
    var host = $('tab-eprofile-content');
    if (host) host.innerHTML = '';
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
    var form = $('loginForm');
    if (form) form.reset();
    clearErrors();
    setLoading(false);
    showLogin();
  }

  window.mtLogout = function () {
    return Auth.signOut().then(function () {
      resetToLogin();
    }).catch(function () {
      setText('loginError', 'Sign-out could not be completed. Please try again.');
    });
  };

  function setText(id, text) {
    var el = $(id);
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('hidden', !text);
  }
  function clearErrors() {
    setText('loginError', ''); setText('loginUsernameError', ''); setText('loginPasswordError', '');
  }
  function setLoading(on) {
    var btn = $('loginSubmit');
    if (!btn) return;
    btn.disabled = on;
    btn.setAttribute('aria-busy', on ? 'true' : 'false');
    if ($('loginSubmitLabel')) $('loginSubmitLabel').textContent = on ? 'Signing in…' : 'Log in';
    if ($('loginSubmitIcon')) $('loginSubmitIcon').className = on ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-arrow-right';
    ['loginUsername', 'loginPassword'].forEach(function (id) { if ($(id)) $(id).disabled = on; });
  }

  function wireLogin() {
    var form = $('loginForm');
    if (!form) return;
    var demoMode = Auth.providerName() === 'demo';
    var identity = $('loginUsername');
    var identityLabel = $('loginIdentityLabel');
    var modeNotice = $('loginModeNotice');
    if (identity) {
      identity.type = demoMode ? 'text' : 'email';
      identity.autocomplete = demoMode ? 'username' : 'email';
    }
    if (identityLabel) identityLabel.textContent = demoMode ? 'Demo username' : 'Email address';
    if (modeNotice && demoMode) {
      modeNotice.textContent = 'Demo mode is enabled. Do not use real accounts or personnel data.';
      modeNotice.classList.remove('hidden');
    }
    var toggle = $('loginTogglePassword');
    if (toggle) toggle.addEventListener('click', function () {
      var input = $('loginPassword');
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      toggle.setAttribute('aria-pressed', show ? 'true' : 'false');
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      toggle.querySelector('i').className = show ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye';
    });
    var forgot = $('loginForgotPassword');
    if (forgot) {
      forgot.addEventListener('click', function () {
        clearErrors();
        if (demoMode) {
          setText('loginError', 'Password recovery is unavailable in demo mode.');
          return;
        }
        var email = identity ? identity.value.trim() : '';
        if (!email) {
          setText('loginError', 'Enter your email address first.');
          if (identity) identity.focus();
          return;
        }
        forgot.disabled = true;
        Auth.resetPassword(email).then(function (result) {
          setText('loginError', result && result.ok ? result.message : (result && result.error) || 'Password recovery could not be started.');
        }).catch(function () {
          setText('loginError', 'Password recovery is unavailable right now. Try again later.');
        }).then(function () { forgot.disabled = false; });
      });
    }
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if ($('loginSubmit').disabled) return;
      clearErrors();
      var username = $('loginUsername').value.trim();
      var password = $('loginPassword').value;
      var invalid = false;
      if (!username) { setText('loginUsernameError', demoMode ? 'Enter your demo username.' : 'Enter your email address.'); invalid = true; }
      else if (!demoMode && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username)) {
        setText('loginUsernameError', 'Enter a valid email address.'); invalid = true;
      }
      if (!password) { setText('loginPasswordError', 'Enter your password.'); invalid = true; }
      if (invalid) return;
      setLoading(true);
      Auth.signIn({ username: username, email: username, password: password }).then(function (result) {
        setLoading(false);
        if (!result || !result.ok) {
          setText('loginError', (result && result.error) || 'Sign-in failed. Please try again.');
          $('loginPassword').value = '';
          $('loginPassword').focus();
          return;
        }
        $('loginPassword').value = '';
        history.replaceState(null, '', location.pathname + location.search);
        enterApp();
      }).catch(function (error) {
        console.error('[MT] sign-in error', error);
        setLoading(false);
        setText('loginError', 'Sign-in is unavailable right now. Please try again.');
      });
    });
  }

  function boot() {
    cleanup();
    wireLogin();
    var removalObserver = new MutationObserver(function () {
      var user = currentUser();
      if (document.querySelector(REMOVED_SELECTORS.join(',')) ||
          (user && user.role !== 'management' && document.querySelector('#resignQueue, #reqDocsSection'))) cleanup();
    });
    removalObserver.observe(document.body, { childList: true, subtree: true });
    Auth.onAuthStateChange(function (state) {
      if (!state || !state.initialized || state.user) return;
      var app = $('appContainer');
      if (app && app.style.display !== 'none' && activePage) resetToLogin();
      if (state.error) setText('loginError', state.error);
    });
    showLogin();
    Auth.initialize().then(function (result) {
      if (result && result.ok && Auth.getSession()) {
        if (document.readyState === 'complete') enterApp();
        else window.addEventListener('load', function () { if (Auth.getSession()) setTimeout(enterApp, 0); });
      } else if (result && result.error) {
        setText('loginError', result.error);
      }
    }).catch(function () {
      setText('loginError', 'Sign-in is unavailable right now. Please try again later.');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  // Earlier layers run delayed initialisers; re-assert state once they settle.
  window.addEventListener('load', function () {
    setTimeout(function () {
      cleanup();
      if (currentUser()) { syncUserInfo(); renderNav(); renderProfile(); }
    }, 600);
  });
})();
