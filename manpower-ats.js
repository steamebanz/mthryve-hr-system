(function () {
  'use strict';

  var ROUTE = '#/current-manpower';
  var openedOnRoute = location.hash === ROUTE;
  var KEY = 'mt_manpower_ats_v1';
  var URGENCY = ['Critical', 'High', 'Medium', 'Normal'];
  var APPROVAL = ['Pending', 'Approved', 'Rejected'];
  var RECRUITMENT = ['Not Started', 'Active Sourcing', 'Screening', 'Interviews Ongoing', 'For Approval', 'Filled', 'On Hold', 'Closed'];
  var STAGES = ['New Applicant', 'Initial Screening', 'Interview', 'Assessment', 'For Approval', 'Hired', 'Rejected', 'Withdrawn'];
  var TERMINAL = ['Rejected', 'Withdrawn'];
  var EMPLOYMENT = ['Full-time', 'Part-time', 'Contractor', 'Intern'];
  var ARRANGEMENTS = ['On-site', 'Hybrid', 'Remote'];
  var inputClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800';
  var primaryClass = 'rounded-lg bg-thryve-600 px-3 py-2 text-xs font-bold text-white hover:bg-thryve-800 disabled:cursor-not-allowed disabled:opacity-50';
  var secondaryClass = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';
  var page;
  var state;
  var activeSection = 'requisitions';
  var atsView = 'table';
  var selectedRequisition = '';
  var dialog = null;
  var lastFocus = null;
  var toastTimer;
  var filters = {
    requisitions: { search: '', urgency: '', approval: '', recruitment: '' },
    ats: { search: '', department: '', position: '', recruiter: '', stage: '' },
    assignments: { search: '' }
  };
  var pagination = {
    requisitions: { page: 1, size: 5, sort: 'position', direction: 1 },
    ats: { page: 1, size: 5, sort: 'name', direction: 1 }
  };
  var production = { status: 'idle', error: '', owner: '', personnel: [], profiles: [], departments: [], requisitions: [], assignments: [] };
  var productionSequence = 0;
  var productionSaving = false;
  var productionFilters = { search: '', department: '', position: '' };
  var atsStages = [
    { value: 'new', label: 'New' }, { value: 'screening', label: 'Screening' },
    { value: 'interview', label: 'Interview' }, { value: 'assessment', label: 'Assessment' },
    { value: 'offer', label: 'Offer' }, { value: 'hired', label: 'Hired' },
    { value: 'rejected', label: 'Rejected' }, { value: 'withdrawn', label: 'Withdrawn' }
  ];
  var atsTerminal = ['hired', 'rejected', 'withdrawn'];
  var liveAts = { status: 'idle', error: '', owner: '', applications: [], applicants: [], requisitions: [], departments: [],
    history: { status: 'idle', id: '', rows: [], error: '' } };
  var atsSequence = 0;
  var atsHistorySequence = 0;
  var atsSearch = '';
  var atsStageFilter = '';
  var personnelStatusTransitions = {
    pending: ['active', 'offboarded'],
    active: ['inactive', 'offboarded'],
    inactive: ['active', 'offboarded'],
    offboarded: []
  };
  pagination.personnel = { page: 1, size: 5, sort: 'name', direction: 1 };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function dateOffset(days) {
    var date = new Date();
    date.setDate(date.getDate() + days);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function mockData() {
    var requisitions = [
      { id: 'REQ-001', position: 'Senior TikTok Content Host', department: 'Creatives', headcount: 3, employmentType: 'Full-time', requestedBy: 'Creative Team', dateRequested: dateOffset(-20), targetDate: dateOffset(30), urgency: 'High', approval: 'Approved', recruitment: 'Active Sourcing', description: 'Host short-form live content and collaborate on audience engagement.', responsibilities: 'Present live sessions, prepare talking points, and coordinate with producers.', qualifications: 'Strong presentation skills and experience with live content.', education: 'Communication, media, or equivalent practical experience.', skills: 'Live hosting, communication, audience engagement', experience: 'Two years in presenting or content creation.', arrangement: 'On-site', notes: 'Schedule includes live production hours.' },
      { id: 'REQ-002', position: 'Live Ops Escalations Specialist', department: 'Live Operations', headcount: 5, employmentType: 'Contractor', requestedBy: 'Operations Team', dateRequested: dateOffset(-17), targetDate: dateOffset(21), urgency: 'Medium', approval: 'Approved', recruitment: 'Interviews Ongoing', description: 'Support live operations and resolve production escalations.', responsibilities: 'Monitor live sessions, triage incidents, and document resolutions.', qualifications: 'Organized problem solver with strong communication.', education: 'Business, communications, or related experience.', skills: 'Incident response, coordination, reporting', experience: 'One year in an operations or support role.', arrangement: 'Hybrid', notes: 'Some evening availability is needed.' },
      { id: 'REQ-003', position: 'Ecommerce Store Administrator', department: 'Ecommerce', headcount: 2, employmentType: 'Full-time', requestedBy: 'Ecommerce Team', dateRequested: dateOffset(-10), targetDate: dateOffset(45), urgency: 'Normal', approval: 'Pending', recruitment: 'Not Started', description: 'Maintain online store listings and coordinate fulfillment.', responsibilities: 'Update catalogs, review orders, and prepare daily reports.', qualifications: 'Detail-oriented and comfortable with online marketplaces.', education: 'Business, marketing, or equivalent experience.', skills: 'Spreadsheets, product listings, customer service', experience: 'Experience with ecommerce platforms is an advantage.', arrangement: 'Hybrid', notes: 'Awaiting approval before sourcing.' },
      { id: 'REQ-004', position: 'Graphic Design Intern', department: 'Creatives', headcount: 2, employmentType: 'Intern', requestedBy: 'Design Team', dateRequested: dateOffset(-8), targetDate: dateOffset(20), urgency: 'Critical', approval: 'Approved', recruitment: 'Screening', description: 'Support digital artwork and campaign materials.', responsibilities: 'Prepare design drafts and adapt creative assets.', qualifications: 'Portfolio showing a basic understanding of visual design.', education: 'Currently enrolled in design, multimedia, or related course.', skills: 'Layout, visual design, collaboration', experience: 'School or personal design projects.', arrangement: 'On-site', notes: 'Portfolio review required.' }
    ];
    var applicants = [
      { id: 'ATS-001', name: 'Sofia Mercado', email: 'sofia.mercado@example.invalid', phone: '09XX-XXX-2101', position: 'Senior TikTok Content Host', department: 'Creatives', dateApplied: dateOffset(-12), recruiter: 'Demo Recruiter A', stage: 'Interview', requisitionId: 'REQ-001', notes: 'Available for an afternoon interview.' },
      { id: 'ATS-002', name: 'Liam Castro', email: 'liam.castro@example.invalid', phone: '09XX-XXX-2102', position: 'Live Ops Escalations Specialist', department: 'Live Operations', dateApplied: dateOffset(-10), recruiter: 'Demo Recruiter B', stage: 'Initial Screening', requisitionId: 'REQ-002', notes: 'Operations support background.' },
      { id: 'ATS-003', name: 'Bianca Perez', email: 'bianca.perez@example.invalid', phone: '09XX-XXX-2103', position: 'Graphic Design Intern', department: 'Creatives', dateApplied: dateOffset(-7), recruiter: 'Demo Recruiter A', stage: 'Assessment', requisitionId: 'REQ-004', notes: 'Portfolio received.' },
      { id: 'ATS-004', name: 'Marco Valdez', email: 'marco.valdez@example.invalid', phone: '09XX-XXX-2104', position: 'Content Host', department: 'Creatives', dateApplied: dateOffset(-5), recruiter: 'Unassigned', stage: 'New Applicant', requisitionId: '', notes: 'Interested in live hosting.' },
      { id: 'ATS-005', name: 'Amara Lim', email: 'amara.lim@example.invalid', phone: '09XX-XXX-2105', position: 'Operations Specialist', department: 'Live Operations', dateApplied: dateOffset(-3), recruiter: 'Demo Recruiter B', stage: 'For Approval', requisitionId: '', notes: 'Available next month.' },
      { id: 'ATS-006', name: 'Nico Dela Rosa', email: 'nico.delarosa@example.invalid', phone: '09XX-XXX-2106', position: 'Graphic Designer', department: 'Creatives', dateApplied: dateOffset(-2), recruiter: 'Unassigned', stage: 'New Applicant', requisitionId: '', notes: '' },
      { id: 'ATS-007', name: 'Ella Pineda', email: 'ella.pineda@example.invalid', phone: '09XX-XXX-2107', position: 'Content Host', department: 'Creatives', dateApplied: dateOffset(-16), recruiter: 'Demo Recruiter A', stage: 'Rejected', requisitionId: 'REQ-001', notes: 'Sample closed application.' },
      { id: 'ATS-008', name: 'Daniel Rivera', email: 'daniel.rivera@example.invalid', phone: '09XX-XXX-2108', position: 'Store Administrator', department: 'Ecommerce', dateApplied: dateOffset(-1), recruiter: 'Unassigned', stage: 'Withdrawn', requisitionId: '', notes: 'Withdrew from consideration.' }
    ];
    applicants.forEach(function (applicant) {
      applicant.history = [{ date: applicant.dateApplied, text: 'Application entered: ' + applicant.stage }];
      if (applicant.requisitionId) applicant.history.push({ date: applicant.dateApplied, text: 'Assigned to ' + applicant.requisitionId });
    });
    return { requisitions: requisitions, applicants: applicants };
  }

  function userHasAccess(user) {
    var auth = window.MTAuth;
    return !!(user && auth && auth.canAccess(user.role, 'manpowerats') &&
      (isDemoMode() || user.status === 'active'));
  }

  function authorised() {
    var auth = window.MTAuth;
    return userHasAccess(auth && auth.getUser());
  }

  function isDemoMode() {
    return !!(window.MTAuth && window.MTAuth.providerName() === 'demo');
  }

  function load() {
    state = mockData();
    try {
      var stored = localStorage.getItem(KEY);
      if (!stored) return;
      var parsed = JSON.parse(stored);
      if (!parsed || !Array.isArray(parsed.requisitions) || !Array.isArray(parsed.applicants) ||
          parsed.requisitions.some(function (r) { return !r || !r.id || !r.position || !Number.isInteger(r.headcount); }) ||
          parsed.applicants.some(function (a) { return !a || !a.id || !a.name || !Array.isArray(a.history); })) {
        throw new Error('Invalid stored mock data');
      }
      state = parsed;
    } catch (error) {
      console.error('[Manpower ATS] Could not load mock data:', error);
      notify('Saved demo data could not be loaded. Sample records are shown.', true);
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      console.error('[Manpower ATS] Could not save mock data:', error);
      return false;
    }
  }

  function notify(message, error) {
    var notice = document.getElementById('manpowerAtsNotice');
    if (!notice) {
      notice = document.createElement('div');
      notice.id = 'manpowerAtsNotice';
      document.body.appendChild(notice);
    }
    notice.setAttribute('role', error ? 'alert' : 'status');
    notice.className = 'fixed right-4 top-4 z-[100] max-w-sm rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg ' +
      (error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800');
    notice.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { notice.remove(); }, 4000);
  }

  function commit(message) {
    var saved = save();
    render();
    notify(saved ? message : 'Change applied for this session only; browser storage is unavailable.', !saved);
  }

  function requisition(id) {
    return state.requisitions.find(function (item) { return item.id === id; });
  }

  function applicant(id) {
    return state.applicants.find(function (item) { return item.id === id; });
  }

  function assigned(id) {
    return state.applicants.filter(function (item) { return item.requisitionId === id; });
  }

  function occupied(id) {
    return assigned(id).filter(function (item) { return TERMINAL.indexOf(item.stage) < 0; }).length;
  }

  function vacancies(record) {
    return Math.max(0, record.headcount - occupied(record.id));
  }

  function isOpen(record) {
    return !!record && record.approval === 'Approved' && ['Filled', 'Closed', 'On Hold'].indexOf(record.recruitment) < 0;
  }

  function recordHistory(person, text) {
    person.history.push({ date: dateOffset(0), text: text });
  }

  function changeStage(person, next) {
    if (STAGES.indexOf(next) < 0) return 'Invalid recruitment stage.';
    if (person.stage === next) return '';
    var record = requisition(person.requisitionId);
    if (TERMINAL.indexOf(person.stage) >= 0 && TERMINAL.indexOf(next) < 0 && record &&
        (!isOpen(record) || vacancies(record) < 1)) {
      return 'Reopening this application requires an approved, open requisition with a vacancy. Unassign it first if needed.';
    }
    recordHistory(person, 'Status: ' + person.stage + ' → ' + next);
    person.stage = next;
    return '';
  }

  function assign(person, record) {
    if (!person || !record) return 'Select an applicant and a requisition.';
    if (!isOpen(record)) return 'Only approved, open requisitions can receive applicants.';
    if (person.requisitionId === record.id) return 'This applicant is already assigned to this requisition.';
    if (TERMINAL.indexOf(person.stage) >= 0) return 'Reopen rejected or withdrawn applicants before assignment.';
    if (vacancies(record) < 1) return 'This requisition has no remaining vacancies.';
    var previous = requisition(person.requisitionId);
    recordHistory(person, previous ? 'Reassigned from ' + previous.id + ' to ' + record.id : 'Assigned to ' + record.id);
    person.requisitionId = record.id;
    person.position = record.position;
    person.department = record.department;
    return '';
  }

  function options(values, selected, emptyLabel) {
    return (emptyLabel != null ? '<option value="">' + esc(emptyLabel) + '</option>' : '') + values.map(function (item) {
      var value = typeof item === 'object' ? item.value : item;
      var label = typeof item === 'object' ? item.label : item;
      return '<option value="' + esc(value) + '"' + (String(value) === String(selected) ? ' selected' : '') + '>' + esc(label) + '</option>';
    }).join('');
  }

  function unique(values) {
    return Array.from(new Set(values.filter(Boolean))).sort(function (a, b) { return a.localeCompare(b); });
  }

  function badge(value) {
    var colors = {
      Critical: 'bg-rose-50 text-rose-800 border-rose-200', High: 'bg-orange-50 text-orange-800 border-orange-200',
      Medium: 'bg-amber-50 text-amber-800 border-amber-200', Approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      Rejected: 'bg-rose-50 text-rose-800 border-rose-200', Withdrawn: 'bg-rose-50 text-rose-800 border-rose-200',
      Hired: 'bg-emerald-50 text-emerald-800 border-emerald-200', Filled: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      Closed: 'bg-slate-100 text-slate-700 border-slate-200', Pending: 'bg-amber-50 text-amber-800 border-amber-200'
    };
    return '<span class="inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold ' +
      (colors[value] || 'border-slate-200 bg-slate-50 text-slate-700') + '">' + esc(value) + '</span>';
  }

  function button(action, label, id, primary, extra) {
    return '<button type="button" data-action="' + esc(action) + '"' + (id ? ' data-id="' + esc(id) + '"' : '') +
      (extra || '') + ' class="' + (primary ? primaryClass : secondaryClass) + '">' + label + '</button>';
  }

  function field(label, key, value, config) {
    config = config || {};
    var id = 'ma-' + key;
    var required = config.required ? ' required' : '';
    var control;
    if (config.select) {
      control = '<select id="' + id + '" name="' + key + '" class="' + inputClass + '"' + required + '>' +
        options(config.select, value, config.emptyLabel) + '</select>';
    } else if (config.multiline) {
      control = '<textarea id="' + id + '" name="' + key + '" rows="3" class="' + inputClass + '"' + (config.fixed ? ' style="resize:none"' : '') + required + '>' + esc(value) + '</textarea>';
    } else {
      control = '<input id="' + id + '" name="' + key + '" type="' + (config.type || 'text') + '" value="' + esc(value) +
        '" class="' + inputClass + '"' + required + (config.list ? ' list="' + esc(config.list) + '"' : '') +
        (config.placeholder ? ' placeholder="' + esc(config.placeholder) + '"' : '') + (config.min != null ? ' min="' + config.min + '" step="1"' : '') + '>';
    }
    return '<label for="' + id + '" class="block text-xs font-semibold text-slate-700">' + esc(label) + (config.required ? ' <span class="text-rose-600">*</span>' : '') + control + '</label>';
  }

  function card(content) {
    return '<section class="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">' + content + '</section>';
  }

  function modalFrame(title, content) {
    return '<div class="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4" data-backdrop>' +
      '<section role="dialog" aria-modal="true" aria-labelledby="ma-dialog-title" tabindex="-1" class="max-h-[94vh] w-full max-w-3xl overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">' +
      '<header class="flex items-center justify-between border-b border-slate-200 px-5 py-3"><h2 id="ma-dialog-title" class="text-base font-extrabold text-slate-900">' + esc(title) + '</h2>' +
      button('close', '<span aria-hidden="true">✕</span><span class="sr-only">Close dialog</span>') + '</header><div class="max-h-[calc(94vh-60px)] overflow-y-auto p-4 sm:p-5">' + content + '</div></section></div>';
  }

  function formActions(label) {
    return '<div class="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">' + button('close', 'Cancel') +
      '<button type="submit" class="' + primaryClass + '">' + esc(label) + '</button></div>';
  }

  function displayDetails(items) {
    return '<dl class="grid gap-3 sm:grid-cols-2">' + items.map(function (item) {
      return '<div><dt class="text-[10px] font-bold uppercase tracking-wide text-slate-500">' + esc(item[0]) +
        '</dt><dd class="mt-1 whitespace-pre-wrap break-words text-xs font-semibold text-slate-800">' + esc(item[1] || '—') + '</dd></div>';
    }).join('') + '</dl>';
  }

  function requisitionForm(record) {
    var r = record || {
      position: '', department: '', headcount: 1, employmentType: 'Full-time', requestedBy: '', dateRequested: dateOffset(0),
      targetDate: '', urgency: 'Normal', approval: 'Pending', recruitment: 'Not Started', description: '', responsibilities: '',
      qualifications: '', education: '', skills: '', experience: '', arrangement: 'On-site', notes: ''
    };
    var details = '<form data-form="requisition" data-id="' + esc(r.id || '') + '"><p class="mb-4 text-xs text-slate-500">Approval and recruitment status are tracked separately. Required fields are marked *.</p>' +
      '<div class="grid gap-3 sm:grid-cols-2">' +
      field('Position title', 'position', r.position, { required: true }) +
      field('Department', 'department', r.department, { required: true }) +
      field('Headcount', 'headcount', r.headcount, { type: 'number', min: 1, required: true }) +
      field('Employment type', 'employmentType', r.employmentType, { select: EMPLOYMENT, required: true }) +
      field('Requested by', 'requestedBy', r.requestedBy, { required: true }) +
      field('Date requested', 'dateRequested', r.dateRequested, { type: 'date', required: true }) +
      field('Target start date', 'targetDate', r.targetDate, { type: 'date', required: true }) +
      field('Urgency', 'urgency', r.urgency, { select: URGENCY }) +
      field('Approval status', 'approval', r.approval, { select: APPROVAL }) +
      field('Recruitment status', 'recruitment', r.recruitment, { select: RECRUITMENT }) +
      field('Work arrangement', 'arrangement', r.arrangement, { select: ARRANGEMENTS }) +
      field('Educational background', 'education', r.education) +
      field('Required skills', 'skills', r.skills) +
      field('Experience requirements', 'experience', r.experience) +
      '<div class="sm:col-span-2">' + field('Job description', 'description', r.description, { multiline: true }) + '</div>' +
      '<div class="sm:col-span-2">' + field('Responsibilities', 'responsibilities', r.responsibilities, { multiline: true }) + '</div>' +
      '<div class="sm:col-span-2">' + field('Required qualifications', 'qualifications', r.qualifications, { multiline: true }) + '</div>' +
      '<div class="sm:col-span-2">' + field('Additional notes', 'notes', r.notes, { multiline: true }) + '</div></div>' +
      formActions(record ? 'Save requisition' : 'Create requisition') + '</form>';
    return modalFrame(record ? 'Edit requisition · ' + record.id : 'Add requisition', details);
  }

  function applicantForm(person) {
    var a = person || { name: '', email: '', phone: '', position: '', department: '', dateApplied: dateOffset(0), recruiter: 'Unassigned', stage: 'New Applicant', notes: '' };
    return modalFrame(person ? 'Edit applicant · ' + person.id : 'Add applicant',
      '<form data-form="applicant" data-id="' + esc(a.id || '') + '"><div class="grid gap-3 sm:grid-cols-2">' +
      field('Full name', 'name', a.name, { required: true }) +
      field('Email', 'email', a.email, { type: 'email', required: true }) +
      field('Phone number', 'phone', a.phone) +
      field('Date applied', 'dateApplied', a.dateApplied, { type: 'date', required: true }) +
      field('Position applied', 'position', a.position, { required: true }) +
      field('Department', 'department', a.department, { required: true }) +
      field('Assigned recruiter', 'recruiter', a.recruiter, { required: true }) +
      field('Recruitment status', 'stage', a.stage, { select: STAGES }) +
      '<div class="sm:col-span-2">' + field('Notes', 'notes', a.notes, { multiline: true }) + '</div></div>' +
      (a.requisitionId ? '<p class="mt-3 text-xs text-slate-500">Position and department are controlled by the assigned requisition. Use Assignments to change it.</p>' : '') +
      formActions(person ? 'Save applicant' : 'Create applicant') + '</form>');
  }

  function requisitionDetails(record) {
    var people = assigned(record.id);
    var sections = [
      ['Requisition ID', record.id], ['Position', record.position], ['Department', record.department],
      ['Headcount', String(record.headcount)], ['Remaining vacancies', String(vacancies(record))],
      ['Employment type', record.employmentType], ['Requested by', record.requestedBy], ['Date requested', record.dateRequested],
      ['Target start date', record.targetDate], ['Urgency', record.urgency], ['Approval status', record.approval],
      ['Recruitment status', record.recruitment], ['Work arrangement', record.arrangement]
    ];
    var requirements = [['Job description', record.description], ['Responsibilities', record.responsibilities],
      ['Required qualifications', record.qualifications], ['Educational background', record.education], ['Required skills', record.skills],
      ['Experience requirements', record.experience], ['Additional notes', record.notes]];
    return modalFrame('Requisition details', '<div class="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h3 class="text-lg font-extrabold text-slate-900">' +
      esc(record.position) + '</h3><p class="text-xs text-slate-500">' + esc(record.department) + ' · ' + esc(record.id) + '</p></div><div class="flex gap-2">' +
      badge(record.approval) + badge(record.recruitment) + '</div></div>' + displayDetails(sections) +
      '<h3 class="mb-3 mt-6 text-xs font-extrabold uppercase tracking-wide text-slate-600">Manpower requirements</h3>' + displayDetails(requirements) +
      '<h3 class="mb-2 mt-6 text-xs font-extrabold uppercase tracking-wide text-slate-600">Assigned applicants (' + people.length + ')</h3>' +
      (people.length ? '<ul class="divide-y divide-slate-100 rounded-lg border border-slate-200 px-3">' + people.map(function (person) {
        return '<li class="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"><span class="font-semibold">' + esc(person.name) + '</span>' + badge(person.stage) + '</li>';
      }).join('') + '</ul>' : '<p class="text-xs text-slate-500">No applicants assigned.</p>') +
      '<p class="mt-2 text-[11px] text-slate-500">Assigned applicants occupy a vacancy unless rejected or withdrawn; this is a frontend planning count.</p>' +
      '<div class="mt-5 flex flex-wrap justify-end gap-2">' + button('edit-req', 'Edit requisition', record.id) +
      button('assignments-for', 'Manage assignments', record.id, true) + button('close', 'Close') + '</div>');
  }

  function applicantDetails(person) {
    var req = requisition(person.requisitionId);
    var history = person.history.slice().reverse().map(function (item) {
      return '<li class="border-b border-slate-100 py-2 last:border-0"><span class="mr-2 text-[10px] text-slate-500">' + esc(item.date) +
        '</span><span class="text-xs text-slate-700">' + esc(item.text) + '</span></li>';
    }).join('');
    return modalFrame('Applicant profile', '<div class="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h3 class="text-lg font-extrabold text-slate-900">' +
      esc(person.name) + '</h3><p class="text-xs text-slate-500">' + esc(person.id) + '</p></div>' + badge(person.stage) + '</div>' +
      displayDetails([['Full name', person.name], ['Email', person.email], ['Phone', person.phone], ['Position applied', person.position],
        ['Department', person.department], ['Date applied', person.dateApplied], ['Assigned recruiter', person.recruiter],
        ['Requisition', req ? req.id + ' · ' + req.position : 'Unassigned'], ['Notes', person.notes]]) +
      '<h3 class="mb-2 mt-6 text-xs font-extrabold uppercase tracking-wide text-slate-600">Recruitment history</h3>' +
      '<ul class="rounded-lg border border-slate-200 px-3">' + (history || '<li class="py-2 text-xs text-slate-500">No history yet.</li>') + '</ul>' +
      '<div class="mt-5 flex flex-wrap justify-end gap-2">' + button('edit-applicant', 'Edit applicant', person.id) +
      (req ? button('view-req', 'View requisition', req.id) : '') + button('close', 'Close') + '</div>');
  }

  function renderDialog() {
    if (!dialog) return '';
    var record = dialog.id && requisition(dialog.id);
    var person = dialog.id && applicant(dialog.id);
    if (dialog.type === 'add-req') return requisitionForm();
    if (dialog.type === 'edit-req' && record) return requisitionForm(record);
    if (dialog.type === 'view-req' && record) return requisitionDetails(record);
    if (dialog.type === 'add-applicant') return applicantForm();
    if (dialog.type === 'edit-applicant' && person) return applicantForm(person);
    if (dialog.type === 'view-applicant' && person) return applicantDetails(person);
    return '';
  }

  function heading() {
    var sections = [['requisitions', 'Requisitions', 'fa-briefcase'], ['ats', 'ATS', 'fa-users'], ['assignments', 'Assignments', 'fa-arrows-to-dot']];
    var open = state.requisitions.filter(isOpen).length;
    var vacant = state.requisitions.filter(isOpen).reduce(function (sum, record) { return sum + vacancies(record); }, 0);
    var active = state.applicants.filter(function (person) { return TERMINAL.indexOf(person.stage) < 0; }).length;
    return '<section class="rounded-2xl bg-gradient-to-r from-thryve-900 via-thryve-800 to-thryve-900 p-5 text-white shadow-lg">' +
      '<div class="flex flex-wrap items-start justify-between gap-3"><div><p class="text-[11px] font-bold uppercase tracking-[.15em] text-emerald-200">People operations</p>' +
      '<h1 class="mt-1 text-xl font-extrabold">Current Manpower &amp; ATS</h1><p class="mt-1 text-xs text-white/75">Manage requisitions, applicants, and recruitment assignments.</p></div>' +
      '<span class="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-semibold">Frontend demo · mock data only</span></div>' +
      '<div class="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">' + [['Requisitions', state.requisitions.length], ['Open requisitions', open], ['Remaining vacancies', vacant], ['Active applicants', active]].map(function (item) {
        return '<div class="rounded-xl border border-white/10 bg-white/10 px-3 py-2"><p class="text-[10px] uppercase tracking-wide text-white/70">' + item[0] +
          '</p><p class="mt-0.5 text-lg font-extrabold">' + item[1] + '</p></div>';
      }).join('') + '</div></section><nav aria-label="Manpower sections" class="flex gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5">' +
      sections.map(function (item) {
        return '<button type="button" data-section="' + item[0] + '"' + (activeSection === item[0] ? ' aria-current="page"' : '') +
          ' class="inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold ' + (activeSection === item[0] ? 'bg-thryve-600 text-white' : 'text-slate-600 hover:bg-slate-100') +
          '"><i class="fa-solid ' + item[2] + '" aria-hidden="true"></i>' + item[1] + '</button>';
      }).join('') + '</nav>';
  }

  function filterSelect(section, key, label, values) {
    return '<label class="text-xs"><span class="sr-only">' + esc(label) + '</span><select data-filter="' + key + '" data-list="' + section +
      '" class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">' + options(values, filters[section][key], label) + '</select></label>';
  }

  function searchInput(section, placeholder) {
    return '<label class="min-w-[210px] flex-1"><span class="sr-only">Search ' + esc(section) + '</span><input type="search" data-search="' + section +
      '" value="' + esc(filters[section].search) + '" placeholder="' + esc(placeholder) + '" class="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"></label>';
  }

  function pageRows(rows, key) {
    var p = pagination[key];
    rows.sort(function (a, b) {
      var first = a[p.sort] == null ? '' : a[p.sort];
      var second = b[p.sort] == null ? '' : b[p.sort];
      return (typeof first === 'number' && typeof second === 'number' ? first - second :
        String(first).localeCompare(String(second), undefined, { numeric: true, sensitivity: 'base' })) * p.direction;
    });
    p.page = Math.min(p.page, Math.max(1, Math.ceil(rows.length / p.size)));
    return rows.slice((p.page - 1) * p.size, p.page * p.size);
  }

  function tableHead(columns, key) {
    var p = pagination[key];
    return '<thead><tr class="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">' +
      columns.map(function (column) {
        return '<th scope="col" class="whitespace-nowrap px-3 py-3">' + (column[1] ?
          '<button type="button" data-sort="' + column[1] + '">' + esc(column[0]) +
          (p.sort === column[1] ? (p.direction === 1 ? ' ↑' : ' ↓') : '') + '</button>' : esc(column[0])) + '</th>';
      }).join('') + '</tr></thead>';
  }

  function pager(key, total) {
    var p = pagination[key], pages = Math.max(1, Math.ceil(total / p.size));
    var start = total ? (p.page - 1) * p.size + 1 : 0;
    return '<div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 py-3 text-xs text-slate-500"><span>Showing ' + start + '–' +
      Math.min(p.page * p.size, total) + ' of ' + total + '</span><div class="flex items-center gap-2"><label>Rows <select data-page-size="' + key +
      '" class="rounded-lg border border-slate-300 bg-white px-2 py-1">' + options([5, 10, 20], p.size) + '</select></label>' +
      button('prev', 'Previous', key, false, p.page <= 1 ? ' disabled' : '') + '<span>Page ' + p.page + ' of ' + pages + '</span>' +
      button('next', 'Next', key, false, p.page >= pages ? ' disabled' : '') + '</div></div>';
  }

  function emptyRow(count, text) {
    return '<tr><td colspan="' + count + '" class="px-4 py-10 text-center text-xs text-slate-500"><strong class="block text-sm text-slate-700">' +
      esc(text) + '</strong><span>Try changing your search or filters.</span></td></tr>';
  }

  function requisitionsView() {
    var f = filters.requisitions;
    var search = f.search.trim().toLowerCase();
    var rows = state.requisitions.filter(function (record) {
      return (!search || (record.position + ' ' + record.department + ' ' + record.id).toLowerCase().indexOf(search) >= 0) &&
        (!f.urgency || record.urgency === f.urgency) && (!f.approval || record.approval === f.approval) &&
        (!f.recruitment || record.recruitment === f.recruitment);
    });
    var visible = pageRows(rows, 'requisitions');
    var columns = [['Job', 'position'], ['Department', 'department'], ['Openings', 'headcount'], ['Remaining', null],
      ['Urgency', 'urgency'], ['Approval Status', 'approval'], ['Recruitment Status', 'recruitment'], ['Actions', null]];
    return card('<div class="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 class="text-sm font-extrabold text-slate-900">Open Job Requisitions</h2>' +
      '<p class="mt-1 text-xs text-slate-500">Track requests and requirements. Closed requisitions remain available for review.</p></div>' +
      button('add-req', '<i class="fa-solid fa-plus mr-1" aria-hidden="true"></i> Add requisition', '', true) + '</div>' +
      '<div class="mb-4 flex flex-wrap gap-2">' + searchInput('requisitions', 'Search job title or department') +
      filterSelect('requisitions', 'urgency', 'All urgencies', URGENCY) + filterSelect('requisitions', 'approval', 'All approvals', APPROVAL) +
      filterSelect('requisitions', 'recruitment', 'All recruitment statuses', RECRUITMENT) + '</div>' +
      '<div class="overflow-x-auto"><table class="w-full min-w-[1050px] border-collapse text-left text-xs">' + tableHead(columns, 'requisitions') +
      '<tbody>' + (visible.length ? visible.map(function (record) {
        return '<tr class="border-b border-slate-100 text-slate-700 hover:bg-slate-50"><td class="px-3 py-3"><span class="font-bold text-slate-900">' +
          esc(record.position) + '</span><span class="block text-[10px] text-slate-500">' + esc(record.id) + '</span></td><td class="px-3 py-3">' +
          esc(record.department) + '</td><td class="px-3 py-3">' + record.headcount + '</td><td class="px-3 py-3">' + vacancies(record) +
          '</td><td class="px-3 py-3">' + badge(record.urgency) + '</td><td class="px-3 py-3">' + badge(record.approval) +
          '</td><td class="px-3 py-3">' + badge(record.recruitment) + '</td><td class="px-3 py-3"><div class="flex flex-wrap gap-1">' +
          button('view-req', 'View', record.id) + button('edit-req', 'Edit', record.id) +
          (record.recruitment !== 'Closed' ? button('archive', 'Close', record.id) : '') + '</div></td></tr>';
      }).join('') : emptyRow(columns.length, 'No requisitions found.')) + '</tbody></table></div>' +
      pager('requisitions', rows.length) + '<p class="text-[11px] text-slate-500">Remaining = headcount minus assigned applicants, excluding rejected and withdrawn applicants.</p>');
  }

  function filteredApplicants() {
    var f = filters.ats, query = f.search.trim().toLowerCase();
    return state.applicants.filter(function (person) {
      return (!query || [person.name, person.email, person.position, person.id].join(' ').toLowerCase().indexOf(query) >= 0) &&
        (!f.department || person.department === f.department) && (!f.position || person.position === f.position) &&
        (!f.recruiter || person.recruiter === f.recruiter) && (!f.stage || person.stage === f.stage);
    });
  }

  function atsViewMarkup() {
    var rows = filteredApplicants();
    var toolbar = '<div class="mb-4 flex flex-wrap gap-2">' + searchInput('ats', 'Search name, email, or position') +
      filterSelect('ats', 'department', 'All departments', unique(state.applicants.map(function (a) { return a.department; }))) +
      filterSelect('ats', 'position', 'All positions', unique(state.applicants.map(function (a) { return a.position; }))) +
      filterSelect('ats', 'recruiter', 'All recruiters', unique(state.applicants.map(function (a) { return a.recruiter; }))) +
      filterSelect('ats', 'stage', 'All stages', STAGES) + '</div>';
    var view;
    if (atsView === 'kanban') {
      view = '<p class="mb-3 text-xs text-slate-500">Drag a card to a stage, or use its status selector. Rejected and withdrawn applicants do not occupy a vacancy.</p>' +
        '<div class="overflow-x-auto"><div class="grid gap-3" style="grid-template-columns:repeat(8,minmax(210px,1fr));min-width:1760px">' +
        STAGES.map(function (stage) {
          var people = rows.filter(function (person) { return person.stage === stage; });
          return '<section data-stage-drop="' + esc(stage) + '" aria-label="' + esc(stage) + ' stage" class="min-h-[170px] rounded-xl border border-slate-200 bg-slate-50 p-2">' +
            '<div class="mb-2 flex justify-between gap-2 text-xs font-bold text-slate-700"><h3>' + esc(stage) + '</h3><span>' + people.length + '</span></div>' +
            people.map(function (person) {
              return '<article draggable="true" data-drag-applicant="' + esc(person.id) + '" class="mb-2 cursor-grab rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-sm">' +
                '<p class="font-bold text-slate-900">' + esc(person.name) + '</p><p class="mt-1 text-slate-500">' + esc(person.position) + '</p>' +
                '<p class="mt-1 text-[10px] text-slate-500">' + esc(person.recruiter) + '</p><label class="mt-2 block text-[10px] font-semibold text-slate-600">Move to stage' +
                '<select data-stage-applicant="' + esc(person.id) + '" class="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs">' + options(STAGES, person.stage) +
                '</select></label><div class="mt-2">' + button('view-applicant', 'Edit', person.id, true) + '</div></article>';
            }).join('') + (people.length ? '' : '<p class="p-2 text-[11px] text-slate-400">No applicants</p>') + '</section>';
        }).join('') + '</div></div>' + '<p class="mt-3 text-xs text-slate-500">' + rows.length + ' matching applicants</p>';
    } else {
      var columns = [['Applicant ID', 'id'], ['Full Name', 'name'], ['Email', 'email'], ['Position Applied', 'position'], ['Department', 'department'],
        ['Date Applied', 'dateApplied'], ['Assigned Recruiter', 'recruiter'], ['Recruitment Status', 'stage'], ['Actions', null]];
      var visible = pageRows(rows, 'ats');
      view = '<div class="overflow-x-auto"><table class="w-full min-w-[1230px] border-collapse text-left text-xs">' + tableHead(columns, 'ats') +
        '<tbody>' + (visible.length ? visible.map(function (person) {
          return '<tr class="border-b border-slate-100 text-slate-700 hover:bg-slate-50"><td class="whitespace-nowrap px-3 py-3 font-bold">' + esc(person.id) +
            '</td><td class="whitespace-nowrap px-3 py-3 font-semibold">' + esc(person.name) + '</td><td class="px-3 py-3">' + esc(person.email) +
            '</td><td class="px-3 py-3">' + esc(person.position) + '</td><td class="px-3 py-3">' + esc(person.department) +
            '</td><td class="whitespace-nowrap px-3 py-3">' + esc(person.dateApplied) + '</td><td class="px-3 py-3">' + esc(person.recruiter) +
            '</td><td class="px-3 py-3"><label><span class="sr-only">Recruitment stage for ' + esc(person.name) + '</span><select data-stage-applicant="' +
            esc(person.id) + '" class="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs">' + options(STAGES, person.stage) +
            '</select></label></td><td class="px-3 py-3"><div class="flex gap-1">' + button('view-applicant', 'Edit', person.id, true) +
            button('edit-applicant', 'Edit', person.id) + '</div></td></tr>';
        }).join('') : emptyRow(columns.length, 'No applicants found.')) + '</tbody></table></div>' + pager('ats', rows.length);
    }
    return card('<div class="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 class="text-sm font-extrabold text-slate-900">Applicant Tracking System</h2>' +
      '<p class="mt-1 text-xs text-slate-500">Track applicants and their recruitment history.</p></div><div class="flex flex-wrap gap-2">' +
      button('ats-table', 'Table view', '', atsView === 'table', atsView === 'table' ? ' aria-pressed="true"' : ' aria-pressed="false"') +
      button('ats-kanban', 'Kanban view', '', atsView === 'kanban', atsView === 'kanban' ? ' aria-pressed="true"' : ' aria-pressed="false"') +
      button('add-applicant', '<i class="fa-solid fa-plus mr-1" aria-hidden="true"></i> Add applicant', '', true) + '</div></div>' + toolbar + view);
  }

  function assignmentView() {
    var selected = requisition(selectedRequisition);
    var query = filters.assignments.search.trim().toLowerCase();
    var available = state.applicants.filter(function (person) {
      return person.requisitionId !== selectedRequisition && TERMINAL.indexOf(person.stage) < 0 &&
        (!query || [person.name, person.email, person.position, person.department].join(' ').toLowerCase().indexOf(query) >= 0);
    });
    var list = selected ? assigned(selected.id) : [];
    var open = isOpen(selected);
    var canAssign = open && vacancies(selected) > 0;
    var reqOptions = state.requisitions.map(function (r) {
      return { value: r.id, label: r.id + ' · ' + r.position + ' (' + r.approval + ' / ' + r.recruitment + ')' };
    });
    var description = selected ? '<div class="rounded-xl border border-slate-200 bg-slate-50 p-4"><div class="flex flex-wrap items-start justify-between gap-2"><div>' +
      '<h3 class="font-extrabold text-slate-900">' + esc(selected.position) + '</h3><p class="mt-1 text-xs text-slate-500">' + esc(selected.id) + ' · ' + esc(selected.department) +
      ' · ' + esc(selected.employmentType) + '</p></div><div class="flex flex-wrap gap-2">' + badge(selected.approval) + badge(selected.recruitment) + '</div></div>' +
      '<div class="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4"><div><span class="text-slate-500">Openings</span><p class="font-bold">' + selected.headcount +
      '</p></div><div><span class="text-slate-500">Assigned (active)</span><p class="font-bold">' + occupied(selected.id) +
      '</p></div><div><span class="text-slate-500">Remaining</span><p class="font-bold">' + vacancies(selected) +
      '</p></div><div><span class="text-slate-500">Target start</span><p class="font-bold">' + esc(selected.targetDate) + '</p></div></div>' +
      '<div class="mt-3 border-t border-slate-200 pt-3"><p class="text-[10px] font-bold uppercase text-slate-500">Job description</p><p class="mt-1 whitespace-pre-wrap text-xs text-slate-700">' +
      esc(selected.description || 'No description provided.') + '</p><p class="mt-2 text-[10px] font-bold uppercase text-slate-500">Key qualifications and skills</p>' +
      '<p class="mt-1 whitespace-pre-wrap text-xs text-slate-700">' + esc([selected.qualifications, selected.skills].filter(Boolean).join(' · ') || 'No requirements provided.') +
      '</p><div class="mt-2">' + button('view-req', 'View full requirements', selected.id) + '</div></div>' +
      (!open ? '<p class="mt-3 rounded-lg bg-rose-50 p-2 text-xs font-semibold text-rose-800">Assignments require an approved requisition that is not filled, closed, or on hold.</p>' :
        !canAssign ? '<p class="mt-3 rounded-lg bg-amber-50 p-2 text-xs font-semibold text-amber-800">There are no remaining vacancies.</p>' : '') + '</div>' :
      '<p class="rounded-lg bg-slate-50 p-4 text-xs text-slate-500">Select a requisition to view its requirements and assignments.</p>';
    return card('<div class="mb-4"><h2 class="text-sm font-extrabold text-slate-900">Applicant Assignments</h2><p class="mt-1 text-xs text-slate-500">Drag an applicant to the requisition, or use Assign. Each applicant has one current assignment; assigning elsewhere moves them.</p></div>' +
      '<label class="mb-4 block max-w-2xl text-xs font-semibold text-slate-700">Select requisition<select data-requisition-select class="' + inputClass + '">' +
      options(reqOptions, selectedRequisition, 'Choose a requisition') + '</select></label>' + description +
      (selected ? '<div class="mt-4 grid min-w-0 gap-4 lg:grid-cols-2"><section><div class="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 class="text-xs font-extrabold uppercase text-slate-600">Available applicants</h3>' +
      searchInput('assignments', 'Search applicants') + '</div><div class="max-h-[28rem] space-y-2 overflow-y-auto">' +
      (available.length ? available.map(function (person) {
        var old = requisition(person.requisitionId);
        return '<article draggable="true" data-drag-applicant="' + esc(person.id) + '" class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs ' +
          (canAssign ? 'cursor-grab' : '') + '"><div><p class="font-bold text-slate-900">' + esc(person.name) + '</p><p class="mt-1 text-slate-500">' +
          esc(person.position) + ' · ' + esc(person.stage) + '</p><p class="mt-1 text-[10px] text-slate-500">' +
          (old ? 'Currently assigned to ' + esc(old.id) + ' · assigning will move them' : 'Unassigned') + '</p></div>' +
          button('assign', old ? 'Move here' : 'Assign', person.id, true, canAssign ? '' : ' disabled') + '</article>';
      }).join('') : '<p class="rounded-lg bg-slate-50 p-4 text-xs text-slate-500">No available applicants match.</p>') + '</div></section>' +
      '<section data-assignment-drop="' + esc(selected.id) + '" class="min-h-[180px] rounded-xl border-2 border-dashed ' + (canAssign ? 'border-emerald-300 bg-emerald-50/40' : 'border-slate-200 bg-slate-50') +
      ' p-3"><h3 class="text-xs font-extrabold uppercase text-slate-600">Assigned applicants (' + list.length + ')</h3><p class="mb-3 mt-1 text-[11px] text-slate-500">' +
      (canAssign ? 'Drop an applicant here or use Assign.' : 'Drop is unavailable for this requisition.') + '</p>' +
      (list.length ? list.map(function (person) {
        return '<div class="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3 text-xs"><div><p class="font-bold">' + esc(person.name) +
          '</p><p class="mt-1 text-slate-500">' + esc(person.stage) + (TERMINAL.indexOf(person.stage) >= 0 ? ' · vacancy released' : '') + '</p></div><div class="flex gap-1">' +
          button('view-applicant', 'Profile', person.id) + button('unassign', 'Unassign', person.id) + '</div></div>';
      }).join('') : '<p class="text-xs text-slate-500">No applicants assigned yet.</p>') + '</section></div>' : ''));
  }

  function productionUser() {
    var user = authorised() && window.MTAuth.getUser();
    return user && ['management', 'hr_admin', 'hr_intern'].indexOf(user.role) >= 0 ? user : null;
  }

  function productionRows(table, options) {
    if (!window.MTDataService || typeof window.MTDataService.select !== 'function') {
      return Promise.reject(new Error('The centralized data service is unavailable.'));
    }
    var rows = [], size = 500;
    function read() {
      var query = Object.assign({}, options, { range: { from: rows.length, to: rows.length + size - 1 } });
      return Promise.resolve().then(function () {
        return window.MTDataService.select(table, query);
      }).then(function (result) {
        if (!result || !Array.isArray(result.data)) throw new Error('The ' + table + ' query returned an invalid response.');
        rows = rows.concat(result.data);
        return result.data.length === size ? read() : rows;
      });
    }
    return read();
  }

  function productionCurrent(sequence, userId) {
    var user = productionUser();
    return sequence === productionSequence && user && user.id === userId && !isDemoMode();
  }

  function loadProduction() {
    var user = productionUser();
    if (!user || isDemoMode() || productionSaving) return Promise.resolve(false);
    var sequence = ++productionSequence;
    production = { status: 'loading', error: '', owner: user.id, personnel: [], profiles: [], departments: [], requisitions: [], assignments: [] };
    dialog = null;
    render();
    return Promise.all([
      productionRows('personnel', { columns: 'id,profile_id,personnel_type,department_id,status,details', order: { column: 'id' } }),
      productionRows('departments', { columns: 'id,name,active', order: [{ column: 'name' }, { column: 'id' }] }),
      productionRows('manpower_records', { columns: 'id,department_id,position,headcount,status,approval_status,requested_by,created_at,updated_at', order: [{ column: 'created_at', ascending: false }, { column: 'id' }] }),
      productionRows('personnel_assignments', { columns: 'id,personnel_id,department_id,position,effective_start_date,effective_end_date,reason,notes,ats_application_id,assigned_by,created_at', order: [{ column: 'effective_start_date', ascending: false }, { column: 'id' }] })
    ]).then(function (results) {
      if (!productionCurrent(sequence, user.id)) return null;
      var ids = Array.from(new Set(results[0].map(function (row) { return row.profile_id; })
        .concat(results[3].map(function (row) { return row.assigned_by; })).filter(Boolean)));
      var chunks = [];
      for (var i = 0; i < ids.length; i += 100) {
        chunks.push(productionRows('profiles', {
          columns: 'id,full_name,email,position',
          filters: [{ column: 'id', operator: 'in', value: ids.slice(i, i + 100) }],
          order: { column: 'id' }
        }));
      }
      return Promise.all(chunks).then(function (profiles) {
        return { personnel: results[0], departments: results[1], requisitions: results[2], assignments: results[3], profiles: [].concat.apply([], profiles) };
      });
    }).then(function (data) {
      if (!data || !productionCurrent(sequence, user.id)) return false;
      production = Object.assign({ status: 'ready', error: '', owner: user.id }, data);
      render();
      return true;
    }).catch(function (error) {
      if (!productionCurrent(sequence, user.id)) return false;
      console.error('[Manpower ATS] Unable to load production data:', error);
      production.status = 'error';
      production.error = error && error.message ? error.message : 'Manpower data could not be loaded.';
      render();
      return false;
    });
  }

  function departmentName(id) {
    var department = production.departments.find(function (item) { return item.id === id; });
    return department ? department.name : (id ? 'Department unavailable' : 'Unassigned');
  }

  function liveAtsCurrent(sequence, userId) {
    var user = productionUser();
    return sequence === atsSequence && user && user.id === userId && !isDemoMode();
  }

  function loadLiveAts() {
    var user = productionUser();
    if (!user || isDemoMode() || productionSaving) return Promise.resolve(false);
    var sequence = ++atsSequence;
    atsHistorySequence++;
    liveAts.status = 'loading';
    liveAts.error = '';
    liveAts.owner = user.id;
    render();
    return Promise.all([
      productionRows('ats_applications', { columns: 'id,applicant_id,requisition_id,stage,created_at,updated_at', order: [{ column: 'created_at', ascending: false }, { column: 'id' }] }),
      productionRows('applicants', { columns: 'id,full_name,email,phone', order: [{ column: 'full_name' }, { column: 'id' }] }),
      productionRows('manpower_records', { columns: 'id,position,department_id,headcount,status,approval_status', order: [{ column: 'position' }, { column: 'id' }] }),
      productionRows('departments', { columns: 'id,name', order: [{ column: 'name' }, { column: 'id' }] })
    ]).then(function (results) {
      if (!liveAtsCurrent(sequence, user.id)) return false;
      liveAts.applications = results[0];
      liveAts.applicants = results[1];
      liveAts.requisitions = results[2];
      liveAts.departments = results[3];
      liveAts.status = 'ready';
      render();
      if (dialog && dialog.type === 'prod-ats-detail' &&
          liveAts.applications.some(function (item) { return item.id === dialog.id; })) {
        return loadAtsHistory(dialog.id).then(function () { return true; });
      }
      return true;
    }).catch(function (error) {
      if (!liveAtsCurrent(sequence, user.id)) return false;
      console.error('[Manpower ATS] Unable to load ATS data:', error);
      liveAts.status = 'error';
      liveAts.error = error && error.message ? error.message : 'ATS data could not be loaded.';
      render();
      return false;
    });
  }

  function loadAtsHistory(id) {
    var user = productionUser();
    if (!user || liveAts.owner !== user.id) return Promise.resolve(false);
    var sequence = ++atsHistorySequence, listSequence = atsSequence;
    liveAts.history = { status: 'loading', id: id, rows: [], error: '' };
    render();
    return productionRows('ats_application_history', {
      columns: 'id,application_id,event_type,from_stage,to_stage,note,actor_id,created_at',
      filters: [{ column: 'application_id', value: id }],
      order: [{ column: 'created_at', ascending: false }, { column: 'id', ascending: false }]
    }).then(function (rows) {
      if (!liveAtsCurrent(listSequence, user.id) || sequence !== atsHistorySequence ||
          !dialog || dialog.type !== 'prod-ats-detail' || dialog.id !== id) return false;
      liveAts.history = { status: 'ready', id: id, rows: rows, error: '' };
      render();
      return true;
    }).catch(function (error) {
      if (!liveAtsCurrent(listSequence, user.id) || sequence !== atsHistorySequence ||
          !dialog || dialog.type !== 'prod-ats-detail' || dialog.id !== id) return false;
      console.error('[Manpower ATS] Unable to load application history:', error);
      liveAts.history = { status: 'error', id: id, rows: [], error: error && error.message ? error.message : 'History could not be loaded.' };
      render();
      return false;
    });
  }

  function atsStageLabel(stage) {
    var match = atsStages.find(function (item) { return item.value === stage; });
    return match ? match.label : stage;
  }

  function liveAtsRows() {
    var applicants = {}, requisitions = {}, departments = {};
    liveAts.applicants.forEach(function (item) { applicants[item.id] = item; });
    liveAts.requisitions.forEach(function (item) { requisitions[item.id] = item; });
    liveAts.departments.forEach(function (item) { departments[item.id] = item.name; });
    return liveAts.applications.map(function (item) {
      var person = applicants[item.applicant_id], req = requisitions[item.requisition_id];
      return {
        id: item.id, applicantId: item.applicant_id, requisitionId: item.requisition_id,
        name: person ? person.full_name : 'Applicant unavailable', email: person && person.email || '', phone: person && person.phone || '',
        position: req ? req.position : 'Requisition unavailable',
        department: req && departments[req.department_id] || 'Department unavailable',
        stage: item.stage, createdAt: item.created_at
      };
    });
  }

  function liveApplicantChoices() {
    var candidates = liveAts.applicants.filter(function (item) { return item.id && item.full_name && item.full_name.trim(); }).map(function (item) {
      return { id: item.id, label: item.full_name.trim() + (item.email && item.email.trim() ? ' · ' + item.email.trim() : '') };
    });
    return candidates.filter(function (item) {
      return candidates.filter(function (other) { return other.label.toLowerCase() === item.label.toLowerCase(); }).length === 1;
    });
  }

  function liveAtsCreateForm() {
    var applicants = liveApplicantChoices();
    var requisitions = liveAts.requisitions.filter(function (item) {
      return String(item.status || '').toLowerCase() === 'open' &&
        String(item.approval_status || '').toLowerCase() === 'approved' &&
        hasAvailableHeadcount(item.id);
    }).map(function (item) {
      return { value: item.id, label: item.position + ' · ' + item.id + ' · ' + item.approval_status };
    });
    return modalFrame('Add ATS application',
      '<p class="mb-4 text-xs text-slate-500">Choose an existing shared applicant and a requisition. This does not create or change an OJT application.</p>' +
      '<form data-prod-form="ats-create"><div class="grid gap-3">' +
      field('Applicant', 'applicant_name', '', { required: true, placeholder: 'Select an existing applicant', list: 'ma-applicants' }) +
      '<datalist id="ma-applicants">' + applicants.map(function (item) { return '<option value="' + esc(item.label) + '"></option>'; }).join('') + '</datalist>' +
      field('Requisition', 'requisition_id', '', { select: requisitions, emptyLabel: 'Select requisition', required: true }) +
      field('Initial note', 'note', '', { multiline: true, fixed: true }) + '</div>' +
      (!applicants.length || !requisitions.length ? '<p class="mt-3 text-xs text-amber-700">An existing applicant and requisition are required.</p>' : '') +
      formActions('Create application') + '</form>');
  }

  function liveAtsDetails(row) {
    var history = liveAts.history;
    var historyPending = history.id !== row.id || history.status === 'idle' || history.status === 'loading';
    var events = history.status === 'loading' || history.id !== row.id ?
      '<p class="text-xs text-slate-500" role="status">Loading application history...</p>' :
      history.status === 'error' ?
        '<p class="text-xs text-rose-700" role="alert">Could not load history: ' + esc(history.error) + '</p>' + button('prod-ats-history-retry', 'Retry', row.id) :
        history.rows.length ? '<ul class="divide-y divide-slate-100 rounded-lg border border-slate-200 px-3">' + history.rows.map(function (item) {
          var description = item.event_type === 'transition' ? atsStageLabel(item.from_stage) + ' → ' + atsStageLabel(item.to_stage) :
            item.event_type === 'created' ? 'Application created · ' + atsStageLabel(item.to_stage) : 'Note added';
          return '<li class="py-3 text-xs"><p class="font-semibold text-slate-800">' + esc(description) + '</p>' +
            '<p class="mt-1 text-[10px] text-slate-500">' + esc(item.created_at) + ' · Actor: ' + esc(item.actor_id) + '</p>' +
            (item.note ? '<p class="mt-1 whitespace-pre-wrap break-words text-slate-700">' + esc(item.note) + '</p>' : '') + '</li>';
        }).join('') + '</ul>' : '<p class="text-xs text-slate-500">No application history found.</p>';
    var stageForm = atsTerminal.indexOf(row.stage) >= 0 ?
      '<p class="mt-4 text-xs text-slate-500">This stage is terminal and cannot be changed. Rejected or withdrawn applicants may be added again as a new application.</p>' :
      '<form data-prod-form="ats-transition" data-id="' + esc(row.id) + '" class="mt-4 grid gap-3">' +
      field('Move to stage', 'stage', row.stage, { select: atsStages, required: true }) +
      field('Transition note', 'note', '', { multiline: true, fixed: true }) +
      '<div><button type="submit" class="' + primaryClass + '">Update stage</button></div></form>';
    var requisitionForm = atsTerminal.indexOf(row.stage) >= 0 ? '' :
      '<form data-prod-form="ats-requisition" data-id="' + esc(row.id) + '" class="mt-4 grid gap-3">' +
      field('Requisition', 'requisition_id', row.requisitionId, {
        select: assignableRequisitions(row),
        emptyLabel: 'Unassigned'
      }) + '<div><button type="submit" class="' + secondaryClass + '">Update requisition</button></div></form>';
    var applicant = liveAts.applicants.find(function (item) { return item.id === row.applicantId; });
    var applicantForm = applicant && canEditApplicant() ?
      '<form data-prod-form="ats-applicant-update" data-id="' + esc(applicant.id) + '" class="mt-4 grid gap-3">' +
      field('Applicant name', 'full_name', applicant.full_name, { required: true }) +
      field('Email', 'email', applicant.email || '', { type: 'email' }) +
      field('Phone', 'phone', applicant.phone || '') +
      '<div><button type="submit" class="' + secondaryClass + '">Save applicant details</button></div></form>' : '';
    var conversion = '';
    if (row.stage === 'hired') {
      if (production.status !== 'ready') {
        conversion = '<p class="mt-4 text-xs text-slate-500">Load personnel and assignments before converting. ' +
          button('prod-refresh', 'Load personnel') + '</p>';
      } else if (production.assignments.some(function (item) { return item.ats_application_id === row.id; })) {
        conversion = '<p class="mt-4 text-xs font-semibold text-emerald-700">Already converted to personnel.</p>';
      } else {
        conversion = '<div class="mt-4">' + button('prod-convert', 'Convert to Personnel', row.id, true) + '</div>';
      }
    }
    return modalFrame('ATS application',
      displayDetails([['Applicant', row.name], ['Email', row.email], ['Position', row.position], ['Department', row.department],
        ['Application ID', row.id], ['Current stage', atsStageLabel(row.stage)], ['Created', row.createdAt]]) +
      conversion +
      applicantForm +
      (historyPending ? '' : stageForm) +
      (historyPending ? '' : requisitionForm) +
      '<h3 class="mb-2 mt-6 text-xs font-extrabold uppercase tracking-wide text-slate-600">Application history</h3>' + events);
  }

  function canEditApplicant() {
    var user = productionUser();
    return !!user && ['management', 'hr_admin'].indexOf(user.role) !== -1;
  }

  function assignableRequisitions(row) {
    return liveAts.requisitions.filter(function (record) {
      if (record.id === row.requisitionId) return true;
      if (String(record.status || '').toLowerCase() !== 'open' ||
          String(record.approval_status || '').toLowerCase() !== 'approved') return false;
      return hasAvailableHeadcount(record.id, row.id);
    }).map(function (record) {
      return { value: record.id, label: record.position + ' · ' + record.id };
    });
  }

  function hasAvailableHeadcount(requisitionId, excludeApplicationId) {
    var requisition = liveAts.requisitions.find(function (item) { return item.id === requisitionId; });
    var headcount = requisition && Number(requisition.headcount);
    if (!Number.isSafeInteger(headcount) || headcount < 1) return false;
    var hired = liveAts.applications.filter(function (application) {
      return application.id !== excludeApplicationId && application.requisition_id === requisitionId &&
        application.stage === 'hired';
    }).length;
    return hired < headcount;
  }

  function liveAtsView() {
    var query = atsSearch.trim().toLowerCase();
    var rows = liveAtsRows().filter(function (row) {
      return (!atsStageFilter || row.stage === atsStageFilter) &&
        (!query || [row.name, row.email, row.position, row.department, row.id].join(' ').toLowerCase().indexOf(query) >= 0);
    });
    var toolbar = '<div class="mb-4 flex flex-wrap gap-2"><label class="min-w-[210px] flex-1"><span class="sr-only">Search ATS</span>' +
      '<input type="search" data-ats-search value="' + esc(atsSearch) + '" placeholder="Search name, email, or position" class="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"></label>' +
      '<label><span class="sr-only">Stage</span><select data-ats-filter class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">' +
      options(atsStages, atsStageFilter, 'All stages') + '</select></label></div>';
    var view;
    if (atsView === 'kanban') {
      view = '<p class="mb-3 text-xs text-slate-500">Drag a non-terminal application to another stage, or open it to update its stage and history.</p>' +
        '<div class="overflow-x-auto"><div class="grid gap-3" style="grid-template-columns:repeat(8,minmax(210px,1fr));min-width:1760px">' +
        atsStages.map(function (stage) {
          var group = rows.filter(function (row) { return row.stage === stage.value; });
          return '<section data-ats-drop="' + esc(stage.value) + '" aria-label="' + esc(stage.label) + ' stage" class="min-h-[170px] rounded-xl border border-slate-200 bg-slate-50 p-2">' +
            '<div class="mb-2 flex justify-between text-xs font-bold"><h3>' + esc(stage.label) + '</h3><span>' + group.length + '</span></div>' +
            (group.length ? group.map(function (row) {
              var terminal = atsTerminal.indexOf(row.stage) >= 0;
              return '<article' + (terminal ? '' : ' draggable="true" data-ats-drag="' + esc(row.id) + '"') +
                ' class="mb-2 rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-sm' + (terminal ? '' : ' cursor-grab') +
                '"><p class="font-bold">' + esc(row.name) + '</p><p class="mt-1 text-slate-500">' + esc(row.position) +
                '</p><div class="mt-2">' + button('prod-ats-detail', 'Edit', row.id, true) + '</div></article>';
            }).join('') : '<p class="p-2 text-[11px] text-slate-400">No applications</p>') + '</section>';
        }).join('') + '</div></div><p class="mt-3 text-xs text-slate-500">' + rows.length + ' matching applications</p>';
    } else {
      var visible = pageRows(rows, 'ats');
      view = '<div class="overflow-x-auto"><table class="w-full min-w-[850px] border-collapse text-left text-xs"><thead><tr class="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">' +
        ['Applicant', 'Email', 'Position', 'Department', 'Stage', 'Actions'].map(function (label) { return '<th scope="col" class="px-3 py-3">' + label + '</th>'; }).join('') +
        '</tr></thead><tbody>' + (visible.length ? visible.map(function (row) {
          return '<tr class="border-b border-slate-100"><td class="px-3 py-3 font-semibold">' + esc(row.name) + '</td><td class="px-3 py-3">' +
            esc(row.email || '—') + '</td><td class="px-3 py-3">' + esc(row.position) + '</td><td class="px-3 py-3">' +
            esc(row.department) + '</td><td class="px-3 py-3">' + badge(atsStageLabel(row.stage)) + '</td><td class="px-3 py-3">' +
            button('prod-ats-detail', 'Edit', row.id, true) + '</td></tr>';
        }).join('') : emptyRow(6, liveAts.applications.length ? 'No applications match these filters.' : 'No ATS applications found.')) +
        '</tbody></table></div>' + productionPager('ats', rows.length);
    }
    var applicantAction = typeof window.MTFrontendCreateApplicant === 'function'
      ? button('prod-applicant-add', 'Create applicant', '', false) : '';
    return card('<div class="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 class="text-sm font-extrabold text-slate-900">Applicant Tracking System</h2>' +
      '<p class="mt-1 text-xs text-slate-500">Only hired applications count against approved headcount.</p></div><div class="flex flex-wrap gap-2">' +
      button('prod-ats-refresh', 'Refresh') + button('prod-ats-table', 'Table view', '', atsView === 'table', ' aria-pressed="' + (atsView === 'table') + '"') +
      button('prod-ats-kanban', 'Kanban view', '', atsView === 'kanban', ' aria-pressed="' + (atsView === 'kanban') + '"') +
      applicantAction + button('prod-ats-create', 'Add application', '', true) + '</div></div>' + toolbar + view);
  }

  function productionPersonnel() {
    var profiles = {}, current = {};
    production.profiles.forEach(function (profile) { profiles[profile.id] = profile; });
    production.assignments.forEach(function (assignment) {
      if (assignment.effective_end_date === null) current[assignment.personnel_id] = assignment;
    });
    return production.personnel.map(function (row) {
      var profile = profiles[row.profile_id];
      var details = row.details && typeof row.details === 'object' ? row.details : {};
      var assignment = current[row.id];
      return {
        id: row.id,
        profileId: row.profile_id,
        name: profile && profile.full_name && profile.full_name.trim() || details.full_name || (row.profile_id ? 'Profile unavailable' : 'Unlinked personnel'),
        email: details.email || profile && profile.email || '',
        phone: details.phone || '',
        profileEmail: profile && profile.email || '',
        position: assignment ? assignment.position : profile && profile.position || '',
        positionFromProfile: !assignment && !!(profile && profile.position),
        departmentId: row.department_id || '',
        department: departmentName(row.department_id),
        type: row.personnel_type,
        status: row.status
      };
    });
  }

  function activeDepartmentOptions() {
    return production.departments.filter(function (item) { return item.active === true; })
      .map(function (item) { return { value: item.id, label: item.name }; });
  }

  function conversionForm(row) {
    var req = liveAts.requisitions.find(function (item) { return item.id === row.requisitionId; });
    var departments = activeDepartmentOptions();
    var selectedDepartment = req && departments.some(function (item) { return item.value === req.department_id; }) ? req.department_id : '';
    var people = productionPersonnel().map(function (person) {
      return { value: person.id, label: person.name + ' · ' + [person.email, person.profileEmail].filter(function (email, index, list) {
        return email && list.indexOf(email) === index;
      }).join(' / ') + ' · ' + person.id };
    });
    return modalFrame('Convert to Personnel',
      displayDetails([['Applicant', row.name], ['Email', row.email], ['Phone', row.phone]]) +
      '<p class="mt-3 text-xs text-slate-500">New personnel start Pending without an account. Linking preserves existing status; the database verifies the applicant email.</p>' +
      '<form data-prod-form="personnel-convert" data-id="' + esc(row.id) + '" class="mt-4 grid gap-3">' +
      field('Conversion mode', 'mode', 'create_new', { select: [{ value: 'create_new', label: 'Create new personnel' }, { value: 'link_existing', label: 'Link existing personnel' }] }) +
      '<div data-link-existing hidden><label class="block text-xs font-semibold text-slate-700">Search personnel' +
      '<input type="search" data-personnel-search class="' + inputClass + '" placeholder="Search name or email"></label>' +
      field('Existing personnel', 'personnel_id', '', { select: people, emptyLabel: 'Select personnel' }) + '</div>' +
      field('Personnel type', 'personnel_type', 'employee', { select: [
        { value: 'employee', label: 'Employee' }, { value: 'independent_contractor', label: 'Independent Contractor' },
        { value: 'intern', label: 'Intern' }
      ], required: true }) +
      field('Department', 'department_id', selectedDepartment, { select: departments, emptyLabel: 'Select active department', required: true }) +
      field('Position', 'position', req ? req.position : '', { required: true }) +
      field('Effective start date', 'effective_start_date', dateOffset(0), { type: 'date', required: true }) +
      field('Notes', 'notes', '', { multiline: true }) + formActions('Convert to Personnel') + '</form>');
  }

  function reassignForm(person) {
    return modalFrame('Reassign personnel',
      '<p class="mb-4 text-xs font-semibold text-slate-700">' + esc(person.name) + '</p>' +
      '<form data-prod-form="personnel-reassign" data-id="' + esc(person.id) + '" class="grid gap-3">' +
      field('New department', 'department_id', '', { select: activeDepartmentOptions(), emptyLabel: 'Select active department', required: true }) +
      field('New position', 'position', '', { required: true }) +
      field('Effective start date', 'effective_start_date', dateOffset(0), { type: 'date', required: true }) +
      field('End date', 'effective_end_date', '', { type: 'date' }) +
      field('Reason', 'reason', '', { required: true }) +
      formActions('Reassign') + '</form>');
  }

  function productionAssignmentTable(rows, empty, allowReassign) {
    var people = {}, profiles = {};
    var dateParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date()).reduce(function (parts, part) {
      parts[part.type] = part.value;
      return parts;
    }, {});
    var today = [dateParts.year, dateParts.month, dateParts.day].join('-');
    productionPersonnel().forEach(function (person) { people[person.id] = person; });
    production.profiles.forEach(function (profile) { profiles[profile.id] = profile; });
    return '<div class="overflow-x-auto"><table class="w-full min-w-[1050px] border-collapse text-left text-xs"><thead><tr class="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">' +
      ['Personnel', 'Department', 'Position', 'Start', 'End', 'Reason', 'Assigned by', 'Actions'].map(function (label) {
        return '<th scope="col" class="px-3 py-3">' + label + '</th>';
      }).join('') + '</tr></thead><tbody>' + (rows.length ? rows.map(function (assignment) {
        var person = people[assignment.personnel_id], actor = profiles[assignment.assigned_by];
        return '<tr class="border-b border-slate-100"><td class="px-3 py-3 font-semibold">' +
          esc(person ? person.name : 'Personnel unavailable') + '</td><td class="px-3 py-3">' +
          esc(departmentName(assignment.department_id)) + '</td><td class="px-3 py-3">' + esc(assignment.position) +
          '</td><td class="px-3 py-3">' + esc(assignment.effective_start_date) + '</td><td class="px-3 py-3">' +
          esc(assignment.effective_end_date || (assignment.effective_start_date > today ? 'Upcoming' : 'Current')) +
          '</td><td class="px-3 py-3">' + esc(assignment.reason) +
          '</td><td class="px-3 py-3">' + esc(actor && actor.full_name || 'Profile unavailable') +
          '</td><td class="px-3 py-3">' + (allowReassign && person ? button('prod-reassign', 'Reassign', person.id, true) : '—') + '</td></tr>';
      }).join('') : emptyRow(8, empty)) + '</tbody></table></div>';
  }

  function productionAssignmentsView() {
    var current = production.assignments.filter(function (item) { return item.effective_end_date === null; });
    var historical = production.assignments.filter(function (item) { return item.effective_end_date !== null; });
    var without = productionPersonnel().filter(function (person) {
      return !current.some(function (item) { return item.personnel_id === person.id; });
    });
    return card('<div class="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 class="text-sm font-extrabold text-slate-900">Personnel Assignments</h2>' +
      '<p class="mt-1 text-xs text-slate-500">Current and historical assignments are retained separately.</p></div>' + button('prod-refresh', 'Refresh') + '</div>' +
      '<h3 class="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-600">Current assignments</h3>' +
      productionAssignmentTable(current, 'No current assignments.', true) +
      '<h3 class="mb-2 mt-6 text-xs font-extrabold uppercase tracking-wide text-slate-600">Historical assignments</h3>' +
      productionAssignmentTable(historical, 'No historical assignments.', false) +
      '<h3 class="mb-2 mt-6 text-xs font-extrabold uppercase tracking-wide text-slate-600">Personnel without a current assignment</h3>' +
      (without.length ? '<ul class="divide-y divide-slate-100 rounded-lg border border-slate-200 px-3">' + without.map(function (person) {
        return '<li class="flex items-center justify-between gap-2 py-2 text-xs"><span>' + esc(person.name) + '</span>' +
          button('prod-reassign', 'Reassign', person.id, true) + '</li>';
      }).join('') + '</ul>' : '<p class="text-xs text-slate-500">All personnel have a current assignment.</p>'));
  }

  function productionPersonnelDetails(person) {
    var assignments = production.assignments.filter(function (item) { return item.personnel_id === person.id; });
    var current = assignments.filter(function (item) { return item.effective_end_date === null; });
    var historical = assignments.filter(function (item) { return item.effective_end_date !== null; });
    var profileSections = person.profileId
      ? '<h3 class="mb-2 mt-6 text-xs font-extrabold uppercase tracking-wide text-slate-600">Employee information</h3>' +
        '<div data-personnel-profile-details><p class="text-xs text-slate-500" role="status">Loading personal details...</p></div>' +
        '<h3 class="mb-2 mt-6 text-xs font-extrabold uppercase tracking-wide text-slate-600">Profile requirements</h3>' +
        '<div data-personnel-profile-requirements><p class="text-xs text-slate-500" role="status">Loading profile requirements...</p></div>'
      : '<p class="mt-5 text-xs text-slate-500">No profile is linked to this personnel record. Profile details and requirements are unavailable.</p>';
    var transitions = Object.prototype.hasOwnProperty.call(personnelStatusTransitions, person.status)
      ? personnelStatusTransitions[person.status] : [];
    var statusActions = transitions.map(function (status) {
      var label = status === 'active' ? 'Activate' : status === 'inactive' ? 'Deactivate' : 'Offboard';
      return button('prod-personnel-status', label, person.id, status !== 'offboarded', ' data-status="' + status + '"');
    }).join('');
    return modalFrame('Personnel details',
      displayDetails([['Name', person.name], ['Personnel email', person.email], ['Personnel phone', person.phone],
        ['Personnel type', person.type], ['Personnel status', person.status], ['Department', person.department],
        ['Current position', person.position ? person.position + (person.positionFromProfile ? ' (profile; no current assignment)' : '') : '']]) +
      '<p class="mt-4 text-xs text-slate-500">Personnel status is separate from account status.</p>' +
      (statusActions ? '<div class="mt-3 flex flex-wrap gap-2">' + statusActions + '</div>' :
        '<p class="mt-2 text-xs text-slate-500">' + (person.status === 'offboarded' ? 'Offboarded personnel cannot be reactivated here.' : 'Status actions are unavailable for this personnel record.') + '</p>') +
      '<h3 class="mb-2 mt-6 text-xs font-extrabold uppercase tracking-wide text-slate-600">Current assignments</h3>' +
      productionAssignmentTable(current, 'No current assignments.', false) +
      '<h3 class="mb-2 mt-6 text-xs font-extrabold uppercase tracking-wide text-slate-600">Historical assignments</h3>' +
      productionAssignmentTable(historical, 'No historical assignments.', false) + profileSections);
  }

  function updatePersonnelStatus(target) {
    var user = productionUser();
    var id = target.dataset.id, next = target.dataset.status;
    if (!user || isDemoMode() || productionSaving || production.status !== 'ready' ||
        production.owner !== user.id || activeSection !== 'personnel' ||
        !dialog || dialog.type !== 'prod-personnel-detail' || dialog.id !== id) {
      return notify('Open the personnel details with an active Management or HR session before changing status.', true);
    }
    var person = production.personnel.find(function (item) { return item.id === id; });
    var allowed = person && Object.prototype.hasOwnProperty.call(personnelStatusTransitions, person.status)
      ? personnelStatusTransitions[person.status] : [];
    if (!person || allowed.indexOf(next) === -1) {
      return notify('This personnel status transition is not allowed. Refresh and try again.', true);
    }
    if (!window.confirm('Change personnel status from ' + person.status + ' to ' + next +
        '? This does not change the linked account status.')) return;
    if (!productionUser() || productionUser().id !== user.id) return;
    var previous = person.status, sequence = productionSequence, label = target.textContent, trigger = lastFocus;
    productionSaving = true;
    target.disabled = true;
    target.textContent = 'Saving...';
    return Promise.resolve().then(function () {
      if (!productionCurrent(sequence, user.id)) return;
      if (!window.MTDataService || typeof window.MTDataService.update !== 'function') {
        throw new Error('The centralized data service is unavailable.');
      }
      return window.MTDataService.update('personnel', { status: next }, {
        filters: [{ column: 'id', value: id }, { column: 'status', value: previous }],
        returning: 'id,status',
        maybeSingle: true
      });
    }).then(function (result) {
      if (!productionCurrent(sequence, user.id)) return;
      if (!result || !result.data || result.data.id !== id || result.data.status !== next) {
        throw new Error('The personnel record changed or is no longer accessible. Refresh before retrying.');
      }
      productionSaving = false;
      return loadProduction().then(function (loaded) {
        var current = productionUser();
        if (!current || current.id !== user.id) return;
        if (!loaded) return notify('Personnel status was updated, but the latest data could not be loaded. Use Retry.', true);
        if (activeSection === 'personnel' && !dialog) {
          if (production.personnel.some(function (item) { return item.id === id; })) {
            openDialog('prod-personnel-detail', id, trigger);
          } else {
            return notify('Personnel status was updated, but the record is no longer available.', true);
          }
        }
        notify('Personnel status updated to ' + next + '.');
      });
    }).catch(function (error) {
      if (!productionCurrent(sequence, user.id)) return;
      productionSaving = false;
      console.error('[Manpower ATS] Personnel status update could not be confirmed:', error);
      if (target.isConnected) { target.disabled = false; target.textContent = label; }
      notify('Personnel status update could not be confirmed. Refresh before retrying. ' +
        (error && error.message ? error.message : 'Please try again.'), true);
    });
  }

  function productionHeading() {
    var sections = [['personnel', 'Current Manpower', 'fa-users'], ['requisitions', 'Requisitions', 'fa-briefcase'],
      ['ats', 'ATS', 'fa-user-group'], ['assignments', 'Assignments', 'fa-arrows-to-dot']];
    var personnelCount = production.status === 'ready' ? production.personnel.length : '—';
    var activePersonnelCount = production.status === 'ready' ? production.personnel.filter(function (item) {
      return String(item.status || '').toLowerCase() === 'active';
    }).length : '—';
    var requisitionCount = production.status === 'ready' ? production.requisitions.filter(function (item) {
      return String(item.status || '').toLowerCase() === 'open' &&
        String(item.approval_status || '').toLowerCase() === 'approved';
    }).length : '—';
    var applicantCount = liveAts.status === 'ready' ? liveAts.applicants.length : '—';
    var applicationCount = liveAts.status === 'ready' ? liveAts.applications.filter(function (item) {
      return atsTerminal.indexOf(item.stage) === -1;
    }).length : '—';
    return '<section class="rounded-2xl bg-gradient-to-r from-thryve-900 via-thryve-800 to-thryve-900 p-5 text-white shadow-lg">' +
      '<p class="text-[11px] font-bold uppercase tracking-[.15em] text-emerald-200">People operations</p>' +
      '<h1 class="mt-1 text-xl font-extrabold">Current Manpower &amp; ATS</h1>' +
      '<p class="mt-1 text-xs text-white/75">Personnel and requisitions from the live database.</p>' +
      '<div class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">' +
      [['Personnel', personnelCount], ['Active personnel', activePersonnelCount], ['Open requisitions', requisitionCount],
        ['Applicants', applicantCount], ['Active applications', applicationCount]].map(function (item) {
        return '<div class="rounded-lg bg-white/10 p-3"><strong class="block text-lg">' + esc(item[1]) +
          '</strong><span class="text-[10px] text-white/75">' + esc(item[0]) + '</span></div>';
      }).join('') + '</div></section>' +
      '<nav aria-label="Manpower sections" class="flex gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5">' +
      sections.map(function (item) {
        return '<button type="button" data-prod-section="' + item[0] + '"' + (activeSection === item[0] ? ' aria-current="page"' : '') +
          ' class="inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold ' +
          (activeSection === item[0] ? 'bg-thryve-600 text-white' : 'text-slate-600 hover:bg-slate-100') +
          '"><i class="fa-solid ' + item[2] + '" aria-hidden="true"></i>' + item[1] + '</button>';
      }).join('') + '</nav>';
  }

  function productionPager(key, total) {
    var p = pagination[key], pages = Math.max(1, Math.ceil(total / p.size));
    var start = total ? (p.page - 1) * p.size + 1 : 0;
    return '<div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 py-3 text-xs text-slate-500">' +
      '<span>Showing ' + start + '–' + Math.min(p.page * p.size, total) + ' of ' + total + '</span><div class="flex items-center gap-2">' +
      '<label>Rows <select data-prod-size="' + key + '" class="rounded-lg border border-slate-300 px-2 py-1">' + options([5, 10, 20], p.size) + '</select></label>' +
      '<button type="button" data-prod-page="' + key + '" data-step="-1" class="' + secondaryClass + '"' + (p.page <= 1 ? ' disabled' : '') + '>Previous</button>' +
      '<span>Page ' + p.page + ' of ' + pages + '</span>' +
      '<button type="button" data-prod-page="' + key + '" data-step="1" class="' + secondaryClass + '"' + (p.page >= pages ? ' disabled' : '') + '>Next</button></div></div>';
  }

  function productionPersonnelView() {
    var people = productionPersonnel();
    var f = productionFilters, query = f.search.trim().toLowerCase();
    var rows = people.filter(function (person) {
      return (!f.department || person.departmentId === f.department) && (!f.position || person.type === f.position) &&
        (!query || [person.name, person.position, person.department, person.type, person.status].join(' ').toLowerCase().indexOf(query) >= 0);
    });
    var visible = pageRows(rows, 'personnel');
    var departmentOptions = production.departments.map(function (item) { return { value: item.id, label: item.name }; });
    return card('<div class="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 class="text-sm font-extrabold text-slate-900">Current Manpower</h2>' +
      '<p class="mt-1 text-xs text-slate-500">Personnel status and department come from personnel records; position comes from the current assignment or linked profile.</p></div>' +
      button('prod-refresh', 'Refresh') + '</div><div class="mb-4 flex flex-wrap gap-2">' +
      '<label class="min-w-[210px] flex-1"><span class="sr-only">Search personnel</span><input type="search" data-prod-search value="' + esc(f.search) +
      '" placeholder="Search personnel" class="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"></label>' +
      '<label><span class="sr-only">Department</span><select data-prod-filter="department" class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">' +
      options(departmentOptions, f.department, 'All departments') + '</select></label>' +
      '<label><span class="sr-only">Position</span><select data-prod-filter="position" class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">' +
      options([{ value: 'intern', label: 'Intern' }, { value: 'employee', label: 'Employee' }], f.position, 'All positions') + '</select></label></div>' +
      '<div class="overflow-x-auto"><table class="w-full min-w-[700px] border-collapse text-left text-xs"><thead><tr class="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">' +
      ['Name', 'Department', 'Position', 'Personnel type', 'Status', 'Actions'].map(function (label) { return '<th scope="col" class="px-3 py-3">' + label + '</th>'; }).join('') +
      '</tr></thead><tbody>' + (visible.length ? visible.map(function (person) {
        return '<tr class="border-b border-slate-100"><td class="px-3 py-3 font-semibold">' + esc(person.name) + '</td><td class="px-3 py-3">' +
          esc(person.department) + '</td><td class="px-3 py-3">' + esc(person.position || 'Not specified') +
          (person.positionFromProfile ? ' <span class="text-[10px] text-slate-500">(profile; no current assignment)</span>' : '') + '</td><td class="px-3 py-3">' +
          esc(person.type) + '</td><td class="px-3 py-3">' + esc(person.status === 'pending' ? 'Pending' : person.status) +
          '</td><td class="px-3 py-3">' + button('prod-personnel-detail', 'Edit', person.id, true) + '</td></tr>';
      }).join('') : emptyRow(6, people.length ? 'No personnel match these filters.' : 'No personnel records found.')) +
      '</tbody></table></div>' + productionPager('personnel', rows.length));
  }

  function productionRequisitionForm(record) {
    var r = record || { position: '', department_id: '', headcount: 1, status: 'open', approval_status: 'pending' };
    var departments = production.departments.map(function (item) { return { value: item.id, label: item.name }; });
    if (r.department_id && !departments.some(function (item) { return item.value === r.department_id; })) {
      departments.unshift({ value: r.department_id, label: 'Current department unavailable' });
    }
    var statusFields = record ?
      field('Requisition status', 'status', r.status, { select: ['open', 'filled', 'cancelled'] }) +
      field('Approval status', 'approval_status', r.approval_status, { select: ['pending', 'approved', 'rejected'] }) :
      '<p class="text-xs text-slate-500">New requisitions start open and pending approval.</p>';
    return modalFrame(record ? 'Edit requisition' : 'Add requisition',
      '<form data-prod-form="requisition" data-id="' + esc(r.id || '') + '"><div class="grid gap-3 sm:grid-cols-2">' +
      field('Job', 'position', r.position, { required: true }) +
      field('Department', 'department_id', r.department_id || '', { select: departments, emptyLabel: 'Select department', required: true }) +
      field('Openings', 'headcount', r.headcount, { type: 'number', min: 1, required: true }) + statusFields +
      '</div><p class="mt-4 text-xs text-slate-500">Urgency and sourcing/interview stages are unavailable until their database contract is defined.</p>' +
      formActions(record ? 'Save requisition' : 'Create requisition') + '</form>');
  }
  // shit
  function productionRequisitionsView() {
    var rows = production.requisitions.slice();
    var visible = pageRows(rows, 'requisitions');
    return card('<div class="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 class="text-sm font-extrabold text-slate-900">Job Requisitions</h2>' +
      '<p class="mt-1 text-xs text-slate-500">Status and approval are separate. Urgency and sourcing/interview stages are not configured in the database.</p></div>' +
      '<div class="flex gap-2">' + button('prod-refresh', 'Refresh') + button('prod-add-req', 'Add requisition', '', true) + '</div></div>' +
      '<div class="overflow-x-auto"><table class="w-full min-w-[800px] border-collapse text-left text-xs"><thead><tr class="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">' +
      ['Job', 'Department', 'Openings', 'Status', 'Approval', 'Actions'].map(function (label) { return '<th scope="col" class="px-3 py-3">' + label + '</th>'; }).join('') +
      '</tr></thead><tbody>' + (visible.length ? visible.map(function (record) {
        return '<tr class="border-b border-slate-100"><td class="px-3 py-3 font-semibold">' + esc(record.position) +
          '</td><td class="px-3 py-3">' + esc(departmentName(record.department_id)) + '</td><td class="px-3 py-3">' +
          esc(record.headcount) + '</td><td class="px-3 py-3">' + esc(record.status) + '</td><td class="px-3 py-3">' +
          esc(record.approval_status) + '</td><td class="px-3 py-3">' + button('prod-edit-req', 'Edit', record.id, true) + '</td></tr>';
      }).join('') : emptyRow(6, 'No requisitions found.')) + '</tbody></table></div>' + productionPager('requisitions', rows.length));
  }

  function renderProduction() {
    var body;
    if (activeSection === 'ats') {
      if (liveAts.status === 'idle' || liveAts.status === 'loading') {
        body = card('<p class="text-xs text-slate-500" role="status">Loading ATS applications...</p>');
      } else if (liveAts.status === 'error') {
        body = card('<p class="text-xs text-rose-700" role="alert">Could not load ATS: ' + esc(liveAts.error) + '</p>' + button('prod-ats-refresh', 'Retry'));
      } else {
        body = liveAtsView();
      }
    } else if (production.status === 'loading' || production.status === 'idle') {
      body = card('<p class="text-xs text-slate-500" role="status">Loading personnel, requisitions and assignments...</p>');
    } else if (production.status === 'error') {
      body = card('<p class="text-xs text-rose-700" role="alert">Could not load manpower data: ' + esc(production.error) + '</p>' + button('prod-refresh', 'Retry'));
    } else {
      body = activeSection === 'requisitions' ? productionRequisitionsView() :
        activeSection === 'assignments' ? productionAssignmentsView() : productionPersonnelView();
    }
    var record = dialog && dialog.id && production.requisitions.find(function (item) { return item.id === dialog.id; });
    var atsRecord = dialog && dialog.id && liveAtsRows().find(function (item) { return item.id === dialog.id; });
    var person = dialog && dialog.id && productionPersonnel().find(function (item) { return item.id === dialog.id; });
    var modal = dialog && dialog.type === 'prod-add-req' ? productionRequisitionForm() :
      dialog && dialog.type === 'prod-edit-req' && record ? productionRequisitionForm(record) :
      activeSection === 'ats' && liveAts.status === 'ready' && dialog && dialog.type === 'prod-ats-create' ? liveAtsCreateForm() :
      activeSection === 'ats' && liveAts.status === 'ready' && production.status === 'ready' && dialog && dialog.type === 'prod-convert' && atsRecord ? conversionForm(atsRecord) :
      activeSection === 'assignments' && production.status === 'ready' && dialog && dialog.type === 'prod-reassign' && person ? reassignForm(person) :
      activeSection === 'personnel' && production.status === 'ready' && dialog && dialog.type === 'prod-personnel-detail' && person ? productionPersonnelDetails(person) :
      activeSection === 'ats' && liveAts.status === 'ready' && dialog && dialog.type === 'prod-ats-detail' && atsRecord ? liveAtsDetails(atsRecord) : '';
    page.innerHTML = productionHeading() + body + modal;
    if (modal && dialog.type === 'prod-personnel-detail' && person.profileId) {
      var detailsMount = page.querySelector('[data-personnel-profile-details]');
      var requirementsMount = page.querySelector('[data-personnel-profile-requirements]');
      if (window.MTProfileRecords) {
        window.MTProfileRecords.renderDetails(detailsMount, person.profileId);
        window.MTProfileRecords.renderRequirements(requirementsMount, person.profileId);
      } else {
        if (detailsMount) detailsMount.innerHTML = '<p class="text-xs text-rose-700" role="alert">Personal details are unavailable because the profile data components did not load.</p>';
        if (requirementsMount) requirementsMount.innerHTML = '<p class="text-xs text-rose-700" role="alert">Profile requirements are unavailable because the profile data components did not load.</p>';
      }
    }
  }

  function productionClick(event) {
    if (!productionUser() || productionSaving) return;
    var section = event.target.closest('[data-prod-section]');
    if (section) {
      activeSection = section.dataset.prodSection;
      dialog = null;
      if (activeSection === 'ats' && liveAts.status !== 'loading') return loadLiveAts();
      if (activeSection === 'assignments' && production.status !== 'loading') return loadProduction();
      render();
      return;
    }
    var pageButton = event.target.closest('[data-prod-page]');
    if (pageButton && pagination[pageButton.dataset.prodPage]) {
      pagination[pageButton.dataset.prodPage].page += Number(pageButton.dataset.step);
      render();
      return;
    }
    var target = event.target.closest('[data-action]');
    if (!target) {
      if (event.target.matches('[data-backdrop]')) closeDialog();
      return;
    }
    var action = target.dataset.action;
    if (action === 'prod-applicant-add') {
      if (!canEditApplicant() || typeof window.MTFrontendCreateApplicant !== 'function') {
        return notify('Applicant creation is limited to Management and HR Admin.', true);
      }
      return window.MTFrontendCreateApplicant();
    }
    if (action === 'prod-refresh') return loadProduction();
    if (action === 'prod-ats-refresh') return loadLiveAts();
    if (action === 'close') return closeDialog();
    if (activeSection === 'ats' && liveAts.status === 'ready') {
      if (action === 'prod-ats-table' || action === 'prod-ats-kanban') {
        atsView = action === 'prod-ats-table' ? 'table' : 'kanban';
        return render();
      }
      if (action === 'prod-ats-create') return openDialog(action, '', target);
      if (action === 'prod-ats-detail') {
        if (!liveAts.applications.some(function (item) { return item.id === target.dataset.id; })) {
          return notify('Application not found. Refresh and try again.', true);
        }
        openDialog(action, target.dataset.id, target);
        return loadAtsHistory(target.dataset.id);
      }
      if (action === 'prod-ats-history-retry') return loadAtsHistory(target.dataset.id);
      if (action === 'prod-convert') {
        var application = liveAts.applications.find(function (item) { return item.id === target.dataset.id; });
        if (production.status !== 'ready' || !application || application.stage !== 'hired' ||
            production.assignments.some(function (item) { return item.ats_application_id === target.dataset.id; })) {
          return notify('Only an unconverted hired application can be converted. Refresh and try again.', true);
        }
        return openDialog(action, target.dataset.id, target);
      }
    }
    if (production.status !== 'ready') return;
    if (action === 'prod-personnel-status') return updatePersonnelStatus(target);
    if (action === 'prod-personnel-detail' && activeSection === 'personnel' && production.owner === productionUser().id) {
      if (!production.personnel.some(function (item) { return item.id === target.dataset.id; })) {
        return notify('Personnel not found. Refresh and try again.', true);
      }
      return openDialog(action, target.dataset.id, target);
    }
    if (action === 'prod-reassign') {
      if (!production.personnel.some(function (item) { return item.id === target.dataset.id; })) {
        return notify('Personnel not found. Refresh and try again.', true);
      }
      return openDialog(action, target.dataset.id, target);
    }
    if (action === 'prod-add-req' || action === 'prod-edit-req') {
      if (action === 'prod-edit-req' && !production.requisitions.some(function (item) { return item.id === target.dataset.id; })) {
        return notify('Requisition not found. Refresh and try again.', true);
      }
      openDialog(action, target.dataset.id, target);
    }
  }

  function saveAtsMutation(functionName, args, success, detailId, submit, confirmResult) {
    var user = productionUser();
    if (!user || liveAts.status !== 'ready' || liveAts.owner !== user.id) {
      return notify('An active Management or HR session is required.', true);
    }
    if (productionSaving) return;
    var sequence = atsSequence;
    productionSaving = true;
    if (submit) {
      submit.disabled = true;
      submit.textContent = 'Saving...';
    }
    return Promise.resolve().then(function () {
      if (!window.MTDataService || typeof window.MTDataService.rpc !== 'function') {
        throw new Error('The centralized data service is unavailable.');
      }
      return window.MTDataService.rpc(functionName, args);
    }).then(function (result) {
      if (!liveAtsCurrent(sequence, user.id)) return;
      if (!result || typeof result.data !== 'string' || !result.data) {
        throw new Error('The database did not return an operation ID.');
      }
      productionSaving = false;
      if (!detailId) dialog = null;
      return loadLiveAts().then(function (loaded) {
        if (!productionUser() || productionUser().id !== user.id) return;
        if (!loaded) return notify('The ATS operation was accepted, but fresh retrieval could not confirm the change. Use Retry.', true);
        if (confirmResult && !confirmResult(result.data)) {
          return notify('The ATS operation was accepted, but fresh retrieval did not confirm the change. Refresh before retrying.', true);
        }
        if (detailId && dialog && dialog.type === 'prod-ats-detail' && dialog.id === detailId) {
          var historyLoaded = liveAts.history.id === detailId && liveAts.history.status === 'ready';
          return notify(historyLoaded ? success : success + ' History could not be refreshed; use Retry.', !historyLoaded);
        }
        notify(success);
      });
    }).catch(function (error) {
      if (!liveAtsCurrent(sequence, user.id)) return;
      productionSaving = false;
      console.error('[Manpower ATS] ATS operation could not be confirmed:', error);
      if (submit && submit.isConnected) {
        submit.disabled = false;
        submit.textContent = submit.dataset.originalLabel;
      }
      notify('The ATS operation could not be confirmed. Refresh before retrying. ' +
        (error && error.message ? error.message : 'Please try again.'), true);
    });
  }

  function productionAtsSubmit(event, form) {
    event.preventDefault();
    var user = productionUser();
    if (!user || liveAts.owner !== user.id || liveAts.status !== 'ready') {
      return notify('An active Management or HR session is required.', true);
    }
    if (productionSaving) return;
    var data = values(form), type = form.dataset.prodForm, id = form.dataset.id;
    var submit = form.querySelector('button[type="submit"]');
    if (submit) submit.dataset.originalLabel = submit.textContent;
    if (type === 'ats-create') {
      var selectedApplicant = liveApplicantChoices().find(function (item) {
        return item.label.toLowerCase() === String(data.applicant_name || '').trim().toLowerCase();
      });
      var selectedRequisition = liveAts.requisitions.find(function (item) {
        return item.id === data.requisition_id && String(item.status || '').toLowerCase() === 'open' &&
          String(item.approval_status || '').toLowerCase() === 'approved' &&
          hasAvailableHeadcount(item.id);
      });
      if (!selectedApplicant || !selectedRequisition) {
        return notify('Choose an available applicant and requisition.', true);
      }
      var duplicate = liveAts.applications.some(function (item) {
        return item.applicant_id === selectedApplicant.id && item.requisition_id === selectedRequisition.id &&
          ['rejected', 'withdrawn'].indexOf(item.stage) === -1;
      });
      if (duplicate) return notify('This applicant already has an active application for that requisition.', true);
      return saveAtsMutation('ats_create_application', {
        p_applicant_id: selectedApplicant.id, p_requisition_id: data.requisition_id, p_note: data.note || null
      }, 'ATS application created.', '', submit, function () {
        return liveAts.applications.some(function (item) {
          return item.applicant_id === selectedApplicant.id && item.requisition_id === selectedRequisition.id &&
            item.stage === 'new';
        });
      });
    }
    if (type === 'ats-applicant-update') return saveApplicantUpdate(form, data);
    var record = liveAts.applications.find(function (item) { return item.id === id; });
    if (!record) return notify('Application not found. Refresh and try again.', true);
    if (type === 'ats-transition') {
      if (atsTerminal.indexOf(record.stage) >= 0) return notify('Terminal applications cannot be transitioned.', true);
      if (!atsStages.some(function (item) { return item.value === data.stage; }) || data.stage === record.stage) {
        return notify('Choose a different valid stage.', true);
      }
      if (data.stage === 'hired') {
        var hiredRequisition = liveAts.requisitions.find(function (item) { return item.id === record.requisition_id; });
        if (!hiredRequisition || String(hiredRequisition.status || '').toLowerCase() !== 'open' ||
            String(hiredRequisition.approval_status || '').toLowerCase() !== 'approved' ||
            !hasAvailableHeadcount(hiredRequisition.id, record.id)) {
          return notify('A hired application must be assigned to an approved open requisition.', true);
        }
      }
      return saveAtsMutation('ats_transition_application', {
        p_application_id: id, p_new_stage: data.stage, p_note: data.note || null
      }, 'ATS stage updated.', id, submit, function () {
        var refreshed = liveAts.applications.find(function (item) { return item.id === id; });
        return !!refreshed && refreshed.stage === data.stage;
      });
    }
    if (type === 'ats-requisition') return saveApplicationRequisition(form, data);
    if (type === 'ats-note') {
      if (!data.note) return notify('Enter a note.', true);
      return saveAtsMutation('ats_add_note', { p_application_id: id, p_note: data.note }, 'ATS note added.', id, submit);
    }

    function saveApplicantUpdate(form, data) {
      var user = productionUser();
      var id = form.dataset.id;
      var applicant = liveAts.applicants.find(function (item) { return item.id === id; });
      var fullName = String(data.full_name || '').trim();
      var email = String(data.email || '').trim();
      if (!user || !canEditApplicant() || !applicant || !fullName ||
          (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
        return notify('Enter a valid applicant name and email address.', true);
      }
      var submit = form.querySelector('button[type="submit"]');
      var label = submit && submit.textContent;
      var userId = user.id;
      productionSaving = true;
      if (submit) { submit.disabled = true; submit.textContent = 'Saving...'; }
      return Promise.resolve().then(function () {
        if (!window.MTProductionApplicants || typeof window.MTProductionApplicants.update !== 'function') {
          throw new Error('The persistent applicant update service is unavailable.');
        }
        return window.MTProductionApplicants.update(id, {
          name: fullName, email: email, phone: data.phone || ''
        });
      }).then(function (saved) {
        var current = productionUser();
        if (!current || current.id !== userId) return false;
        if (!saved || String(saved.id) !== id) throw new Error('The applicant update was not confirmed.');
        productionSaving = false;
        return loadLiveAts().then(function (loaded) {
          var refreshed = liveAts.applicants.find(function (item) { return item.id === id; });
          if (!loaded || !refreshed || refreshed.full_name !== fullName ||
              String(refreshed.email || '') !== email || String(refreshed.phone || '') !== String(data.phone || '')) {
            return notify('Applicant details were saved, but fresh retrieval could not confirm them. Refresh before retrying.', true);
          }
          notify('Applicant details updated.');
        });
      }).catch(function (error) {
        var current = productionUser();
        if (!current || current.id !== userId) return;
        productionSaving = false;
        if (submit && form.isConnected) { submit.disabled = false; submit.textContent = label; }
        console.error('[Manpower ATS] Applicant update could not be confirmed:', error);
        notify(error && error.code === 'DUPLICATE_APPLICANT'
          ? error.message
          : 'Applicant details could not be saved. ' + (error && error.message || 'Please try again.'), true);
      });
    }

    function saveApplicationRequisition(form, data) {
      var user = productionUser();
      var id = form.dataset.id;
      var application = liveAts.applications.find(function (item) { return item.id === id; });
      if (!user || !application || atsTerminal.indexOf(application.stage) >= 0) {
        return notify('This application cannot be reassigned. Refresh and try again.', true);
      }
      var nextId = data.requisition_id || null;
      var row = liveAtsRows().find(function (item) { return item.id === id; });
      var choices = row ? assignableRequisitions(row) : [];
      if (nextId && !choices.some(function (item) { return item.value === nextId; })) {
        return notify('Choose an approved open requisition with available headcount.', true);
      }
      if (nextId === application.requisition_id) return notify('This application is already assigned to that requisition.', true);
      var userId = user.id;
      var filters = [{ column: 'id', value: id }];
      if (application.updated_at) filters.push({ column: 'updated_at', value: application.updated_at });
      productionSaving = true;
      return Promise.resolve().then(function () {
        if (!window.MTDataService || typeof window.MTDataService.update !== 'function') {
          throw new Error('The centralized application update service is unavailable.');
        }
        return window.MTDataService.update('ats_applications', { requisition_id: nextId }, {
          filters: filters, returning: 'id,requisition_id', single: true
        });
      }).then(function (result) {
        var current = productionUser();
        if (!current || current.id !== userId) return false;
        if (!result || !result.data || result.data.id !== id ||
            String(result.data.requisition_id || '') !== String(nextId || '')) {
          throw new Error('The requisition assignment could not be confirmed. Refresh and retry.');
        }
        productionSaving = false;
        return loadLiveAts().then(function (loaded) {
          var refreshed = liveAts.applications.find(function (item) { return item.id === id; });
          if (!loaded || !refreshed || String(refreshed.requisition_id || '') !== String(nextId || '')) {
            return notify('The requisition assignment was saved, but fresh retrieval could not confirm it.', true);
          }
          notify('Requisition assignment updated.');
        });
      }).catch(function (error) {
        var current = productionUser();
        if (!current || current.id !== userId) return;
        productionSaving = false;
        console.error('[Manpower ATS] Requisition assignment could not be confirmed:', error);
        notify('Requisition assignment could not be saved. ' + (error && error.message || 'Please refresh and try again.'), true);
      });
    }
  }

  function validAssignmentDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var date = new Date(value + 'T00:00:00Z');
    return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  function productionPersonnelSubmit(event, form) {
    event.preventDefault();
    var user = productionUser();
    if (!user || production.status !== 'ready' || production.owner !== user.id) {
      return notify('An active Management or HR session is required.', true);
    }
    if (productionSaving) return;
    var data = values(form), type = form.dataset.prodForm, id = form.dataset.id;
    if (!production.departments.some(function (item) { return item.id === data.department_id && item.active === true; }) ||
        !data.position || !validAssignmentDate(data.effective_start_date)) {
      return notify('Choose an active department and enter a position and valid effective date.', true);
    }
    var functionName, args, isConversion = type === 'personnel-convert';
    if (isConversion) {
      var application = liveAts.applications.find(function (item) { return item.id === id; });
      if (liveAts.status !== 'ready' || liveAts.owner !== user.id || !application || application.stage !== 'hired' ||
          production.assignments.some(function (item) { return item.ats_application_id === id; })) {
        return notify('Only an unconverted hired application can be converted. Refresh and try again.', true);
      }
      if (['create_new', 'link_existing'].indexOf(data.mode) < 0 ||
          ['employee', 'independent_contractor', 'intern'].indexOf(data.personnel_type) < 0 ||
          (data.mode === 'link_existing' && !production.personnel.some(function (item) { return item.id === data.personnel_id; }))) {
        return notify('Choose a valid conversion mode, personnel type, and existing personnel when linking.', true);
      }
      functionName = 'ats_convert_hired_to_personnel';
      args = { p_application_id: id, p_mode: data.mode, p_personnel_id: data.mode === 'link_existing' ? data.personnel_id : null,
        p_personnel_type: data.personnel_type, p_department_id: data.department_id, p_position: data.position,
        p_effective_start_date: data.effective_start_date, p_notes: data.notes || null };
    } else if (type === 'personnel-reassign') {
      if (!production.personnel.some(function (item) { return item.id === id; }) || !data.reason) {
        return notify('Choose an existing personnel record and enter a reason.', true);
      }
      if (data.effective_end_date) {
        return notify('End dates cannot be saved until the reassignment database operation supports them.', true);
      }
      functionName = 'personnel_reassign';
      args = { p_personnel_id: id, p_department_id: data.department_id, p_position: data.position,
        p_effective_start_date: data.effective_start_date, p_reason: data.reason, p_notes: data.notes || null };
    } else {
      return notify('Invalid personnel operation.', true);
    }
    var sequence = productionSequence, atsVersion = atsSequence;
    var submit = form.querySelector('button[type="submit"]');
    var label = submit && submit.textContent;
    productionSaving = true;
    if (submit) { submit.disabled = true; submit.textContent = 'Saving...'; }
    return Promise.resolve().then(function () {
      if (!window.MTDataService || typeof window.MTDataService.rpc !== 'function') {
        throw new Error('The centralized data service is unavailable.');
      }
      return window.MTDataService.rpc(functionName, args);
    }).then(function (result) {
      if (!productionCurrent(sequence, user.id) || (isConversion && !liveAtsCurrent(atsVersion, user.id))) return;
      var value = result && result.data;
      if (isConversion ? !value || value.status !== 'success' || !value.personnel_id || !value.assignment_id :
          typeof value !== 'string' || !value) {
        throw new Error('The database did not return a valid operation result.');
      }
      productionSaving = false;
      dialog = null;
      var refreshes = [loadProduction()];
      if (isConversion) refreshes.push(loadLiveAts());
      return Promise.all(refreshes).then(function (loaded) {
        if (!productionUser() || productionUser().id !== user.id) return;
        var success = isConversion ? 'Personnel conversion completed.' : 'Personnel reassigned.';
        notify(loaded.every(Boolean) ? success : success + ' Some data could not be refreshed. Use Retry.', !loaded.every(Boolean));
      });
    }).catch(function (error) {
      if (!productionCurrent(sequence, user.id) || (isConversion && !liveAtsCurrent(atsVersion, user.id))) return;
      productionSaving = false;
      console.error('[Manpower ATS] Personnel operation could not be confirmed:', error);
      if (submit && form.isConnected) { submit.disabled = false; submit.textContent = label; }
      notify('The personnel operation could not be confirmed. Refresh before retrying. ' +
        (error && error.message ? error.message : 'Please try again.'), true);
    });
  }

  function productionSubmit(event) {
    var personnelForm = event.target.closest('form[data-prod-form^="personnel-"]');
    if (personnelForm) return productionPersonnelSubmit(event, personnelForm);
    var atsForm = event.target.closest('form[data-prod-form^="ats-"]');
    if (atsForm) return productionAtsSubmit(event, atsForm);
    var form = event.target.closest('form[data-prod-form="requisition"]');
    if (!form) return;
    event.preventDefault();
    var user = productionUser();
    if (!user || production.status !== 'ready' || production.owner !== user.id) return notify('An active Management or HR session is required.', true);
    if (productionSaving) return;
    var data = values(form), existing = data && form.dataset.id && production.requisitions.find(function (row) { return row.id === form.dataset.id; });
    if (form.dataset.id && !existing) return notify('Requisition not found. Refresh and try again.', true);
    var count = Number(data.headcount);
    if (!data.position || !data.department_id || !production.departments.some(function (item) { return item.id === data.department_id; })) {
      return notify('Enter a job and choose an available department.', true);
    }
    if (!Number.isSafeInteger(count) || count < 1) return notify('Openings must be a whole number greater than zero.', true);
    if (existing && (['open', 'filled', 'cancelled'].indexOf(data.status) < 0 ||
        ['pending', 'approved', 'rejected'].indexOf(data.approval_status) < 0)) return notify('Choose valid status and approval values.', true);
    var sequence = productionSequence;
    var payload = { position: data.position, department_id: data.department_id, headcount: count };
    var request;
    productionSaving = true;
    var submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      if (!window.MTDataService) throw new Error('The centralized data service is unavailable.');
      if (existing) {
        payload.status = data.status;
        payload.approval_status = data.approval_status;
        payload.updated_at = new Date().toISOString();
        var filters = [{ column: 'id', value: existing.id }];
        if (existing.updated_at) filters.push({ column: 'updated_at', value: existing.updated_at });
        request = window.MTDataService.update('manpower_records', payload, {
          filters: filters,
          returning: 'id,position,department_id,headcount,status,approval_status',
          single: true
        });
      } else {
        request = window.MTDataService.insert('manpower_records', [payload], { returning: 'id' });
      }
    } catch (error) {
      productionSaving = false;
      if (submit) submit.disabled = false;
      console.error('[Manpower ATS] Unable to save requisition:', error);
      return notify(error && error.message ? error.message : 'The requisition could not be saved.', true);
    }
    return Promise.resolve(request).then(function (result) {
      if (!productionCurrent(sequence, user.id)) return;
      var saved = existing ? result && result.data :
        result && Array.isArray(result.data) && result.data.length === 1 ? result.data[0] : null;
      if (!saved || saved.id == null || (existing && String(saved.id) !== String(existing.id)) ||
          (existing && (saved.position !== payload.position || saved.department_id !== payload.department_id ||
            Number(saved.headcount) !== payload.headcount || saved.status !== payload.status ||
            saved.approval_status !== payload.approval_status))) {
        throw new Error(existing ? 'The requisition changed or is no longer accessible. Refresh before retrying.' : 'The requisition save did not return a record. Refresh before retrying.');
      }
      productionSaving = false;
      if (!productionUser() || productionUser().id !== user.id) return;
      dialog = null;
      return loadProduction().then(function (loaded) {
        if (!productionUser() || productionUser().id !== user.id) return;
        if (!loaded) return notify('The requisition was saved, but the latest data could not be loaded. Use Retry.', true);
        if (existing) {
          var refreshed = production.requisitions.find(function (item) { return item.id === existing.id; });
          if (!refreshed || refreshed.position !== payload.position || refreshed.department_id !== payload.department_id ||
              Number(refreshed.headcount) !== payload.headcount || refreshed.status !== payload.status ||
              refreshed.approval_status !== payload.approval_status) {
            return notify('The requisition update was saved, but fresh retrieval did not confirm all changed fields. Refresh before retrying.', true);
          }
        }
        notify(existing ? 'Requisition updated.' : 'Requisition created.');
      });
    }).catch(function (error) {
      if (!productionCurrent(sequence, user.id)) return;
      productionSaving = false;
      console.error('[Manpower ATS] Unable to save requisition:', error);
      if (!productionUser() || productionUser().id !== user.id) return;
      if (submit && form.isConnected) submit.disabled = false;
      notify('The requisition save could not be confirmed. Refresh before retrying. ' +
        (error && error.message ? error.message : 'Please try again.'), true);
    });
  }

  function render() {
    if (!page) return;
    if (!authorised()) {
      page.innerHTML = '';
      dialog = null;
      return;
    }
    if (!isDemoMode()) {
      renderProduction();
      return;
    }
    page.innerHTML = heading() + (activeSection === 'requisitions' ? requisitionsView() :
      activeSection === 'ats' ? atsViewMarkup() : assignmentView()) + renderDialog();
  }

  function openDialog(type, id, trigger) {
    lastFocus = trigger || document.activeElement;
    dialog = { type: type, id: id || '' };
    render();
    var panel = page.querySelector('[role="dialog"]');
    if (panel) panel.focus();
  }

  function closeDialog() {
    dialog = null;
    render();
    if (lastFocus && lastFocus.dataset.action) {
      var selector = '[data-action="' + lastFocus.dataset.action + '"]';
      if (lastFocus.dataset.id) selector += '[data-id="' + lastFocus.dataset.id + '"]';
      var target = page.querySelector(selector);
      if (target) target.focus();
    }
    lastFocus = null;
  }

  function nextId(prefix, list) {
    var next = list.reduce(function (max, item) {
      var match = new RegExp('^' + prefix + '-(\\d+)$').exec(item.id);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 0) + 1;
    return prefix + '-' + String(next).padStart(3, '0');
  }

  function values(form) {
    var result = {};
    new FormData(form).forEach(function (value, key) { result[key] = String(value).trim(); });
    return result;
  }

  function missingRequired(data, names) {
    return names.some(function (name) { return !data[name]; });
  }

  function onSubmit(event) {
    if (!isDemoMode()) return productionSubmit(event);
    var form = event.target.closest('form[data-form]');
    if (!form) return;
    event.preventDefault();
    if (!authorised()) return notify('HR permission is required.', true);
    var data = values(form);
    if (form.dataset.form === 'requisition') {
      if (missingRequired(data, ['position', 'department', 'headcount', 'employmentType', 'requestedBy', 'dateRequested', 'targetDate'])) {
        return notify('Complete all required requisition fields.', true);
      }
      var count = Number(data.headcount);
      if (!Number.isSafeInteger(count) || count < 1) return notify('Headcount must be a whole number greater than zero.', true);
      if (URGENCY.indexOf(data.urgency) < 0 || APPROVAL.indexOf(data.approval) < 0 || RECRUITMENT.indexOf(data.recruitment) < 0 ||
          EMPLOYMENT.indexOf(data.employmentType) < 0 || ARRANGEMENTS.indexOf(data.arrangement) < 0) return notify('Choose valid requisition options.', true);
      var existing = form.dataset.id ? requisition(form.dataset.id) : null;
      if (form.dataset.id && !existing) return notify('Requisition not found.', true);
      if (existing && count < occupied(existing.id)) return notify('Headcount cannot be less than the number of active assigned applicants.', true);
      data.headcount = count;
      if (existing) {
        var oldPosition = existing.position;
        var oldDepartment = existing.department;
        Object.assign(existing, data);
        if (existing.position !== oldPosition || existing.department !== oldDepartment) {
          assigned(existing.id).forEach(function (person) {
            person.position = existing.position;
            person.department = existing.department;
            recordHistory(person, 'Requisition details updated: ' + existing.id + ' · ' + existing.position + ', ' + existing.department);
          });
        }
      } else {
        data.id = nextId('REQ', state.requisitions);
        state.requisitions.push(data);
      }
      dialog = null;
      filters.ats.position = '';
      filters.ats.department = '';
      commit(existing ? 'Requisition updated.' : 'Requisition created.');
    } else if (form.dataset.form === 'applicant') {
      if (missingRequired(data, ['name', 'email', 'position', 'department', 'dateApplied', 'recruiter'])) return notify('Complete all required applicant fields.', true);
      if (STAGES.indexOf(data.stage) < 0) return notify('Choose a valid recruitment stage.', true);
      var person = form.dataset.id ? applicant(form.dataset.id) : null;
      if (form.dataset.id && !person) return notify('Applicant not found.', true);
      if (person) {
        var assignedReq = requisition(person.requisitionId);
        if (assignedReq && (data.position !== assignedReq.position || data.department !== assignedReq.department)) {
          return notify('Use Assignments to change the position or department of an assigned applicant.', true);
        }
        var error = changeStage(person, data.stage);
        if (error) return notify(error, true);
        if (person.recruiter !== data.recruiter) recordHistory(person, 'Recruiter: ' + person.recruiter + ' → ' + data.recruiter);
        Object.assign(person, data);
      } else {
        data.id = nextId('ATS', state.applicants);
        data.requisitionId = '';
        data.history = [{ date: dateOffset(0), text: 'Application entered: ' + data.stage }];
        state.applicants.push(data);
      }
      dialog = null;
      filters.ats.recruiter = '';
      commit(person ? 'Applicant updated.' : 'Applicant created.');
    }
  }

  function performAssignment(id, reqId) {
    var error = assign(applicant(id), requisition(reqId));
    if (error) { notify(error, true); return; }
    commit('Applicant assigned. Vacancy counts and applicant details updated.');
  }

  function moveStage(id, stage) {
    var person = applicant(id);
    if (!person) return notify('Applicant not found.', true);
    if (person.stage === stage) return;
    var error = changeStage(person, stage);
    if (error) {
      render();
      notify(error, true);
      return;
    }
    commit('Recruitment stage updated.');
  }

  function onClick(event) {
    if (!isDemoMode()) return productionClick(event);
    if (!authorised()) return;
    var section = event.target.closest('[data-section]');
    if (section) {
      activeSection = section.dataset.section;
      dialog = null;
      render();
      return;
    }
    var sort = event.target.closest('[data-sort]');
    if (sort) {
      var p = pagination[activeSection], key = sort.dataset.sort;
      p.direction = p.sort === key ? -p.direction : 1;
      p.sort = key;
      p.page = 1;
      render();
      return;
    }
    var target = event.target.closest('[data-action]');
    if (!target) {
      if (event.target.matches('[data-backdrop]')) closeDialog();
      return;
    }
    var action = target.dataset.action, id = target.dataset.id;
    if (action === 'close') return closeDialog();
    if (action === 'add-req' || action === 'edit-req' || action === 'view-req' ||
        action === 'add-applicant' || action === 'edit-applicant' || action === 'view-applicant') {
      return openDialog(action, id, target);
    }
    if (action === 'assignments-for') {
      selectedRequisition = id;
      activeSection = 'assignments';
      dialog = null;
      render();
      return;
    }
    if (action === 'ats-table' || action === 'ats-kanban') {
      atsView = action === 'ats-table' ? 'table' : 'kanban';
      render();
      return;
    }
    if (action === 'next' || action === 'prev') {
      pagination[id].page += action === 'next' ? 1 : -1;
      render();
      return;
    }
    if (action === 'archive') {
      var record = requisition(id);
      if (!record) return notify('Requisition not found.', true);
      if (!window.confirm('Close this requisition? Existing applicants and history will be retained.')) return;
      record.recruitment = 'Closed';
      commit('Requisition closed and retained for review.');
      return;
    }
    if (action === 'assign') return performAssignment(id, selectedRequisition);
    if (action === 'unassign') {
      var person = applicant(id);
      if (!person || person.requisitionId !== selectedRequisition) return notify('Assignment not found.', true);
      recordHistory(person, 'Unassigned from ' + selectedRequisition);
      person.requisitionId = '';
      commit('Applicant unassigned. Vacancy count updated.');
    }
  }

  function onChange(event) {
    if (!isDemoMode()) {
      if (!productionUser() || productionSaving) return;
      var productionTarget = event.target;
      if (productionTarget.matches('form[data-prod-form="personnel-convert"] [name="mode"]')) {
        var conversionFormElement = productionTarget.closest('form');
        var linkFields = conversionFormElement.querySelector('[data-link-existing]');
        if (linkFields) linkFields.hidden = productionTarget.value !== 'link_existing';
      } else if (productionTarget.matches('[data-ats-filter]')) {
        atsStageFilter = productionTarget.value;
        pagination.ats.page = 1;
        render();
      } else if (productionTarget.matches('[data-prod-filter]')) {
        productionFilters[productionTarget.dataset.prodFilter] = productionTarget.value;
        pagination.personnel.page = 1;
        render();
      } else if (productionTarget.matches('[data-prod-size]') && pagination[productionTarget.dataset.prodSize]) {
        pagination[productionTarget.dataset.prodSize].size = Number(productionTarget.value);
        pagination[productionTarget.dataset.prodSize].page = 1;
        render();
      }
      return;
    }
    if (!authorised()) return;
    var target = event.target;
    if (target.matches('[data-filter]')) {
      var list = target.dataset.list;
      filters[list][target.dataset.filter] = target.value;
      pagination[list].page = 1;
      render();
    } else if (target.matches('[data-page-size]')) {
      var p = pagination[target.dataset.pageSize];
      p.size = Number(target.value);
      p.page = 1;
      render();
    } else if (target.matches('[data-requisition-select]')) {
      selectedRequisition = target.value;
      render();
    } else if (target.matches('[data-stage-applicant]')) {
      moveStage(target.dataset.stageApplicant, target.value);
    }
  }

  function onInput(event) {
    if (!isDemoMode()) {
      if (!productionUser() || productionSaving) return;
      if (event.target.matches('[data-personnel-search]')) {
        var select = event.target.closest('form').querySelector('[name="personnel_id"]');
        var term = event.target.value.trim().toLowerCase();
        if (select) {
          Array.prototype.forEach.call(select.options, function (option) {
            option.hidden = !!option.value && option.textContent.toLowerCase().indexOf(term) < 0;
          });
          if (select.selectedIndex >= 0 && select.options[select.selectedIndex].hidden) select.value = '';
        }
        return;
      }
      if (event.target.matches('[data-ats-search]')) {
        var atsCursor = event.target.selectionStart;
        atsSearch = event.target.value;
        pagination.ats.page = 1;
        render();
        var atsInput = page.querySelector('[data-ats-search]');
        if (atsInput) {
          atsInput.focus();
          if (typeof atsCursor === 'number') atsInput.setSelectionRange(atsCursor, atsCursor);
        }
        return;
      }
      if (!event.target.matches('[data-prod-search]')) return;
      var cursorPosition = event.target.selectionStart;
      productionFilters.search = event.target.value;
      pagination.personnel.page = 1;
      render();
      var search = page.querySelector('[data-prod-search]');
      if (search) {
        search.focus();
        if (typeof cursorPosition === 'number') search.setSelectionRange(cursorPosition, cursorPosition);
      }
      return;
    }
    var target = event.target;
    if (!authorised() || !target.matches('[data-search]')) return;
    var list = target.dataset.search, cursor = target.selectionStart;
    filters[list].search = target.value;
    if (pagination[list]) pagination[list].page = 1;
    render();
    var next = page.querySelector('[data-search="' + list + '"]');
    if (next) {
      next.focus();
      if (cursor != null) next.setSelectionRange(cursor, cursor);
    }
  }

  function onDragStart(event) {
    if (!isDemoMode()) {
      var atsCard = event.target.closest('[data-ats-drag]');
      if (!productionUser() || productionSaving || !atsCard || !event.dataTransfer) return;
      event.dataTransfer.setData('text/plain', atsCard.dataset.atsDrag);
      event.dataTransfer.effectAllowed = 'move';
      return;
    }
    var cardElement = event.target.closest('[data-drag-applicant]');
    if (!authorised() || !cardElement || !event.dataTransfer) return;
    event.dataTransfer.setData('text/plain', cardElement.dataset.dragApplicant);
    event.dataTransfer.effectAllowed = 'move';
  }

  function onDragOver(event) {
    if (!isDemoMode()) {
      if (productionUser() && !productionSaving && event.target.closest('[data-ats-drop]')) {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      }
      return;
    }
    if (authorised() && event.target.closest('[data-stage-drop], [data-assignment-drop]')) {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    }
  }

  function onDrop(event) {
    if (!isDemoMode()) {
      var zone = event.target.closest('[data-ats-drop]');
      if (!productionUser() || productionSaving || !zone || !event.dataTransfer || liveAts.status !== 'ready') return;
      event.preventDefault();
      var applicationId = event.dataTransfer.getData('text/plain');
      var application = liveAts.applications.find(function (item) { return item.id === applicationId; });
      var nextStage = zone.dataset.atsDrop;
      if (!application || atsTerminal.indexOf(application.stage) >= 0 ||
          !atsStages.some(function (item) { return item.value === nextStage; })) {
        return notify('Choose a valid non-terminal application and stage.', true);
      }
      if (application.stage === nextStage) return;
      return saveAtsMutation('ats_transition_application', {
        p_application_id: applicationId, p_new_stage: nextStage, p_note: null
      }, 'ATS stage updated.', '', null);
    }
    if (!authorised() || !event.dataTransfer) return;
    var stageZone = event.target.closest('[data-stage-drop]');
    var assignmentZone = event.target.closest('[data-assignment-drop]');
    if (!stageZone && !assignmentZone) return;
    event.preventDefault();
    var id = event.dataTransfer.getData('text/plain');
    if (!applicant(id)) return notify('Drag a valid applicant card.', true);
    if (stageZone) moveStage(id, stageZone.dataset.stageDrop);
    else performAssignment(id, assignmentZone.dataset.assignmentDrop);
  }

  function init() {
    var main = document.querySelector('main');
    if (!main) throw new Error('The main application area is required for Current Manpower & ATS.');
    page = document.createElement('div');
    page.id = 'tab-manpowerats-content';
    page.className = 'tab-content space-y-6 hidden';
    if (window.MT_FRONTEND_MODE !== 'production') main.appendChild(page);
    if (isDemoMode()) load();
    else activeSection = 'personnel';
    var previousSwitch = window.switchTab;
    window.switchTab = function (id) {
      if (typeof previousSwitch === 'function') previousSwitch(id);
      if (id === 'manpowerats') {
        if (!isDemoMode() && productionUser() && production.status !== 'loading' && !productionSaving) loadProduction();
        else render();
        if (!isDemoMode() && activeSection === 'ats' && productionUser() && !productionSaving) loadLiveAts();
      }
    };
    var previousLogout = window.mtLogout;
    if (typeof previousLogout === 'function') {
      window.mtLogout = function () {
        page.innerHTML = '';
        dialog = null;
        return previousLogout.apply(this, arguments);
      };
    }
    page.addEventListener('click', onClick);
    page.addEventListener('change', onChange);
    page.addEventListener('input', onInput);
    page.addEventListener('submit', onSubmit);
    page.addEventListener('dragstart', onDragStart);
    page.addEventListener('dragover', onDragOver);
    page.addEventListener('drop', onDrop);
    page.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && dialog && !productionSaving) closeDialog();
    });
    if (window.MTAuth && typeof window.MTAuth.onAuthStateChange === 'function') {
      window.MTAuth.onAuthStateChange(function (authState) {
        if (isDemoMode()) return;
        var user = authState && authState.user;
        if (!userHasAccess(user) ||
            (production.owner && production.owner !== user.id) ||
            (liveAts.owner && liveAts.owner !== user.id)) {
          productionSequence++;
          atsSequence++;
          atsHistorySequence++;
          productionSaving = false;
          production = { status: 'idle', error: '', owner: '', personnel: [], profiles: [], departments: [], requisitions: [], assignments: [] };
          liveAts = { status: 'idle', error: '', owner: '', applications: [], applicants: [], requisitions: [], departments: [],
            history: { status: 'idle', id: '', rows: [], error: '' } };
          dialog = null;
          page.innerHTML = '';
        }
        if (userHasAccess(user) &&
            location.hash === ROUTE && production.status === 'idle') loadProduction();
      });
    }
    window.addEventListener('hashchange', function () {
      if (!authorised()) { page.innerHTML = ''; dialog = null; }
      else if (location.hash === ROUTE) render();
    });
    window.addEventListener('load', function () {
      if (openedOnRoute && authorised() && location.hash !== ROUTE) window.switchTab('manpowerats');
    });
    if (location.hash === ROUTE) render();
  }

  function mount(target) {
    if (!target || !page) return false;
    if (!productionUser() || isDemoMode()) {
      target.innerHTML = '<p class="text-rose-700" role="alert">An active authorized Management or HR account is required.</p>';
      return true;
    }
    if (page.parentNode !== target) target.appendChild(page);
    page.className = 'space-y-6';
    render();
    if (production.status !== 'ready' && production.status !== 'loading') loadProduction();
    if (activeSection === 'ats' && liveAts.status !== 'ready' && liveAts.status !== 'loading') loadLiveAts();
    return true;
  }

  function unmount(target) {
    if (!page || (target && page.parentNode !== target)) return;
    productionSequence++;
    atsSequence++;
    atsHistorySequence++;
    productionSaving = false;
    production = { status: 'idle', error: '', owner: '', personnel: [], profiles: [], departments: [], requisitions: [], assignments: [] };
    liveAts = { status: 'idle', error: '', owner: '', applications: [], applicants: [], requisitions: [], departments: [],
      history: { status: 'idle', id: '', rows: [], error: '' } };
    dialog = null;
    page.innerHTML = '';
    page.className = 'tab-content space-y-6 hidden';
    if (page.parentNode) page.parentNode.removeChild(page);
  }

  function refreshAts() {
    if (!productionUser() || isDemoMode()) return Promise.resolve(false);
    return loadLiveAts();
  }

  function hasApplicant(id) {
    return liveAts.status === 'ready' && liveAts.applicants.some(function (item) {
      return String(item.id) === String(id);
    });
  }

  window.MTManpowerATS = Object.freeze({
    mount: mount,
    unmount: unmount,
    refreshAts: refreshAts,
    hasApplicant: hasApplicant
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
