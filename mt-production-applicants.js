(function (window) {
  'use strict';

  var TABLE = 'applicants';
  var COLUMNS = 'id,full_name,email,phone,details';
  var PAGE_SIZE = 500;
  var APPLICATION_COLUMNS = 'id,applicant_id,requisition_id,stage,created_at';
  var REQUISITION_COLUMNS = 'id,position,department_id';
  var DEPARTMENT_COLUMNS = 'id,name';
  var STAGE_LABELS = {
    'new': 'New Applicant',
    'screening': 'Initial Screening',
    'interview': 'Interview',
    'assessment': 'Assessment',
    'offer': 'Offered',
    'hired': 'Hired',
    'rejected': 'Rejected',
    'withdrawn': 'Withdrawn'
  };

  function authorizedUser() {
    if (!window.MTAuth || typeof window.MTAuth.getUser !== 'function') return Promise.resolve(null);
    return Promise.resolve().then(function () {
      return window.MTAuth.getUser();
    }).then(function (user) {
      return user && user.status === 'active' && ['management', 'hr_admin'].indexOf(user.role) >= 0 ? user : null;
    }, function () {
      return null;
    });
  }

  function service() {
    var data = window.MTDataService;
    if (!data || typeof data.select !== 'function' || typeof data.insert !== 'function' ||
        typeof data.update !== 'function') {
      throw new Error('The authenticated data service is unavailable.');
    }
    return data;
  }

  function parseDetails(value) {
    if (value == null || value === '') return {};
    if (typeof value === 'string') {
      try {
        value = JSON.parse(value);
      } catch (error) {
        throw new Error('Applicant details could not be read.');
      }
    }
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }

  function mapApplicant(row, application, requisitions, departments) {
    if (!row || row.id == null) throw new Error('The applicant record has no persistent ID.');
    var details = parseDetails(row.details);
    var requisition = application && requisitions[String(application.requisition_id)];
    var department = requisition && departments[String(requisition.department_id)];
    var stage = application && String(application.stage || '').toLowerCase();
    return {
      id: String(row.id),
      name: row.full_name || '',
      email: row.email || '',
      phone: row.phone || '',
      position: requisition ? requisition.position || '' : details.position || '',
      department: department ? department.name || '' : details.department || '',
      stage: stage ? (Object.prototype.hasOwnProperty.call(STAGE_LABELS, stage) ? STAGE_LABELS[stage] : application.stage) : 'New Applicant',
      requisitionId: application && application.requisition_id != null ? String(application.requisition_id) : '',
      applicationId: application && application.id != null ? String(application.id) : '',
      history: []
    };
  }

  function requireManager() {
    return authorizedUser().then(function (user) {
      if (!user) throw new Error('An active Management or HR Admin account is required.');
      return user;
    });
  }

  function requireSameManager(userId) {
    return authorizedUser().then(function (user) {
      if (!user || user.id !== userId) {
        throw new Error('The active session changed during the applicant operation.');
      }
      return user;
    });
  }

  function ensureUniqueEmail(email, exceptId) {
    if (!email) return Promise.resolve();
    var data = service();
    var page = 0;
    function checkPage() {
      return data.select(TABLE, {
        columns: 'id,email',
        order: { column: 'id', ascending: true },
        range: { from: page * PAGE_SIZE, to: (page + 1) * PAGE_SIZE - 1 }
      }).then(function (result) {
        if (!result || !Array.isArray(result.data)) throw new Error('Applicant duplicate check returned an invalid response.');
        var duplicate = result.data.some(function (row) {
          return row && String(row.id) !== String(exceptId || '') &&
            String(row.email || '').trim().toLowerCase() === email.toLowerCase();
        });
        if (duplicate) {
          var error = new Error('An applicant with this email address already exists.');
          error.code = 'DUPLICATE_APPLICANT';
          throw error;
        }
        if (result.data.length === PAGE_SIZE) {
          page++;
          return checkPage();
        }
      });
    }
    return checkPage();
  }

  function load() {
    return requireManager().then(function () {
      var data = service();
      var rows = [];
      var page = 0;
      function readPage() {
        return data.select(TABLE, {
          columns: COLUMNS,
          order: { column: 'id', ascending: true },
          range: { from: page * PAGE_SIZE, to: (page + 1) * PAGE_SIZE - 1 }
        }).then(function (result) {
          if (!result || !Array.isArray(result.data)) throw new Error('Applicant records returned an invalid response.');
          rows = rows.concat(result.data);
          if (result.data.length === PAGE_SIZE) {
            page++;
            return readPage();
          }
          return Promise.all([
            data.select('ats_applications', {
              columns: APPLICATION_COLUMNS,
              order: [{ column: 'created_at', ascending: false }, { column: 'id' }]
            }),
            data.select('manpower_records', {
              columns: REQUISITION_COLUMNS,
              order: [{ column: 'position' }, { column: 'id' }]
            }),
            data.select('departments', {
              columns: DEPARTMENT_COLUMNS,
              order: [{ column: 'name' }, { column: 'id' }]
            })
          ]).then(function (related) {
            if (!related[0] || !Array.isArray(related[0].data) ||
                !related[1] || !Array.isArray(related[1].data) ||
                !related[2] || !Array.isArray(related[2].data)) {
              throw new Error('ATS applicant relationships returned an invalid response.');
            }
            var latestApplications = {};
            related[0].data.forEach(function (application) {
              var applicantId = application && application.applicant_id != null ? String(application.applicant_id) : '';
              if (applicantId && !latestApplications[applicantId]) latestApplications[applicantId] = application;
            });
            var requisitions = {};
            related[1].data.forEach(function (requisition) {
              if (requisition && requisition.id != null) requisitions[String(requisition.id)] = requisition;
            });
            var departments = {};
            related[2].data.forEach(function (department) {
              if (department && department.id != null) departments[String(department.id)] = department;
            });
            return rows.map(function (row) {
              var application = row && row.id != null ? latestApplications[String(row.id)] : null;
              return mapApplicant(row, application, requisitions, departments);
            });
          });
        });
      }
      return readPage();
    });
  }

  function create(values) {
    return requireManager().then(function (user) {
      var userId = user.id;
      values = values || {};
      var fullName = String(values.name || '').trim();
      var email = String(values.email || '').trim();
      var phone = String(values.phone || '').trim();
      var position = String(values.position || '').trim();
      var department = String(values.department || '').trim();
      if (!fullName || !position || !department ||
          (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
        throw new Error('Enter an applicant name, position, department, and valid email address.');
      }
      return ensureUniqueEmail(email).then(function () {
        return requireSameManager(userId);
      }).then(function () {
        return service().insert(TABLE, {
          full_name: fullName,
          email: email || null,
          phone: phone || null,
          details: { position: position, department: department }
        }, { returning: COLUMNS, single: true });
      }).then(function (result) {
        if (!result || result.error || !result.data || result.data.id == null) {
          throw new Error('The applicant could not be confirmed as saved.');
        }
        return requireSameManager(userId).then(function () {
          return mapApplicant(result.data);
        });
      });
    });
  }

  function updateApplicant(id, values) {
    return requireManager().then(function (user) {
      var userId = user.id;
      values = values || {};
      id = String(id || '').trim();
      var fullName = String(values.name || '').trim();
      var email = String(values.email || '').trim();
      var phone = String(values.phone || '').trim();
      if (!id || !fullName || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
        throw new Error('Enter an applicant name and valid email address.');
      }
      return ensureUniqueEmail(email, id).then(function () {
        return requireSameManager(userId);
      }).then(function () {
        return service().update(TABLE, {
          full_name: fullName,
          email: email || null,
          phone: phone || null
        }, {
          filters: [{ column: 'id', value: id }],
          returning: COLUMNS,
          single: true
        });
      }).then(function (result) {
        if (!result || !result.data || String(result.data.id) !== id) {
          throw new Error('The applicant update could not be confirmed.');
        }
        return requireSameManager(userId).then(function () {
          return mapApplicant(result.data);
        });
      });
    });
  }

  window.MTProductionApplicants = { load: load, create: create, update: updateApplicant };
})(window);
