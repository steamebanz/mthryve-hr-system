(function (window) {
  'use strict';

  var VIEW_ROLES = ['management', 'hr_admin', 'hr_intern'];
  var sequence = 0;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function currentUser() {
    var auth = window.MTAuth;
    var user = auth && typeof auth.getUser === 'function' ? auth.getUser() : null;
    return user && user.status === 'active' ? user : null;
  }

  function canView(user) {
    return !!user && VIEW_ROLES.indexOf(user.role) !== -1;
  }

  function canEdit(user, profile) {
    return !!user && (
      user.role === 'management' ||
      (user.role === 'hr_admin' && profile.role !== 'management' && profile.id !== user.id)
    );
  }

  function dataService() {
    if (!window.MTDataService) throw new Error('The centralized personnel data service is unavailable.');
    return window.MTDataService;
  }

  function departmentName(profile) {
    var relation = profile.departments;
    if (Array.isArray(relation)) return relation[0] && relation[0].name || '';
    return relation && relation.name || '';
  }

  function profileName(profile) {
    return typeof profile.personnel_full_name === 'string' && profile.personnel_full_name.trim()
      ? profile.personnel_full_name.trim()
      : typeof profile.full_name === 'string' && profile.full_name.trim()
        ? profile.full_name.trim()
        : typeof profile.fullName === 'string' && profile.fullName.trim()
          ? profile.fullName.trim()
          : '';
  }

  function roleName(role) {
    var labels = {
      management: 'Management',
      hr_admin: 'HR Admin',
      hr_intern: 'HR Intern',
      oic: 'OIC',
      independent_contractor: 'Independent Contractor',
      intern: 'General Intern'
    };
    return labels[role] || role || 'Unverified';
  }

  function feedback(message, error) {
    return '<p class="text-xs ' + (error ? 'text-rose-700' : 'text-emerald-700') +
      '" role="' + (error ? 'alert' : 'status') + '">' + escapeHtml(message) + '</p>';
  }

  function requestIsCurrent(container, request, user) {
    var active = currentUser();
    return container.getAttribute('data-personnel-request') === String(request) &&
      container.isConnected !== false && active && active.id === user.id && active.role === user.role;
  }

  async function loadProfiles(user) {
    var result = await dataService().select('profiles', {
      columns: 'id,email,full_name,role,status,department_id,position,created_at,departments(name)',
      order: { column: 'full_name', ascending: true }
    });
    if (!result || !Array.isArray(result.data)) throw new Error('The personnel profile query returned an invalid response.');
    var profiles = result.data;
    var missingNames = profiles.filter(function (profile) { return !profileName(profile); })
      .map(function (profile) { return profile.id; }).filter(Boolean);
    if (!missingNames.length) return profiles;
    var personnel = await dataService().select('personnel', {
      columns: 'id,profile_id,details',
      filters: [{ column: 'profile_id', operator: 'in', value: missingNames }],
      order: { column: 'id', ascending: true }
    });
    if (!personnel || !Array.isArray(personnel.data)) {
      throw new Error('The linked personnel records returned an invalid response.');
    }
    var names = new Map();
    personnel.data.forEach(function (row) {
      var id = row && row.profile_id != null ? String(row.profile_id) : '';
      var name = row && row.details && typeof row.details.full_name === 'string'
        ? row.details.full_name.trim()
        : '';
      if (!id || !name) return;
      if (!names.has(id)) names.set(id, new Set());
      names.get(id).add(name);
    });
    return profiles.map(function (profile) {
      var matches = names.get(String(profile.id));
      return matches && matches.size === 1
        ? Object.assign({}, profile, { personnel_full_name: Array.from(matches)[0] })
        : profile;
    });
  }

  function renderRows(profiles, user, query, status) {
    var filtered = profiles.filter(function (profile) {
      var values = [
        profileName(profile), profile.email, roleName(profile.role), departmentName(profile),
        profile.position, profile.status
      ].join(' ').toLowerCase();
      return (!query || values.indexOf(query) !== -1) &&
        (status === 'all' || profile.status === status);
    });
    if (!filtered.length) return '<tr><td colspan="7" class="py-4 text-center text-xs text-slate-500">No authorized personnel match this search.</td></tr>';
    return filtered.map(function (profile) {
      var editable = canEdit(user, profile);
      return '<tr class="border-t border-slate-100">' +
        '<td class="py-2 font-semibold">' + escapeHtml(profileName(profile) || 'Name unavailable') + '</td>' +
        '<td>' + escapeHtml(profile.email || '—') + '</td>' +
        '<td>' + escapeHtml(roleName(profile.role)) + '</td>' +
        '<td>' + escapeHtml(departmentName(profile) || '—') + '</td>' +
        '<td>' + escapeHtml(profile.position || '—') + '</td>' +
        '<td>' + escapeHtml(profile.status || 'Unverified') + '</td>' +
        '<td class="whitespace-nowrap"><button type="button" class="secondary" data-personnel-view="' + escapeHtml(profile.id) + '">View</button>' +
        (editable ? ' <button type="button" class="primary create-action" data-personnel-edit="' + escapeHtml(profile.id) + '">Edit</button>' : '') +
        '</td></tr>';
    }).join('');
  }

  function closeModal() {
    var root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
  }

  function showDetails(profile, editable, container) {
    var root = document.getElementById('modal-root');
    if (!root) return;
    root.innerHTML = '<div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="personnel-detail-title">' +
      '<section class="modal personnel-management-modal"><header class="modal-head"><h2 id="personnel-detail-title">Personnel Details</h2>' +
      '<button type="button" class="icon-button" data-personnel-close aria-label="Close">×</button></header>' +
      '<div class="modal-body"><div class="field-grid">' +
      '<label class="field">Full Name<span>' + escapeHtml(profileName(profile) || 'Name unavailable') + '</span></label>' +
      '<label class="field">Email<span>' + escapeHtml(profile.email || '—') + '</span></label>' +
      '<label class="field">Role<span>' + escapeHtml(roleName(profile.role)) + '</span></label>' +
      '<label class="field">Account Status<span>' + escapeHtml(profile.status || 'Unverified') + '</span></label>' +
      '<label class="field">Department<span>' + escapeHtml(departmentName(profile) || '—') + '</span></label>' +
      '<label class="field">Position<span>' + escapeHtml(profile.position || '—') + '</span></label></div>' +
      '<div class="mt-4"><h3 class="font-bold text-sm">Personal Details</h3><div data-personnel-profile-details>' +
      '<p class="muted" role="status">Loading personal details...</p></div></div>' +
      '<div class="modal-actions"><button type="button" class="secondary" data-personnel-close>Close</button>' +
      (editable ? '<button type="button" class="primary create-action" data-personnel-edit-modal>Edit Personnel</button>' : '') +
      '</div></div></section></div>';
    root.querySelectorAll('[data-personnel-close]').forEach(function (button) { button.onclick = closeModal; });
    var details = root.querySelector('[data-personnel-profile-details]');
    if (window.MTProfileRecords && details) window.MTProfileRecords.renderDetails(details, profile.id);
    var edit = root.querySelector('[data-personnel-edit-modal]');
    if (edit) edit.onclick = function () { closeModal(); openEditor(profile, container); };
  }

  async function openEditor(profile, container) {
    var user = currentUser();
    if (!canEdit(user, profile)) return;
    var root = document.getElementById('modal-root');
    if (!root) return;
    root.innerHTML = '<div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="personnel-editor-title">' +
      '<section class="modal personnel-management-modal"><header class="modal-head"><h2 id="personnel-editor-title">Edit Personnel</h2>' +
      '<button type="button" class="icon-button" data-personnel-close aria-label="Close">×</button></header>' +
      '<div class="modal-body"><p class="muted" role="status">Loading department options...</p></div></section></div>';
    root.querySelectorAll('[data-personnel-close]').forEach(function (button) { button.onclick = closeModal; });
    try {
      var result = await dataService().select('departments', {
        columns: 'id,name',
        order: { column: 'name', ascending: true }
      });
      var activeUser = currentUser();
      if (!activeUser || activeUser.id !== user.id || activeUser.role !== user.role || !canEdit(activeUser, profile)) {
        closeModal();
        return;
      }
      if (!result || !Array.isArray(result.data)) throw new Error('The department query returned an invalid response.');
      var departments = result.data.slice();
      var selectedDepartment = profile.department_id == null ? '' : String(profile.department_id);
      if (selectedDepartment && !departments.some(function (item) { return String(item.id) === selectedDepartment; })) {
        departments.unshift({ id: profile.department_id, name: departmentName(profile) || 'Current department' });
      }
      var options = '<option value="">No department</option>' + departments.map(function (department) {
        return '<option value="' + escapeHtml(department.id) + '"' +
          (String(department.id) === selectedDepartment ? ' selected' : '') + '>' +
          escapeHtml(department.name || 'Unnamed department') + '</option>';
      }).join('');
      root.querySelector('.modal-body').innerHTML = '<form data-personnel-form class="grid gap-3">' +
        '<label class="field">Full Name<input name="full_name" value="' + escapeHtml(profileName(profile)) + '" required></label>' +
        '<label class="field">Department<select name="department_id">' + options + '</select></label>' +
        '<label class="field">Position<input name="position" value="' + escapeHtml(profile.position || '') + '"></label>' +
        '<p class="text-xs text-slate-500">Role, email, and account status are protected and cannot be changed here.</p>' +
        '<div data-personnel-feedback></div><div class="modal-actions"><button type="button" class="secondary" data-personnel-close>Cancel</button>' +
        '<button type="submit" class="primary create-action">Save Changes</button></div></form>';
      root.querySelectorAll('[data-personnel-close]').forEach(function (button) { button.onclick = closeModal; });
      var form = root.querySelector('[data-personnel-form]');
      form.onsubmit = async function (event) {
        event.preventDefault();
        var current = currentUser();
        if (!canEdit(current, profile) || current.id !== user.id || current.role !== user.role) {
          root.querySelector('[data-personnel-feedback]').innerHTML = feedback('Your personnel access changed. Reload and try again.', true);
          return;
        }
        var fullName = form.elements.full_name.value.trim();
        if (!fullName) {
          root.querySelector('[data-personnel-feedback]').innerHTML = feedback('Full name is required.', true);
          return;
        }
        var submit = form.querySelector('button[type="submit"]');
        submit.disabled = true;
        root.querySelector('[data-personnel-feedback]').innerHTML = feedback('Saving personnel changes...', false);
        try {
          var saved = await dataService().accountManagement({
            action: 'update-personnel-profile',
            target_profile_id: profile.id,
            full_name: fullName,
            department_id: form.elements.department_id.value || null,
            position: form.elements.position.value.trim()
          });
          if (saved && saved.profile && saved.profile.id === user.id) {
            user.fullName = saved.profile.full_name || '';
            user.full_name = user.fullName;
            user.departmentId = saved.profile.department_id || '';
            user.department = form.elements.department_id.value
              ? form.elements.department_id.selectedOptions[0].textContent
              : '';
            user.dept = user.department;
            user.position = saved.profile.position || '';
          }
          closeModal();
          await render(container, { notice: 'Personnel changes saved.' });
        } catch (error) {
          root.querySelector('[data-personnel-feedback]').innerHTML =
            feedback('Could not save personnel changes: ' + (error && error.message || 'Please try again.'), true);
          submit.disabled = false;
        }
      };
    } catch (error) {
      var body = root.querySelector('.modal-body');
      if (body) body.innerHTML = feedback('Could not load departments: ' +
        (error && error.message || 'Please try again.'), true) +
        '<div class="modal-actions"><button type="button" class="secondary" data-personnel-close>Close</button></div>';
      root.querySelectorAll('[data-personnel-close]').forEach(function (button) { button.onclick = closeModal; });
    }
  }

  async function render(container, options) {
    options = options || {};
    if (!container) return;
    var user = currentUser();
    var request = ++sequence;
    container.setAttribute('data-personnel-request', String(request));
    if (!canView(user)) {
      container.innerHTML = '<p class="text-rose-700" role="alert">You are not authorized to view Personnel Management.</p>';
      return;
    }
    container.innerHTML = '<p class="muted" role="status">Loading authorized personnel...</p>';
    try {
      var profiles = await loadProfiles(user);
      if (!requestIsCurrent(container, request, user)) return;
      var statuses = Array.from(new Set(profiles.map(function (profile) { return profile.status; }).filter(Boolean)));
      container.innerHTML = (options.notice ? feedback(options.notice, false) : '') +
        '<div class="toolbar"><input type="search" data-personnel-search placeholder="Search name, email, role, department, position, or status">' +
        '<select data-personnel-status aria-label="Filter by account status"><option value="all">All statuses</option>' +
        statuses.map(function (status) {
          return '<option value="' + escapeHtml(status) + '">' + escapeHtml(status) + '</option>';
        }).join('') + '</select></div>' +
        '<div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th>Position</th><th>Status</th><th>Actions</th></tr></thead>' +
        '<tbody data-personnel-rows>' + renderRows(profiles, user, '', 'all') + '</tbody></table></div>';
      var search = container.querySelector('[data-personnel-search]');
      var status = container.querySelector('[data-personnel-status]');
      var rows = container.querySelector('[data-personnel-rows]');
      var refreshRows = function () {
        if (!requestIsCurrent(container, request, user)) return;
        rows.innerHTML = renderRows(profiles, user, search.value.trim().toLowerCase(), status.value);
      };
      search.oninput = refreshRows;
      status.onchange = refreshRows;
      container.onclick = function (event) {
        var view = event.target.closest('[data-personnel-view]');
        var edit = event.target.closest('[data-personnel-edit]');
        if (!view && !edit) return;
        var profile = profiles.find(function (item) { return item.id === (view || edit).dataset[view ? 'personnelView' : 'personnelEdit']; });
        var active = currentUser();
        if (!profile || !canView(active) || active.id !== user.id || active.role !== user.role) return;
        if (view) showDetails(profile, canEdit(active, profile), container);
        else openEditor(profile, container);
      };
    } catch (error) {
      if (!requestIsCurrent(container, request, user)) return;
      container.innerHTML = feedback('Could not load personnel: ' +
        (error && error.message || 'Please try again.'), true) +
        '<button type="button" class="primary create-action" data-personnel-retry>Retry</button>';
      var retry = container.querySelector('[data-personnel-retry]');
      if (retry) retry.onclick = function () { render(container, options); };
    }
  }

  window.MTPersonnelManagement = Object.freeze({ render: render });
})(window);
