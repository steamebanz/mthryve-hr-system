(function (window) {
  'use strict';

  var HR_ROLES = ['management', 'hr_admin', 'hr_intern'];
  var REQUIREMENT_STATUSES = ['pending', 'submitted', 'approved', 'rejected'];
  var DETAIL_COLUMNS = 'profile_id,contact_number,birth_date,home_address,emergency_name,emergency_relationship,emergency_contact,updated_at';
  var REQUIREMENT_COLUMNS = 'id,profile_id,requirement_code,title,status,note,reviewed_by,reviewed_at,created_by,created_at,updated_at';
  var requestSequence = 0;
  var statusClasses = {
    pending: 'bg-amber-100 text-amber-800',
    submitted: 'bg-sky-100 text-sky-800',
    approved: 'bg-emerald-100 text-emerald-800',
    rejected: 'bg-rose-100 text-rose-800'
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function activeUser() {
    var auth = window.MTAuth;
    var user = auth && typeof auth.getUser === 'function' ? auth.getUser() : null;
    if (!user || user.status !== 'active') return null;
    return user;
  }

  function service() {
    if (window.MTAuth && window.MTAuth.providerName() === 'demo') {
      throw new Error('Profile records are not connected in demo mode.');
    }
    if (!window.MTDataService) throw new Error('The centralized profile data service is unavailable.');
    return window.MTDataService;
  }

  function canReadProfile(user, profileId) {
    return user && (user.id === profileId || HR_ROLES.indexOf(user.role) !== -1);
  }

  function canManageRequirements(user) {
    return !!user && HR_ROLES.indexOf(user.role) !== -1;
  }

  function createRequest(container, user) {
    var token = String(++requestSequence);
    container.setAttribute('data-mt-profile-record-request', token);
    return { token: token, userId: user.id, role: user.role };
  }

  function requestIsCurrent(container, request) {
    var user = activeUser();
    return container.getAttribute('data-mt-profile-record-request') === request.token &&
      user && user.id === request.userId && user.role === request.role &&
      !(typeof container.isConnected === 'boolean' && !container.isConnected);
  }

  function feedback(message, type) {
    var color = type === 'error' ? 'text-rose-700' : 'text-emerald-700';
    return '<p class="text-xs ' + color + '" role="' + (type === 'error' ? 'alert' : 'status') + '">' +
      escapeHtml(message) + '</p>';
  }

  function showFeedback(container, selector, message, type) {
    var target = container.querySelector(selector);
    if (target) target.innerHTML = feedback(message, type);
  }

  function formatDate(value) {
    if (!value) return 'Not provided';
    return String(value).slice(0, 10);
  }

  function detailsReadOnly(details) {
    if (!details) return '<p class="text-xs text-slate-500">No personal details are on file.</p>';
    var fields = [
      ['Contact number', details.contact_number],
      ['Birth date', formatDate(details.birth_date)],
      ['Home address', details.home_address],
      ['Emergency contact name', details.emergency_name],
      ['Emergency relationship', details.emergency_relationship],
      ['Emergency contact number', details.emergency_contact],
      ['Last updated', formatDate(details.updated_at)]
    ];
    return '<dl class="grid gap-2 sm:grid-cols-2">' + fields.map(function (item) {
      return '<div class="py-2"><dt class="text-[10px] font-bold uppercase tracking-wide text-slate-500">' +
        escapeHtml(item[0]) + '</dt><dd class="mt-1 text-sm ' + (item[1] ? 'font-semibold text-slate-800' : 'text-slate-400 italic') + '">' +
        escapeHtml(item[1] || 'Not provided') + '</dd></div>';
    }).join('') + '</dl>';
  }

  function detailsForm(details) {
    details = details || {};
    var user = activeUser();
    var fullName = user && typeof user.fullName === 'string' ? user.fullName : '';
    var email = user && typeof user.email === 'string' ? user.email : '';
    function input(label, name, value, type, required) {
      return '<label class="block text-[11px] font-semibold text-slate-600">' + label +
        '<input name="' + name + '" type="' + type + '" value="' + escapeHtml(value) + '"' +
        (required ? ' required' : '') +
        ' class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"></label>';
    }
    function textarea(label, name, value, required) {
      return '<label class="block text-[11px] font-semibold text-slate-600">' + label +
        '<textarea name="' + name + '" rows="2"' + (required ? ' required' : '') +
        ' class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs">' +
        escapeHtml(value) + '</textarea></label>';
    }
    return '<form data-mt-profile-details-form class="mt-3 grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2" novalidate>' +
      input('Full Name', 'full_name', fullName, 'text', true) +
      input('Email Address', 'email', email, 'email', true) +
      input('Contact number', 'contact_number', details.contact_number || '', 'tel', true) +
      input('Birth date', 'birth_date', details.birth_date || '', 'date', false) +
      textarea('Home address', 'home_address', details.home_address || '', true) +
      input('Emergency contact name', 'emergency_name', details.emergency_name || '', 'text', true) +
      input('Emergency relationship', 'emergency_relationship', details.emergency_relationship || '', 'text', true) +
      input('Emergency contact number', 'emergency_contact', details.emergency_contact || '', 'tel', true) +
      '<div class="sm:col-span-2"><div data-profile-details-feedback class="mb-2"></div>' +
      '<button type="submit" class="rounded-lg bg-thryve-800 px-3 py-2 text-xs font-bold text-white hover:bg-thryve-700">Save personal details</button> ' +
      '<button type="button" data-profile-details-cancel class="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700">Cancel</button></div></form>';
  }

  async function renderDetails(container, profileId, notice) {
    var user = activeUser();
    if (!container) return;
    if (!user || !canReadProfile(user, profileId)) {
      container.innerHTML = feedback('You do not have access to these personal details. Please sign in with an active account.','error');
      return;
    }
    var request = createRequest(container, user);
    var editable = user.id === profileId;
    container.innerHTML = '<p class="text-xs text-slate-500" role="status">Loading personal details...</p>';
    try {
      var dataService = service();
      var emailSyncWarning = '';
      if (editable && typeof dataService.accountManagement === 'function') {
        try {
          await dataService.accountManagement({ action: 'sync-own-email' });
        } catch (syncError) {
          emailSyncWarning = feedback('Your authenticated email could not be synchronized with the profile record.', 'error');
        }
      }
      var result = await dataService.select('profile_details', {
        columns: DETAIL_COLUMNS,
        filters: [{ column: 'profile_id', value: profileId }],
        maybeSingle: true
      });
      if (!requestIsCurrent(container, request)) return;
      var details = result.data || null;
      var note = notice ? feedback(notice, 'success') : '';
      container.innerHTML = emailSyncWarning + note + (editable
        ? (details ? detailsReadOnly(details) : '<p class="mb-2 text-xs text-slate-500">No personal details saved yet.</p>') +
          '<details data-profile-details-editor><summary class="mt-3 cursor-pointer text-xs font-bold text-thryve-800">Edit personal details</summary>' + detailsForm(details) + '</details>'
        : detailsReadOnly(details));
      if (editable) bindDetailsForm(container, profileId, details, request);
    } catch (error) {
      if (!requestIsCurrent(container, request)) return;
      container.innerHTML = feedback('Could not load personal details: ' +
        (error && error.message ? error.message : 'Please try again.'), 'error') +
        '<button type="button" data-profile-details-retry class="mt-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700">Retry</button>';
      var retry = container.querySelector('[data-profile-details-retry]');
      if (retry) retry.onclick = function () { renderDetails(container, profileId); };
    }
  }

  function bindDetailsForm(container, profileId, existing, request) {
    var form = container.querySelector('[data-mt-profile-details-form]');
    if (!form) return;
    var cancel = form.querySelector('[data-profile-details-cancel]');
    if (cancel) cancel.onclick = function () {
      form.reset();
      var editor = container.querySelector('[data-profile-details-editor]');
      if (editor) editor.open = false;
    };
    var saving = false;
    form.onsubmit = async function (event) {
      event.preventDefault();
      if (saving || !requestIsCurrent(container, request)) return;
      var user = activeUser();
      if (!user || user.id !== profileId) {
        showFeedback(form, '[data-profile-details-feedback]', 'You can only edit your own personal details.', 'error');
        return;
      }
      var values = {
        full_name: form.elements.full_name ? form.elements.full_name.value.trim() : '',
        email: form.elements.email ? form.elements.email.value.trim() : '',
        contact_number: form.elements.contact_number.value.trim(),
        birth_date: form.elements.birth_date.value || null,
        home_address: form.elements.home_address.value.trim(),
        emergency_name: form.elements.emergency_name.value.trim(),
        emergency_relationship: form.elements.emergency_relationship.value.trim(),
        emergency_contact: form.elements.emergency_contact.value.trim()
      };
      var requiredFields = ['full_name', 'contact_number', 'home_address', 'emergency_name', 'emergency_relationship', 'emergency_contact'];
      if (form.elements.email) requiredFields.push('email');
      if (form.elements.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
        showFeedback(form, '[data-profile-details-feedback]', 'Enter a valid email address.', 'error');
        return;
      }
      if (requiredFields.some(function (name) { return !values[name]; })) {
        showFeedback(form, '[data-profile-details-feedback]', 'Complete all required personal detail fields.', 'error');
        return;
      }
      saving = true;
      var submit = form.querySelector('button[type="submit"]');
      if (submit) submit.disabled = true;
      showFeedback(form, '[data-profile-details-feedback]', 'Saving personal details...', 'success');
      try {
        var dataService = service();
        var response;
        var savedFullName = values.full_name;
        var savedEmail = values.email;
        var emailChanged = savedEmail !== String(user.email || '').trim();
        delete values.full_name;
        delete values.email;
        if (existing) {
          values.updated_at = new Date().toISOString();
          response = await dataService.update('profile_details', values, {
            filters: [{ column: 'profile_id', value: profileId }],
            returning: DETAIL_COLUMNS,
            maybeSingle: true
          });
        } else {
          values.profile_id = profileId;
          response = await dataService.insert('profile_details', values, {
            returning: DETAIL_COLUMNS,
            single: true
          });
        }
        if (!response.data) throw new Error('No personal detail record was returned after saving.');
        if (savedFullName) {
          if (typeof dataService.accountManagement !== 'function') {
            throw new Error('The secure profile update service is unavailable.');
          }
          await dataService.accountManagement({ action: 'update-own-profile', full_name: savedFullName });
          user.fullName = savedFullName;
          user.full_name = savedFullName;
          var profileHeader = container.closest('[data-mt-profile]') ? container.closest('[data-mt-profile]').querySelector('h2') : null;
          if (profileHeader) profileHeader.textContent = savedFullName;
          container.querySelectorAll('[data-profile-full-name]').forEach(function (field) { field.textContent = savedFullName; });
        }
        var emailPendingConfirmation = false;
        if (emailChanged) {
          if (!window.MTAuth || typeof window.MTAuth.updateEmail !== 'function') {
            throw new Error('Email changes are unavailable in the authentication service.');
          }
          var emailResult = await window.MTAuth.updateEmail(savedEmail);
          if (!emailResult || !emailResult.ok) {
            throw new Error(emailResult && emailResult.error ? emailResult.error : 'The email address could not be changed.');
          }
          var emailSync = await dataService.accountManagement({ action: 'sync-own-email' });
          var savedAuthEmail = emailSync && emailSync.profile && emailSync.profile.email || user.email;
          emailPendingConfirmation = String(savedAuthEmail || '').trim().toLowerCase() !== savedEmail.toLowerCase();
          user.email = savedAuthEmail;
          container.querySelectorAll('[data-profile-email]').forEach(function (field) { field.textContent = savedAuthEmail; });
        }
        await renderDetails(container, profileId, emailPendingConfirmation
          ? 'Personal details saved. Confirm the email change to synchronize the new address.'
          : 'Personal details saved successfully.');
      } catch (error) {
        if (!requestIsCurrent(container, request)) return;
        var message = error && error.supabaseCode === '23505'
          ? 'A personal details record already exists. Reload the page and try again.'
          : (error && error.message ? error.message : 'Please try again.');
        showFeedback(form, '[data-profile-details-feedback]', 'Could not save personal details: ' + message, 'error');
        if (submit) submit.disabled = false;
        saving = false;
      }
    };
  }

  function statusBadge(status) {
    var label = REQUIREMENT_STATUSES.indexOf(status) === -1 ? 'Unrecognized status' : status;
    return '<span class="rounded-full px-2 py-0.5 text-[10px] font-bold ' +
      (statusClasses[status] || 'bg-slate-100 text-slate-700') + '">' + escapeHtml(label) + '</span>';
  }

  function reviewInformation(requirement) {
    var items = [];
    if (requirement.reviewed_by) items.push('Reviewer profile ID: ' + requirement.reviewed_by);
    if (requirement.reviewed_at) items.push('Reviewed: ' + formatDate(requirement.reviewed_at));
    return items.length ? items.join(' · ') : 'Not reviewed yet.';
  }

  function requirementUpdateForm(requirement) {
    return '<form data-mt-requirement-update data-requirement-id="' + escapeHtml(requirement.id) +
      '" data-original-status="' + escapeHtml(requirement.status) + '" class="mt-2 grid gap-2 border-t border-slate-100 pt-2">' +
      '<label class="block text-[11px] font-semibold text-slate-600">Status<select name="status" class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs" required>' +
      REQUIREMENT_STATUSES.map(function (status) {
        return '<option value="' + status + '"' + (requirement.status === status ? ' selected' : '') + '>' + status + '</option>';
      }).join('') + '</select></label>' +
      '<label class="block text-[11px] font-semibold text-slate-600">Note<textarea name="note" rows="2" class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs">' +
      escapeHtml(requirement.note || '') + '</textarea></label><div data-requirement-feedback></div>' +
      '<button type="submit" class="w-fit rounded-lg bg-thryve-800 px-3 py-2 text-xs font-bold text-white hover:bg-thryve-700">Save requirement</button></form>';
  }

  function requirementCard(requirement, editable) {
    return '<article class="rounded-xl border border-slate-100 bg-white p-3"><div class="flex flex-wrap items-start justify-between gap-2"><div>' +
      '<h4 class="text-sm font-semibold text-slate-800">' + escapeHtml(requirement.title) + '</h4>' +
      '<p class="mt-0.5 text-[11px] text-slate-500">Code: ' + escapeHtml(requirement.requirement_code) + '</p></div>' +
      statusBadge(requirement.status) + '</div><p class="mt-2 whitespace-pre-wrap text-xs text-slate-600">' +
      escapeHtml(requirement.note || 'No note.') + '</p><p class="mt-2 text-[10px] text-slate-500">' +
      escapeHtml(reviewInformation(requirement)) + '</p>' +
      (editable ? requirementUpdateForm(requirement) : '') + '</article>';
  }

  function requirementCreateForm() {
    return '<form data-mt-requirement-create class="mb-4 grid gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 sm:grid-cols-2">' +
      '<label class="block text-[11px] font-semibold text-slate-600">Requirement title<input name="title" type="text" required class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"></label>' +
      '<label class="block text-[11px] font-semibold text-slate-600">Requirement code<input name="requirement_code" type="text" required class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"></label>' +
      '<label class="block text-[11px] font-semibold text-slate-600 sm:col-span-2">Note (optional)<textarea name="note" rows="2" class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"></textarea></label>' +
      '<div class="sm:col-span-2"><div data-requirement-feedback class="mb-2"></div><button type="submit" class="rounded-lg bg-thryve-800 px-3 py-2 text-xs font-bold text-white hover:bg-thryve-700">Add requirement</button></div></form>';
  }

  function duplicateRequirementError(error) {
    return !!error && (error.code === '23505' || error.supabaseCode === '23505' ||
      /duplicate key|unique constraint/i.test(error.message || ''));
  }

  async function renderRequirements(container, profileId, notice) {
    var user = activeUser();
    if (!container) return;
    if (!user || !canReadProfile(user, profileId)) {
      container.innerHTML = feedback('You do not have access to these requirements. Please sign in with an active account.','error');
      return;
    }
    var request = createRequest(container, user);
    var editable = canManageRequirements(user);
    container.innerHTML = '<p class="text-xs text-slate-500" role="status">Loading profile requirements...</p>';
    try {
      var result = await service().select('profile_requirements', {
        columns: REQUIREMENT_COLUMNS,
        filters: [{ column: 'profile_id', value: profileId }],
        order: { column: 'created_at', ascending: false }
      });
      if (!requestIsCurrent(container, request)) return;
      if (!Array.isArray(result.data)) throw new Error('The requirements query returned an unexpected result.');
      renderRequirementList(container, profileId, result.data, editable, request, notice);
    } catch (error) {
      if (!requestIsCurrent(container, request)) return;
      container.innerHTML = feedback('Could not load profile requirements: ' +
        (error && error.message ? error.message : 'Please try again.'), 'error') +
        '<button type="button" data-requirements-retry class="mt-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700">Retry</button>';
      var retry = container.querySelector('[data-requirements-retry]');
      if (retry) retry.onclick = function () { renderRequirements(container, profileId); };
    }
  }

  function renderRequirementList(container, profileId, requirements, editable, request, notice) {
    container.innerHTML = (notice ? feedback(notice, 'success') : '') +
      (editable ? requirementCreateForm() : '') +
      (requirements.length
        ? '<div class="space-y-2">' + requirements.map(function (requirement) {
          return requirementCard(requirement, editable);
        }).join('') + '</div>'
        : '<p class="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">No requirements have been recorded for this profile.</p>');
    container.onsubmit = async function (event) {
      var form = event.target;
      if (!form.matches('[data-mt-requirement-create],[data-mt-requirement-update]')) return;
      event.preventDefault();
      if (form.dataset.busy === 'true' || !requestIsCurrent(container, request)) return;
      var user = activeUser();
      if (!canManageRequirements(user)) {
        showFeedback(form, '[data-requirement-feedback]', 'Only HR roles can manage profile requirements.', 'error');
        return;
      }
      var submit = form.querySelector('button[type="submit"]');
      form.dataset.busy = 'true';
      if (submit) submit.disabled = true;
      showFeedback(form, '[data-requirement-feedback]', 'Saving requirement...', 'success');
      try {
        var dataService = service();
        var response;
        if (form.matches('[data-mt-requirement-create]')) {
          var title = form.elements.title.value.trim();
          var code = form.elements.requirement_code.value.trim();
          if (!title || !code) throw new Error('Enter both a requirement title and requirement code.');
          response = await dataService.insert('profile_requirements', {
            profile_id: profileId,
            requirement_code: code,
            title: title,
            status: 'pending',
            note: form.elements.note.value.trim()
          }, { returning: REQUIREMENT_COLUMNS, single: true });
          if (!response.data) throw new Error('No requirement record was returned after saving.');
          await renderRequirements(container, profileId, 'Requirement created successfully.');
          return;
        }

        var requirementId = form.dataset.requirementId;
        var status = form.elements.status.value;
        var note = form.elements.note.value.trim();
        if (REQUIREMENT_STATUSES.indexOf(status) === -1) throw new Error('Choose a valid requirement status.');
        var values = { status: status, note: note, updated_at: new Date().toISOString() };
        if (status !== form.dataset.originalStatus) {
          var reviewedAt = new Date().toISOString();
          values.reviewed_by = user.id;
          values.reviewed_at = reviewedAt;
        }
        response = await dataService.update('profile_requirements', values, {
          filters: [
            { column: 'id', value: requirementId },
            { column: 'profile_id', value: profileId }
          ],
          returning: REQUIREMENT_COLUMNS,
          maybeSingle: true
        });
        if (!response.data) throw new Error('The requirement no longer exists or cannot be updated.');
        await renderRequirements(container, profileId, 'Requirement updated successfully.');
      } catch (error) {
        if (!requestIsCurrent(container, request)) return;
        var message = duplicateRequirementError(error)
          ? 'That requirement code already exists for this profile.'
          : (error && error.message ? error.message : 'Please try again.');
        showFeedback(form, '[data-requirement-feedback]', 'Could not save requirement: ' + message, 'error');
        form.dataset.busy = 'false';
        if (submit) submit.disabled = false;
      }
    };
  }

  window.MTProfileRecords = Object.freeze({
    renderDetails: renderDetails,
    renderRequirements: renderRequirements
  });
})(window);
