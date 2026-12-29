(function (window, document) {
  'use strict';

  var host = null;
  var sequence = 0;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function activeOic() {
    var user = window.MTAuth && window.MTAuth.getUser && window.MTAuth.getUser();
    return user && user.id && user.role === 'oic' && user.status === 'active' ? user : null;
  }

  function dataService() {
    if (!window.MTDataService || typeof window.MTDataService.select !== 'function') {
      throw new Error('The authenticated data service is unavailable.');
    }
    return window.MTDataService;
  }

  function readOjtPages(profileIds) {
    var rows = [], page = 0, pageSize = 500;
    function next() {
      return Promise.resolve().then(function () {
        return dataService().select('ojt_masterlist', {
          columns: 'id,profile_id,name,status,required_hours,rendering_hours',
          filters: [{ column: 'profile_id', operator: 'in', value: profileIds }],
          order: { column: 'id', ascending: true },
          range: { from: page * pageSize, to: (page + 1) * pageSize - 1 }
        });
      }).then(function (result) {
        if (!result || !Array.isArray(result.data)) throw new Error('The OJT masterlist query returned an invalid response.');
        rows = rows.concat(result.data);
        if (result.data.length === pageSize) {
          page++;
          return next();
        }
        return rows;
      });
    }
    return next();
  }

  function hours(value) {
    if (value == null || value === '') return 'Unavailable';
    var number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number.toFixed(2) : 'Invalid data';
  }

  function setMessage(message, isError, retry) {
    if (!host) return;
    host.innerHTML = '<section class="card card-pad"><h1>OJT Information</h1><p class="' +
      (isError ? 'danger-text' : 'muted') + '" role="' + (isError ? 'alert' : 'status') + '">' +
      escapeHtml(message) + '</p>' + (retry ? '<button id="oic-ojt-retry" type="button" class="secondary">Retry</button>' : '') +
      '</section>';
    var button = document.getElementById('oic-ojt-retry');
    if (button) button.onclick = render;
  }

  function renderData(people, records) {
    if (!host) return;
    var peopleRows = people.map(function (person) {
      var linked = records.filter(function (record) { return record.profile_id === person.id; }).length;
      return '<tr><td>' + escapeHtml(person.full_name || 'Name unavailable') + '</td><td>' +
        escapeHtml(person.role === 'intern' ? 'Intern' : 'Independent Contractor') + '</td><td>' +
        escapeHtml(person.position || 'Position unavailable') + '</td><td>' +
        (linked ? linked + (linked === 1 ? ' linked OJT record' : ' linked OJT records') : 'No linked OJT record') + '</td></tr>';
    });
    var recordRows = records.map(function (record) {
      var person = people.find(function (item) { return item.id === record.profile_id; });
      var rendered = hours(record.rendering_hours), required = hours(record.required_hours);
      var remaining = rendered === 'Unavailable' || rendered === 'Invalid data' ||
        required === 'Unavailable' || required === 'Invalid data'
        ? 'Unavailable'
        : Math.max(Number(record.required_hours) - Number(record.rendering_hours), 0).toFixed(2);
      return '<tr><td>' + escapeHtml(person && person.full_name || 'Name unavailable') + '</td><td>' +
        escapeHtml(record.status || 'Status unavailable') + '</td><td>' + rendered + '</td><td>' +
        required + '</td><td>' + remaining + '</td></tr>';
    });
    host.innerHTML = '<section class="card card-pad"><h1>OJT Information</h1>' +
      '<p class="muted">Active personnel assigned to you and their linked OJT masterlist records.</p>' +
      '<h2>Assigned Personnel</h2>' +
      (people.length
        ? '<div class="table-wrap"><table><thead><tr><th>Personnel</th><th>Role</th><th>Position</th><th>OJT Association</th></tr></thead><tbody>' + peopleRows.join('') + '</tbody></table></div>'
        : '<p role="status" class="muted">No active personnel are currently assigned to you.</p>') +
      '<h2>Linked OJT Records</h2>' +
      (recordRows.length
        ? '<div class="table-wrap"><table><thead><tr><th>Personnel</th><th>Status</th><th>Rendered Hours</th><th>Required Hours</th><th>Remaining Hours</th></tr></thead><tbody>' + recordRows.join('') + '</tbody></table></div>'
        : '<p role="status" class="muted">No linked OJT masterlist records were found for assigned personnel. Hours are not inferred from assignment data.</p>') +
      '<button id="oic-ojt-refresh" type="button" class="secondary">Refresh</button></section>';
    document.getElementById('oic-ojt-refresh').onclick = render;
  }

  function render() {
    if (!host) return Promise.resolve();
    var request = ++sequence, owner = activeOic();
    if (!owner) {
      setMessage('An active OIC account is required to view OJT information.', true, false);
      return Promise.resolve();
    }
    setMessage('Loading assigned OJT information...', false, false);
    if (!window.MTOICAssignedPersonnel || typeof window.MTOICAssignedPersonnel.load !== 'function') {
      setMessage('Assigned personnel are unavailable.', true, true);
      return Promise.resolve();
    }
    return Promise.resolve().then(function () {
      return window.MTOICAssignedPersonnel.load(owner.id);
    }).then(function (profiles) {
      if (!Array.isArray(profiles)) throw new Error('Assigned personnel returned an invalid response.');
      var people = profiles.filter(function (profile) {
        return profile && profile.id && profile.status === 'active' &&
          ['intern', 'independent_contractor'].indexOf(profile.role) >= 0;
      });
      var profileIds = Array.from(new Set(people.map(function (profile) { return profile.id; })));
      return (profileIds.length ? readOjtPages(profileIds) : Promise.resolve([])).then(function (records) {
        var current = activeOic();
        if (request !== sequence || !current || current.id !== owner.id) return;
        if (records.some(function (record) { return !record || !record.id || profileIds.indexOf(record.profile_id) < 0; })) {
          throw new Error('The OJT query returned records outside assigned personnel.');
        }
        renderData(people, records);
      });
    }).catch(function (error) {
      var current = activeOic();
      if (request === sequence && current && current.id === owner.id) {
        setMessage(error && error.message ? error.message : 'Assigned OJT information could not be loaded.', true, true);
      }
    });
  }

  function mount(target) {
    if (!target) return false;
    host = target;
    render();
    return true;
  }

  function unmount(target) {
    if (!target || host === target) {
      host = null;
      sequence++;
    }
  }

  window.MTOICOjtInformation = Object.freeze({ mount: mount, unmount: unmount, refresh: render });
})(window, document);
