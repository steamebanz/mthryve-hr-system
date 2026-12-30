(function () {
  'use strict';

  var openedOnOjtRoute = location.hash === '#/ojt-information';
  var STATUSES = ['Pending', 'For Orientation', 'For Start', 'Active', 'Completed', 'Withdrawn'];
  var DOCUMENT_STATUSES = [
    { value: 'pending', label: 'Pending' },
    { value: 'submitted', label: 'Submitted' },
    { value: 'verified', label: 'Approved' },
    { value: 'rejected', label: 'Rejected' }
  ];
  var ONBOARDING_STAGES = ['Application Approved', 'For Orientation', 'Onboarding Requirements', 'Account Preparation', 'Account Created'];
  var STORAGE_KEY = 'mt_ojt_information_v1';
  var PAGE_SIZE_OPTIONS = [5, 10, 20];
  var esc = function (value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  };
  var today = function () {
    var date = new Date();
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  var offsetDate = function (days) {
    var date = new Date();
    date.setDate(date.getDate() + days);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  var makeRecord = function (id, name, email, phone, school, course, department, status, required, rendered, target, docs) {
    return {
      id: id,
      applicationId: 'APP-' + id,
      internId: null,
      ojtId: ['For Start', 'Active', 'Completed'].indexOf(status) >= 0 ? 'OJT-' + id : '',
      dateApplied: offsetDate(-18 + Number(id.slice(-1)) * 2),
      fullName: name,
      email: email,
      address: 'Sample address, Quezon City',
      phone: phone,
      school: school,
      course: course,
      department: department,
      requiredHours: required,
      renderedHours: rendered,
      schoolRequirements: 'Endorsement letter, signed training agreement, and weekly accomplishment report.',
      targetDate: target,
      status: status,
      documents: docs.map(function (label, index) {
        var completeRecord = ['For Start', 'Active', 'Completed'].indexOf(status) >= 0;
        return { label: label, required: true, done: completeRecord || index < (status === 'Pending' ? 1 : status === 'Withdrawn' ? 0 : 2) };
      }),
      notes: [],
      onboarding: null
    };
  };
  var initialRecords = function () {
    var records = [
      makeRecord('26-001', 'Mikaela Santos', 'mikaela.santos@example.invalid', '09XX-XXX-1001', 'University of the East', 'BS Psychology', 'HR and Admin', 'Pending', 500, 0, offsetDate(45), ['Endorsement Letter', 'Resume', 'School ID']),
      makeRecord('26-002', 'Rafael Mendoza', 'rafael.mendoza@example.invalid', '09XX-XXX-1002', 'Polytechnic University of the Philippines', 'BS Information Technology', 'Information Technology', 'For Orientation', 600, 0, offsetDate(52), ['Endorsement Letter', 'Resume', 'Training Agreement']),
      makeRecord('26-003', 'Chloe Navarro', 'chloe.navarro@example.invalid', '09XX-XXX-1003', 'Far Eastern University', 'BS Marketing', 'Marketing', 'For Start', 500, 40, offsetDate(38), ['Endorsement Letter', 'Resume', 'School ID']),
      makeRecord('26-004', 'Enzo Villanueva', 'enzo.villanueva@example.invalid', '09XX-XXX-1004', 'Mapua University', 'BS Multimedia Arts', 'Creatives', 'Active', 600, 280, offsetDate(28), ['Endorsement Letter', 'Resume', 'Training Agreement']),
      makeRecord('26-005', 'Isabella Cruz', 'isabella.cruz@example.invalid', '09XX-XXX-1005', 'Ateneo de Manila University', 'BA Communication', 'Live Operations', 'Completed', 400, 400, offsetDate(-12), ['Endorsement Letter', 'Resume', 'School ID']),
      makeRecord('26-006', 'Gabriel Flores', 'gabriel.flores@example.invalid', '09XX-XXX-1006', 'National University', 'BS Business Administration', 'Business Development', 'Withdrawn', 500, 0, offsetDate(60), ['Endorsement Letter', 'Resume', 'School ID']),
      makeRecord('26-007', 'Alyssa Ramos', 'alyssa.ramos@example.invalid', '09XX-XXX-1007', 'University of Santo Tomas', 'BS Accountancy', 'Finance', 'Pending', 600, 0, offsetDate(70), ['Endorsement Letter', 'Resume', 'Training Agreement']),
      makeRecord('26-008', 'Noah Reyes', 'noah.reyes@example.invalid', '09XX-XXX-1008', 'De La Salle University', 'BS Computer Science', 'Information Technology', 'For Orientation', 500, 0, offsetDate(48), ['Endorsement Letter', 'Resume', 'School ID'])
    ];
    records.forEach(function (record) {
      if (['For Orientation', 'For Start', 'Active', 'Completed'].indexOf(record.status) >= 0) {
        record.onboarding = {
          status: record.status === 'For Orientation' ? 'For Orientation' : 'Onboarding Requirements',
          accountStatus: 'Not prepared',
          requirements: [
            { label: 'Signed training agreement', done: record.documents[2].done },
            { label: 'Orientation completed', done: record.status !== 'For Orientation' },
            { label: 'Department placement confirmed', done: record.status !== 'For Orientation' }
          ]
        };
        if (record.status === 'For Start' || record.status === 'Active' || record.status === 'Completed') {
          record.onboarding.accountStatus = 'Created';
          record.onboarding.status = 'Account Created';
        }
      }
    });
    records[1].onboarding.status = 'Application Approved';
    records[2].onboarding.status = 'Onboarding Requirements';
    records[2].onboarding.accountStatus = 'Not prepared';
    records[3].onboarding.status = 'Account Preparation';
    records[3].onboarding.accountStatus = 'Prepared';
    return records;
  };
  var records = [];
  var productionHost = null;
  var departments = [];
  var productionMasterlistRecords = [];
  var onboardingRecords = [];
  var onboardingTemplates = [];
  var onboardingTemplateItems = [];
  var dataState = { status: 'idle', message: '' };
  var masterlistDataState = { status: 'idle', message: '' };
  var onboardingDataState = { status: 'idle', message: '' };
  var onboardingTemplatesState = { status: 'idle', message: '' };
  var loadedUserId = '';
  var loadedRole = '';
  var loadSequence = 0;
  var masterlistLoadSequence = 0;
  var onboardingLoadSequence = 0;
  var saving = false;
  var onboardingActionPending = false;
  var onboardingTemplateActionPending = false;
  var activeOnboardingId = '';
  var onboardingView = 'progress';
  var onboardingQuery = '';
  var onboardingStatusFilter = 'All statuses';
  var linkingActions = {};
  var masterlistWorkflow = null;
  var activeSection = 'applications';
  var modal = null;
  var currentModalRecordId = '';
  var modalKind = '';
  var toastTimer = null;
  var viewState = {
    applications: { query: '', status: 'All statuses', sort: 'dateApplied', direction: 'desc', page: 1, size: 5 },
    masterlist: { query: '', status: 'All statuses', department: 'All departments', school: 'All schools', sort: 'fullName', direction: 'asc', page: 1, size: 5 },
    onboarding: { query: '', status: 'All stages', sort: 'fullName', direction: 'asc', page: 1, size: 5 }
  };

  function loadRecords() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      var parsed = JSON.parse(saved);
      if (!Array.isArray(parsed) || parsed.some(function (item) {
        return !item || !item.id || typeof item.applicationId !== 'string';
      })) {
        throw new Error('Saved OJT demo data has an unexpected format.');
      }
      records = parsed;
    } catch (error) {
      console.error('[OJT] Unable to load saved mock data:', error);
      showToast('Saved OJT data could not be loaded. Showing the sample records.', 'error');
    }
  }

  function persist() {
    if (!isDemoMode()) {
      console.error('[OJT] Production data must not be written to browser storage.');
      return false;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
      return true;
    } catch (error) {
      console.error('[OJT] Unable to save mock data:', error);
      return false;
    }
  }

  function isDemoMode() {
    return !!(window.MTAuth && window.MTAuth.providerName() === 'demo');
  }

  function isHrUser(user) {
    return !!user && ['management', 'hr_admin', 'hr_intern'].indexOf(user.role) >= 0;
  }

  function currentUser() {
    return window.MTAuth && typeof window.MTAuth.getUser === 'function' ? window.MTAuth.getUser() : null;
  }

  function currentUserCanView() {
    var user = currentUser();
    return !!user && ['management', 'hr_admin', 'hr_intern'].indexOf(user.role) >= 0;
  }

  function showToast(message, type) {
    var toast = document.getElementById('ojtToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'ojtToast';
      toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
      toast.className = 'fixed top-4 right-4 z-[100] max-w-sm rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg';
      document.body.appendChild(toast);
    }
    toast.className = 'fixed top-4 right-4 z-[100] max-w-sm rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg ' +
      (type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800');
    toast.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 3500);
  }

  function host() {
    return productionHost || document.getElementById('tab-ojt-content');
  }

  function bindContainer(container) {
    if (!container || container.__mtOjtInformationBound) return;
    container.__mtOjtInformationBound = true;
    container.addEventListener('click', handleClick);
    container.addEventListener('change', handleChange);
    container.addEventListener('input', handleInput);
    container.addEventListener('submit', handleSubmit);
    container.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && modal) {
        modal = null;
        masterlistWorkflow = null;
        currentModalRecordId = '';
        modalKind = '';
        render();
      }
    });
  }

  function currentUserCanManage() {
    var user = currentUser();
    return isHrUser(user);
  }

  function currentUserCanManageTemplates() {
    var user = currentUser();
    return !!user && ['management', 'hr_admin'].indexOf(user.role) >= 0;
  }

  function currentUserIsManagement() {
    var user = currentUser();
    return !!user && user.role === 'management';
  }

  function dataService() {
    if (!window.MTDataService || typeof window.MTDataService.select !== 'function') {
      throw new Error('The centralized OJT data service is unavailable.');
    }
    return window.MTDataService;
  }

  function resultRows(result, table) {
    if (!result || !Array.isArray(result.data)) throw new Error('The ' + table + ' query returned an invalid response.');
    return result.data;
  }

  function selectRows(table, options) {
    var service;
    try { service = dataService(); } catch (error) { return Promise.reject(error); }
    var pageSize = 500;
    var rows = [];
    var page = 0;
    function readPage() {
      var queryOptions = Object.assign({}, options || {}, {
        range: { from: page * pageSize, to: (page + 1) * pageSize - 1 }
      });
      var request;
      try { request = service.select(table, queryOptions); } catch (error) { return Promise.reject(error); }
      return Promise.resolve(request).then(function (result) {
        var chunk = resultRows(result, table);
        rows = rows.concat(chunk);
        if (chunk.length === pageSize) {
          page++;
          return readPage();
        }
        return rows;
      });
    }
    return readPage();
  }

  function applicantDetails(value) {
    if (value == null || value === '') return {};
    if (typeof value === 'object' && !Array.isArray(value)) return Object.assign({}, value);
    if (typeof value === 'string') {
      var parsed;
      try { parsed = JSON.parse(value); } catch (error) {
        throw new Error('An applicant details value is not valid JSON.');
      }
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return Object.assign({}, parsed);
    }
    throw new Error('An applicant details value must be a JSON object.');
  }

  function dateValue(value) {
    return value ? String(value).slice(0, 10) : '';
  }

  function textValue(value) {
    if (value == null) return '';
    if (Array.isArray(value)) return value.join('\n');
    return typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
  }

  function valueLike(text, original) {
    if (Array.isArray(original)) return text.split(/\r?\n/).map(function (item) { return item.trim(); }).filter(Boolean);
    if (original && typeof original === 'object') {
      try { return JSON.parse(text); } catch (error) {
        throw new Error('School requirements must remain valid JSON for this application.');
      }
    }
    return text;
  }

  function mapProductionRecord(application, applicant, profile, user, documentRows, historyRows) {
    if (STATUSES.indexOf(application.status) < 0) {
      throw new Error('Application ' + application.id + ' has an unsupported status: ' + application.status);
    }
    var requiredHours = application.required_hours == null ? 0 : Number(application.required_hours);
    if (!Number.isFinite(requiredHours) || requiredHours < 0) {
      throw new Error('Application ' + application.id + ' has invalid required hours.');
    }
    var details = applicant ? applicantDetails(applicant.details) : {};
    var applicationDocuments = documentRows.filter(function (document) {
      return document.application_id === application.id;
    }).map(function (document) {
      if (['pending', 'submitted', 'verified', 'rejected'].indexOf(document.status) < 0) {
        throw new Error('A document for application ' + application.id + ' has an unsupported status.');
      }
      return {
        id: document.id,
        label: document.document_name,
        required: true,
        status: document.status,
        reviewNote: document.review_note || '',
        reviewedAt: document.reviewed_at || '',
        done: document.status === 'verified'
      };
    });
    var applicationHistory = historyRows.filter(function (history) {
      return history.application_id === application.id;
    }).map(function (history) {
      return {
        id: history.id,
        fromStatus: history.from_status || '',
        toStatus: history.to_status || '',
        note: history.note || '',
        changedBy: history.changed_by || '',
        createdAt: history.created_at || '',
        date: dateValue(history.created_at),
        text: history.note || ((history.from_status || '') + ' → ' + (history.to_status || '')),
        author: 'HR'
      };
    });
    var department = departments.find(function (item) { return item.id === application.department_id; });
    var linkedProfile = application.profile_id ? profile : null;
    var linkedFullName = linkedProfile && typeof linkedProfile.full_name === 'string' ? linkedProfile.full_name.trim() : '';
    var ownFullName = user.id === application.profile_id ? String(user.fullName || user.full_name || '').trim() : '';
    var fullName = application.profile_id ?
      (linkedFullName || ownFullName || 'Profile unavailable') :
      (applicant ? applicant.full_name || '' : user.fullName || user.full_name || '');
    var email = application.profile_id ?
      (linkedProfile && linkedProfile.email || (user.id === application.profile_id && user.email) || '') :
      (applicant ? applicant.email || '' : user.email || '');
    return {
      id: application.id,
      applicationId: application.id,
      applicationReference: application.application_reference || '',
      profileId: application.profile_id || '',
      applicantId: application.applicant_id || '',
      departmentId: application.department_id || '',
      dateApplied: dateValue(application.application_date),
      fullName: fullName,
      email: email,
      address: details.address || '',
      applicantDetails: details,
      phone: applicant ? applicant.phone || '' : user.contact || '',
      school: application.school || '',
      course: application.course || '',
      department: department ? department.name :
        user.role === 'intern' ? (user.department || '') : (application.department_id || ''),
      requiredHours: requiredHours,
      schoolRequirements: textValue(application.school_requirements),
      originalSchoolRequirements: application.school_requirements,
      targetDate: dateValue(application.target_date),
      expectedStartDate: dateValue(application.expected_start_date),
      expectedEndDate: dateValue(application.expected_end_date),
      yearLevel: application.year_level || '',
      status: application.status,
      documents: applicationDocuments,
      history: applicationHistory,
      notes: applicationHistory,
      onboarding: null
    };
  }

  function loadProductionData() {
    var user = currentUser();
    var sequence = ++loadSequence;
    loadedUserId = user && user.id ? String(user.id) : '';
    loadedRole = user && user.role ? user.role : '';
    records = [];
    departments = [];
    modal = null;
    masterlistWorkflow = null;
    currentModalRecordId = '';
    modalKind = '';
    if (!user || !currentUserCanView()) {
      dataState = { status: 'idle', message: '' };
      render();
      return Promise.resolve(false);
    }
    dataState = { status: 'loading', message: '' };
    render();
    var intern = user.role === 'intern';
    var filters = intern ? [{ column: 'profile_id', value: user.id }] : undefined;
    var applicationOptions = {
      columns: 'id,application_reference,applicant_id,profile_id,department_id,school,course,year_level,application_date,expected_start_date,expected_end_date,status,updated_by,created_at,updated_at,required_hours,school_requirements,target_date',
      order: { column: 'application_date', ascending: false }
    };
    if (filters) applicationOptions.filters = filters;
    var departmentRequest = intern ? Promise.resolve([]) : selectRows('departments', {
      columns: 'id,name',
      order: { column: 'name', ascending: true }
    });
    return Promise.all([
      selectRows('ojt_applications', applicationOptions),
      departmentRequest
    ]).then(function (baseResults) {
      var applications = baseResults[0];
      var loadedDepartments = baseResults[1];
      if (sequence !== loadSequence) return false;
      if (intern && applications.some(function (item) { return item.profile_id !== user.id; })) {
        throw new Error('The application query returned a record outside the signed-in Intern profile.');
      }
      var applicationIds = applications.map(function (item) { return item.id; });
      if (!applicationIds.length) return {
        applications: applications,
        applicants: [],
        profiles: [],
        documents: [],
        history: [],
        departments: loadedDepartments
      };
      var applicantIds = applications.map(function (item) { return item.applicant_id; }).filter(Boolean);
      var profileIds = applications.map(function (item) { return item.profile_id; }).filter(Boolean);
      var followups = [
        intern ? Promise.resolve([]) : applicantIds.length ? selectRows('applicants', {
          columns: 'id,full_name,email,phone,details',
          filters: [{ column: 'id', operator: 'in', value: applicantIds }]
        }) : Promise.resolve([]),
        intern || !profileIds.length ? Promise.resolve([]) : selectRows('profiles', {
          columns: 'id,full_name,email',
          filters: [{ column: 'id', operator: 'in', value: profileIds }]
        }),
        selectRows('ojt_application_documents', {
          columns: 'id,application_id,document_name,status,review_note,reviewed_by,reviewed_at,created_at',
          filters: [{ column: 'application_id', operator: 'in', value: applicationIds }],
          order: { column: 'created_at', ascending: true }
        }),
        intern ? Promise.resolve([]) : selectRows('ojt_application_history', {
          columns: 'id,application_id,changed_by,from_status,to_status,note,created_at',
          filters: [{ column: 'application_id', operator: 'in', value: applicationIds }],
          order: { column: 'created_at', ascending: true }
        })
      ];
      return Promise.all(followups).then(function (results) {
        return {
          applications: applications,
          applicants: results[0],
          profiles: results[1],
          documents: results[2],
          history: results[3],
          departments: loadedDepartments
        };
      });
    }).then(function (loaded) {
      if (!loaded || sequence !== loadSequence) return false;
      departments = loaded.departments;
      var applicantById = {};
      loaded.applicants.forEach(function (item) { applicantById[item.id] = item; });
      var profileById = {};
      loaded.profiles.forEach(function (item) { profileById[item.id] = item; });
      if (!intern && loaded.applications.some(function (item) { return item.applicant_id && !applicantById[item.applicant_id]; })) {
        throw new Error('Applicant details could not be loaded for one or more OJT applications.');
      }
      if (!intern && loaded.applications.some(function (item) {
        return item.department_id && !departments.some(function (department) { return department.id === item.department_id; });
      })) {
        throw new Error('Department details could not be loaded for one or more OJT applications.');
      }
      records = loaded.applications.map(function (application) {
        return mapProductionRecord(
          application,
          intern ? null : applicantById[application.applicant_id],
          profileById[application.profile_id],
          user,
          loaded.documents,
          loaded.history
        );
      });
      dataState = { status: 'ready', message: '' };
      render();
      return true;
    }).catch(function (error) {
      if (sequence !== loadSequence) return false;
      records = [];
      modal = null;
      masterlistWorkflow = null;
      currentModalRecordId = '';
      modalKind = '';
      dataState = { status: 'error', message: error && error.message ? error.message : 'OJT application data could not be loaded.' };
      console.error('[OJT] Unable to load production application data:', error);
      render();
      return false;
    });
  }

  function mapProductionMasterlistRecord(item) {
    return {
      id: item.id,
      profileId: item.profile_id || '',
      applicationId: item.application_id || '',
      name: item.name || '',
      internId: item.intern_id == null ? null : item.intern_id,
      emailAddress: item.email_address || '',
      university: item.university || '',
      courseTaking: item.course_taking || '',
      yearLevel: item.year_level || '',
      status: item.status || ''
    };
  }

  function loadProductionMasterlistData() {
    var user = currentUser();
    var sequence = ++masterlistLoadSequence;
    productionMasterlistRecords = [];
    if (!user || !currentUserCanView() || user.role === 'intern') {
      masterlistDataState = { status: 'idle', message: '' };
      render();
      return Promise.resolve(false);
    }

    masterlistDataState = { status: 'loading', message: '' };
    render();
    var options = { columns: 'id,name,intern_id,email_address,university,course_taking,year_level,profile_id,application_id,status' };
    if (user.role === 'intern') options.filters = [{ column: 'profile_id', value: user.id }];
    return selectRows('ojt_masterlist', options).then(function (rows) {
      if (sequence !== masterlistLoadSequence) return false;
      var current = currentUser();
      if (!current || current.id !== user.id) return false;
      var profileIds = rows.map(function (item) { return item.profile_id; }).filter(Boolean);
      var profilesRequest = profileIds.length ? selectRows('profiles', {
        columns: 'id,full_name',
        filters: [{ column: 'id', operator: 'in', value: profileIds }]
      }) : Promise.resolve([]);
      return profilesRequest.then(function (profiles) {
        if (sequence !== masterlistLoadSequence) return false;
        var profileById = {};
        profiles.forEach(function (profile) { profileById[profile.id] = profile; });
        productionMasterlistRecords = rows.map(function (item) {
          var record = mapProductionMasterlistRecord(item);
          if (!item.profile_id) return record;
          var profile = profileById[item.profile_id];
          return Object.assign({}, record, {
            name: profile && typeof profile.full_name === 'string' && profile.full_name.trim() || 'Profile unavailable'
          });
        });
        masterlistDataState = { status: 'ready', message: '' };
        render();
        return true;
      });
    }).catch(function (error) {
      if (sequence !== masterlistLoadSequence) return false;
      productionMasterlistRecords = [];
      masterlistDataState = { status: 'error', message: error && error.message ? error.message : 'OJT Masterlist data could not be loaded.' };
      console.error('[OJT] Unable to load production Masterlist data:', error);
      render();
      return false;
    });
  }

  function loadProductionTemplates(templateIds, sequence, user) {
    var filters = user.role === 'intern' ?
      [{ column: 'id', operator: 'in', value: templateIds }] : undefined;
    if (user.role === 'intern' && !templateIds.length) {
      onboardingTemplates = [];
      onboardingTemplateItems = [];
      onboardingTemplatesState = { status: 'ready', message: '' };
      return Promise.resolve(true);
    }
    onboardingTemplatesState = { status: 'loading', message: '' };
    var options = {
      columns: 'id,name,description,status,created_by,created_at,updated_at',
      order: { column: 'created_at', ascending: false }
    };
    if (filters) options.filters = filters;
    return selectRows('ojt_onboarding_templates', options).then(function (templates) {
      var ids = templates.map(function (item) { return item.id; });
      if (user.role === 'intern' && templates.some(function (item) {
        return templateIds.indexOf(item.id) < 0;
      })) {
        throw new Error('The assigned onboarding template query returned an unrelated template.');
      }
      if (!ids.length) return { templates: templates, items: [] };
      return selectRows('ojt_onboarding_template_items', {
        columns: 'id,template_id,title,description,is_required,sort_order,created_at,updated_at',
        filters: [{ column: 'template_id', operator: 'in', value: ids }],
        order: [{ column: 'template_id', ascending: true }, { column: 'sort_order', ascending: true }]
      }).then(function (items) {
        return { templates: templates, items: items };
      });
    }).then(function (loaded) {
      if (sequence !== onboardingLoadSequence) return false;
      onboardingTemplates = loaded.templates;
      onboardingTemplateItems = loaded.items;
      onboardingTemplatesState = { status: 'ready', message: '' };
      render();
      return true;
    }).catch(function (error) {
      if (sequence !== onboardingLoadSequence) return false;
      onboardingTemplates = [];
      onboardingTemplateItems = [];
      onboardingTemplatesState = {
        status: 'error',
        message: error && error.message ? error.message : 'Onboarding templates could not be loaded.'
      };
      console.error('[OJT] Unable to load onboarding templates:', error);
      render();
      return false;
    });
  }

  function loadProductionOnboardingData() {
    var user = currentUser();
    var sequence = ++onboardingLoadSequence;
    onboardingRecords = [];
    onboardingTemplates = [];
    onboardingTemplateItems = [];
    if (!user || !currentUserCanView() || user.role === 'intern') {
      onboardingDataState = { status: 'idle', message: '' };
      onboardingTemplatesState = { status: 'idle', message: '' };
      render();
      return Promise.resolve(false);
    }
    onboardingDataState = { status: 'loading', message: '' };
    onboardingTemplatesState = { status: 'loading', message: '' };
    render();
    var options = {
      columns: 'id,application_id,profile_id,template_id,status,started_at,completed_at'
    };
    if (user.role === 'intern') options.filters = [{ column: 'profile_id', value: user.id }];
    return selectRows('ojt_onboarding_records', options).then(function (loadedRecords) {
      if (sequence !== onboardingLoadSequence) return false;
      if (user.role === 'intern' && loadedRecords.some(function (item) {
        return item.profile_id !== user.id;
      })) {
        throw new Error('The onboarding query returned a record outside the signed-in Intern profile.');
      }
      var onboardingIds = loadedRecords.map(function (item) { return item.id; });
      if (!onboardingIds.length) {
        onboardingRecords = [];
        onboardingDataState = { status: 'ready', message: '' };
        return loadProductionTemplates([], sequence, user).then(function () { render(); return true; });
      }
      var profileIds = loadedRecords.map(function (item) { return item.profile_id; }).filter(Boolean);
      return Promise.all([
        selectRows('ojt_onboarding_requirements', {
          columns: 'id,onboarding_id,template_item_id,title,description,is_required,source,status,sort_order,created_by,created_at,updated_at,template_id',
          filters: [{ column: 'onboarding_id', operator: 'in', value: onboardingIds }],
          order: [{ column: 'onboarding_id', ascending: true }, { column: 'sort_order', ascending: true }]
        }),
        selectRows('ojt_onboarding_history', {
          columns: 'id,onboarding_id,requirement_id,actor_id,action,old_value,new_value,reason,created_at',
          filters: [{ column: 'onboarding_id', operator: 'in', value: onboardingIds }],
          order: { column: 'created_at', ascending: true }
        }),
        profileIds.length ? selectRows('profiles', {
          columns: 'id,full_name,email',
          filters: [{ column: 'id', operator: 'in', value: profileIds }]
        }) : Promise.resolve([])
      ]).then(function (related) {
        var requirements = related[0];
        var requirementIds = requirements.map(function (item) { return item.id; });
        var submissionsPromise = requirementIds.length ? selectRows('ojt_onboarding_submissions', {
          columns: 'id,requirement_id,version_number,uploaded_by,storage_path,original_filename,mime_type,file_size,review_status,review_note,reviewed_by,reviewed_at,uploaded_at',
          filters: [{ column: 'requirement_id', operator: 'in', value: requirementIds }],
          order: [{ column: 'requirement_id', ascending: true }, { column: 'version_number', ascending: true }]
        }) : Promise.resolve([]);
        return submissionsPromise.then(function (submissions) {
          var profileById = {};
          related[2].forEach(function (profile) { profileById[profile.id] = profile; });
          var requirementsByOnboarding = {};
          requirements.forEach(function (requirement) {
            if (!requirementsByOnboarding[requirement.onboarding_id]) requirementsByOnboarding[requirement.onboarding_id] = [];
            requirement.submissions = submissions.filter(function (submission) {
              return submission.requirement_id === requirement.id;
            });
            requirementsByOnboarding[requirement.onboarding_id].push(requirement);
          });
          var historyByOnboarding = {};
          related[1].forEach(function (entry) {
            if (!historyByOnboarding[entry.onboarding_id]) historyByOnboarding[entry.onboarding_id] = [];
            historyByOnboarding[entry.onboarding_id].push(entry);
          });
          onboardingRecords = loadedRecords.map(function (item) {
            var application = records.find(function (record) { return record.id === item.application_id; });
            var profile = profileById[item.profile_id] || {};
            return {
              id: item.id,
              applicationId: item.application_id,
              profileId: item.profile_id,
              templateId: item.template_id,
              status: item.status,
              startedAt: item.started_at,
              completedAt: item.completed_at,
              fullName: application && application.fullName || profile.full_name || (user.id === item.profile_id ? user.fullName || user.full_name : '') || 'Intern',
              email: application && application.email || profile.email || (user.id === item.profile_id ? user.email : '') || '',
              school: application && application.school || '',
              course: application && application.course || '',
              requirements: requirementsByOnboarding[item.id] || [],
              history: historyByOnboarding[item.id] || []
            };
          });
          onboardingDataState = { status: 'ready', message: '' };
          return loadProductionTemplates(loadedRecords.map(function (item) { return item.template_id; }).filter(Boolean), sequence, user)
            .then(function () {
              if (!activeOnboardingId || !onboardingRecords.some(function (item) { return item.id === activeOnboardingId; })) {
                activeOnboardingId = user.role === 'intern' && onboardingRecords.length ? onboardingRecords[0].id : '';
              }
              render();
              return true;
            });
        });
      });
    }).catch(function (error) {
      if (sequence !== onboardingLoadSequence) return false;
      onboardingRecords = [];
      onboardingDataState = { status: 'error', message: error && error.message ? error.message : 'Onboarding data could not be loaded.' };
      onboardingTemplatesState = { status: 'error', message: error && error.message ? error.message : 'Onboarding data could not be loaded.' };
      console.error('[OJT] Unable to load production onboarding data:', error);
      render();
      return false;
    });
  }

  function linkedRecordFromResult(result, expectedId) {
    var linked = result && result.data;
    if (Array.isArray(linked)) {
      linked = linked.find(function (item) { return item && item.id === expectedId; }) ||
        (linked.length === 1 ? linked[0] : null);
    }
    if (linked && typeof linked === 'object' && linked.id && linked.id !== expectedId) {
      throw new Error('The account-linking RPC returned a different OJT record than requested.');
    }
    return linked && typeof linked === 'object' ? linked : null;
  }

  function accountLinkErrorMessage(error) {
    var detail = error && error.message ? String(error.message) : '';
    var combined = (detail + ' ' + (error && error.code ? error.code : '')).toLowerCase();
    if (/no matching|no pending|pending intern|account.*not found|no intern account/.test(combined)) {
      return 'No matching pending Intern account was found for this OJT record.';
    }
    if (/personnel.{0,30}conflict|conflict.{0,30}personnel/.test(combined)) {
      return 'The account could not be linked because a conflicting personnel record already exists.';
    }
    if (/already.{0,30}linked|linked.{0,30}another|23505/.test(combined)) {
      return 'This account or OJT record is already linked to another record.';
    }
    if (/unauthori[sz]ed|permission|not allowed|42501|401|403/.test(combined)) {
      return 'Your account is not authorized to link OJT accounts.';
    }
    if (/network|fetch|offline|session|token|auth/.test(combined)) {
      return 'The account-link request could not be completed because of a network or session problem.';
    }
    return 'Account linking failed.' + (detail ? ' ' + detail : ' Please try again.');
  }

  function linkOjtAccount(kind, id) {
    if (isDemoMode()) {
      showToast('Account linking is available only for production OJT records.', 'error');
      return;
    }
    if (!currentUserIsManagement()) {
      showToast('Management permission is required to link OJT accounts.', 'error');
      return;
    }
    var record = kind === 'application' ? getById(id) :
      productionMasterlistRecords.find(function (item) { return item.id === id; });
    var validStatus = kind === 'application' ? record && record.status === 'For Start' :
      record && ['For Start', 'Active'].indexOf(record.status) >= 0;
    if (!record || !record.id || record.profileId || !validStatus) {
      showToast('This OJT record is no longer eligible for account linking.', 'error');
      return;
    }
    var key = kind + ':' + record.id;
    if (linkingActions[key]) return;

    var user = currentUser();
    var userId = user && user.id;
    var service;
    try {
      service = dataService();
      if (typeof service.rpc !== 'function') throw new Error('The centralized OJT RPC service is unavailable.');
    } catch (error) {
      console.error('[OJT] Account-link service is unavailable:', error);
      showToast(accountLinkErrorMessage(error), 'error');
      return;
    }

    linkingActions[key] = true;
    render();
    var functionName = kind === 'application' ? 'link_ojt_onboarding_account' : 'link_ojt_masterlist_account';
    var payload = kind === 'application' ? { target_application_id: record.id } : { target_masterlist_id: record.id };
    var request;
    try {
      request = service.rpc(functionName, payload);
    } catch (error) {
      request = Promise.reject(error);
    }
    Promise.resolve(request).then(function (result) {
      var linked = linkedRecordFromResult(result, record.id);
      var refreshedId = linked && linked.id ? linked.id : record.id;
      var current = currentUser();
      if (!current || current.id !== userId || !currentUserIsManagement()) {
        throw new Error('The signed-in session changed before account linking could be verified.');
      }
      var refreshes = [loadProductionData(), loadProductionMasterlistData(), loadProductionOnboardingData()];
      return Promise.all(refreshes).then(function (loaded) {
        if (loaded.some(function (success) { return !success; })) {
          throw new Error('The RPC completed, but the updated OJT records could not be refreshed.');
        }
        var refreshed = kind === 'application' ? getById(refreshedId) :
          productionMasterlistRecords.find(function (item) { return item.id === refreshedId; });
        if (!refreshed || !refreshed.profileId ||
            (linked && linked.profile_id && refreshed.profileId !== linked.profile_id)) {
          throw new Error('The RPC completed, but the linked profile was not confirmed in the refreshed OJT record.');
        }
        var linkedOnboarding = onboardingRecords.find(function (item) {
          return kind === 'application' ? item.applicationId === refreshedId : item.profileId === refreshed.profileId;
        });
        if (linkedOnboarding && linkedOnboarding.profileId !== refreshed.profileId) {
          throw new Error('The linked profile was confirmed, but the onboarding record did not refresh to the same Intern account.');
        }
        showToast('Account linked successfully. The account was not activated.', 'success');
      });
    }).catch(function (error) {
      console.error('[OJT] Account-link RPC failed or could not be verified:', error);
      showToast(accountLinkErrorMessage(error), 'error');
    }).then(function () {
      delete linkingActions[key];
      render();
    }, function (error) {
      delete linkingActions[key];
      render();
      console.error('[OJT] Account-link completion handler failed:', error);
    });
  }

  function getById(id) {
    return records.find(function (record) { return record.id === id; });
  }

  function ensureOnboarding(record) {
    if (!record.onboarding) {
      record.onboarding = {
        status: record.status === 'For Orientation' ? 'For Orientation' : 'Application Approved',
        accountStatus: 'Not prepared',
        requirements: [
          { label: 'Signed training agreement', done: false },
          { label: 'Orientation completed', done: false },
          { label: 'Department placement confirmed', done: false }
        ]
      };
    }
  }

  function setApplicationStatus(record, status) {
    record.status = status;
    if (['For Orientation', 'For Start', 'Active', 'Completed'].indexOf(status) >= 0) {
      ensureOnboarding(record);
      if (status === 'For Orientation' && record.onboarding.status === 'Application Approved') {
        record.onboarding.status = 'For Orientation';
      }
      if (['For Start', 'Active', 'Completed'].indexOf(status) >= 0) {
        record.ojtId = record.ojtId || 'OJT-' + record.id;
      }
    }
  }

  function pill(status) {
    var palette = {
      'Pending': 'bg-amber-50 text-amber-800 border-amber-200',
      'For Orientation': 'bg-blue-50 text-blue-800 border-blue-200',
      'For Start': 'bg-violet-50 text-violet-800 border-violet-200',
      'Active': 'bg-emerald-50 text-emerald-800 border-emerald-200',
      'Completed': 'bg-slate-100 text-slate-700 border-slate-200',
      'Withdrawn': 'bg-rose-50 text-rose-800 border-rose-200',
      'Application Approved': 'bg-blue-50 text-blue-800 border-blue-200',
      'Onboarding Requirements': 'bg-amber-50 text-amber-800 border-amber-200',
      'Account Preparation': 'bg-violet-50 text-violet-800 border-violet-200',
      'Account Created': 'bg-emerald-50 text-emerald-800 border-emerald-200',
      'Created': 'bg-emerald-50 text-emerald-800 border-emerald-200',
      'Prepared': 'bg-violet-50 text-violet-800 border-violet-200',
      'Not prepared': 'bg-slate-50 text-slate-700 border-slate-200'
    };
    return '<span class="inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold ' +
      (palette[status] || 'bg-slate-50 text-slate-700 border-slate-200') + '">' + esc(status) + '</span>';
  }

  function selectOptions(items, selected) {
    return items.map(function (item) {
      return '<option value="' + esc(item) + '"' + (item === selected ? ' selected' : '') + '>' + esc(item) + '</option>';
    }).join('');
  }

  function button(action, label, id, classes, extra) {
    return '<button type="button" data-action="' + esc(action) + '"' + (id ? ' data-id="' + esc(id) + '"' : '') +
      (extra || '') + ' class="' + (classes || 'px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50') + '">' + label + '</button>';
  }

  function pageHeader() {
    var sections = [
      ['applications', 'OJT Applications', 'fa-file-lines'],
      ['masterlist', 'OJT Masterlist', 'fa-users'],
      ['onboarding', 'Onboarding', 'fa-clipboard-check']
    ];
    var count = records.length;
    var active = records.filter(function (record) { return record.status === 'Active'; }).length;
    var pending = records.filter(function (record) { return record.status === 'Pending'; }).length;
    var inOnboarding = isDemoMode() ?
      records.filter(function (record) { return !!record.onboarding && record.onboarding.accountStatus !== 'Created'; }).length :
      onboardingRecords.filter(function (record) { return String(record.status).toLowerCase() !== 'completed'; }).length;
    return '<section class="rounded-2xl bg-gradient-to-r from-thryve-900 via-thryve-800 to-thryve-900 p-5 text-white shadow-lg">' +
      '<div class="flex flex-wrap items-start justify-between gap-3"><div><p class="text-[11px] font-bold uppercase tracking-[.15em] text-emerald-200">People operations</p>' +
      '<h1 class="mt-1 text-xl font-extrabold">OJT Information</h1><p class="mt-1 text-xs text-white/75">' +
      (isDemoMode() ? 'Manage applications, personnel records, and onboarding in one place.' : 'Review live OJT applications, Masterlist records, and onboarding checklists.') +
      '</p></div>' +
      '<span class="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-semibold">' +
      (isDemoMode() ? 'Frontend demo · mock data only' : 'Live Supabase data') + '</span></div>' +
      '<div class="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">' +
      [['Applications', count], ['Pending review', pending], ['Active OJT', active], ['In onboarding', inOnboarding]].map(function (item) {
        return '<div class="rounded-xl border border-white/10 bg-white/10 px-3 py-2"><p class="text-[10px] uppercase tracking-wide text-white/70">' + item[0] +
          '</p><p class="mt-0.5 text-lg font-extrabold">' + item[1] + '</p></div>';
      }).join('') + '</div></section>' +
      '<nav class="flex gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5" aria-label="OJT sections">' +
      sections.map(function (item) {
        var selected = activeSection === item[0];
        return '<button type="button" data-section="' + item[0] + '" aria-current="' + (selected ? 'page' : 'false') +
          '" class="inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition ' +
          (selected ? 'bg-thryve-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100') + '"><i class="fa-solid ' + item[2] +
          '" aria-hidden="true"></i>' + item[1] + '</button>';
      }).join('') + '</nav>';
  }

  function card(content, extraClass) {
    return '<section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ' + (extraClass || '') + '">' + content + '</section>';
  }

  function tableHead(columns, sort) {
    return '<thead><tr class="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">' +
      columns.map(function (column) {
        var label = column[0];
        var key = column[1];
        return '<th class="whitespace-nowrap px-3 py-3">' + (key ? '<button type="button" data-sort="' + esc(key) +
          '" class="inline-flex items-center gap-1 hover:text-thryve-700">' + label + (sort.key === key ? (sort.direction === 'asc' ? ' ↑' : ' ↓') : '') + '</button>' : label) + '</th>';
      }).join('') + '</tr></thead>';
  }

  function filteredRows(section, source) {
    var view = viewState[section];
    var query = view.query.trim().toLowerCase();
    var rows = source.filter(function (record) {
      var onboardingStatus = record.onboarding && record.onboarding.status;
      var searchableValues = section === 'masterlist' && !isDemoMode() ?
        [record.name, record.internId, record.emailAddress, record.university, record.courseTaking, record.yearLevel, record.applicationId] :
        [record.fullName, record.internId, record.email, record.school, record.course, record.department,
          record.applicationReference, record.applicationId, record.ojtId];
      var searchable = searchableValues.join(' ').toLowerCase();
      if (query && searchable.indexOf(query) < 0) return false;
      if (section === 'applications' && view.status !== 'All statuses' && record.status !== view.status) return false;
      if (section === 'masterlist') {
        if (view.status !== 'All statuses' && record.status !== view.status) return false;
        if (isDemoMode()) {
          if (view.department !== 'All departments' && record.department !== view.department) return false;
          if (view.school !== 'All schools' && record.school !== view.school) return false;
        }
      }
      if (section === 'onboarding' && view.status !== 'All stages' && onboardingStatus !== view.status) return false;
      return true;
    });
    rows.sort(function (a, b) {
      var left = a[view.sort] == null ? '' : a[view.sort];
      var right = b[view.sort] == null ? '' : b[view.sort];
      if (typeof left === 'number' && typeof right === 'number') return (left - right) * (view.direction === 'asc' ? 1 : -1);
      return String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: 'base' }) * (view.direction === 'asc' ? 1 : -1);
    });
    view.page = Math.min(view.page, Math.max(1, Math.ceil(rows.length / view.size)));
    return rows;
  }

  function pagination(section, total) {
    var view = viewState[section];
    var pages = Math.max(1, Math.ceil(total / view.size));
    view.page = Math.min(view.page, pages);
    var start = total ? (view.page - 1) * view.size + 1 : 0;
    var end = Math.min(total, view.page * view.size);
    return '<div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-3 py-3 text-xs text-slate-500">' +
      '<span>Showing ' + start + '–' + end + ' of ' + total + '</span><div class="flex items-center gap-2"><label class="flex items-center gap-1">Rows' +
      '<select data-page-size="' + section + '" class="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs">' +
      PAGE_SIZE_OPTIONS.map(function (size) { return '<option value="' + size + '"' + (view.size === size ? ' selected' : '') + '>' + size + '</option>'; }).join('') +
      '</select></label>' + button('page-prev', 'Previous', null, 'rounded-lg border border-slate-300 px-2.5 py-1 font-semibold disabled:opacity-40', ' data-list="' + section + '"' + (view.page <= 1 ? ' disabled' : '')) +
      '<span>Page ' + view.page + ' of ' + pages + '</span>' +
      button('page-next', 'Next', null, 'rounded-lg border border-slate-300 px-2.5 py-1 font-semibold disabled:opacity-40', ' data-list="' + section + '"' + (view.page >= pages ? ' disabled' : '')) +
      '</div></div>';
  }

  function toolbar(section, options) {
    var view = viewState[section];
    var html = '<div class="mb-4 flex flex-wrap gap-2"><label class="relative min-w-[220px] flex-1"><span class="sr-only">Search</span><i class="fa-solid fa-magnifying-glass absolute left-3 top-2.5 text-xs text-slate-400" aria-hidden="true"></i>' +
      '<input data-query="' + section + '" value="' + esc(view.query) + '" placeholder="' + esc(options.placeholder) + '" class="w-full rounded-lg border border-slate-300 py-2 pl-8 pr-3 text-xs focus:border-thryve-600 focus:outline-none"></label>';
    if (options.statuses) {
      html += '<label><span class="sr-only">Filter by status</span><select data-filter="status" data-list="' + section + '" class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">' +
        selectOptions(options.statuses, view.status) + '</select></label>';
    }
    if (options.departments) {
      html += '<label><span class="sr-only">Filter by department</span><select data-filter="department" data-list="' + section + '" class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">' +
        selectOptions(options.departments, view.department) + '</select></label>';
    }
    if (options.schools) {
      html += '<label><span class="sr-only">Filter by school</span><select data-filter="school" data-list="' + section + '" class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">' +
        selectOptions(options.schools, view.school) + '</select></label>';
    }
    return html + '</div>';
  }

  function emptyRow(columns, message) {
    return '<tr><td colspan="' + columns + '" class="px-4 py-12 text-center"><div class="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400"><i class="fa-solid fa-folder-open"></i></div>' +
      '<p class="text-sm font-bold text-slate-700">' + message + '</p><p class="mt-1 text-xs text-slate-500">Try changing your search or filters.</p></td></tr>';
  }

  function internProgressView() {
    if (!isDemoMode() && dataState.status !== 'ready') {
      var loading = dataState.status === 'loading';
      var error = dataState.status === 'error';
      return card('<div class="py-8 text-center" role="' + (error ? 'alert' : 'status') + '">' +
        '<p class="text-sm font-bold text-slate-700">' +
        esc(loading ? 'Loading your OJT progress…' : dataState.message || 'Your OJT progress is not available.') + '</p>' +
        (error ? button('retry-load', 'Retry', null, 'mt-4 rounded-lg bg-thryve-600 px-4 py-2 text-xs font-bold text-white') : '') +
        '</div>');
    }
    var user = currentUser();
    var mine = records.filter(function (record) { return user && record.profileId === user.id; });
    if (!mine.length) {
      return '<section class="rounded-2xl border border-slate-200 bg-white p-5"><h1 class="text-xl font-extrabold text-slate-900">My OJT Progress</h1>' +
        '<p class="mt-3 text-xs text-slate-600">No OJT progress is currently linked to your account.</p></section>';
    }
    return '<section class="rounded-2xl border border-slate-200 bg-white p-5"><h1 class="text-xl font-extrabold text-slate-900">My OJT Progress</h1>' +
      '<div class="mt-4 space-y-4">' + mine.map(function (record) {
        return '<article class="rounded-xl border border-slate-200 p-4"><div class="flex flex-wrap items-start justify-between gap-2">' +
          '<div><h2 class="text-sm font-bold text-slate-900">' + esc(record.school || 'School unavailable') + '</h2>' +
          '<p class="mt-1 text-xs text-slate-600">' + esc(record.course || 'Course unavailable') +
          (record.yearLevel ? ' · ' + esc(record.yearLevel) : '') + '</p></div>' + pill(record.status) + '</div>' +
          '<dl class="mt-4 grid gap-3 text-xs sm:grid-cols-3">' +
          '<div><dt class="text-[10px] font-bold uppercase text-slate-500">Required hours</dt><dd class="mt-1 font-semibold">' +
          esc(record.requiredHours == null ? 'Unavailable' : record.requiredHours) + '</dd></div>' +
          '<div><dt class="text-[10px] font-bold uppercase text-slate-500">Target date</dt><dd class="mt-1 font-semibold">' +
          esc(record.targetDate || 'Not set') + '</dd></div>' +
          '<div><dt class="text-[10px] font-bold uppercase text-slate-500">Expected start</dt><dd class="mt-1 font-semibold">' +
          esc(record.expectedStartDate || 'Not set') + '</dd></div></dl>' +
          (record.schoolRequirements ? '<p class="mt-4 text-xs text-slate-600">' + esc(record.schoolRequirements) + '</p>' : '') +
          documentsSection(record) + '</article>';
      }).join('') + '</div></section>';
  }

  function applicationTable() {
    if (!isDemoMode() && dataState.status !== 'ready') {
      var loading = dataState.status === 'loading';
      var error = dataState.status === 'error';
      var message = loading ? 'Loading OJT applications…' :
        error ? dataState.message : 'Sign in with an authorized account to load OJT applications.';
      return card('<div class="py-10 text-center" role="' + (error ? 'alert' : 'status') + '">' +
        '<p class="text-sm font-bold text-slate-700">' + esc(message) + '</p>' +
        (error ? button('retry-load', 'Retry', null, 'mt-4 rounded-lg bg-thryve-600 px-4 py-2 text-xs font-bold text-white hover:bg-thryve-800') : '') +
        '</div>');
    }
    var rows = filteredRows('applications', records);
    var view = viewState.applications;
    var visible = rows.slice((view.page - 1) * view.size, view.page * view.size);
    var columns = [['Reference ID', null], ['Date Applied', 'dateApplied'], ['Full Name', 'fullName'], ['Email Address', 'email'], ['Phone Number', null], ['School', 'school'], ['Course Taking', 'course'], ['Status', 'status'], ['Actions', null]];
    var markup = '<div class="overflow-x-auto"><table class="w-full min-w-[1120px] border-collapse text-left text-xs">' + tableHead(columns, view) + '<tbody>' +
      (visible.length ? visible.map(function (record) {
        var reference = record.applicationReference || (isDemoMode() ? record.applicationId : '');
        var linkAction = accountLinkButton(record, 'application');
        return '<tr class="border-b border-slate-100 text-slate-700 hover:bg-slate-50/70"><td class="whitespace-nowrap px-3 py-3 font-bold text-slate-800">' + esc(reference || 'Not assigned') +
          '</td><td class="whitespace-nowrap px-3 py-3">' + esc(record.dateApplied) + '</td><td class="whitespace-nowrap px-3 py-3 font-semibold">' + esc(record.fullName) +
          '</td><td class="px-3 py-3">' + esc(record.email) + '</td><td class="whitespace-nowrap px-3 py-3">' + esc(record.phone) + '</td><td class="px-3 py-3">' + esc(record.school) +
          '</td><td class="px-3 py-3">' + esc(record.course) + '</td><td class="px-3 py-3">' + pill(record.status) + '</td><td class="whitespace-nowrap px-3 py-3">' +
          '<div class="flex flex-wrap gap-1.5">' + button('view-application', 'Edit', record.id, 'rounded-lg bg-thryve-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-thryve-800') +
          linkAction + '</div></td></tr>';
      }).join('') : emptyRow(9, records.length ? 'No applications match these filters.' : 'No OJT applications are linked to this account.')) + '</tbody></table></div>' + pagination('applications', rows.length);
    return card('<div class="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 class="text-sm font-extrabold text-slate-900">OJT Applications</h2><p class="mt-1 text-xs text-slate-500">Review applicant information and manage application status.</p></div>' +
      (currentUserCanManage() ? button('create-application', 'Add Application', null, 'rounded-lg bg-thryve-600 px-3 py-2 text-xs font-bold text-white hover:bg-thryve-800') : '') + '</div>' +
      toolbar('applications', { placeholder: 'Search name, email, school, or course', statuses: ['All statuses'].concat(STATUSES) }) + markup);
  }

  function actionMenu(record) {
    return '<details class="relative inline-block text-left"><summary class="cursor-pointer list-none rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">Actions <i class="fa-solid fa-chevron-down ml-1 text-[9px]"></i></summary>' +
      '<div class="absolute right-0 z-20 mt-1 min-w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">' +
      (isDemoMode() ? button('view-profile', 'View Profile', record.id, 'block w-full rounded-md px-3 py-2 text-left text-xs hover:bg-slate-50') : '') +
      button('edit-application', 'Edit Record', record.id, 'block w-full rounded-md px-3 py-2 text-left text-xs hover:bg-slate-50') +
      button('update-status', 'Update Status', record.id, 'block w-full rounded-md px-3 py-2 text-left text-xs hover:bg-slate-50') +
      button('view-requirements', 'View Requirements', record.id, 'block w-full rounded-md px-3 py-2 text-left text-xs hover:bg-slate-50') + '</div></details>';
  }

  function accountLinkButton(record, kind) {
    if (isDemoMode() || !currentUserIsManagement() || !record || !record.id || record.profileId) return '';
    var eligible = kind === 'application' ? record.status === 'For Start' :
      ['For Start', 'Active'].indexOf(record.status) >= 0;
    if (!eligible) return '';
    var key = kind + ':' + record.id;
    var pending = !!linkingActions[key];
    return button('link-' + kind + '-account', pending ? 'Linking…' : 'Link Account', record.id,
      'rounded-lg border border-emerald-700 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-50 disabled:cursor-wait disabled:opacity-60',
      pending ? ' disabled aria-busy="true"' : '');
  }

  function masterlistTable() {
    if (!isDemoMode() && masterlistDataState.status !== 'ready') {
      var loading = masterlistDataState.status === 'loading';
      var error = masterlistDataState.status === 'error';
      var message = loading ? 'Loading OJT Masterlist records…' :
        error ? masterlistDataState.message : 'Select OJT Masterlist to load records.';
      return card('<div class="py-10 text-center" role="' + (error ? 'alert' : 'status') + '">' +
        '<p class="text-sm font-bold text-slate-700">' + esc(message) + '</p>' +
        (error ? button('retry-masterlist-load', 'Retry', null, 'mt-4 rounded-lg bg-thryve-600 px-4 py-2 text-xs font-bold text-white hover:bg-thryve-800') : '') +
        '</div>');
    }
    var source = isDemoMode() ? records : productionMasterlistRecords;
    var masterlist = source.filter(function (record) { return ['For Start', 'Active', 'Completed'].indexOf(record.status) >= 0; });
    var departments = isDemoMode() ? Array.from(new Set(masterlist.map(function (record) { return record.department; }))).sort() : [];
    var schools = isDemoMode() ? Array.from(new Set(masterlist.map(function (record) { return record.school; }))).sort() : [];
    if (!isDemoMode() && viewState.masterlist.sort === 'fullName') viewState.masterlist.sort = 'name';
    if (isDemoMode() && viewState.masterlist.sort === 'name') viewState.masterlist.sort = 'fullName';
    var rows = filteredRows('masterlist', masterlist);
    var view = viewState.masterlist;
    var visible = rows.slice((view.page - 1) * view.size, view.page * view.size);
    if (!isDemoMode()) {
      var productionColumns = [
        ['Intern ID', 'internId'], ['Name', 'name'], ['Email', 'emailAddress'],
        ['University', 'university'], ['Course', 'courseTaking'], ['Year Level', 'yearLevel'],
        ['Status', 'status'], ['Actions', null]
      ];
      return card('<div class="mb-4"><h2 class="text-sm font-extrabold text-slate-900">OJT Masterlist</h2>' +
        '<p class="mt-1 text-xs text-slate-500">Production Masterlist records. Account linking does not activate accounts.</p></div>' +
        toolbar('masterlist', {
          placeholder: 'Search name, email, university, or course',
          statuses: ['All statuses', 'For Start', 'Active', 'Completed']
        }) + '<div class="overflow-x-auto"><table class="w-full min-w-[1080px] border-collapse text-left text-xs">' +
        tableHead(productionColumns, view) + '<tbody>' +
        (visible.length ? visible.map(function (record) {
          return '<tr class="border-b border-slate-100 text-slate-700 hover:bg-slate-50/70"><td class="whitespace-nowrap px-3 py-3 font-mono font-bold text-slate-700">' + (record.internId == null || record.internId === '' ? '—' : esc(record.internId)) +
            '</td><td class="whitespace-nowrap px-3 py-3 font-semibold">' + esc(record.name) +
            '</td><td class="px-3 py-3">' + esc(record.emailAddress) +
            '</td><td class="px-3 py-3">' + esc(record.university) + '</td><td class="px-3 py-3">' + esc(record.courseTaking) +
            '</td><td class="whitespace-nowrap px-3 py-3">' + esc(record.yearLevel) + '</td><td class="px-3 py-3">' + pill(record.status) +
            '</td><td class="whitespace-nowrap px-3 py-3">' + (accountLinkButton(record, 'masterlist') || '—') + '</td></tr>';
        }).join('') : emptyRow(productionColumns.length, 'No OJT records found.')) + '</tbody></table></div>' + pagination('masterlist', rows.length));
    }
    var columns = [['Intern ID', 'internId'], ['Full Name', 'fullName'], ['OJT ID', 'ojtId'], ['Email', 'email'], ['School', 'school'], ['Course', 'course'], ['Department', 'department'], ['Required Hours', 'requiredHours'], ['Rendered Hours', 'renderedHours'], ['Target Date', 'targetDate'], ['Status', 'status'], ['Actions', null]];
    return card('<div class="mb-4"><h2 class="text-sm font-extrabold text-slate-900">OJT Masterlist</h2><p class="mt-1 text-xs text-slate-500">' +
      (isDemoMode() ? 'Approved interns and current OJT personnel. Rendered hours are sample values only.' : 'Production Masterlist records. Account linking does not activate accounts.') + '</p></div>' +
      toolbar('masterlist', {
        placeholder: 'Search name, email, school, or course',
        statuses: ['All statuses', 'For Start', 'Active', 'Completed'],
        departments: ['All departments'].concat(departments),
        schools: ['All schools'].concat(schools)
      }) + '<div class="overflow-x-auto"><table class="w-full min-w-[1320px] border-collapse text-left text-xs">' + tableHead(columns, view) + '<tbody>' +
      (visible.length ? visible.map(function (record) {
        var hasHours = Number.isFinite(record.requiredHours) && Number.isFinite(record.renderedHours);
        var remaining = hasHours ? Math.max(0, record.requiredHours - record.renderedHours) : null;
        var actions = isDemoMode() ? actionMenu(record) : accountLinkButton(record, 'masterlist');
        return '<tr class="border-b border-slate-100 text-slate-700 hover:bg-slate-50/70"><td class="whitespace-nowrap px-3 py-3 font-mono font-bold text-slate-700">' + (record.internId == null || record.internId === '' ? '—' : esc(record.internId)) +
          '</td><td class="whitespace-nowrap px-3 py-3 font-semibold">' + esc(record.fullName) + '</td><td class="whitespace-nowrap px-3 py-3 font-bold text-slate-800">' + esc(record.ojtId || '—') +
          '</td><td class="px-3 py-3">' + esc(record.email) +
          '</td><td class="px-3 py-3">' + esc(record.school) + '</td><td class="px-3 py-3">' + esc(record.course) + '</td><td class="px-3 py-3">' + esc(record.department) +
          '</td><td class="px-3 py-3">' + (Number.isFinite(record.requiredHours) ? Number(record.requiredHours).toLocaleString() + ' hrs' : '—') +
          '</td><td class="px-3 py-3">' + (Number.isFinite(record.renderedHours) ? Number(record.renderedHours).toLocaleString() + ' hrs' : '—') +
          (remaining == null ? '' : ' <span class="text-slate-400">(remaining ' + remaining.toLocaleString() + ')</span>') + '</td><td class="whitespace-nowrap px-3 py-3">' + esc(record.targetDate) +
          '</td><td class="px-3 py-3">' + pill(record.status) + '</td><td class="px-3 py-3">' + (actions || '—') + '</td></tr>';
      }).join('') : emptyRow(12, 'No OJT records found.')) + '</tbody></table></div>' + pagination('masterlist', rows.length));
  }

  function onboardingTable() {
    var onboarding = records.filter(function (record) {
      return !!record.onboarding && ['For Orientation', 'For Start', 'Active', 'Completed'].indexOf(record.status) >= 0;
    });
    var rows = filteredRows('onboarding', onboarding);
    var view = viewState.onboarding;
    var visible = rows.slice((view.page - 1) * view.size, view.page * view.size);
    var columns = [['Applicant Name', 'fullName'], ['Email', 'email'], ['School', 'school'], ['Course', 'course'], ['Onboarding Status', null], ['Required Documents', null], ['Account Creation Status', null], ['Actions', null]];
    var body = visible.map(function (record) {
      var requirements = record.onboarding.requirements || [];
      var complete = requirements.filter(function (item) { return item.done; }).length;
      var docs = record.documents.filter(function (item) { return item.required; });
      var docsComplete = docs.filter(function (item) { return item.done; }).length;
      return '<tr class="border-b border-slate-100 text-slate-700 hover:bg-slate-50/70"><td class="whitespace-nowrap px-3 py-3 font-semibold">' + esc(record.fullName) +
        '</td><td class="px-3 py-3">' + esc(record.email) + '</td><td class="px-3 py-3">' + esc(record.school) + '</td><td class="px-3 py-3">' + esc(record.course) +
        '</td><td class="px-3 py-3">' + pill(record.onboarding.status) + '<p class="mt-1 text-[10px] text-slate-500">' + complete + '/' + requirements.length + ' onboarding checks</p></td>' +
        '<td class="whitespace-nowrap px-3 py-3">' + docsComplete + '/' + docs.length + ' complete</td><td class="px-3 py-3">' + pill(record.onboarding.accountStatus) +
        '</td><td class="whitespace-nowrap px-3 py-3"><div class="flex flex-wrap gap-1.5">' +
        button('view-onboarding', 'Progress', record.id) + button('check-onboarding', 'Requirements', record.id) +
        (record.onboarding.accountStatus === 'Not prepared' ? button('prepare-account', 'Prepare account', record.id) :
          record.onboarding.accountStatus === 'Prepared' ? button('create-account', 'Mark created', record.id, 'rounded-lg bg-thryve-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-thryve-800') : '') +
        '</div></td></tr>';
    }).join('');
    return card('<div class="mb-4"><h2 class="text-sm font-extrabold text-slate-900">Onboarding</h2><p class="mt-1 text-xs text-slate-500">Track approved applicants through orientation, requirements, and mock account preparation.</p></div>' +
      toolbar('onboarding', { placeholder: 'Search name, email, school, or course', statuses: ['All stages'].concat(ONBOARDING_STAGES) }) +
      '<div class="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-5">' + ONBOARDING_STAGES.map(function (stage, index) {
        return '<div class="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"><span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-extrabold text-emerald-800">' + (index + 1) +
          '</span><span class="text-[10px] font-bold leading-tight text-slate-700">' + esc(stage) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="overflow-x-auto"><table class="w-full min-w-[1120px] border-collapse text-left text-xs">' + tableHead(columns, view) + '<tbody>' +
      (body || emptyRow(8, 'No applicants are currently in onboarding.')) + '</tbody></table></div>' + pagination('onboarding', rows.length));
  }

  function onboardingStatusLabel(status) {
    var value = String(status || '').toLowerCase().replace(/[\s-]+/g, '_');
    var labels = {
      not_started: 'Not Started',
      in_progress: 'In Progress',
      completed: 'Completed',
      pending: 'Pending',
      submitted: 'Submitted',
      approved: 'Approved',
      rejected: 'Rejected',
      cancelled: 'Cancelled',
      active: 'Active',
      draft: 'Draft',
      archived: 'Archived'
    };
    return labels[value] || String(status || 'Not Started');
  }

  function onboardingPill(status) {
    var label = onboardingStatusLabel(status);
    var styles = {
      'Not Started': 'bg-slate-50 text-slate-700 border-slate-200',
      'In Progress': 'bg-amber-50 text-amber-800 border-amber-200',
      'Completed': 'bg-emerald-50 text-emerald-800 border-emerald-200',
      'Pending': 'bg-slate-50 text-slate-700 border-slate-200',
      'Submitted': 'bg-blue-50 text-blue-800 border-blue-200',
      'Approved': 'bg-emerald-50 text-emerald-800 border-emerald-200',
      'Rejected': 'bg-rose-50 text-rose-800 border-rose-200',
      'Cancelled': 'bg-slate-100 text-slate-500 border-slate-200',
      'Active': 'bg-emerald-50 text-emerald-800 border-emerald-200',
      'Draft': 'bg-blue-50 text-blue-800 border-blue-200',
      'Archived': 'bg-slate-100 text-slate-500 border-slate-200'
    };
    return '<span class="inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold ' +
      (styles[label] || 'bg-slate-50 text-slate-700 border-slate-200') + '">' + esc(label) + '</span>';
  }

  function templateItems(templateId) {
    return onboardingTemplateItems.filter(function (item) { return item.template_id === templateId; })
      .sort(function (a, b) { return Number(a.sort_order || 0) - Number(b.sort_order || 0); });
  }

  function onboardingViewTabs() {
    return '<div class="flex gap-2">' + [['progress', 'Progress'], ['templates', 'Templates']].map(function (item) {
      var selected = onboardingView === item[0];
      return '<button type="button" data-onboarding-view="' + item[0] + '" aria-pressed="' + selected + '" class="' +
        (selected ? 'rounded-lg bg-thryve-600 px-3 py-2 text-xs font-bold text-white' : 'rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700') +
        '">' + item[1] + '</button>';
    }).join('') + '</div>';
  }

  function templateManagementView() {
    if (onboardingTemplatesState.status !== 'ready') {
      var loading = onboardingTemplatesState.status === 'loading';
      var error = onboardingTemplatesState.status === 'error';
      return card(onboardingViewTabs() + '<div class="py-8 text-center" role="' + (error ? 'alert' : 'status') + '"><p class="text-sm font-bold text-slate-700">' +
        esc(loading ? 'Loading onboarding templates…' : onboardingTemplatesState.message || 'Templates are not available.') + '</p>' +
        (error ? button('retry-onboarding-load', 'Retry', null, 'mt-3 rounded-lg bg-thryve-600 px-4 py-2 text-xs font-bold text-white') : '') + '</div>');
    }
    var active = onboardingTemplates.find(function (item) { return String(item.status).toLowerCase() === 'active'; });
    var editable = currentUserCanManageTemplates();
    var items = onboardingTemplates.map(function (template) {
      var status = String(template.status || '').toLowerCase();
      var readOnly = status === 'archived';
      var checklist = templateItems(template.id);
      var activate = editable && status === 'draft' ?
        button('activate-onboarding-template', onboardingTemplateActionPending ? 'Activating…' : 'Activate', template.id,
          'rounded-lg bg-thryve-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-thryve-800',
          onboardingTemplateActionPending ? ' disabled aria-busy="true"' : '') : '';
      var edit = editable && status === 'draft' ?
        '<button type="button" disabled title="Template saving is disabled pending verification of the deployed RPC payload contract." class="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-400 disabled:cursor-not-allowed">Edit draft (temporarily unavailable)</button>' : '';
      return '<details class="rounded-xl border border-slate-200 bg-white p-4" ' + (status === 'active' ? 'open' : '') + '><summary class="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">' +
        '<span class="font-bold text-sm text-slate-900">' + esc(template.name) + (status === 'active' ? ' <span class="ml-1 text-emerald-700">(Current active template)</span>' : '') + '</span>' +
        '<span class="flex items-center gap-2">' + onboardingPill(status) + (readOnly ? '<span class="text-[10px] text-slate-500">Read only</span>' : '') + '</span></summary>' +
        '<p class="mt-2 text-xs text-slate-600">' + esc(template.description || 'No description provided.') + '</p>' +
        '<div class="mt-3 flex flex-wrap items-center justify-between gap-2"><p class="text-[11px] font-semibold text-slate-500">' + checklist.length + ' checklist item' + (checklist.length === 1 ? '' : 's') + '</p>' +
        '<div class="flex flex-wrap gap-2">' + edit + activate + '</div></div>' +
        '<ol class="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 px-3">' +
        (checklist.map(function (item) {
          return '<li class="py-2 text-xs"><div class="flex flex-wrap items-center gap-2"><span class="font-semibold text-slate-800">' + esc(item.title) + '</span>' +
            '<span class="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">' + (item.is_required ? 'Required' : 'Optional') + '</span></div>' +
            (item.description ? '<p class="mt-1 text-slate-500">' + esc(item.description) + '</p>' : '') + '</li>';
        }).join('') || '<li class="py-3 text-xs text-slate-500">No checklist items.</li>') + '</ol></details>';
    }).join('');
    return card('<div class="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 class="text-sm font-extrabold text-slate-900">Onboarding templates</h2>' +
      '<p class="mt-1 text-xs text-slate-500">Active, draft, and archived templates. Archived templates are read-only and cannot be reactivated.</p></div>' +
      '<div class="flex flex-wrap gap-2">' + onboardingViewTabs() +
      '<button type="button" disabled title="Template saving is disabled pending verification of the deployed RPC payload contract." class="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-400 disabled:cursor-not-allowed">' +
      (editable ? 'Create draft (temporarily unavailable)' : 'Template editing unavailable') + '</button></div></div>' +
      (active ? '<p class="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800" role="status">Current active template: <strong>' + esc(active.name) + '</strong>.</p>' :
        '<p class="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800" role="status">No active onboarding template is configured. A new For Start transaction will be rejected until an eligible template is activated.</p>') +
      '<p class="mb-3 text-xs text-amber-800" role="status">Template editing and saving are temporarily unavailable pending verification of the deployed save RPC payload and return contract.</p>' +
      '<div class="space-y-3">' + (items || '<p class="py-6 text-center text-xs text-slate-500">No onboarding templates are available.</p>') + '</div>');
  }

  function latestSubmission(requirement) {
    var submissions = (requirement.submissions || []).slice().sort(function (a, b) {
      return Number(b.version_number || 0) - Number(a.version_number || 0);
    });
    return submissions[0] || null;
  }

  function onboardingRequirementMarkup(onboarding, requirement) {
    var user = currentUser();
    var hr = currentUserCanManage();
    var latest = latestSubmission(requirement);
    var status = String(requirement.status || '').toLowerCase();
    var canUpload = user && user.role === 'intern' && ['pending', 'rejected'].indexOf(status) >= 0 &&
      !(latest && String(latest.review_status).toLowerCase() === 'pending');
    var submissions = (requirement.submissions || []).slice().sort(function (a, b) {
      return Number(b.version_number || 0) - Number(a.version_number || 0);
    });
    var submissionMarkup = submissions.length ? submissions.map(function (submission) {
      var reviewNote = submission.review_note ? '<p class="mt-1 text-[11px] text-slate-600"><strong>Review note:</strong> ' + esc(submission.review_note) + '</p>' : '';
      var reviewForm = hr && latest && latest.id === submission.id &&
        String(submission.review_status).toLowerCase() === 'pending' ?
        '<form data-onboarding-form="review-submission" data-submission-id="' + esc(submission.id) + '" class="mt-2 flex flex-wrap items-end gap-2">' +
        '<label class="min-w-[180px] flex-1 text-[10px] font-semibold text-slate-600">Review note<input name="review_note" class="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" placeholder="Required when rejecting"></label>' +
        '<label class="text-[10px] font-semibold text-slate-600">Decision<select name="decision" class="mt-1 block rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"><option value="approved">Approve</option><option value="rejected">Reject</option></select></label>' +
        '<button type="submit" class="rounded-lg bg-thryve-600 px-3 py-1.5 text-xs font-bold text-white">Save review</button></form>' : '';
      return '<li class="border-t border-slate-100 py-2 text-xs"><div class="flex flex-wrap items-center gap-2"><span class="font-semibold">Version ' + esc(submission.version_number) + '</span>' +
        onboardingPill(submission.review_status) + '<span class="text-slate-500">' + esc(submission.original_filename) + '</span>' +
        '<button type="button" data-action="download-onboarding-file" data-id="' + esc(submission.id) + '" class="ml-auto text-[11px] font-bold text-thryve-700 underline">Download</button></div>' +
        '<p class="mt-1 text-[10px] text-slate-500">Uploaded ' + esc(submission.uploaded_at ? new Date(submission.uploaded_at).toLocaleString() : '—') + ' · ' + esc(submission.file_size) + ' bytes</p>' +
        reviewNote + reviewForm + '</li>';
    }).join('') : '<li class="py-2 text-xs text-slate-500">No document submissions.</li>';
    var managementActions = '';
    if (hr && status !== 'cancelled') {
      var canEdit = ['approved', 'cancelled'].indexOf(status) < 0;
      managementActions = '<div class="mt-3 grid gap-2">' +
        (canEdit ? '<form data-onboarding-form="update-requirement" data-requirement-id="' + esc(requirement.id) + '" class="grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">' +
          '<label class="text-[10px] font-semibold text-slate-600">Title<input name="requirement_title" required value="' + esc(requirement.title) + '" class="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"></label>' +
          '<label class="text-[10px] font-semibold text-slate-600">Description<input name="requirement_description" value="' + esc(requirement.description || '') + '" class="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"></label>' +
          '<label class="flex items-center gap-2 text-xs text-slate-700"><input name="required_flag" type="checkbox" ' + (requirement.is_required ? 'checked' : '') + '> Required</label>' +
          '<label class="text-[10px] font-semibold text-slate-600">Reason for change<input name="reason" required class="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"></label>' +
          '<button type="submit" class="justify-self-start rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700">Save requirement</button></form>' : '') +
        (status === 'approved' ? '<form data-onboarding-form="reopen-requirement" data-requirement-id="' + esc(requirement.id) + '" class="flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-3">' +
          '<label class="min-w-[200px] flex-1 text-[10px] font-semibold text-slate-600">Reason to reopen (required)<input name="reason" required class="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"></label>' +
          '<button type="submit" class="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700">Reopen requirement</button></form>' : '') +
        (canEdit ? '<form data-onboarding-form="cancel-requirement" data-requirement-id="' + esc(requirement.id) + '" class="flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-3">' +
          '<label class="min-w-[200px] flex-1 text-[10px] font-semibold text-slate-600">Cancellation reason<input name="reason" required class="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"></label>' +
          '<button type="submit" class="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-bold text-rose-700">Cancel requirement</button></form>' : '') +
        '</div>';
    }
    var uploadMarkup = canUpload ? '<form data-onboarding-form="upload-document" data-requirement-id="' + esc(requirement.id) + '" class="mt-3 flex flex-wrap items-end gap-2">' +
      '<label class="min-w-[220px] flex-1 text-[10px] font-semibold text-slate-600">Upload PDF, JPG, JPEG, or PNG (max 10 MB)' +
      '<input name="document" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required class="mt-1 block w-full text-xs"></label>' +
      '<button type="submit" class="rounded-lg bg-thryve-600 px-3 py-1.5 text-xs font-bold text-white">Upload document</button></form>' :
      (user && user.role === 'intern' ? '<p class="mt-2 text-[10px] text-slate-500">' +
        (String(requirement.status).toLowerCase() === 'approved' ? 'This requirement is approved. HR must reopen it before another submission.' :
          latest && String(latest.review_status).toLowerCase() === 'pending' ? 'A submission is awaiting HR review; another upload is not allowed.' :
            status === 'cancelled' ? 'Cancelled requirements cannot receive submissions.' : '') + '</p>' : '');
    return '<li class="rounded-xl border border-slate-200 p-3"><div class="flex flex-wrap items-start justify-between gap-2"><div>' +
      '<h4 class="text-xs font-bold text-slate-900">' + esc(requirement.title) + '</h4>' +
      (requirement.description ? '<p class="mt-1 text-xs text-slate-600">' + esc(requirement.description) + '</p>' : '') +
      '</div><div class="flex flex-wrap items-center gap-2"><span class="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">' +
      (requirement.is_required ? 'Required' : 'Optional') + '</span>' + onboardingPill(requirement.status) + '</div></div>' +
      '<div class="mt-3 rounded-lg border border-slate-100 px-3"><p class="py-2 text-[10px] font-bold uppercase tracking-wide text-slate-500">Submission history</p><ol>' + submissionMarkup + '</ol></div>' +
      uploadMarkup + managementActions + '</li>';
  }

  function onboardingDetailView(onboarding) {
    var template = onboardingTemplates.find(function (item) { return item.id === onboarding.templateId; });
    var requiredRemaining = onboarding.requirements.filter(function (item) {
      return item.is_required && String(item.status).toLowerCase() !== 'cancelled';
    });
    var canManuallyComplete = currentUserCanManage() && requiredRemaining.length === 0 &&
      String(onboarding.status).toLowerCase() !== 'completed';
    var completionControls = canManuallyComplete ?
      '<form data-onboarding-form="complete-onboarding" data-onboarding-id="' + esc(onboarding.id) + '" class="mt-4 flex flex-wrap items-end gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3">' +
      '<p class="w-full text-xs text-amber-900">No active required requirements remain. HR can manually complete this onboarding.</p>' +
      '<label class="min-w-[200px] flex-1 text-[10px] font-semibold text-amber-900">Completion reason<input name="reason" required class="mt-1 w-full rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-xs"></label>' +
      '<button type="submit" class="rounded-lg bg-thryve-600 px-3 py-1.5 text-xs font-bold text-white">Complete onboarding</button></form>' : '';
    if (currentUserCanManage() && String(onboarding.status).toLowerCase() === 'completed') {
      completionControls = '<form data-onboarding-form="reopen-onboarding" data-onboarding-id="' + esc(onboarding.id) + '" class="mt-4 flex flex-wrap items-end gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3">' +
        '<label class="min-w-[200px] flex-1 text-[10px] font-semibold text-amber-900">Reason to reopen (required)<input name="reason" required class="mt-1 w-full rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-xs"></label>' +
        '<button type="submit" class="rounded-lg border border-amber-400 px-3 py-1.5 text-xs font-bold text-amber-900">Reopen onboarding</button></form>';
    }
    var addRequirement = currentUserCanManage() ? '<form data-onboarding-form="add-requirement" data-onboarding-id="' + esc(onboarding.id) + '" class="mt-4 grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">' +
      '<p class="text-xs font-bold text-slate-800 sm:col-span-2">Add individual requirement</p>' +
      '<label class="text-[10px] font-semibold text-slate-600">Title<input name="requirement_title" required class="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"></label>' +
      '<label class="text-[10px] font-semibold text-slate-600">Description<input name="requirement_description" class="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"></label>' +
      '<label class="flex items-center gap-2 text-xs text-slate-700"><input name="required_flag" type="checkbox"> Required</label>' +
      '<label class="text-[10px] font-semibold text-slate-600">Reason<input name="reason" required class="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"></label>' +
      '<button type="submit" class="justify-self-start rounded-lg bg-thryve-600 px-3 py-1.5 text-xs font-bold text-white">Add requirement</button></form>' : '';
    var history = onboarding.history.slice().reverse().map(function (entry) {
      var change = [entry.old_value, entry.new_value].filter(Boolean).join(' → ');
      return '<li class="border-t border-slate-100 py-2 text-xs"><p class="font-semibold text-slate-800">' + esc(onboardingStatusLabel(entry.action)) +
        (change ? ': ' + esc(change) : '') + '</p><p class="text-[10px] text-slate-500">' +
        esc(entry.created_at ? new Date(entry.created_at).toLocaleString() : '—') +
        (entry.reason ? ' · ' + esc(entry.reason) : '') + '</p></li>';
    }).join('');
    return '<section class="mt-4 rounded-xl border border-thryve-200 bg-white p-4"><div class="flex flex-wrap items-start justify-between gap-2"><div>' +
      '<h3 class="text-sm font-extrabold text-slate-900">' + esc(onboarding.fullName) + ' · Onboarding checklist</h3>' +
      '<p class="mt-1 text-xs text-slate-500">' + esc(onboarding.email || 'Email unavailable') + (template ? ' · Assigned template: ' + esc(template.name) : '') + '</p></div>' +
      onboardingPill(onboarding.status) + '</div>' +
      (template ? '<p class="mt-2 text-xs text-slate-600">' + esc(template.description || '') + '</p>' : '') +
      '<ol class="mt-4 space-y-3">' + (onboarding.requirements.map(function (requirement) {
        return onboardingRequirementMarkup(onboarding, requirement);
      }).join('') || '<li class="rounded-lg bg-slate-50 px-3 py-5 text-center text-xs text-slate-500">No checklist requirements are assigned.</li>') + '</ol>' +
      addRequirement + completionControls +
      '<details class="mt-4 rounded-lg border border-slate-200 p-3"><summary class="cursor-pointer text-xs font-bold text-slate-700">Onboarding history (' + onboarding.history.length + ')</summary><ol class="mt-2">' +
      (history || '<li class="py-2 text-xs text-slate-500">No history entries.</li>') + '</ol></details></section>';
  }

  function productionOnboardingView() {
    if (onboardingDataState.status !== 'ready') {
      var loading = onboardingDataState.status === 'loading';
      var error = onboardingDataState.status === 'error';
      return card('<div class="py-8 text-center" role="' + (error ? 'alert' : 'status') + '"><p class="text-sm font-bold text-slate-700">' +
        esc(loading ? 'Loading onboarding records…' : onboardingDataState.message || 'Onboarding records are not available.') + '</p>' +
        (error ? button('retry-onboarding-load', 'Retry', null, 'mt-3 rounded-lg bg-thryve-600 px-4 py-2 text-xs font-bold text-white') : '') + '</div>');
    }
    var user = currentUser();
    if (user && user.role === 'intern') {
      var mine = onboardingRecords.find(function (item) { return item.profileId === user.id; });
      if (!mine) return card('<div class="flex flex-wrap items-center justify-between gap-2"><div><h2 class="text-sm font-extrabold text-slate-900">My onboarding</h2>' +
        '<p class="mt-1 text-xs text-slate-500">Not Started. No onboarding checklist is assigned to your account yet.</p></div>' + onboardingPill('Not Started') + '</div>' +
        '<p class="mt-3 text-xs text-slate-500">A checklist will appear here after your OJT application enters For Start with an active onboarding template.</p>');
      var internTemplateItems = templateItems(mine.templateId);
      var assignedTemplate = onboardingTemplates.find(function (item) { return item.id === mine.templateId; });
      return card('<div class="mb-4 flex flex-wrap items-start justify-between gap-2"><div><h2 class="text-sm font-extrabold text-slate-900">My onboarding</h2>' +
        '<p class="mt-1 text-xs text-slate-500">' + esc(assignedTemplate ? assignedTemplate.name : 'Assigned checklist') + '</p></div>' +
        onboardingPill(mine.status) + '</div>' +
        (onboardingTemplatesState.status === 'error' ? '<p class="mb-3 text-xs text-rose-700" role="alert">' + esc(onboardingTemplatesState.message) + '</p>' : '') +
        onboardingDetailView(mine) +
        (assignedTemplate ? '<details class="mt-4 rounded-lg border border-slate-200 p-3"><summary class="cursor-pointer text-xs font-bold text-slate-700">Assigned template: ' + esc(assignedTemplate.name) + '</summary>' +
          '<p class="mt-2 text-xs text-slate-600">' + esc(assignedTemplate.description || '') + '</p><ul class="mt-2 divide-y divide-slate-100">' +
          (internTemplateItems.map(function (item) { return '<li class="py-2 text-xs"><strong>' + esc(item.title) + '</strong> · ' + (item.is_required ? 'Required' : 'Optional') +
            (item.description ? '<p class="text-slate-500">' + esc(item.description) + '</p>' : '') + '</li>'; }).join('') || '<li class="py-2 text-xs text-slate-500">No template checklist items.</li>') + '</ul></details>' : ''));
    }
    if (onboardingView === 'templates') return templateManagementView();
    var onboardingByApplication = {};
    onboardingRecords.forEach(function (item) { onboardingByApplication[item.applicationId] = item; });
    var rows = onboardingRecords.map(function (item) {
      return { id: item.id, name: item.fullName, email: item.email, school: item.school, course: item.course, status: item.status,
        requirements: item.requirements, notStarted: false };
    });
    records.filter(function (record) {
      return record.status === 'For Start' && !onboardingByApplication[record.id];
    }).forEach(function (record) {
      rows.push({ id: '', applicationId: record.id, name: record.fullName, email: record.email, school: record.school, course: record.course,
        status: 'not_started', requirements: [], notStarted: true });
    });
    var query = onboardingQuery.trim().toLowerCase();
    rows = rows.filter(function (item) {
      var text = [item.name, item.email, item.school, item.course].join(' ').toLowerCase();
      return (!query || text.indexOf(query) >= 0) &&
        (onboardingStatusFilter === 'All statuses' || onboardingStatusLabel(item.status) === onboardingStatusFilter);
    });
    var body = rows.map(function (item) {
      return '<tr class="border-b border-slate-100 text-slate-700"><td class="px-3 py-3 font-semibold">' + esc(item.name) + '</td>' +
        '<td class="px-3 py-3">' + esc(item.email || '—') + '</td><td class="px-3 py-3">' + esc(item.school || '—') + '</td>' +
        '<td class="px-3 py-3">' + onboardingPill(item.status) + '</td><td class="px-3 py-3">' + (item.notStarted ? 'No record' :
          item.requirements.length + ' requirement' + (item.requirements.length === 1 ? '' : 's')) + '</td><td class="px-3 py-3">' +
        (item.notStarted ? '<span class="text-[11px] text-slate-500">No checklist created</span>' :
          button('open-onboarding-record', 'View checklist', item.id, 'rounded-lg bg-thryve-600 px-3 py-1.5 text-xs font-bold text-white')) + '</td></tr>';
    }).join('');
    var selected = onboardingRecords.find(function (item) { return item.id === activeOnboardingId; });
    var activeTemplate = onboardingTemplates.find(function (item) { return String(item.status).toLowerCase() === 'active'; });
    var templateNotice = onboardingTemplatesState.status === 'error' ?
      '<p class="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800" role="alert">Could not verify the active template: ' + esc(onboardingTemplatesState.message) + '</p>' :
      activeTemplate ? '<p class="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">Current active template: <strong>' + esc(activeTemplate.name) + '</strong>.</p>' :
        '<p class="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">No active template is configured. New applications entering For Start will fail transactionally until a template is active.</p>';
    return card('<div class="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 class="text-sm font-extrabold text-slate-900">OJT onboarding</h2>' +
      '<p class="mt-1 text-xs text-slate-500">Database status is authoritative. Existing For Start applications without an onboarding record are shown as Not Started; no records are backfilled.</p></div>' +
      onboardingViewTabs() + '</div>' +
      templateNotice +
      '<div class="mb-3 flex flex-wrap gap-2"><input data-onboarding-query value="' + esc(onboardingQuery) + '" placeholder="Search intern name, email, or school" class="min-w-[220px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs">' +
      '<select data-onboarding-status class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">' +
      ['All statuses', 'Not Started', 'In Progress', 'Completed'].map(function (status) {
        return '<option' + (onboardingStatusFilter === status ? ' selected' : '') + '>' + status + '</option>';
      }).join('') + '</select></div>' +
      '<div class="overflow-x-auto"><table class="w-full min-w-[760px] border-collapse text-left text-xs"><thead><tr class="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">' +
      '<th class="px-3 py-3">Intern</th><th class="px-3 py-3">Email</th><th class="px-3 py-3">School</th><th class="px-3 py-3">Status</th><th class="px-3 py-3">Checklist</th><th class="px-3 py-3">Actions</th></tr></thead><tbody>' +
      (body || '<tr><td colspan="6" class="px-3 py-8 text-center text-xs text-slate-500">No onboarding records match these filters.</td></tr>') + '</tbody></table></div>' +
      (selected ? onboardingDetailView(selected) : '') + '</section>');
  }

  function field(label, key, value, options) {
    options = options || {};
    var id = 'ojt-field-' + key;
    var required = options.required ? ' required' : '';
    var input;
    if (options.select) {
      input = '<select id="' + id + '" name="' + key + '" class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"' + required + '>' +
        options.select.map(function (item) {
          var optionValue = typeof item === 'string' ? item : item.value;
          var optionLabel = typeof item === 'string' ? item : item.label;
          return '<option value="' + esc(optionValue) + '"' + (String(optionValue) === String(value) ? ' selected' : '') + '>' + esc(optionLabel) + '</option>';
        }).join('') + '</select>';
    } else if (options.textarea) {
      input = '<textarea id="' + id + '" name="' + key + '" rows="' + (options.rows || 3) + '" style="resize:none" class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"' + required + '>' + esc(value) + '</textarea>';
    } else {
      input = '<input id="' + id + '" name="' + key + '" type="' + (options.type || 'text') + '" value="' + esc(value) + '" class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"' +
        (options.min != null ? ' min="' + options.min + '"' : '') + required + '>';
    }
    return '<label for="' + id + '" class="block text-xs font-semibold text-slate-700">' + label + input + '</label>';
  }

  function modalFrame(title, content, formId) {
    return '<div class="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4" data-modal-backdrop>' +
      '<section role="dialog" aria-modal="true" aria-labelledby="ojtModalTitle" class="max-h-[94vh] w-full max-w-3xl overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">' +
      '<header class="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5"><h2 id="ojtModalTitle" class="text-base font-extrabold text-slate-900">' + esc(title) + '</h2>' +
      button('close-modal', '<i class="fa-solid fa-xmark" aria-hidden="true"></i><span class="sr-only">Close</span>', null, 'flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100') +
      '</header><div class="max-h-[calc(94vh-58px)] overflow-y-auto p-4 sm:p-5">' + (formId ? '<form id="' + formId + '">' : '') + content +
      (formId ? '</form>' : '') + '</div></section></div>';
  }

  function modalActions(actions) {
    return '<div class="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">' + actions + button('close-modal', 'Close') + '</div>';
  }

  function applicantInfoLabel(key) {
    var label = String(key).replace(/[_-]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2');
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  function documentStatusLabel(status) {
    var match = DOCUMENT_STATUSES.find(function (item) { return item.value === status; });
    return match ? match.label : 'Pending';
  }

  function documentStatusControl(record, item, index) {
    var status = item.status || (item.done ? 'verified' : 'pending');
    if (!currentUserCanManage()) return pill(documentStatusLabel(status));
    return '<select data-doc="' + index + '" data-id="' + esc(record.id) + '" aria-label="Document status for ' + esc(item.label) +
      '" class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">' +
      DOCUMENT_STATUSES.map(function (option) {
        return '<option value="' + option.value + '"' + (option.value === status ? ' selected' : '') + '>' + option.label + '</option>';
      }).join('') + '</select>';
  }

  function documentRowsMarkup(record) {
    if (!record.documents.length) return '<p class="px-3 py-3 text-xs text-slate-500">No application documents have been added.</p>';
    var canManage = currentUserCanManage();
    return record.documents.map(function (item, index) {
      var docStatus = item.status || (item.done ? 'verified' : 'pending');
      var note = item.reviewNote || '';
      var reviewedInfo = item.reviewedAt ?
        '<p class="mt-1 text-[10px] text-slate-500">Reviewed: ' + esc(dateValue(item.reviewedAt)) + '</p>' : '';
      var noteMarkup = canManage ?
        '<div class="mt-2 flex flex-wrap items-end gap-2"><label class="min-w-[220px] flex-1 text-[10px] font-semibold text-slate-600">Review note' +
        '<textarea data-doc-note="' + index + '" rows="2" aria-label="Review note for ' + esc(item.label) +
        '" style="resize:none" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">' + esc(note) + '</textarea></label>' +
        button('save-document-note', 'Save review note', record.id, 'rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50',
          ' data-doc-index="' + index + '"') + '</div>' :
        (note ? '<p class="mt-2 whitespace-pre-wrap text-[10px] text-slate-500">Review note: ' + esc(note) + '</p>' : '');
      return '<div data-document-row="' + index + '" class="border-b border-slate-100 px-3 py-3 last:border-0">' +
        '<div class="flex flex-wrap items-center gap-3"><span class="min-w-[140px] flex-1 text-xs text-slate-700">' + esc(item.label) +
        (item.required ? ' <span class="text-rose-600">*</span>' : '') + '</span>' + documentStatusControl(record, item, index) +
        (isDemoMode() ? pill(documentStatusLabel(docStatus)) : '') + '</div>' + noteMarkup + reviewedInfo + '</div>';
    }).join('');
  }

  function documentsSection(record) {
    var addAction = currentUserCanManage() ?
      button('add-document', 'Add Document', record.id, 'rounded-lg bg-thryve-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-thryve-800') : '';
    return '<section class="mt-4 rounded-xl border border-slate-200 p-4"><div class="mb-3 flex flex-wrap items-center justify-between gap-2">' +
      '<h3 class="text-xs font-extrabold uppercase tracking-wide text-slate-600">Requirements / Documents</h3>' + addAction + '</div>' +
      '<p class="mb-3 text-[10px] text-slate-500">Document checklist records only; files are not uploaded or stored here.</p>' +
      '<div class="rounded-lg border border-slate-200">' + documentRowsMarkup(record) + '</div></section>';
  }

  function historyEntryMarkup(entry) {
    var transition = entry.fromStatus && entry.toStatus && entry.fromStatus !== entry.toStatus ?
      entry.fromStatus + ' → ' + entry.toStatus : '';
    var noteText = entry.note || entry.text || '';
    var responsibleUser = entry.changedBy || entry.author || '';
    var date = entry.createdAt ? dateValue(entry.createdAt) : (entry.date || '');
    return '<article class="border-b border-slate-100 py-3 last:border-0">' +
      (transition ? '<p class="text-xs font-bold text-slate-800">' + esc(transition) + '</p>' : '') +
      (noteText ? '<p class="mt-1 whitespace-pre-wrap text-xs text-slate-700">' + esc(noteText) + '</p>' : '') +
      '<p class="mt-1 text-[10px] text-slate-500">' + (date ? 'Date: ' + esc(date) : 'Date unavailable') +
      (responsibleUser ? ' · Changed by: ' + esc(responsibleUser) : '') + '</p></article>';
  }

  function detailModal(record) {
    var canManage = currentUserCanManage();
    var applicantDetails = Object.keys(record.applicantDetails || {}).filter(function (key) {
      return key.toLowerCase() !== 'address';
    }).map(function (key) {
      return [applicantInfoLabel(key), textValue(record.applicantDetails[key])];
    });
    var history = record.history || record.notes || [];
    var historyMarkup = history.length ? history.slice().reverse().map(historyEntryMarkup).join('') :
      '<p class="py-2 text-xs text-slate-500">No application history is available.</p>';
    var info = function (items) {
      return '<dl class="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">' + items.map(function (item) {
        var value = item[1] == null || item[1] === '' ? '—' : textValue(item[1]);
        return '<div><dt class="text-[10px] font-bold uppercase tracking-wide text-slate-500">' + esc(item[0]) + '</dt><dd class="mt-0.5 break-words whitespace-pre-wrap text-xs font-semibold text-slate-800">' + esc(value) + '</dd></div>';
      }).join('') + '</dl>';
    };
    var reference = record.applicationReference || (isDemoMode() ? record.applicationId : '');
    var applicantAction = canManage ? button('edit-application', 'Edit', record.id, 'rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50') : '';
    var statusAction = canManage ? button('update-status', 'Update Status', record.id, 'rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50') : '';
    var content = '<div class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3"><div><p class="text-[10px] font-bold uppercase tracking-wide text-slate-500">Application reference</p><p class="text-sm font-extrabold text-slate-900">' + esc(reference || 'Not assigned') + '</p></div>' +
      '<span class="text-xs text-slate-500">Applied ' + esc(record.dateApplied) + '</span></div>' +
      '<section class="mt-4 rounded-xl border border-slate-200 p-4"><div class="mb-3 flex items-center justify-between gap-2"><h3 class="text-xs font-extrabold uppercase tracking-wide text-slate-600">Applicant Information</h3>' + applicantAction + '</div>' +
      info([['Full Name', record.fullName], ['Email', record.email], ['Phone Number', record.phone], ['Current Address', record.address]]) +
      '<h4 class="mb-3 mt-5 text-[10px] font-bold uppercase tracking-wide text-slate-500">Education and placement</h4>' +
      info([['School', record.school], ['Course', record.course], ['Year Level', record.yearLevel], ['Department', record.department]]) +
      (applicantDetails.length ? '<h4 class="mb-3 mt-5 text-[10px] font-bold uppercase tracking-wide text-slate-500">Other applicant details</h4>' + info(applicantDetails) : '') +
      '<h4 class="mb-3 mt-5 text-[10px] font-bold uppercase tracking-wide text-slate-500">Application details</h4>' +
      info([['Hours Required', Number(record.requiredHours).toLocaleString() + ' hours'], ['Target Date', record.targetDate],
        ['Expected Start', record.expectedStartDate], ['Expected End', record.expectedEndDate], ['Date Applied', record.dateApplied]]) +
      '<div class="mt-4"><h4 class="text-[10px] font-bold uppercase tracking-wide text-slate-500">School Requirements</h4><p class="mt-1 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">' + esc(record.schoolRequirements || '—') + '</p></div></section>' +
      '<section class="mt-4 rounded-xl border border-slate-200 p-4"><div class="flex flex-wrap items-center justify-between gap-3"><div><h3 class="text-xs font-extrabold uppercase tracking-wide text-slate-600">Application Status</h3><div class="mt-2">' + pill(record.status) + '</div></div>' + statusAction + '</div></section>' +
      documentsSection(record) +
      (canManage ? '<section class="mt-4 rounded-xl border border-slate-200 p-4"><div class="mb-2 flex items-center justify-between"><h3 class="text-xs font-extrabold uppercase tracking-wide text-slate-600">Application History</h3>' +
        button('add-note', 'Add note', record.id, 'rounded-lg bg-thryve-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-thryve-800') +
        '</div><div class="rounded-lg border border-slate-200 px-3">' + historyMarkup + '</div></section>' : '');
    return modalFrame('Application details', content + modalActions(''));
  }

  function editModal(record) {
    var departmentField = isDemoMode() ?
      field('Department Assignment', 'department', record.department, { required: true }) :
      field('Department Assignment', 'department', record.departmentId, {
        select: [{ value: '', label: 'Select department' }].concat(departments.map(function (item) {
          return { value: item.id, label: item.name };
        })),
        required: true
      });
    var content = '<div class="grid gap-3 sm:grid-cols-2">' +
      field('Full Name', 'fullName', record.fullName, { required: true }) +
      field('Email Address', 'email', record.email, { type: 'email', required: true }) +
      field('Phone Number', 'phone', record.phone, { required: true }) +
      field('Current Address', 'address', record.address, { required: true }) +
      field('School', 'school', record.school, { required: true }) +
      field('Course Taking', 'course', record.course, { required: true }) +
      field('Year Level', 'yearLevel', record.yearLevel || '') +
      departmentField +
      field('Number of Hours Required', 'requiredHours', record.requiredHours, { type: 'number', min: 0, required: true }) +
      field('Target Date', 'targetDate', record.targetDate, { type: 'date', required: true }) +
      field('Expected Start Date', 'expectedStartDate', record.expectedStartDate, { type: 'date' }) +
      field('Expected End Date', 'expectedEndDate', record.expectedEndDate, { type: 'date' }) +
      field('Status', 'status', record.status, { select: STATUSES }) +
      field('Date Applied', 'dateApplied', record.dateApplied, { type: 'date', required: true }) +
      '<div class="sm:col-span-2">' + field('School Requirements', 'schoolRequirements', record.schoolRequirements, { textarea: true }) + '</div></div>' +
      '<div class="mt-5 flex justify-end gap-2">' + button('close-modal', 'Cancel') + '<button type="submit" class="rounded-lg bg-thryve-600 px-4 py-2 text-xs font-bold text-white hover:bg-thryve-800">Save changes</button></div>';
    return modalFrame('Edit application', content, 'ojtEditForm');
  }

  function createApplicationModal() {
    var noDepartmentsMessage = !isDemoMode() && !departments.length ?
      '<p class="mt-2 text-xs text-rose-700" role="alert">No departments are available. Configure a department before creating an application.</p>' : '';
    var departmentField = isDemoMode() ?
      field('Department', 'department', '', { required: true }) :
      field('Department', 'departmentId', '', {
        select: [{ value: '', label: 'Select department' }].concat(departments.map(function (item) {
          return { value: item.id, label: item.name };
        })),
        required: true
      });
    var content = '<div class="space-y-4">' +
      '<section class="rounded-xl border border-slate-200 p-4"><h3 class="text-xs font-extrabold uppercase tracking-wide text-slate-600">Applicant Information</h3>' +
      '<div class="mt-3 grid gap-3 sm:grid-cols-2">' +
      field('Full Name', 'fullName', '', { required: true }) +
      field('Email', 'email', '', { type: 'email', required: true }) +
      field('Phone Number', 'phone', '') +
      field('Current Address', 'address', '') + '</div></section>' +
      '<section class="rounded-xl border border-slate-200 p-4"><h3 class="text-xs font-extrabold uppercase tracking-wide text-slate-600">Academic Information</h3>' +
      '<div class="mt-3 grid gap-3 sm:grid-cols-2">' +
      field('School', 'school', '', { required: true }) +
      field('Course', 'course', '', { required: true }) +
      field('Year Level', 'yearLevel', '') + '</div></section>' +
      '<section class="rounded-xl border border-slate-200 p-4"><h3 class="text-xs font-extrabold uppercase tracking-wide text-slate-600">Department Assignment</h3>' +
      noDepartmentsMessage + '<div class="mt-3 grid gap-3 sm:grid-cols-2">' + departmentField + '</div></section>' +
      '<section class="rounded-xl border border-slate-200 p-4"><h3 class="text-xs font-extrabold uppercase tracking-wide text-slate-600">Application Information</h3>' +
      '<div class="mt-3 grid gap-3 sm:grid-cols-2">' +
      field('Application Date', 'dateApplied', today(), { type: 'date' }) +
      field('Target Date', 'targetDate', '', { type: 'date' }) +
      field('Expected Start Date', 'expectedStartDate', '', { type: 'date' }) +
      field('Expected End Date', 'expectedEndDate', '', { type: 'date' }) +
      field('Required Hours', 'requiredHours', '', { type: 'number', min: 0 }) +
      field('Application Status', 'status', 'Pending', { select: STATUSES }) +
      '<div class="sm:col-span-2">' + field('School Requirements', 'schoolRequirements', '', { textarea: true }) + '</div></div></section>' +
      '<div class="flex justify-end gap-2">' + button('close-modal', 'Cancel') +
      '<button type="submit" class="rounded-lg bg-thryve-600 px-4 py-2 text-xs font-bold text-white hover:bg-thryve-800">Create Application</button></div></div>';
    return modalFrame('Add Application', content, 'ojtCreateForm');
  }

  function statusModal(record) {
    var content = '<p class="mb-3 text-sm text-slate-600">Update the application status for <strong>' + esc(record.fullName) + '</strong>.</p>' +
      field('Application Status', 'status', record.status, { select: STATUSES }) +
      '<div class="mt-5 flex justify-end gap-2">' + button('close-modal', 'Cancel') +
      '<button type="submit" class="rounded-lg bg-thryve-600 px-4 py-2 text-xs font-bold text-white hover:bg-thryve-800">Update status</button></div>';
    return modalFrame('Update application status', content, 'ojtStatusForm');
  }

  function masterlistPrefill(record, values) {
    function value(formKey, recordValue) {
      return values && Object.prototype.hasOwnProperty.call(values, formKey) ? values[formKey] : (recordValue || '');
    }
    return {
      applicationId: record ? record.id : '',
      profileId: record ? record.profileId : '',
      status: 'For Start',
      name: value('fullName', record && record.fullName),
      address: value('address', record && record.address),
      phoneNumber: value('phone', record && record.phone),
      emailAddress: value('email', record && record.email),
      courseTaking: value('course', record && record.course),
      university: value('school', record && record.school),
      yearLevel: value('yearLevel', record && record.yearLevel),
      requiredHours: values && Object.prototype.hasOwnProperty.call(values, 'requiredHours') ?
        values.requiredHours : (record ? record.requiredHours : ''),
      startDate: ''
    };
  }

  function masterlistDocumentsMarkup(documents) {
    if (!documents.length) {
      return '<p class="mb-2 text-xs text-amber-800">No application document checklist records are attached. Enter the required document names below; this does not upload files.</p>' +
        field('Required documents (one per line)', 'required_documents_manual', '', { textarea: true, required: true });
    }
    return '<fieldset><legend class="mb-2 text-xs font-semibold text-slate-700">Required documents</legend><div class="space-y-2 rounded-lg border border-slate-200 p-3">' +
      documents.map(function (item, index) {
        return '<label class="flex items-start gap-2 text-xs text-slate-700"><input type="checkbox" name="required_document_item" value="' + esc(item.label) +
          '" checked class="mt-0.5 rounded border-slate-300 text-thryve-600 focus:ring-thryve-500"><span class="flex-1">' + esc(item.label) +
          '</span><span class="text-[10px] text-slate-500">' + esc(documentStatusLabel(item.status)) + '</span></label>';
      }).join('') + '</div></fieldset>';
  }

  function masterlistInformationModal(workflow) {
    var prefill = workflow.prefill;
    var documentsMarkup = masterlistDocumentsMarkup(workflow.documents || []);
    var submitLabel = workflow.kind === 'create' ? 'Create Application and Masterlist' : 'Save Application and Masterlist';
    var content = '<div class="space-y-4"><div class="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900" role="status">' +
      'Application, status history, and Masterlist details are saved together.' +
      '</div>' +
      '<div class="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2"><div><p class="text-[10px] font-bold uppercase text-slate-500">Application ID</p><p class="mt-1 break-all text-xs font-semibold text-slate-800">' +
      esc(prefill.applicationId || 'Assigned when the transaction is saved') + '</p></div><div><p class="text-[10px] font-bold uppercase text-slate-500">Status</p><div class="mt-1">' + pill('For Start') +
      '</div></div><div><p class="text-[10px] font-bold uppercase text-slate-500">Rendering Hours</p><p class="mt-1 text-xs font-semibold text-slate-800">0</p></div>' +
      '<div>' + field('Required Hours', 'required_hours', prefill.requiredHours, { type: 'number', min: 0, required: true }) + '</div></div>' +
      '<input type="hidden" name="application_id" value="' + esc(prefill.applicationId) + '">' +
      '<input type="hidden" name="profile_id" value="' + esc(prefill.profileId) + '">' +
      '<input type="hidden" name="status" value="For Start">' +
      '<input type="hidden" name="rendering_hours" value="0">' +
      '<section class="rounded-xl border border-slate-200 p-4"><h3 class="text-xs font-extrabold uppercase tracking-wide text-slate-600">Applicant and Academic Information</h3>' +
      '<div class="mt-3 grid gap-3 sm:grid-cols-2">' +
      field('Full Name', 'name', prefill.name, { required: true }) +
      field('Address', 'address', prefill.address, { required: true }) +
      field('Phone Number', 'phone_number', prefill.phoneNumber, { type: 'tel', required: true }) +
      field('Email Address', 'email_address', prefill.emailAddress, { type: 'email', required: true }) +
      field('Course Taking', 'course_taking', prefill.courseTaking, { required: true }) +
      field('University', 'university', prefill.university, { required: true }) +
      field('Year Level', 'year_level', prefill.yearLevel, { required: true }) +
      field('Others', 'others', '', { textarea: true }) + '</div></section>' +
      '<section class="rounded-xl border border-slate-200 p-4"><h3 class="text-xs font-extrabold uppercase tracking-wide text-slate-600">Start and Requirements</h3>' +
      '<div class="mt-3 grid gap-3 sm:grid-cols-2">' +
      field('Confirmed Start Date', 'start_date', prefill.startDate, { type: 'date', required: true }) +
      field('Training Setup', 'training_setup', '', { required: true }) +
      '<div class="sm:col-span-2">' + documentsMarkup + '</div>' +
      '<div class="sm:col-span-2">' + field('Requirements Link / File Reference', 'requirements_link_file', '') + '</div></div></section>' +
      '<section class="rounded-xl border border-slate-200 p-4"><h3 class="text-xs font-extrabold uppercase tracking-wide text-slate-600">Emergency Contact</h3>' +
      '<div class="mt-3 grid gap-3 sm:grid-cols-2">' +
      field('Contact Name', 'emergency_contact_name', '', { required: true }) +
      field('Relationship', 'emergency_contact_relationship', '', { required: true }) +
      field('Contact Address', 'emergency_contact_address', '', { required: true }) +
      field('Contact Phone Number', 'emergency_contact_phone_number', '', { type: 'tel', required: true }) + '</div></section>' +
      '<div class="flex justify-end gap-2">' + button('close-modal', 'Cancel') +
      '<button type="submit" class="rounded-lg bg-thryve-600 px-4 py-2 text-xs font-bold text-white hover:bg-thryve-800">' + esc(submitLabel) + '</button></div></div>';
    return modalFrame('Masterlist Information', content, 'ojtMasterlistForm');
  }

  function forStartApplicationPayload(record, values, applicationValues, user) {
    function value(formKey, recordValue) {
      return Object.prototype.hasOwnProperty.call(values, formKey) ? values[formKey] : recordValue;
    }
    function nullable(value) {
      return value === '' || value == null ? null : value;
    }
    var hasApplicationValue = function (key) {
      return applicationValues && Object.prototype.hasOwnProperty.call(applicationValues, key);
    };
    return {
      id: record.id,
      full_name: value('fullName', record.fullName),
      email: value('email', record.email),
      phone_number: nullable(value('phone', record.phone)),
      current_address: nullable(value('address', record.address)),
      school: value('school', record.school),
      course: value('course', record.course),
      year_level: nullable(value('yearLevel', record.yearLevel)),
      department_id: hasApplicationValue('department_id') ? applicationValues.department_id : record.departmentId,
      date_applied: nullable(value('dateApplied', record.dateApplied)),
      target_date: nullable(value('targetDate', record.targetDate)),
      expected_start_date: nullable(value('expectedStartDate', record.expectedStartDate)),
      expected_end_date: nullable(value('expectedEndDate', record.expectedEndDate)),
      required_hours: hasApplicationValue('required_hours') ? applicationValues.required_hours : record.requiredHours,
      school_requirements: hasApplicationValue('school_requirements') ?
        applicationValues.school_requirements : record.originalSchoolRequirements,
      status: 'For Start',
      updated_by: user.id
    };
  }

  function openMasterlistForStatusChange(form, record, values, applicationValues) {
    var user = currentUser();
    var sourceModal = modal;
    return selectRows('ojt_masterlist', {
      columns: 'id,application_id',
      filters: [{ column: 'application_id', value: record.id }]
    }).then(function (matches) {
      setFormSaving(form, false);
      if (modal !== sourceModal) return;
      var current = currentUser();
      if (!current || !currentUserCanManage() || current.id !== user.id) {
        showToast('Your OJT session changed. No application changes were saved.', 'error');
        return;
      }
      if (matches.length) {
        showToast('A Masterlist record already exists for this application. No changes were made.', 'error');
        return;
      }
      masterlistWorkflow = {
        kind: 'transition',
        applicationId: record.id,
        prefill: masterlistPrefill(record, values),
        documents: record.documents || [],
        applicationValues: applicationValues,
        applicationPayload: forStartApplicationPayload(record, values, applicationValues, current)
      };
      currentModalRecordId = record.id;
      modalKind = 'masterlist-information';
      modal = masterlistInformationModal(masterlistWorkflow);
      render();
    }).catch(function (error) {
      setFormSaving(form, false);
      console.error('[OJT] Unable to check for an existing Masterlist record:', error);
      showToast('Could not check for an existing Masterlist record. No application changes were saved.', 'error');
    });
  }

  function openMasterlistForNewApplication(form, values, applicationPayload) {
    masterlistWorkflow = {
      kind: 'create',
      applicationId: '',
      prefill: masterlistPrefill(null, values),
      documents: [],
      applicationPayload: applicationPayload
    };
    currentModalRecordId = '';
    modalKind = 'masterlist-information';
    modal = masterlistInformationModal(masterlistWorkflow);
    render();
    return Promise.resolve();
  }

  function validateMasterlistInformation(form, workflow) {
    var values = formValues(form);
    values.required_documents = Array.prototype.map.call(
      form.querySelectorAll('input[name="required_document_item"]:checked'),
      function (input) { return input.value; }
    );
    if (!values.required_documents.length && values.required_documents_manual) {
      values.required_documents = values.required_documents_manual.split(/\r?\n/).map(function (item) {
        return item.trim();
      }).filter(Boolean);
    }
    var requiredFields = [
      ['name', 'Name'], ['address', 'Address'], ['phone_number', 'Phone number'], ['email_address', 'Email address'],
     ['course_taking', 'Course taking'], ['university', 'University'], ['year_level', 'Year level'],
      ['emergency_contact_name', 'Emergency contact name'], ['emergency_contact_relationship', 'Emergency contact relationship'],
      ['emergency_contact_address', 'Emergency contact address'], ['emergency_contact_phone_number', 'Emergency contact phone'],
     ['training_setup', 'Training setup'], ['start_date', 'Confirmed start date']
    ];
    var missing = requiredFields.filter(function (field) { return !values[field[0]]; }).map(function (field) { return field[1]; });
    if (!values.required_documents.length) missing.push('At least one required document');
    if (!workflow.applicationId && workflow.kind !== 'create') missing.push('Application ID');
    var requiredHours = Number(values.required_hours);
    if (values.required_hours === '' || !Number.isFinite(requiredHours) || requiredHours < 0) missing.push('Non-negative required hours');
    if (missing.length) {
      return { error: 'Complete the required Masterlist information: ' + missing.join(', ') + '.', values: values };
    }
    values.required_hours = requiredHours;
    values.rendering_hours = 0;
    values.status = 'For Start';
    values.application_id = workflow.applicationId || '';
    values.profile_id = workflow.prefill.profileId || null;
    if (workflow.applicationPayload) workflow.applicationPayload.required_hours = requiredHours;
    if (workflow.applicationValues) workflow.applicationValues.required_hours = requiredHours;
    return { values: values };
  }

  function masterlistPayloadFromValues(values) {
    return {
      application_id: values.application_id,
      profile_id: values.profile_id,
      status: values.status,
      rendering_hours: values.rendering_hours,
      required_hours: values.required_hours,
      name: values.name,
      address: values.address,
      phone_number: values.phone_number,
      email_address: values.email_address,
      course_taking: values.course_taking,
      year_level: values.year_level,
      others: values.others,
      start_date: values.start_date,
      training_setup: values.training_setup,
      requirements_link_file: values.requirements_link_file,
      emergency_contact_name: values.emergency_contact_name,
      emergency_contact_relationship: values.emergency_contact_relationship,
      emergency_contact_address: values.emergency_contact_address,
      emergency_contact_phone_number: values.emergency_contact_phone_number,
      contact_person_name: values.contact_person_name,
      contact_person_phone_number: values.contact_person_phone_number,
      contact_person_email: values.contact_person_email,
      university: values.university,
      required_documents: values.required_documents
    };
  }

  function applicationRecordFromTransaction(result) {
    if (result && result.error) throw result.error;
    var isResponseEnvelope = result && typeof result === 'object' && !Array.isArray(result) &&
      !Object.prototype.hasOwnProperty.call(result, 'id') &&
      Object.prototype.hasOwnProperty.call(result, 'data');
    var application = isResponseEnvelope ? result.data : result;
    if (Array.isArray(application)) {
      if (application.length !== 1) {
        throw new Error('The transactional OJT save did not return exactly one application.');
      }
      application = application[0];
    }
    if (!application || typeof application !== 'object' ||
        typeof application.id !== 'string' || !application.id.trim()) {
      throw new Error('The transactional OJT save did not return the saved application record.');
    }
    return application;
  }

  function submitMasterlistInformation(form) {
    var workflow = masterlistWorkflow;
    if (!workflow) return showToast('The Masterlist workflow is no longer available.', 'error');
    if (!currentUserCanManage()) return showToast('HR permission is required for OJT changes.', 'error');
    if (saving) return;
    var validation = validateMasterlistInformation(form, workflow);
    if (validation.error) return showToast(validation.error, 'error');
    if (!workflow.applicationPayload) {
      return showToast('The application details are unavailable. Close the form and reopen the workflow.', 'error');
    }
    var payload = workflow.applicationPayload;
    payload.status = 'For Start';
    if (workflow.applicationId) payload.id = workflow.applicationId;
    var masterlistPayload = masterlistPayloadFromValues(validation.values);
    setFormSaving(form, true);
    var duplicateCheck = workflow.applicationId ? selectRows('ojt_masterlist', {
      columns: 'id,application_id',
      filters: [{ column: 'application_id', value: workflow.applicationId }]
    }) : Promise.resolve([]);
    return duplicateCheck.then(function (matches) {
      if (matches.length) {
        setFormSaving(form, false);
        showToast('A Masterlist record already exists for this application. Existing records were not changed.', 'error');
        return;
      }
      var service = dataService();
      if (typeof service.rpc !== 'function') throw new Error('The centralized OJT RPC service is unavailable.');
      return Promise.resolve(service.rpc('save_ojt_application_with_masterlist', {
        payload: payload,
        masterlist_payload: masterlistPayload
      })).then(function (result) {
        var application = applicationRecordFromTransaction(result);
        if (workflow.applicationId && application.id !== workflow.applicationId) {
          throw new Error('The transactional OJT save returned a different application than the one selected.');
        }

        setFormSaving(form, false);
        modal = null;
        masterlistWorkflow = null;
        currentModalRecordId = '';
        modalKind = '';
        viewState.applications.query = '';
        viewState.applications.status = 'For Start';
        viewState.applications.page = 1;
        return Promise.all([loadProductionData(), loadProductionMasterlistData(), loadProductionOnboardingData()]).then(function (refreshResults) {
          if (!refreshResults[0] || !refreshResults[1] || !refreshResults[2]) {
            showToast('The application and Masterlist were saved, but one or more lists could not be refreshed. Use Retry.', 'error');
            return;
          }
          var refreshedApplication = getById(application.id);
          if (!refreshedApplication) {
            showToast('The application and Masterlist were saved, but the application was not found in the refreshed list. Use Retry.', 'error');
            return;
          }
          var initializedOnboarding = onboardingRecords.find(function (item) { return item.applicationId === application.id; });
          if (initializedOnboarding) {
            activeOnboardingId = initializedOnboarding.id;
            activeSection = 'onboarding';
            onboardingView = 'progress';
          }
          var reference = application.application_reference || refreshedApplication.applicationReference;
          render();
          if (!initializedOnboarding) {
            showToast('The application and Masterlist were saved, but the expected onboarding record was not found. No onboarding record was created by the frontend; contact an administrator.', 'error');
          } else {
            showToast(reference ?
              'Application ' + reference + (workflow.kind === 'create' ? ' created' : ' updated') + ', added to the Masterlist, and onboarding checklist initialized.' :
              'The application and Masterlist were saved and the onboarding checklist initialized, but no application reference was returned.',
            reference ? 'success' : 'error');
          }
        });
      });
    }).catch(function (error) {
      setFormSaving(form, false);
      console.error('[OJT] Unable to save the application and Masterlist transaction:', error);
      var message = error && error.message ? error.message : 'The application and Masterlist could not be saved.';
      if (/active.{0,30}template|template.{0,30}active/i.test(message)) {
        message = 'No active onboarding template is available. The application and Masterlist transaction was rolled back; activate a template and retry.';
      }
      showToast(message, 'error');
    });
  }

  function noteModal(record) {
    var content = '<p class="mb-3 text-xs text-slate-600">Add a private HR note to ' + esc(record.fullName) + '\'s application.</p>' +
      field('Internal note', 'note', '', { textarea: true, required: true }) +
      '<div class="mt-5 flex justify-end gap-2">' + button('close-modal', 'Cancel') +
      '<button type="submit" class="rounded-lg bg-thryve-600 px-4 py-2 text-xs font-bold text-white hover:bg-thryve-800">Save note</button></div>';
    return modalFrame('Add internal note', content, 'ojtNoteForm');
  }

  function requirementsModal(record) {
    var content = '<p class="mb-3 text-xs text-slate-600">Review school document metadata for <strong>' + esc(record.fullName) + '</strong>. ' +
      (isDemoMode() ? 'Changes save immediately to mock data.' : 'This review does not upload or store document files.') + '</p>' +
      '<div class="rounded-lg border border-slate-200">' + documentRowsMarkup(record) + '</div>' +
      (currentUserCanManage() ? '<div class="mt-3 flex justify-end">' +
        button('add-document', 'Add Document', record.id, 'rounded-lg bg-thryve-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-thryve-800') + '</div>' : '');
    return modalFrame('School requirements', content + modalActions(''));
  }

  function addDocumentModal() {
    var content = '<p class="mb-3 text-xs text-slate-600">Add a document checklist item. This does not upload a file.</p>' +
      field('Document Name', 'documentName', '', { required: true }) +
      '<div class="mt-5 flex justify-end gap-2">' + button('close-modal', 'Cancel') +
      '<button type="submit" class="rounded-lg bg-thryve-600 px-4 py-2 text-xs font-bold text-white hover:bg-thryve-800">Add Document</button></div>';
    return modalFrame('Add Document', content, 'ojtDocumentForm');
  }

  function profileModal(record) {
    var remaining = Math.max(0, Number(record.requiredHours) - Number(record.renderedHours));
    var personal = [['Full Name', record.fullName], ['Email', record.email], ['Phone', record.phone], ['Address', record.address], ['School', record.school], ['Course', record.course]];
    var schoolReqs = record.documents.map(function (item) { return '<li class="flex items-center justify-between gap-2 py-1.5 text-xs"><span>' + esc(item.label) + '</span>' + pill(item.done ? 'Complete' : 'Pending') + '</li>'; }).join('');
    var content = '<div class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4"><div><p class="text-[10px] font-bold uppercase tracking-wide text-slate-500">' + esc(record.ojtId || 'OJT record') +
      '</p><h3 class="mt-1 text-lg font-extrabold text-slate-900">' + esc(record.fullName) + '</h3><p class="text-xs text-slate-500">' + esc(record.department) + '</p></div>' + pill(record.status) + '</div>' +
      '<div class="mt-4 grid gap-4 md:grid-cols-2"><section class="rounded-xl border border-slate-200 p-4"><h3 class="mb-3 text-xs font-extrabold uppercase tracking-wide text-slate-600">Personal & education</h3>' +
      '<dl class="grid grid-cols-1 gap-3 sm:grid-cols-2">' + personal.map(function (item) { return '<div><dt class="text-[10px] font-bold uppercase text-slate-500">' + item[0] + '</dt><dd class="mt-0.5 break-words text-xs font-semibold text-slate-800">' + esc(item[1] || '—') + '</dd></div>'; }).join('') + '</dl></section>' +
      '<section class="rounded-xl border border-slate-200 p-4"><h3 class="mb-3 text-xs font-extrabold uppercase tracking-wide text-slate-600">OJT assignment</h3><dl class="grid grid-cols-2 gap-3 text-xs">' +
      '<div><dt class="text-slate-500">Department</dt><dd class="font-bold">' + esc(record.department) + '</dd></div><div><dt class="text-slate-500">Target completion</dt><dd class="font-bold">' + esc(record.targetDate) + '</dd></div>' +
      '<div><dt class="text-slate-500">Required hours</dt><dd class="font-bold">' + Number(record.requiredHours).toLocaleString() + '</dd></div><div><dt class="text-slate-500">Rendered hours</dt><dd class="font-bold">' + Number(record.renderedHours).toLocaleString() + '</dd></div>' +
      '<div class="col-span-2 rounded-lg bg-emerald-50 p-3"><dt class="text-emerald-800">Remaining hours</dt><dd class="mt-1 text-xl font-extrabold text-emerald-900">' + remaining.toLocaleString() + '</dd></div></dl></section></div>' +
      '<section class="mt-4 rounded-xl border border-slate-200 p-4"><h3 class="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-600">School requirements</h3><p class="text-xs text-slate-600">' + esc(record.schoolRequirements || '—') +
      '</p><ul class="mt-2 divide-y divide-slate-100">' + schoolReqs + '</ul></section>' +
      '<section class="mt-4 rounded-xl border border-slate-200 p-4"><h3 class="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-600">Relevant notes</h3>' +
      (record.notes.length ? record.notes.map(function (note) { return '<p class="border-b border-slate-100 py-2 text-xs text-slate-700">' + esc(note.text) + '</p>'; }).join('') : '<p class="text-xs text-slate-500">No notes recorded.</p>') + '</section>';
    var actions = button('edit-application', 'Edit Record', record.id) + button('update-status', 'Update Status', record.id) + button('view-requirements', 'View Requirements', record.id);
    return modalFrame('OJT profile', content + modalActions(actions));
  }

  function onboardingModal(record) {
    var data = record.onboarding;
    var completed = data.requirements.filter(function (item) { return item.done; }).length;
    var progress = data.requirements.length ? Math.round(completed / data.requirements.length * 100) : 0;
    var content = '<div class="rounded-xl bg-slate-50 p-4"><div class="flex flex-wrap items-center justify-between gap-2"><div><p class="text-[10px] font-bold uppercase tracking-wide text-slate-500">Applicant</p>' +
      '<h3 class="mt-1 font-extrabold text-slate-900">' + esc(record.fullName) + '</h3></div>' + pill(data.status) + '</div><div class="mt-3 h-2 overflow-hidden rounded-full bg-slate-200"><div class="h-full rounded-full bg-thryve-600" style="width:' + progress + '%"></div></div>' +
      '<p class="mt-1 text-right text-[10px] font-semibold text-slate-500">' + progress + '% requirements complete</p></div>' +
      '<div class="mt-4 grid gap-3 sm:grid-cols-2">' + field('Onboarding status', 'onboardingStatus', data.status, { select: ONBOARDING_STAGES }) +
      '<div class="text-xs"><p class="mb-1 font-semibold text-slate-700">Account creation status</p>' + pill(data.accountStatus) +
      '<p class="mt-2 text-[10px] text-slate-500">Account actions only update this browser demo; no real user is created.</p></div></div>' +
      '<div class="mt-4 rounded-lg border border-slate-200 px-3">' + data.requirements.map(function (item, index) {
        return '<label class="flex items-center gap-3 border-b border-slate-100 py-3 text-xs last:border-0"><input type="checkbox" data-onboard-doc="' + index + '" data-id="' + esc(record.id) +
          '" ' + (item.done ? 'checked' : '') + ' class="rounded border-slate-300 text-thryve-600 focus:ring-thryve-500"><span class="flex-1 text-slate-700">' + esc(item.label) +
          '</span><span class="text-[10px] font-bold ' + (item.done ? 'text-emerald-700' : 'text-amber-700') + '">' + (item.done ? 'Complete' : 'Pending') + '</span></label>';
      }).join('') + '</div>' +
      '<div class="mt-4 rounded-lg border border-slate-200 p-3"><p class="text-xs font-bold text-slate-700">Application documents</p><p class="mt-1 text-xs text-slate-500">' +
      record.documents.filter(function (item) { return item.done; }).length + ' of ' + record.documents.length + ' complete · use View Requirements to update.</p></div>' +
      '<div class="mt-5 flex justify-end gap-2">' + button('close-modal', 'Close') +
      '<button type="submit" class="rounded-lg bg-thryve-600 px-4 py-2 text-xs font-bold text-white hover:bg-thryve-800">Save onboarding status</button></div>';
    return modalFrame('Onboarding progress', content, 'ojtOnboardingForm');
  }

  function setModal(type, id) {
    var record = getById(id);
    if (!record) {
      showToast('That OJT record could not be found.', 'error');
      return;
    }
    masterlistWorkflow = null;
    currentModalRecordId = id;
    modalKind = type;
    if (type === 'view-application') modal = detailModal(record);
    else if (type === 'edit-application') modal = editModal(record);
    else if (type === 'update-status') modal = statusModal(record);
    else if (type === 'add-note') modal = noteModal(record);
    else if (type === 'add-document') modal = addDocumentModal(record);
    else if (type === 'view-requirements') modal = requirementsModal(record);
    else if (type === 'view-profile') modal = profileModal(record);
    else if (type === 'view-onboarding' || type === 'check-onboarding') {
      ensureOnboarding(record);
      modal = onboardingModal(record);
      modalKind = 'view-onboarding';
    }
    render();
  }

  function render() {
    var container = host();
    if (!container) return;
    if (!currentUserCanView()) {
      container.innerHTML = '';
      modal = null;
      masterlistWorkflow = null;
      currentModalRecordId = '';
      modalKind = '';
      return;
    }
    var user = currentUser();
    if (user && user.role === 'intern') {
      activeSection = 'applications';
      container.innerHTML = internProgressView();
      return;
    }
    var section = activeSection === 'applications' ? applicationTable() :
      activeSection === 'masterlist' ? masterlistTable() :
        isDemoMode() ? onboardingTable() : productionOnboardingView();
    container.innerHTML = pageHeader() + section + (modal || '');
  }

  function formValues(form) {
    var data = new FormData(form);
    var result = {};
    data.forEach(function (value, key) { result[key] = typeof value === 'string' ? value.trim() : value; });
    return result;
  }

  function setFormSaving(form, active) {
    saving = active;
    var submit = form && form.querySelector('button[type="submit"]');
    if (!submit) return;
    submit.disabled = active;
    if (active) {
      submit.dataset.originalLabel = submit.textContent;
      submit.textContent = 'Saving…';
    } else if (submit.dataset.originalLabel) {
      submit.textContent = submit.dataset.originalLabel;
      delete submit.dataset.originalLabel;
    }
  }

  function runOnboardingRpc(form, functionName, args, successMessage, onboardingId) {
    if (onboardingActionPending || !currentUserCanManage()) {
      if (!currentUserCanManage()) showToast('HR permission is required for onboarding changes.', 'error');
      return;
    }
    onboardingActionPending = true;
    setFormSaving(form, true);
    if (onboardingId) activeOnboardingId = onboardingId;
    var request;
    try {
      request = dataService().rpc(functionName, args);
    } catch (error) {
      request = Promise.reject(error);
    }
    Promise.resolve(request).then(function () {
      return loadProductionOnboardingData().then(function (loaded) {
        if (!loaded) {
          showToast(successMessage + ' The change was saved, but onboarding data could not be refreshed.', 'error');
          return;
        }
        showToast(successMessage, 'success');
      });
    }).catch(function (error) {
      console.error('[OJT] Onboarding action failed:', functionName, error);
      showToast(error && error.message ? error.message : 'The onboarding action could not be completed.', 'error');
    }).then(function () {
      onboardingActionPending = false;
      setFormSaving(form, false);
    });
  }

  function submitOnboardingForm(form) {
    if (onboardingActionPending) return;
    var values = formValues(form);
    var kind = form.dataset.onboardingForm;
    var requirementId = form.dataset.requirementId;
    var onboardingId = form.dataset.onboardingId;
    var requiredFlag = !!(form.elements.required_flag && form.elements.required_flag.checked);
    if (kind === 'upload-document') return uploadOnboardingDocument(form, requirementId);
    if (kind === 'add-requirement') {
      if (!currentUserCanManage()) return showToast('HR permission is required to add onboarding requirements.', 'error');
      if (!values.requirement_title || !values.reason) return showToast('Enter a title and reason for the new requirement.', 'error');
      return runOnboardingRpc(form, 'add_ojt_onboarding_requirement', {
        target_onboarding_id: onboardingId,
        requirement_title: values.requirement_title,
        requirement_description: values.requirement_description || '',
        required_flag: requiredFlag,
        reason: values.reason
      }, 'Onboarding requirement added.', onboardingId);
    }
    if (kind === 'update-requirement') {
      if (!currentUserCanManage()) return showToast('HR permission is required to edit onboarding requirements.', 'error');
      if (!values.requirement_title || !values.reason) return showToast('Enter a title and reason for this change.', 'error');
      return runOnboardingRpc(form, 'update_ojt_onboarding_requirement', {
        target_requirement_id: requirementId,
        requirement_title: values.requirement_title,
        requirement_description: values.requirement_description || '',
        required_flag: requiredFlag,
        reason: values.reason
      }, 'Onboarding requirement updated.', activeOnboardingId);
    }
    if (kind === 'cancel-requirement') {
      if (!currentUserCanManage()) return showToast('HR permission is required to cancel onboarding requirements.', 'error');
      if (!values.reason) return showToast('Enter a reason before cancelling this requirement.', 'error');
      return runOnboardingRpc(form, 'cancel_ojt_onboarding_requirement', {
        target_requirement_id: requirementId,
        reason: values.reason
      }, 'Onboarding requirement cancelled.', activeOnboardingId);
    }
    if (kind === 'reopen-requirement') {
      if (!currentUserCanManage()) return showToast('HR permission is required to reopen onboarding requirements.', 'error');
      if (!values.reason) return showToast('Enter a reason before reopening this requirement.', 'error');
      return runOnboardingRpc(form, 'reopen_ojt_onboarding_requirement', {
        target_requirement_id: requirementId,
        reason: values.reason
      }, 'Onboarding requirement reopened.', activeOnboardingId);
    }
    if (kind === 'review-submission') {
      if (!currentUserCanManage()) return showToast('HR permission is required to review onboarding submissions.', 'error');
      if (['approved', 'rejected'].indexOf(values.decision) < 0) return showToast('Choose a valid submission review decision.', 'error');
      if (values.decision === 'rejected' && !values.review_note) return showToast('A review note is required when rejecting a submission.', 'error');
      return runOnboardingRpc(form, 'review_ojt_onboarding_submission', {
        target_submission_id: form.dataset.submissionId,
        decision: values.decision,
        p_review_note: values.review_note || ''
      }, values.decision === 'approved' ? 'Submission approved.' : 'Submission rejected.', activeOnboardingId);
    }
    if (kind === 'complete-onboarding') {
      if (!currentUserCanManage()) return showToast('HR permission is required to complete onboarding.', 'error');
      if (!values.reason) return showToast('Enter a reason before completing onboarding.', 'error');
      return runOnboardingRpc(form, 'complete_ojt_onboarding', {
        target_onboarding_id: onboardingId,
        reason: values.reason
      }, 'Onboarding marked completed.', onboardingId);
    }
    if (kind === 'reopen-onboarding') {
      if (!currentUserCanManage()) return showToast('HR permission is required to reopen onboarding.', 'error');
      if (!values.reason) return showToast('Enter a reason before reopening onboarding.', 'error');
      return runOnboardingRpc(form, 'reopen_ojt_onboarding', {
        target_onboarding_id: onboardingId,
        reason: values.reason
      }, 'Onboarding reopened. The Intern account remains unchanged.', onboardingId);
    }
  }

  function uploadOnboardingDocument(form, requirementId) {
    var user = currentUser();
    if (!user || user.role !== 'intern') return showToast('Only the signed-in Intern can upload their onboarding documents.', 'error');
    var requirement = null;
    var owner = null;
    onboardingRecords.some(function (item) {
      var found = item.requirements.find(function (entry) { return entry.id === requirementId; });
      if (found) {
        owner = item;
        requirement = found;
        return true;
      }
      return false;
    });
    if (!requirement || !owner || owner.profileId !== user.id) return showToast('This onboarding requirement is not available to your account.', 'error');
    var latest = latestSubmission(requirement);
    if (String(requirement.status).toLowerCase() === 'cancelled' ||
        String(requirement.status).toLowerCase() === 'approved' ||
        latest && String(latest.review_status).toLowerCase() === 'pending') {
      return showToast('This requirement is not eligible for another upload.', 'error');
    }
    var fileControl = form.elements.document;
    var file = fileControl && fileControl.files && fileControl.files[0];
    if (!file) return showToast('Choose a document to upload.', 'error');
    var extension = String(file.name.split('.').pop() || '').toLowerCase();
    var allowedTypes = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };
    if (!Object.prototype.hasOwnProperty.call(allowedTypes, extension) || file.type !== allowedTypes[extension]) {
      return showToast('Only PDF, JPG, JPEG, and PNG documents are allowed.', 'error');
    }
    if (file.size > 10 * 1024 * 1024) return showToast('The document must be 10 MB or smaller.', 'error');
    if (file.size <= 0) return showToast('The selected document is empty.', 'error');
    if (onboardingActionPending) return;
    onboardingActionPending = true;
    setFormSaving(form, true);
    var randomName = window.crypto && typeof window.crypto.randomUUID === 'function' ?
      window.crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    var storagePath = owner.id + '/' + requirement.id + '/' + randomName + '.' + extension;
    var fileUploaded = false;
    var storage;
    try {
      storage = dataService().storage('ojt-onboarding-documents');
    } catch (error) {
      onboardingActionPending = false;
      setFormSaving(form, false);
      return showToast(error && error.message ? error.message : 'Private document storage is unavailable.', 'error');
    }
    Promise.resolve(storage.upload(storagePath, file, {
      contentType: file.type,
      upsert: false
    })).then(function (result) {
      if (!result || result.error) throw result && result.error ? result.error : new Error('The document upload returned no result.');
      fileUploaded = true;
      return dataService().rpc('register_ojt_onboarding_submission', {
        target_requirement_id: requirement.id,
        target_storage_path: storagePath,
        original_filename: file.name,
        mime_type: file.type,
        file_size: file.size
      });
    }).then(function () {
      activeOnboardingId = owner.id;
      return loadProductionOnboardingData().then(function (loaded) {
        if (loaded) showToast('Document uploaded and submission registered.', 'success');
        else showToast('The document submission was registered, but the latest onboarding data could not be refreshed.', 'error');
      });
    }).catch(function (error) {
      console.error('[OJT] Onboarding document upload/registration failed:', error);
      if (fileUploaded) {
        return Promise.resolve().then(function () { return storage.remove([storagePath]); }).then(function (cleanup) {
          if (cleanup && cleanup.error) {
            console.error('[OJT] Uploaded file cleanup after registration failure failed:', cleanup.error);
            showToast('The file uploaded, but submission registration failed. No submission was created, and the private upload could not be cleaned up. Contact HR before retrying.', 'error');
          } else {
            showToast('The file upload succeeded, but submission registration failed. No submission was created; the unregistered upload was removed. Please retry.', 'error');
          }
        }).catch(function (cleanupError) {
          console.error('[OJT] Uploaded file cleanup after registration failure failed:', cleanupError);
          showToast('The file uploaded, but submission registration failed. No submission was created, and the private upload could not be cleaned up. Contact HR before retrying.', 'error');
        });
      } else {
        showToast(error && error.message ? error.message : 'The document could not be uploaded.', 'error');
      }
    }).then(function () {
      onboardingActionPending = false;
      setFormSaving(form, false);
    });
    return;
  }

  function activateOnboardingTemplate(templateId) {
    if (!currentUserCanManageTemplates()) return showToast('Management or HR Admin permission is required to activate templates.', 'error');
    var template = onboardingTemplates.find(function (item) { return item.id === templateId; });
    if (!template || String(template.status).toLowerCase() !== 'draft') {
      return showToast('Only an existing draft template can be activated. Archived templates are read-only.', 'error');
    }
    if (onboardingTemplateActionPending) return;
    onboardingTemplateActionPending = true;
    render();
    var activation;
    try {
      activation = dataService().rpc('activate_ojt_onboarding_template', { target_template_id: template.id });
    } catch (error) {
      onboardingTemplateActionPending = false;
      console.error('[OJT] Unable to activate onboarding template:', error);
      showToast(error && error.message ? error.message : 'The onboarding template could not be activated.', 'error');
      render();
      return;
    }
    Promise.resolve(activation)
      .then(function () {
        return loadProductionOnboardingData().then(function (loaded) {
          var refreshed = onboardingTemplates.find(function (item) { return item.id === template.id; });
          if (loaded && onboardingTemplatesState.status === 'ready' && refreshed &&
              String(refreshed.status).toLowerCase() === 'active') {
            showToast('Onboarding template activated.', 'success');
          } else {
            showToast('The activation request completed, but the refreshed data did not confirm this template as active.', 'error');
          }
        });
      }).catch(function (error) {
        console.error('[OJT] Unable to activate onboarding template:', error);
        showToast(error && error.message ? error.message : 'The onboarding template could not be activated.', 'error');
      }).then(function () {
        onboardingTemplateActionPending = false;
        render();
      });
  }

  function downloadOnboardingSubmission(submissionId) {
    var user = currentUser();
    if (!user || !currentUserCanView()) return showToast('Sign in with an authorized account to download onboarding documents.', 'error');
    var submission = null;
    var owner = null;
    onboardingRecords.some(function (item) {
      var found = item.requirements.some(function (requirement) {
        var match = (requirement.submissions || []).find(function (entry) { return entry.id === submissionId; });
        if (match) submission = match;
        return !!match;
      });
      if (found) owner = item;
      return found;
    });
    if (!submission || !owner || (user.role === 'intern' && owner.profileId !== user.id)) {
      return showToast('This onboarding document is not available to your account.', 'error');
    }
    var storage;
    try {
      storage = dataService().storage('ojt-onboarding-documents');
    } catch (error) {
      return showToast(error && error.message ? error.message : 'Private document storage is unavailable.', 'error');
    }
    Promise.resolve(storage.createSignedUrl(submission.storage_path, 120)).then(function (result) {
      if (!result || result.error || !result.data || !result.data.signedUrl) {
        throw result && result.error ? result.error : new Error('A secure download URL could not be created.');
      }
      var link = document.createElement('a');
      link.href = result.data.signedUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
    }).catch(function (error) {
      console.error('[OJT] Unable to create a signed onboarding document URL:', error);
      showToast(error && error.message ? error.message : 'The document could not be downloaded.', 'error');
    });
  }

  function requireUpdatedRow(result, table) {
    if (!result || !Array.isArray(result.data) || !result.data.length) {
      throw new Error('No ' + table + ' record was updated. Check access and try again.');
    }
    return result.data[0];
  }

  function updateRecord(table, values, id) {
    try {
      return Promise.resolve(dataService().update(table, values, {
        filters: [{ column: 'id', value: id }],
        returning: 'id'
      })).then(function (result) {
        return requireUpdatedRow(result, table);
      });
    } catch (error) {
      return Promise.reject(error);
    }
  }

  function insertHistory(applicationId, fromStatus, toStatus, note, userId) {
    try {
      return Promise.resolve(dataService().insert('ojt_application_history', [{
        application_id: applicationId,
        changed_by: userId,
        from_status: fromStatus,
        to_status: toStatus,
        note: note || ''
      }], { returning: 'id' })).then(function (result) {
        return requireUpdatedRow(result, 'application history');
      });
    } catch (error) {
      return Promise.reject(error);
    }
  }

  function validateNewApplication(values) {
    if (!values.fullName || !values.email || !values.school || !values.course || !(values.departmentId || values.department)) {
      return { error: 'Complete the required applicant, academic, and department fields.' };
    }
    if (STATUSES.indexOf(values.status) < 0) {
      return { error: 'Choose a valid application status.' };
    }
    var requiredHours = values.requiredHours === '' ? null : Number(values.requiredHours);
    if (requiredHours !== null && (!Number.isFinite(requiredHours) || requiredHours < 0)) {
      return { error: 'Required hours must be a non-negative number.' };
    }
    return { requiredHours: requiredHours };
  }

  function submitProductionDocument(form, values) {
    var record = getById(getModalRecordId());
    if (!record) return showToast('This application is no longer available.', 'error');
    if (!currentUserCanManage()) return showToast('HR permission is required to add application documents.', 'error');
    if (saving) return;
    var documentName = String(values.documentName || '').trim();
    if (!documentName) return showToast('Enter a document name.', 'error');

    var request;
    try {
      var service = dataService();
      if (typeof service.insert !== 'function') throw new Error('The centralized document service is unavailable.');
      setFormSaving(form, true);
      request = service.insert('ojt_application_documents', [{
        application_id: record.id,
        document_name: documentName,
        status: 'pending',
        review_note: ''
      }], {
        returning: 'id,application_id,document_name,status,review_note,reviewed_by,reviewed_at,created_at'
      });
    } catch (error) {
      setFormSaving(form, false);
      showToast(error && error.message ? error.message : 'The document could not be added.', 'error');
      return;
    }

    return Promise.resolve(request).then(function (result) {
      if (!result || !Array.isArray(result.data) || result.data.length !== 1) {
        throw new Error('The document insert did not return exactly one saved document.');
      }
      if (result.data[0].application_id !== record.id) {
        throw new Error('The saved document was not associated with the selected application.');
      }
      modal = null;
      currentModalRecordId = '';
      modalKind = '';
      return refreshAfterSave(record.id, 'Document added.');
    }).catch(function (error) {
      console.error('[OJT] Unable to add application document:', error);
      showToast(error && error.message ? error.message : 'The document could not be added.', 'error');
    }).finally(function () {
      saving = false;
      if (form.isConnected) setFormSaving(form, false);
    });
  }

  function submitDemoDocument(values) {
    var record = getById(getModalRecordId());
    if (!record) return showToast('This application is no longer available.', 'error');
    if (!currentUserCanManage()) return showToast('HR permission is required to add application documents.', 'error');
    var documentName = String(values.documentName || '').trim();
    if (!documentName) return showToast('Enter a document name.', 'error');
    record.documents.push({
      id: 'demo-document-' + Date.now(),
      label: documentName,
      required: true,
      status: 'pending',
      reviewNote: '',
      done: false
    });
    modal = detailModal(record);
    currentModalRecordId = record.id;
    modalKind = 'view-application';
    commit('Demo document added. No production record was created.');
  }

  function createdApplicationId(result) {
    var created = result && result.data;
    if (Array.isArray(created)) {
      if (created.length !== 1) throw new Error('The save_ojt_application response did not contain exactly one application.');
      created = created[0];
    }
    if (!created || typeof created !== 'object' || typeof created.id !== 'string' || !created.id) {
      throw new Error('The save_ojt_application response did not include the created application UUID.');
    }
    return created.id;
  }

  function submitProductionApplication(form, values) {
    if (!currentUserCanManage()) return showToast('HR permission is required to create OJT applications.', 'error');
    if (saving) return;
    var validation = validateNewApplication(values);
    if (validation.error) return showToast(validation.error, 'error');
    var department = departments.find(function (item) {
      return String(item.id) === String(values.departmentId);
    });
    if (!department) return showToast('Choose a department from the available department list.', 'error');

    var payload = {
      full_name: values.fullName,
      email: values.email,
      phone_number: values.phone || null,
      current_address: values.address || null,
      school: values.school,
      course: values.course,
      year_level: values.yearLevel || null,
      department_id: department.id,
      date_applied: values.dateApplied || null,
      target_date: values.targetDate || null,
      expected_start_date: values.expectedStartDate || null,
      expected_end_date: values.expectedEndDate || null,
      required_hours: validation.requiredHours,
      school_requirements: values.schoolRequirements || null,
      status: values.status
    };
    if (values.status === 'For Start') {
      return openMasterlistForNewApplication(form, values, payload);
    }
    var request;
    try {
      var service = dataService();
      if (typeof service.rpc !== 'function') throw new Error('The centralized OJT RPC service is unavailable.');
      setFormSaving(form, true);
      request = service.rpc('save_ojt_application', { payload: payload });
    } catch (error) {
      setFormSaving(form, false);
      showToast(error && error.message ? error.message : 'The application could not be submitted.', 'error');
      return;
    }
    return Promise.resolve(request).then(function (result) {
      var applicationId = createdApplicationId(result);
      modal = null;
      currentModalRecordId = '';
      modalKind = '';
      viewState.applications.query = '';
      viewState.applications.status = values.status;
      viewState.applications.page = 1;
      return loadProductionData().then(function (loaded) {
        if (!loaded) {
          showToast('The application was saved, but the latest application list could not be loaded. Use Retry.', 'error');
          return;
        }
        var createdRecord = getById(applicationId);
        if (!createdRecord) {
          showToast('The application was saved, but it was not present in the refreshed application list. Use Retry.', 'error');
          return;
        }
        viewState.applications.page = 1;
        render();
        if (createdRecord.applicationReference) {
          showToast('Application ' + createdRecord.applicationReference + ' created.', 'success');
        } else {
          showToast('The application was created, but no database application reference was returned.', 'error');
        }
      });
    }).catch(function (error) {
      console.error('[OJT] Unable to create production application:', error);
      showToast(error && error.message ? error.message : 'The application could not be created.', 'error');
    }).finally(function () {
      saving = false;
      if (form.isConnected) setFormSaving(form, false);
    });
  }

  function submitDemoApplication(values) {
    if (!currentUserCanManage()) return showToast('HR permission is required to create OJT applications.', 'error');
    var validation = validateNewApplication(values);
    if (validation.error) return showToast(validation.error, 'error');
    var id = 'demo-application-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    while (records.some(function (record) { return record.id === id; })) {
      id = 'demo-application-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    }
    records.unshift({
      id: id,
      applicationId: '',
      applicationReference: '',
      ojtId: '',
      dateApplied: values.dateApplied || today(),
      fullName: values.fullName,
      email: values.email,
      phone: values.phone || '',
      address: values.address || '',
      school: values.school,
      course: values.course,
      yearLevel: values.yearLevel || '',
      department: values.department || '',
      departmentId: '',
      requiredHours: validation.requiredHours == null ? 0 : validation.requiredHours,
      renderedHours: 0,
      schoolRequirements: values.schoolRequirements || '',
      targetDate: values.targetDate || '',
      expectedStartDate: values.expectedStartDate || '',
      expectedEndDate: values.expectedEndDate || '',
      status: values.status,
      documents: [],
      notes: [],
      onboarding: null
    });
    modal = null;
    currentModalRecordId = '';
    modalKind = '';
    viewState.applications.query = '';
    viewState.applications.status = values.status;
    viewState.applications.page = 1;
    commit('Demo application added. No production record was created.');
  }

  function refreshAfterSave(applicationId, successMessage) {
    return loadProductionData().then(function (loaded) {
      var updated = loaded && getById(applicationId);
      if (updated) {
        modal = detailModal(updated);
        currentModalRecordId = applicationId;
        modalKind = 'view-application';
      }
      render();
      showToast(loaded ? successMessage : successMessage + ' The page could not reload the latest data; use Retry.', loaded ? 'success' : 'error');
    });
  }

  function showPartialSave(applicationId, message, error) {
    console.error('[OJT] Partial production save:', error);
    return loadProductionData().then(function (loaded) {
      var updated = loaded && getById(applicationId);
      if (updated) {
        modal = detailModal(updated);
        currentModalRecordId = applicationId;
        modalKind = 'view-application';
      }
      render();
      showToast(message, 'error');
    });
  }

  function submitProductionForm(form, formId, values) {
    var record = getById(getModalRecordId());
    if (!record) return showToast('This application is no longer available.', 'error');
    if (!currentUserCanManage()) return showToast('HR permission is required for OJT changes.', 'error');
    if (saving) return;
    var user = currentUser();
    var status = values.status;
    if (formId === 'ojtEditForm' || formId === 'ojtStatusForm') {
      if (STATUSES.indexOf(status) < 0) return showToast('Choose a valid application status.', 'error');
      setFormSaving(form, true);
      var previousStatus = record.status;
      var applicationValues = formId === 'ojtStatusForm' ? {
        status: status,
        updated_by: user.id
      } : null;
      if (formId === 'ojtEditForm') {
        var department = departments.find(function (item) { return item.id === values.department; });
        if (!department) {
          setFormSaving(form, false);
          return showToast('Choose a department from the existing department list.', 'error');
        }
        if (!record.applicantId) {
          setFormSaving(form, false);
          return showToast('This application is not linked to an applicant record and cannot be edited here.', 'error');
        }
        var requiredHours = Number(values.requiredHours);
        if (!Number.isFinite(requiredHours) || requiredHours < 0) {
          setFormSaving(form, false);
          return showToast('Required hours must be a non-negative number.', 'error');
        }
        var schoolRequirements;
        try {
          schoolRequirements = valueLike(values.schoolRequirements || '', record.originalSchoolRequirements);
        } catch (error) {
          setFormSaving(form, false);
          return showToast(error.message, 'error');
        }
        applicationValues = {
          school: values.school,
          course: values.course,
          year_level: values.yearLevel || null,
          department_id: department.id,
          required_hours: requiredHours,
          target_date: values.targetDate || null,
          expected_start_date: values.expectedStartDate || null,
          expected_end_date: values.expectedEndDate || null,
          application_date: values.dateApplied || null,
          school_requirements: schoolRequirements,
          status: status,
          updated_by: user.id
        };
      }
      if (status === 'For Start' && previousStatus !== 'For Start') {
        return openMasterlistForStatusChange(form, record, values, applicationValues);
      }
      return updateRecord('ojt_applications', applicationValues, record.id).then(function () {
        if (previousStatus !== status) {
          viewState.applications.query = '';
          viewState.applications.status = status;
          viewState.applications.page = 1;
          return insertHistory(record.id, previousStatus, status, 'Application status updated.', user.id).catch(function (error) {
            return showPartialSave(record.id, 'Application status was updated, but its history could not be recorded. Contact an administrator; do not retry the status change blindly.', error)
              .then(function () { throw { partialHandled: true }; });
          });
        }
      }).then(function () {
        if (formId === 'ojtStatusForm') return refreshAfterSave(record.id, 'Application status updated.');
        var details = Object.assign({}, record.applicantDetails || {}, { address: values.address });
        return updateRecord('applicants', {
          full_name: values.fullName,
          email: values.email,
          phone: values.phone,
          details: details
        }, record.applicantId).then(function () {
          return refreshAfterSave(record.id, 'Application details updated.');
        }).catch(function (error) {
          return showPartialSave(record.id, 'Application fields were saved, but applicant personal details were not. Review the record and retry only the applicant changes.', error)
            .then(function () { throw { partialHandled: true }; });
        });
      }).catch(function (error) {
        if (!error || !error.partialHandled) {
          console.error('[OJT] Unable to save production application:', error);
          showToast(error && error.message ? error.message : 'The application could not be saved.', 'error');
        }
      }).finally(function () {
        setFormSaving(form, false);
      });
    }
    if (formId === 'ojtNoteForm') {
      if (!values.note) return showToast('Enter a note before saving.', 'error');
      setFormSaving(form, true);
      return insertHistory(record.id, record.status, record.status, values.note, user.id).then(function () {
        return refreshAfterSave(record.id, 'Internal note added.');
      }).catch(function (error) {
        console.error('[OJT] Unable to save application note:', error);
        showToast(error && error.message ? error.message : 'The note could not be saved.', 'error');
      }).finally(function () {
        setFormSaving(form, false);
      });
    }
  }

  function commit(message) {
    var saved = persist();
    render();
    showToast(saved ? message : 'Change applied for this session only; browser storage could not save it.', saved ? 'success' : 'error');
  }

  function handleSubmit(event) {
    var form = event.target;
    if (!form || (!form.id && !form.dataset.onboardingForm)) return;
    event.preventDefault();
    if (form.dataset.onboardingForm) {
      submitOnboardingForm(form);
      return;
    }
    var data = formValues(form);
    if (form.id === 'ojtCreateForm') {
      if (isDemoMode()) submitDemoApplication(data);
      else submitProductionApplication(form, data);
      return;
    }
    if (form.id === 'ojtMasterlistForm') {
      submitMasterlistInformation(form);
      return;
    }
    if (form.id === 'ojtDocumentForm') {
      if (isDemoMode()) submitDemoDocument(data);
      else submitProductionDocument(form, data);
      return;
    }
    if (!isDemoMode()) {
      submitProductionForm(form, form.id, data);
      return;
    }
    if (form.id === 'ojtEditForm') {
      var edited = getById(getModalRecordId());
      if (!edited) return showToast('This application is no longer available.', 'error');
      edited.fullName = data.fullName;
      edited.email = data.email;
      edited.phone = data.phone;
      edited.address = data.address;
      edited.school = data.school;
      edited.course = data.course;
      edited.department = data.department;
      edited.requiredHours = Math.max(1, Number(data.requiredHours) || 1);
      edited.targetDate = data.targetDate;
      edited.dateApplied = data.dateApplied;
      edited.schoolRequirements = data.schoolRequirements;
      if (edited.status !== data.status) {
        viewState.applications.query = '';
        viewState.applications.status = data.status;
        viewState.applications.page = 1;
      }
      setApplicationStatus(edited, data.status);
      modal = detailModal(edited);
      modalKind = 'view-application';
      commit('Application details updated.');
    } else if (form.id === 'ojtStatusForm') {
      var statusRecord = getById(getModalRecordId());
      if (!statusRecord) return showToast('This application is no longer available.', 'error');
      if (statusRecord.status !== data.status) {
        viewState.applications.query = '';
        viewState.applications.status = data.status;
        viewState.applications.page = 1;
      }
      setApplicationStatus(statusRecord, data.status);
      modal = detailModal(statusRecord);
      modalKind = 'view-application';
      commit('Application status updated.');
    } else if (form.id === 'ojtNoteForm') {
      var noteRecord = getById(getModalRecordId());
      if (!noteRecord || !data.note) return showToast('Enter a note before saving.', 'error');
      noteRecord.notes.push({ text: data.note, author: 'HR team', date: today() });
      modal = detailModal(noteRecord);
      modalKind = 'view-application';
      commit('Internal note added.');
    } else if (form.id === 'ojtOnboardingForm') {
      var onboardingRecord = getById(getModalRecordId());
      if (!onboardingRecord) return showToast('This onboarding record is no longer available.', 'error');
      ensureOnboarding(onboardingRecord);
      if (data.onboardingStatus === 'Account Created') {
        if (onboardingRecord.onboarding.accountStatus !== 'Prepared' && onboardingRecord.onboarding.accountStatus !== 'Created') {
          return showToast('Prepare the account record before moving to Account Created.', 'error');
        }
        onboardingRecord.onboarding.accountStatus = 'Created';
        if (onboardingRecord.status === 'For Orientation') setApplicationStatus(onboardingRecord, 'For Start');
      }
      onboardingRecord.onboarding.status = data.onboardingStatus;
      modal = onboardingModal(onboardingRecord);
      modalKind = 'view-onboarding';
      commit('Onboarding progress updated.');
    }
  }

  function getModalRecordId() {
    return currentModalRecordId;
  }

  function handleAction(action, id, buttonElement) {
    var record = getById(id);
    if (action === 'close-modal') { modal = null; masterlistWorkflow = null; currentModalRecordId = ''; modalKind = ''; render(); return; }
    if (saving) return;
    if (action === 'page-prev' || action === 'page-next') {
      var list = buttonElement.dataset.list;
      viewState[list].page += action === 'page-next' ? 1 : -1;
      render();
      return;
    }
    if (action === 'retry-load') {
      if (!isDemoMode()) loadProductionData();
      return;
    }
    if (action === 'retry-masterlist-load') {
      if (!isDemoMode() && currentUserCanView()) loadProductionMasterlistData();
      return;
    }
    if (!currentUserCanView()) {
      showToast('OJT access is required to view these records.', 'error');
      return;
    }
    if (action === 'retry-onboarding-load') {
      loadProductionOnboardingData();
      return;
    }
    if (action === 'open-onboarding-record') {
      if (!currentUserCanManage()) {
        showToast("HR permission is required to view another Intern's onboarding record.", 'error');
        return;
      }
      if (!onboardingRecords.some(function (item) { return item.id === id; })) {
        showToast('That onboarding record is no longer available.', 'error');
        return;
      }
      activeOnboardingId = id;
      render();
      return;
    }
    if (action === 'activate-onboarding-template') {
      activateOnboardingTemplate(id);
      return;
    }
    if (action === 'download-onboarding-file') {
      downloadOnboardingSubmission(id);
      return;
    }
    if (action === 'link-application-account' || action === 'link-masterlist-account') {
      linkOjtAccount(action === 'link-application-account' ? 'application' : 'masterlist', id);
      return;
    }
    var managementAction = ['create-application', 'edit-application', 'update-status', 'add-note', 'add-document', 'save-document-note', 'view-requirements',
      'view-profile', 'view-onboarding', 'check-onboarding', 'prepare-account', 'create-account'].indexOf(action) >= 0;
    if (managementAction && !currentUserCanManage()) {
      showToast('HR permission is required for OJT changes.', 'error');
      return;
    }
    if (!isDemoMode() && ['view-profile', 'view-onboarding', 'check-onboarding', 'prepare-account', 'create-account'].indexOf(action) >= 0) {
      showToast('OJT Masterlist and Onboarding workflows are not integrated in production yet.', 'error');
      return;
    }
    if (action === 'create-application') {
      currentModalRecordId = '';
      modalKind = 'create-application';
      modal = createApplicationModal();
      render();
      return;
    }
    if (action === 'save-document-note') {
      saveDocumentReview(record, Number(buttonElement.dataset.docIndex), buttonElement);
      return;
    }
    if (action === 'view-application' || action === 'edit-application' || action === 'update-status' || action === 'add-note' ||
      action === 'add-document' || action === 'view-requirements' || action === 'view-profile' || action === 'view-onboarding' || action === 'check-onboarding') {
      setModal(action, id);
      return;
    }
    if (!record) {
      showToast('That OJT record could not be found.', 'error');
      return;
    }
    if (action === 'prepare-account') {
      ensureOnboarding(record);
      if (record.onboarding.accountStatus !== 'Not prepared') return showToast('Account preparation has already started.', 'error');
      if (record.onboarding.requirements.some(function (item) { return !item.done; })) {
        return showToast('Complete all onboarding requirements before preparing the account record.', 'error');
      }
      record.onboarding.accountStatus = 'Prepared';
      record.onboarding.status = 'Account Preparation';
      commit('Mock account creation record prepared. No user account was created.');
    } else if (action === 'create-account') {
      if (!record.onboarding || record.onboarding.accountStatus !== 'Prepared') return showToast('Prepare the account record before marking it created.', 'error');
      record.onboarding.accountStatus = 'Created';
      record.onboarding.status = 'Account Created';
      if (record.status === 'For Orientation') setApplicationStatus(record, 'For Start');
      commit('Account marked as created in mock state only.');
    }
  }

  function handleChange(event) {
    if (saving) return;
    var target = event.target;
    if (target.matches('[data-onboarding-status]')) {
      onboardingStatusFilter = target.value;
      render();
      return;
    }
    if (target.matches('[data-filter]')) {
      var filterView = viewState[target.dataset.list];
      filterView[target.dataset.filter] = target.value;
      filterView.page = 1;
      render();
      return;
    }
    if (target.matches('[data-page-size]')) {
      var sizeView = viewState[target.dataset.pageSize];
      sizeView.size = Number(target.value);
      sizeView.page = 1;
      render();
      return;
    }
    if (target.matches('[data-doc]')) {
      var record = getById(target.dataset.id);
      var index = Number(target.dataset.doc);
      if (!record || !record.documents[index]) return showToast('The selected requirement could not be found.', 'error');
      if (!currentUserCanManage()) {
        render();
        return showToast('HR permission is required to review application documents.', 'error');
      }
      var documentRow = target.closest('[data-document-row]');
      var noteControl = documentRow && documentRow.querySelector('[data-doc-note]');
      var reviewNote = noteControl ? noteControl.value.trim() : record.documents[index].reviewNote || '';
      if (!isDemoMode()) {
        saveProductionDocument(record, index, target, target.value, reviewNote);
        return;
      }
      record.documents[index].done = target.value === 'verified';
      record.documents[index].status = target.value;
      record.documents[index].reviewNote = reviewNote;
      var saved = persist();
      modal = modalKind === 'view-requirements' ? requirementsModal(record) :
        modalKind === 'view-profile' ? profileModal(record) : detailModal(record);
      render();
      showToast(saved ? 'Requirement review saved.' : 'Requirement updated for this session only; browser storage could not save it.', saved ? 'success' : 'error');
      return;
    }
    if (target.matches('[data-onboard-doc]')) {
      var onboardingRecord = getById(target.dataset.id);
      var requirement = onboardingRecord && onboardingRecord.onboarding && onboardingRecord.onboarding.requirements[Number(target.dataset.onboardDoc)];
      if (!requirement) return showToast('The onboarding requirement could not be found.', 'error');
      requirement.done = target.checked;
      var saved = persist();
      modal = onboardingModal(onboardingRecord);
      render();
      showToast(saved ? 'Onboarding requirement updated.' : 'Requirement updated for this session only; browser storage could not save it.', saved ? 'success' : 'error');
    }
  }

  function saveProductionDocument(record, index, control, status, reviewNote) {
    var docRecord = record.documents[index];
    var nextStatus = status;
    if (['pending', 'submitted', 'verified', 'rejected'].indexOf(nextStatus) < 0) {
      render();
      return showToast('Select a valid document review status.', 'error');
    }
    if (saving) return;
    var user = currentUser();
    saving = true;
    control.disabled = true;
    var update;
    var reviewed = nextStatus === 'verified' || nextStatus === 'rejected';
    try {
      update = dataService().update('ojt_application_documents', {
        status: nextStatus,
        review_note: reviewNote,
        reviewed_by: reviewed ? user.id : null,
        reviewed_at: reviewed ? new Date().toISOString() : null
      }, {
        filters: [
          { column: 'id', value: docRecord.id },
          { column: 'application_id', value: record.id }
        ],
        returning: 'id,application_id,status,review_note,reviewed_by,reviewed_at'
      });
    } catch (error) {
      saving = false;
      control.disabled = false;
      showToast(error && error.message ? error.message : 'The document review status could not be saved.', 'error');
      return;
    }
    Promise.resolve(update).then(function (result) {
      var updated = requireUpdatedRow(result, 'application document');
      if (updated.application_id && updated.application_id !== record.id) {
        throw new Error('The updated document does not belong to the selected application.');
      }
      docRecord.status = updated.status || nextStatus;
      docRecord.reviewNote = updated.review_note == null ? reviewNote : updated.review_note;
      docRecord.done = docRecord.status === 'verified';
      docRecord.reviewedBy = updated.reviewed_by || '';
      docRecord.reviewedAt = updated.reviewed_at || '';
      return refreshAfterSave(record.id, 'Document review updated.');
    }).catch(function (error) {
      console.error('[OJT] Unable to update application document:', error);
      if (control.isConnected) {
        control.value = docRecord.status || (docRecord.done ? 'verified' : 'pending');
        control.disabled = false;
      }
      showToast(error && error.message ? error.message : 'The document review status could not be saved.', 'error');
    }).finally(function () {
      saving = false;
      if (control.isConnected) control.disabled = false;
    });
  }

  function saveDocumentReview(record, index, buttonElement) {
    var documentRecord = record && record.documents[index];
    var row = buttonElement.closest('[data-document-row]');
    var statusControl = row && row.querySelector('[data-doc]');
    var noteControl = row && row.querySelector('[data-doc-note]');
    if (!documentRecord || !statusControl || !noteControl) {
      return showToast('The selected application document could not be found.', 'error');
    }
    if (!currentUserCanManage()) return showToast('HR permission is required to review application documents.', 'error');
    if (isDemoMode()) {
      documentRecord.status = statusControl.value;
      documentRecord.done = statusControl.value === 'verified';
      documentRecord.reviewNote = noteControl.value.trim();
      var saved = persist();
      modal = modalKind === 'view-requirements' ? requirementsModal(record) : detailModal(record);
      currentModalRecordId = record.id;
      modalKind = modalKind === 'view-requirements' ? 'view-requirements' : 'view-application';
      render();
      showToast(saved ? 'Document review updated.' : 'Document review could not be saved to demo storage.', saved ? 'success' : 'error');
      return;
    }
    saveProductionDocument(record, index, statusControl, statusControl.value, noteControl.value.trim());
  }

  function handleClick(event) {
    if (saving) return;
    var onboardingViewButton = event.target.closest('[data-onboarding-view]');
    if (onboardingViewButton) {
      if (!currentUserCanManage()) return showToast('HR permission is required to manage onboarding templates.', 'error');
      onboardingView = onboardingViewButton.dataset.onboardingView === 'templates' ? 'templates' : 'progress';
      render();
      return;
    }
    var sectionButton = event.target.closest('[data-section]');
    if (sectionButton) {
      activeSection = sectionButton.dataset.section;
      modal = null;
      masterlistWorkflow = null;
      currentModalRecordId = '';
      modalKind = '';
      render();
      if (!isDemoMode() && activeSection === 'masterlist' && masterlistDataState.status !== 'loading') {
        loadProductionMasterlistData();
      }
      if (!isDemoMode() && activeSection === 'onboarding' && onboardingDataState.status !== 'ready') {
        loadProductionOnboardingData();
      }
      return;
    }
    var sortButton = event.target.closest('[data-sort]');
    if (sortButton) {
      var sortView = viewState[activeSection];
      var key = sortButton.dataset.sort;
      sortView.direction = sortView.sort === key && sortView.direction === 'asc' ? 'desc' : 'asc';
      sortView.sort = key;
      sortView.page = 1;
      render();
      return;
    }
    var actionButton = event.target.closest('[data-action]');
    if (actionButton) handleAction(actionButton.dataset.action, actionButton.dataset.id, actionButton);
    else if (event.target.matches('[data-modal-backdrop]')) { modal = null; masterlistWorkflow = null; currentModalRecordId = ''; modalKind = ''; render(); }
  }

  function handleInput(event) {
    if (saving) return;
    var target = event.target;
    if (target.matches('[data-onboarding-query]')) {
      onboardingQuery = target.value;
      var onboardingCursor = target.selectionStart;
      render();
      var onboardingInput = host().querySelector('[data-onboarding-query]');
      if (onboardingInput) {
        onboardingInput.focus();
        if (typeof onboardingCursor === 'number' && onboardingInput.setSelectionRange) {
          onboardingInput.setSelectionRange(onboardingCursor, onboardingCursor);
        }
      }
      return;
    }
    if (!target.matches('[data-query]')) return;
    var section = target.dataset.query;
    var cursor = target.selectionStart;
    viewState[section].query = target.value;
    viewState[section].page = 1;
    render();
    var next = host().querySelector('[data-query="' + section + '"]');
    if (next) {
      next.focus();
      if (typeof cursor === 'number' && next.setSelectionRange) next.setSelectionRange(cursor, cursor);
    }
  }

  function initialize() {
    var main = document.querySelector('main') || document.getElementById('tab-home-content').parentNode;
    if (!document.getElementById('tab-ojt-content')) {
      var page = document.createElement('div');
      page.id = 'tab-ojt-content';
      page.className = 'tab-content space-y-6 hidden';
      main.appendChild(page);
    }
    var originalSwitch = window.switchTab;
    window.switchTab = function (id) {
      if (typeof originalSwitch === 'function') originalSwitch(id);
      if (id === 'ojt') render();
    };
    var originalLogout = window.mtLogout;
    if (typeof originalLogout === 'function') {
      window.mtLogout = function () {
        container.innerHTML = '';
        modal = null;
        masterlistWorkflow = null;
        currentModalRecordId = '';
        modalKind = '';
        masterlistLoadSequence++;
        onboardingLoadSequence++;
        productionMasterlistRecords = [];
        onboardingRecords = [];
        onboardingTemplates = [];
        onboardingTemplateItems = [];
        masterlistDataState = { status: 'idle', message: '' };
        onboardingDataState = { status: 'idle', message: '' };
        onboardingTemplatesState = { status: 'idle', message: '' };
        activeOnboardingId = '';
        return originalLogout.apply(this, arguments);
      };
    }
    var container = host();
    bindContainer(container);
    if (window.MTAuth && typeof window.MTAuth.onAuthStateChange === 'function') {
      window.MTAuth.onAuthStateChange(function (state) {
        var user = state && state.user;
        if (isDemoMode()) {
          if (!user) {
            loadedUserId = '';
            loadedRole = '';
            records = [];
            productionMasterlistRecords = [];
            onboardingRecords = [];
            onboardingTemplates = [];
            onboardingTemplateItems = [];
            masterlistWorkflow = null;
            masterlistDataState = { status: 'idle', message: '' };
            onboardingDataState = { status: 'idle', message: '' };
            onboardingTemplatesState = { status: 'idle', message: '' };
            activeOnboardingId = '';
            dataState = { status: 'idle', message: '' };
            render();
            return;
          }
          var userId = String(user.id);
          if (loadedUserId === userId && loadedRole === user.role && dataState.status === 'ready') return;
          loadedUserId = userId;
          loadedRole = user.role;
          records = initialRecords();
          loadRecords();
          if (user.role === 'intern') records = [];
          dataState = { status: 'ready', message: '' };
          render();
          return;
        }
        if (user && currentUserCanView()) {
          if (loadedUserId !== String(user.id) || loadedRole !== user.role) {
            masterlistLoadSequence++;
            onboardingLoadSequence++;
            productionMasterlistRecords = [];
            onboardingRecords = [];
            onboardingTemplates = [];
            onboardingTemplateItems = [];
            masterlistDataState = { status: 'idle', message: '' };
            onboardingDataState = { status: 'idle', message: '' };
            onboardingTemplatesState = { status: 'idle', message: '' };
            activeOnboardingId = '';
          }
          if (loadedUserId !== String(user.id) || loadedRole !== user.role || dataState.status === 'idle' || dataState.status === 'error') {
            loadProductionData().then(function () {
              if (user.role !== 'intern') loadProductionOnboardingData();
            });
          } else if (user.role !== 'intern' && (onboardingDataState.status === 'idle' || onboardingDataState.status === 'error')) {
            loadProductionOnboardingData();
          }
          return;
        }
        loadSequence++;
        masterlistLoadSequence++;
        onboardingLoadSequence++;
        loadedUserId = '';
        loadedRole = '';
        records = [];
        productionMasterlistRecords = [];
        onboardingRecords = [];
        onboardingTemplates = [];
        onboardingTemplateItems = [];
        masterlistWorkflow = null;
        masterlistDataState = { status: 'idle', message: '' };
        onboardingDataState = { status: 'idle', message: '' };
        onboardingTemplatesState = { status: 'idle', message: '' };
        activeOnboardingId = '';
        departments = [];
        dataState = { status: 'idle', message: '' };
        modal = null;
        currentModalRecordId = '';
        modalKind = '';
        render();
      });
    }
    window.addEventListener('hashchange', function () {
      if (!currentUserCanView()) {
        container.innerHTML = '';
        modal = null;
        masterlistWorkflow = null;
        currentModalRecordId = '';
        modalKind = '';
      } else if (location.hash === '#/ojt-information') render();
    });
    window.addEventListener('load', function () {
      if (openedOnOjtRoute && currentUserCanView() && location.hash !== '#/ojt-information') window.switchTab('ojt');
    });
    if (location.hash === '#/ojt-information') render();
  }

  function mount(target, section) {
    if (!target) return false;
    var user = currentUser();
    if (!user || !currentUserCanView()) return false;
    productionHost = target;
    if (['applications', 'masterlist', 'onboarding'].indexOf(section) !== -1) activeSection = section;
    bindContainer(target);
    if (loadedUserId !== String(user.id) || loadedRole !== user.role || dataState.status === 'idle' || dataState.status === 'error') {
      loadProductionData().then(function (loaded) {
        if (loaded) loadProductionOnboardingData();
      });
    } else {
      render();
    }
    return true;
  }

  function unmount(target) {
    if (target && target !== productionHost) return;
    if (productionHost) productionHost.innerHTML = '';
    productionHost = null;
    loadSequence++;
    masterlistLoadSequence++;
    onboardingLoadSequence++;
    loadedUserId = '';
    loadedRole = '';
    records = [];
    departments = [];
    productionMasterlistRecords = [];
    onboardingRecords = [];
    onboardingTemplates = [];
    onboardingTemplateItems = [];
    masterlistWorkflow = null;
    modal = null;
    currentModalRecordId = '';
    modalKind = '';
    dataState = { status: 'idle', message: '' };
    masterlistDataState = { status: 'idle', message: '' };
    onboardingDataState = { status: 'idle', message: '' };
    onboardingTemplatesState = { status: 'idle', message: '' };
    activeOnboardingId = '';
  }

  window.MTOjtInformation = Object.freeze({ mount: mount, unmount: unmount, refresh: loadProductionData });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize);
  else initialize();
})();
