const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'manpower-ats.js'), 'utf8');
const appSource = fs.readFileSync(path.join(__dirname, '..', 'frontend only', 'app.js'), 'utf8');
const entrySource = fs.readFileSync(path.join(__dirname, '..', 'frontend-only', 'index.html'), 'utf8');

function harness(role = 'management', now, initialRows, behavior = {}) {
  const user = { id: 'user-1', role, status: 'active' };
  const listeners = [];
  const calls = [];
  const confirmations = [];
  const profileCalls = [];
  const profileMounts = { details: { innerHTML: '' }, requirements: { innerHTML: '' } };
  const notices = {};
  const rows = initialRows || {
    ats_applications: [],
    ats_application_history: [],
    applicants: [{ id: 'applicant-1', full_name: 'Applicant One', email: 'person@example.invalid', phone: '12345' }],
    manpower_records: [{ id: 'req-1', position: 'Developer', department_id: 'dept-1', headcount: 1, status: 'open', approval_status: 'approved' }],
    departments: [{ id: 'dept-1', name: 'Engineering', active: true }],
    personnel: [],
    profiles: [{ id: 'user-1', full_name: 'HR Reviewer', email: 'hr@example.invalid' }],
    personnel_assignments: []
  };
  let failure = '';
  let failureMessage = '';
  let gate = null;
  let nextId = 0;
  const service = {
    select(table, options) {
      calls.push({ kind: 'select', table, options });
      if (failure === table) return Promise.reject(new Error('Synthetic read failure'));
      let data = rows[table] || [];
      (options.filters || []).forEach(filter => {
        if (filter.operator === 'in') data = data.filter(row => filter.value.includes(row[filter.column]));
        else data = data.filter(row => row[filter.column] === filter.value);
      });
      const result = { data: data.slice(options.range.from, options.range.to + 1).map(row => ({ ...row })) };
      return gate ? gate.then(() => result) : Promise.resolve(result);
    },
    rpc(name, args) {
      calls.push({ kind: 'rpc', name, args });
      if (failure === name) return Promise.reject(new Error(failureMessage || 'Synthetic RPC failure'));
      if (name === 'ats_convert_hired_to_personnel') {
        const applicant = rows.applicants[0];
        const personnelId = args.p_mode === 'create_new' ? 'new-personnel' : args.p_personnel_id;
        if (args.p_mode === 'create_new') {
          rows.personnel.push({ id: personnelId, profile_id: null, personnel_type: args.p_personnel_type,
            department_id: args.p_department_id, status: 'pending', details: { full_name: applicant.full_name, email: applicant.email, phone: applicant.phone } });
        }
        rows.personnel_assignments.push({ id: 'assignment-conversion', personnel_id: personnelId, department_id: args.p_department_id,
          position: args.p_position, effective_start_date: args.p_effective_start_date, effective_end_date: null,
          reason: 'ATS conversion', notes: args.p_notes, ats_application_id: args.p_application_id, assigned_by: user.id });
        return Promise.resolve({ data: { status: 'success', personnel_id: personnelId, assignment_id: 'assignment-conversion' } });
      }
      if (name === 'personnel_reassign') {
        const previous = rows.personnel_assignments.find(row => row.personnel_id === args.p_personnel_id && row.effective_end_date === null);
        if (previous) previous.effective_end_date = args.p_effective_start_date;
        rows.personnel_assignments.push({ id: 'assignment-reassigned', personnel_id: args.p_personnel_id, department_id: args.p_department_id,
          position: args.p_position, effective_start_date: args.p_effective_start_date, effective_end_date: null,
          reason: args.p_reason, notes: args.p_notes, ats_application_id: null, assigned_by: user.id });
        return Promise.resolve({ data: 'assignment-reassigned' });
      }
      const id = name === 'ats_create_application' ? 'application-' + (++nextId) : args.p_application_id;
      if (name === 'ats_create_application' && behavior.persistCreatedApplication !== false) {
        rows.ats_applications.push({ id, applicant_id: args.p_applicant_id, requisition_id: args.p_requisition_id, stage: 'new', created_at: '2026-01-01' });
      } else if (name === 'ats_transition_application' && behavior.persistTransition !== false) {
        rows.ats_applications.find(row => row.id === id).stage = args.p_new_stage;
      }
      rows.ats_application_history.push({
        id: 'event-' + rows.ats_application_history.length, application_id: id,
        event_type: name === 'ats_add_note' ? 'note' : name === 'ats_create_application' ? 'created' : 'transition',
        from_stage: name === 'ats_transition_application' ? 'new' : null,
        to_stage: name === 'ats_create_application' ? 'new' : args.p_new_stage,
        note: args.p_note, actor_id: user.id, created_at: '2026-01-01'
      });
      return Promise.resolve({ data: id });
    },
    insert() { throw new Error('Unexpected direct insert'); },
    update(table, values, options) {
      calls.push({ kind: 'update', table, values, options });
      if (!['personnel', 'applicants', 'ats_applications', 'manpower_records'].includes(table)) throw new Error('Unexpected direct update');
      if (failure === 'update:' + table) return Promise.reject(new Error(failureMessage || 'Synthetic update failure'));
      const row = rows[table].find(item => options.filters.every(filter => item[filter.column] === filter.value));
      if (!row) return Promise.resolve({ data: null });
      Object.assign(row, values);
      return Promise.resolve({ data: options.single || options.maybeSingle ? { id: row.id, ...row } : [{ id: row.id, ...row }] });
    },
    delete() { throw new Error('Unexpected direct delete'); }
  };
  const page = {
    innerHTML: '', className: '',
    addEventListener() {},
    querySelector(selector) {
      if (selector === '[data-personnel-profile-details]' && this.innerHTML.includes('data-personnel-profile-details')) return profileMounts.details;
      if (selector === '[data-personnel-profile-requirements]' && this.innerHTML.includes('data-personnel-profile-requirements')) return profileMounts.requirements;
      return null;
    }
  };
  const document = {
    readyState: 'loading',
    activeElement: null,
    addEventListener() {},
    querySelector() { return { appendChild() {} }; },
    createElement(tag) {
      if (tag === 'div' && !page.id) return page;
      return { setAttribute() {}, remove() {}, textContent: '', className: '' };
    },
    getElementById(id) { return notices[id] || null; },
    body: { appendChild(element) { notices[element.id] = element; } }
  };
  const auth = {
    getUser: () => user,
    providerName: () => 'supabase',
    canAccess: (value, pageId) => pageId === 'manpowerats' && ['management', 'hr_admin', 'hr_intern'].includes(value),
    onAuthStateChange: fn => listeners.push(fn)
  };
  const window = {
    MTAuth: auth, MTDataService: service, addEventListener() {},
    MTProductionApplicants: {
      update(id, values) {
        return service.update('applicants', {
          full_name: values.name, email: values.email || null, phone: values.phone || null
        }, { filters: [{ column: 'id', value: id }], returning: 'id,full_name,email,phone', single: true })
          .then(result => result.data);
      }
    },
    confirm(message) { confirmations.push(message); return true; },
    MTProfileRecords: {
      renderDetails(mount, id) { profileCalls.push({ type: 'details', mount, id }); },
      renderRequirements(mount, id) { profileCalls.push({ type: 'requirements', mount, id }); }
    }
  };
  const context = {
    window, document, location: { hash: '' }, console: { error() {} },
    setTimeout() { return 1; }, clearTimeout() {},
    FormData: class {
      constructor(form) { this.fields = form.fields; }
      forEach(fn) { Object.entries(this.fields).forEach(([key, value]) => fn(value, key)); }
    }
  };
  if (now) {
    context.Date = class extends Date {
      constructor(...args) { super(...(args.length ? args : [now])); }
    };
  }
  const marker = "  if (document.readyState === 'loading')";
  assert.ok(source.includes(marker));
  const instrumented = source.replace(marker, `  window.__test = {
    init: init, load: loadLiveAts, loadPersonnel: loadProduction, history: loadAtsHistory, submit: productionAtsSubmit,
    submitProduction: productionSubmit, personnelSubmit: productionPersonnelSubmit, render: render, input: onInput, change: onChange,
    open: openDialog, click: productionClick, status: updatePersonnelStatus, drop: onDrop,
    setSection: function (value) { activeSection = value; },
    getState: function () { return liveAts; }, getProduction: function () { return production; }
  };\n${marker}`);
  vm.runInNewContext(instrumented, context, { filename: 'manpower-ats.js' });
  window.__test.init();
  window.__test.setSection('ats');
  return {
    api: window.__test, page, user, rows, calls, notices, listeners, profileCalls, profileMounts, confirmations, window, service,
    fail(value, message = '') { failure = value; failureMessage = message; },
    hold(promise) { gate = promise; }
  };
}

function form(type, fields, id = '') {
  const submit = { disabled: false, textContent: 'Submit', dataset: {}, isConnected: true };
  return {
    dataset: { prodForm: type, id }, fields, submit,
    isConnected: true,
    querySelector() { return submit; }
  };
}

function submit(api, target) {
  return api.submit({ preventDefault() {} }, target);
}

test('only active Management and HR roles can load production ATS', async () => {
  for (const role of ['management', 'hr_admin', 'hr_intern', 'oic', 'independent_contractor', 'intern']) {
    const h = harness(role);
    const loaded = await h.api.load();
    assert.equal(loaded, ['management', 'hr_admin', 'hr_intern'].includes(role), role);
    assert.equal(h.calls.some(call => call.table === 'ats_applications'), loaded, role);
  }
  const inactive = harness();
  inactive.user.status = 'suspended';
  assert.equal(await inactive.api.load(), false);
  assert.equal(inactive.calls.length, 0);
});

test('create, transition, note and history use RPCs and refresh without table writes', async () => {
  const h = harness();
  assert.equal(await h.api.load(), true);
  assert.match(h.page.innerHTML, /No ATS applications found/);
  h.api.open('prod-ats-create', '');
  assert.match(h.page.innerHTML, /name="applicant_name"[^>]*list="ma-applicants"/);
  assert.match(h.page.innerHTML, /Applicant One · person@example\.invalid/);
  assert.match(h.page.innerHTML, /name="note"[^>]*style="resize:none"/);
  await submit(h.api, form('ats-create', { applicant_name: 'Applicant One · person@example.invalid', requisition_id: 'req-1', note: 'Initial' }));
  assert.equal(h.calls.find(call => call.kind === 'rpc').name, 'ats_create_application');
  assert.equal(h.calls.find(call => call.kind === 'rpc').args.p_applicant_id, 'applicant-1');
  assert.equal(h.api.getState().applications.length, 1);
  assert.match(h.page.innerHTML, /Applicant One/);
  const afterApplicationReload = harness('hr_admin', undefined, h.rows);
  assert.equal(await afterApplicationReload.api.load(), true);
  assert.equal(afterApplicationReload.api.getState().applications[0].applicant_id, 'applicant-1');
  assert.equal(afterApplicationReload.api.getState().applications[0].requisition_id, 'req-1');

  h.api.open('prod-ats-detail', 'application-1');
  assert.equal(await h.api.history('application-1'), true);
  assert.match(h.page.innerHTML, /Application created/);
  assert.doesNotMatch(h.page.innerHTML, /data-prod-form="ats-note"/);
  assert.match(h.page.innerHTML, /name="note"[^>]*style="resize:none"/);
  await submit(h.api, form('ats-transition', { stage: 'offer', note: 'Offer sent' }, 'application-1'));
  assert.equal(h.api.getState().applications[0].stage, 'offer');
  assert.match(h.page.innerHTML, /Offer sent/);
  await submit(h.api, form('ats-note', { note: '<script>unsafe</script>' }, 'application-1'));
  assert.match(h.page.innerHTML, /&lt;script&gt;unsafe&lt;\/script&gt;/);
  assert.doesNotMatch(h.page.innerHTML, /<script>unsafe<\/script>/);
  const afterStageReload = harness('hr_admin', undefined, h.rows);
  assert.equal(await afterStageReload.api.load(), true);
  assert.equal(afterStageReload.api.getState().applications[0].stage, 'offer');
  const operations = h.calls.filter(call => call.kind === 'rpc');
  assert.deepEqual(operations.map(call => call.name), ['ats_create_application', 'ats_transition_application', 'ats_add_note']);
  assert.equal(operations[1].args.p_new_stage, 'offer');
  assert.equal(operations[2].args.p_application_id, 'application-1');
  assert.ok(h.calls.filter(call => call.table === 'ats_application_history').length >= 3);
});

test('ATS create and stage changes are not reported as successful without fresh persistence confirmation', async () => {
  const createHarness = harness('hr_admin', undefined, undefined, { persistCreatedApplication: false });
  await createHarness.api.load();
  await submit(createHarness.api, form('ats-create', {
    applicant_name: 'Applicant One · person@example.invalid', requisition_id: 'req-1'
  }));
  assert.equal(createHarness.rows.ats_applications.length, 0);
  assert.match(createHarness.notices.manpowerAtsNotice.textContent, /fresh retrieval did not confirm the change/);
  assert.doesNotMatch(createHarness.notices.manpowerAtsNotice.textContent, /ATS application created/);

  const stageHarness = harness('hr_admin', undefined, undefined, { persistTransition: false });
  stageHarness.rows.ats_applications.push({
    id: 'application-1', applicant_id: 'applicant-1', requisition_id: 'req-1',
    stage: 'new', created_at: '2026-01-01'
  });
  await stageHarness.api.load();
  stageHarness.api.open('prod-ats-detail', 'application-1');
  await stageHarness.api.history('application-1');
  await submit(stageHarness.api, form('ats-transition', { stage: 'interview' }, 'application-1'));
  assert.equal(stageHarness.rows.ats_applications[0].stage, 'new');
  assert.match(stageHarness.notices.manpowerAtsNotice.textContent, /fresh retrieval did not confirm the change/);
  assert.doesNotMatch(stageHarness.notices.manpowerAtsNotice.textContent, /ATS stage updated/);
});

test('production ATS can edit applicant details and persist a stable requisition relationship', async () => {
  const h = harness('hr_admin');
  h.rows.ats_applications.push({
    id: 'application-1', applicant_id: 'applicant-1', requisition_id: 'req-1',
    stage: 'interview', created_at: '2026-01-01', updated_at: '2026-01-02'
  });
  h.rows.manpower_records.push({
    id: 'req-2', position: 'Analyst', department_id: 'dept-1', headcount: 1,
    status: 'open', approval_status: 'approved'
  });
  await h.api.load();
  h.api.open('prod-ats-detail', 'application-1');
  await h.api.history('application-1');
  assert.match(h.page.innerHTML, /Applicant name/);
  assert.match(h.page.innerHTML, /Update requisition/);

  await submit(h.api, form('ats-applicant-update', {
    full_name: 'Applicant Updated', email: 'updated@example.invalid', phone: '67890'
  }, 'applicant-1'));
  assert.equal(h.rows.applicants[0].full_name, 'Applicant Updated');
  assert.equal(h.api.getState().applicants[0].id, 'applicant-1');
  assert.equal(h.api.getState().applicants[0].email, 'updated@example.invalid');

  await submit(h.api, form('ats-requisition', { requisition_id: 'req-2' }, 'application-1'));
  assert.equal(h.rows.ats_applications[0].requisition_id, 'req-2');
  assert.equal(h.api.getState().applications[0].id, 'application-1');
  assert.equal(h.api.getState().applications[0].requisition_id, 'req-2');
  assert.ok(h.calls.some(call => call.kind === 'update' && call.table === 'ats_applications'));
  const afterApplicantEditReload = harness('management', undefined, h.rows);
  assert.equal(await afterApplicantEditReload.api.load(), true);
  assert.equal(afterApplicantEditReload.api.getState().applicants[0].full_name, 'Applicant Updated');
  assert.equal(afterApplicantEditReload.api.getState().applicants[0].email, 'updated@example.invalid');
  assert.equal(afterApplicantEditReload.api.getState().applicants[0].phone, '67890');
  assert.equal(afterApplicantEditReload.api.getState().applications[0].requisition_id, 'req-2');
});

test('HR Intern cannot edit applicant contact details', async () => {
  const h = harness('hr_intern');
  h.rows.ats_applications.push({
    id: 'application-1', applicant_id: 'applicant-1', requisition_id: 'req-1',
    stage: 'interview', created_at: '2026-01-01'
  });
  await h.api.load();
  await h.api.history('application-1');
  await submit(h.api, form('ats-applicant-update', {
    full_name: 'Unauthorized Update', email: 'changed@example.invalid', phone: '67890'
  }, 'applicant-1'));
  assert.equal(h.rows.applicants[0].full_name, 'Applicant One');
  assert.equal(h.calls.some(call => call.kind === 'update' && call.table === 'applicants'), false);
});

test('production requisition edits persist all supported fields with or without an updated timestamp', async () => {
  const h = harness('hr_admin');
  const requisition = h.rows.manpower_records[0];
  requisition.created_at = '2026-01-02T00:00:00.000Z';
  requisition.updated_at = null;
  h.rows.departments.push({ id: 'dept-2', name: 'Product', active: true });
  await h.api.loadPersonnel();
  h.api.setSection('requisitions');
  h.api.render();

  const submit = {
    disabled: false,
    isConnected: true
  };
  const formTarget = {
    dataset: { id: requisition.id },
    fields: {
      position: 'Senior Developer',
      department_id: 'dept-2',
      headcount: '3',
      status: 'filled',
      approval_status: 'approved'
    },
    querySelector() { return submit; }
  };
  const event = {
    preventDefault() {},
    target: {
      closest(selector) {
        return selector === 'form[data-prod-form="requisition"]' ? formTarget : null;
      }
    }
  };
  await h.api.submitProduction(event);

  const update = h.calls.find(call => call.kind === 'update' && call.table === 'manpower_records');
  assert.ok(update);
  assert.deepEqual(JSON.parse(JSON.stringify(update.options.filters)), [{ column: 'id', value: 'req-1' }]);
  assert.equal(update.values.position, 'Senior Developer');
  assert.equal(update.values.department_id, 'dept-2');
  assert.equal(update.values.headcount, 3);
  assert.equal(update.values.status, 'filled');
  assert.equal(update.values.approval_status, 'approved');
  assert.ok(!isNaN(Date.parse(update.values.updated_at)));
  assert.equal(h.rows.manpower_records[0].created_at, '2026-01-02T00:00:00.000Z');
  assert.equal(h.rows.manpower_records[0].headcount, 3);
  assert.match(h.notices.manpowerAtsNotice.textContent, /Requisition updated/);

  const afterReload = harness('management', undefined, h.rows);
  assert.equal(await afterReload.api.loadPersonnel(), true);
  assert.equal(afterReload.api.getProduction().requisitions[0].position, 'Senior Developer');
  assert.equal(afterReload.api.getProduction().requisitions[0].department_id, 'dept-2');
  assert.equal(afterReload.api.getProduction().requisitions[0].headcount, 3);
  assert.equal(afterReload.api.getProduction().requisitions[0].status, 'filled');
  assert.equal(afterReload.api.getProduction().requisitions[0].approval_status, 'approved');
});

test('ATS assignment rejects duplicate active applications and capacity overflow', async () => {
  const h = harness();
  h.rows.ats_applications.push({ id: 'application-1', applicant_id: 'applicant-1', requisition_id: 'req-1', stage: 'screening' });
  await h.api.load();
  h.api.open('prod-ats-create', '');
  await submit(h.api, form('ats-create', {
    applicant_name: 'Applicant One · person@example.invalid', requisition_id: 'req-1'
  }));
  assert.equal(h.calls.filter(call => call.name === 'ats_create_application').length, 0);
  assert.match(h.notices.manpowerAtsNotice.textContent, /already has an active application/);

  h.rows.ats_applications.push({ id: 'application-2', applicant_id: 'another-applicant', requisition_id: 'req-1', stage: 'hired' });
  h.rows.applicants.push({ id: 'applicant-2', full_name: 'Applicant Two', email: 'two@example.invalid' });
  await h.api.load();
  h.api.open('prod-ats-create', '');
  await submit(h.api, form('ats-create', {
    applicant_name: 'Applicant Two · two@example.invalid', requisition_id: 'req-1'
  }));
  assert.equal(h.calls.filter(call => call.name === 'ats_create_application').length, 0);
  assert.match(h.notices.manpowerAtsNotice.textContent, /Choose an available applicant and requisition/);
});

test('terminal stages cannot transition; rejected applications permit a new application', async () => {
  for (const stage of ['hired', 'rejected', 'withdrawn']) {
    const h = harness();
    h.rows.ats_applications.push({ id: 'application-1', applicant_id: 'applicant-1', requisition_id: 'req-1', stage, created_at: '2026-01-01' });
    await h.api.load();
    h.api.open('prod-ats-detail', 'application-1');
    await h.api.history('application-1');
    assert.match(h.page.innerHTML, /stage is terminal/);
    assert.doesNotMatch(h.page.innerHTML, /data-prod-form="ats-transition"/);
    submit(h.api, form('ats-transition', { stage: 'new', note: '' }, 'application-1'));
    assert.equal(h.calls.filter(call => call.kind === 'rpc').length, 0);
    if (stage === 'rejected') {
      await submit(h.api, form('ats-create', { applicant_name: 'Applicant One · person@example.invalid', requisition_id: 'req-1', note: '' }));
      assert.equal(h.calls.filter(call => call.kind === 'rpc')[0].name, 'ats_create_application');
    }
  }
});

test('read and RPC failures are visible and do not fabricate success', async () => {
  const h = harness();
  h.fail('ats_applications');
  assert.equal(await h.api.load(), false);
  assert.match(h.page.innerHTML, /Synthetic read failure/);
  h.fail('');
  await h.api.load();
  h.fail('ats_create_application');
  const create = form('ats-create', { applicant_name: 'Applicant One · person@example.invalid', requisition_id: 'req-1', note: '' });
  await submit(h.api, create);
  assert.equal(create.submit.disabled, false);
  assert.match(h.notices.manpowerAtsNotice.textContent, /Synthetic RPC failure/);
  assert.equal(h.rows.ats_applications.length, 0);
});

test('ATS applicant text input rejects ambiguous identities and unrelated text', async () => {
  const h = harness();
  h.rows.applicants.push({ id: 'applicant-2', full_name: 'Applicant One', email: 'person@example.invalid' });
  await h.api.load();
  h.api.open('prod-ats-create', '');
  assert.doesNotMatch(h.page.innerHTML, /<option value="Applicant One · person@example\.invalid"/);
  await submit(h.api, form('ats-create', { applicant_name: 'Applicant One · person@example.invalid', requisition_id: 'req-1' }));
  assert.equal(h.calls.filter(call => call.kind === 'rpc').length, 0);
  assert.match(h.notices.manpowerAtsNotice.textContent, /Choose an available applicant/);
});

test('pre-hire stages support forward and backward moves and hired remains terminal', async () => {
  const h = harness();
  h.rows.ats_applications.push({ id: 'application-1', applicant_id: 'applicant-1', requisition_id: 'req-1', stage: 'new', created_at: '2026-01-01' });
  await h.api.load();
  h.api.open('prod-ats-detail', 'application-1');
  await h.api.history('application-1');
  for (const stage of ['assessment', 'screening', 'interview', 'offer', 'new', 'hired']) {
    await submit(h.api, form('ats-transition', { stage, note: '' }, 'application-1'));
    assert.equal(h.api.getState().applications[0].stage, stage);
  }
  assert.equal(h.calls.filter(call => call.name === 'ats_transition_application').length, 6);
  assert.equal(h.rows.personnel.length, 0);
  assert.equal(h.calls.some(call => call.name === 'ats_convert_hired_to_personnel'), false);
  assert.doesNotMatch(h.page.innerHTML, /data-prod-form="ats-transition"/);
  submit(h.api, form('ats-transition', { stage: 'offer', note: '' }, 'application-1'));
  assert.equal(h.calls.filter(call => call.name === 'ats_transition_application').length, 6);
});

test('Kanban drop uses the transition RPC and surfaces rejected transitions', async () => {
  const h = harness();
  h.rows.ats_applications.push({ id: 'application-1', applicant_id: 'applicant-1', requisition_id: 'req-1', stage: 'new', created_at: '2026-01-01' });
  await h.api.load();
  function drop(stage) {
    return h.api.drop({
      target: { closest() { return { dataset: { atsDrop: stage } }; } },
      dataTransfer: { getData() { return 'application-1'; } },
      preventDefault() {}
    });
  }
  await drop('screening');
  assert.equal(h.api.getState().applications[0].stage, 'screening');
  h.fail('ats_transition_application');
  await drop('hired');
  assert.equal(h.api.getState().applications[0].stage, 'screening');
  assert.match(h.notices.manpowerAtsNotice.textContent, /Synthetic RPC failure/);
});

test('an in-flight load cannot restore ATS data after access is revoked', async () => {
  const h = harness();
  let release;
  h.hold(new Promise(resolve => { release = resolve; }));
  const pending = h.api.load();
  assert.match(h.page.innerHTML, /Loading ATS applications/);
  h.user.status = 'suspended';
  h.listeners.forEach(listener => listener({ user: h.user }));
  release();
  assert.equal(await pending, false);
  assert.equal(h.page.innerHTML, '');
  assert.equal(h.api.getState().applications.length, 0);
});

function conversionFields(mode = 'create_new', personnelId = '') {
  return { mode, personnel_id: personnelId, personnel_type: 'intern', department_id: 'dept-1',
    position: 'Developer', effective_start_date: '2026-03-01', notes: 'Conversion note' };
}

function hiredApplication(h, stage = 'hired') {
  h.rows.ats_applications.push({ id: 'hired-1', applicant_id: 'applicant-1', requisition_id: 'req-1', stage, created_at: '2026-01-01' });
}

test('hired conversion creates pending personnel and prevents duplicate conversion', async () => {
  const h = harness();
  hiredApplication(h);
  await h.api.loadPersonnel();
  await h.api.load();
  h.api.open('prod-ats-detail', 'hired-1');
  await h.api.history('hired-1');
  assert.match(h.page.innerHTML, /Convert to Personnel/);
  const trigger = {
    dataset: { action: 'prod-convert', id: 'hired-1' },
    closest(selector) { return selector === '[data-action]' ? this : null; }
  };
  h.api.click({ target: trigger });
  assert.match(h.page.innerHTML, /Applicant One/);
  assert.match(h.page.innerHTML, /12345/);
  await h.api.personnelSubmit({ preventDefault() {} }, form('personnel-convert', conversionFields(), 'hired-1'));
  const operation = h.calls.find(call => call.name === 'ats_convert_hired_to_personnel');
  assert.equal(operation.args.p_mode, 'create_new');
  assert.equal(operation.args.p_personnel_id, null);
  assert.equal(operation.args.p_personnel_type, 'intern');
  assert.equal(h.rows.personnel[0].status, 'pending');
  h.api.setSection('personnel');
  h.api.render();
  assert.match(h.page.innerHTML, /Applicant One/);
  assert.match(h.page.innerHTML, /Pending/);
  h.api.setSection('ats');
  h.api.open('prod-ats-detail', 'hired-1');
  await h.api.history('hired-1');
  assert.match(h.page.innerHTML, /Already converted/);
  assert.doesNotMatch(h.page.innerHTML, /data-action="prod-convert"/);
  h.api.personnelSubmit({ preventDefault() {} }, form('personnel-convert', conversionFields(), 'hired-1'));
  assert.equal(h.calls.filter(call => call.name === 'ats_convert_hired_to_personnel').length, 1);
  h.rows.personnel_assignments[0].effective_end_date = '2026-04-01';
  await h.api.loadPersonnel();
  h.api.open('prod-ats-detail', 'hired-1');
  await h.api.history('hired-1');
  assert.match(h.page.innerHTML, /Already converted/);
});

test('existing-personnel linking passes the selected identity and surfaces backend rejection', async () => {
  const h = harness('hr_admin');
  hiredApplication(h);
  h.rows.personnel.push({ id: 'existing-1', profile_id: null, personnel_type: 'intern', department_id: 'dept-1',
    status: 'active', details: { full_name: 'Existing Intern', email: 'person@example.invalid', ojt_application_id: 'ojt-1' } });
  await h.api.loadPersonnel();
  await h.api.load();
  h.api.open('prod-convert', 'hired-1');
  assert.match(h.page.innerHTML, /Existing Intern/);
  h.fail('ats_convert_hired_to_personnel', 'Applicant email does not match personnel identity.');
  await h.api.personnelSubmit({ preventDefault() {} }, form('personnel-convert', conversionFields('link_existing', 'existing-1'), 'hired-1'));
  assert.match(h.notices.manpowerAtsNotice.textContent, /Applicant email does not match personnel identity/);
  h.fail('');
  await h.api.personnelSubmit({ preventDefault() {} }, form('personnel-convert', conversionFields('link_existing', 'existing-1'), 'hired-1'));
  const operation = h.calls.filter(call => call.name === 'ats_convert_hired_to_personnel').at(-1);
  assert.equal(operation.args.p_personnel_id, 'existing-1');
  assert.equal(operation.args.p_mode, 'link_existing');
  assert.equal(h.rows.personnel[0].status, 'active');
  assert.equal(h.rows.personnel[0].details.ojt_application_id, 'ojt-1');
});

test('conversion mode and personnel search do not discard form data', () => {
  const h = harness();
  const linkFields = { hidden: true };
  const options = [
    { value: '', textContent: 'Select personnel', hidden: false },
    { value: 'a', textContent: 'Alice · alice@example.invalid', hidden: false },
    { value: 'b', textContent: 'Bob · bob@example.invalid', hidden: false }
  ];
  const select = { options, selectedIndex: 1, value: 'a' };
  const formElement = { querySelector(selector) { return selector === '[data-link-existing]' ? linkFields : select; } };
  h.api.change({ target: {
    value: 'link_existing',
    matches(selector) { return selector === 'form[data-prod-form="personnel-convert"] [name="mode"]'; },
    closest() { return formElement; }
  } });
  assert.equal(linkFields.hidden, false);
  h.api.input({ target: {
    value: 'bob',
    matches(selector) { return selector === '[data-personnel-search]'; },
    closest() { return formElement; }
  } });
  assert.equal(options[1].hidden, true);
  assert.equal(options[2].hidden, false);
  assert.equal(select.value, '');
});

test('non-hired applications never offer conversion', async () => {
  for (const stage of ['new', 'offer', 'rejected', 'withdrawn']) {
    const h = harness();
    hiredApplication(h, stage);
    await h.api.loadPersonnel();
    await h.api.load();
    h.api.open('prod-ats-detail', 'hired-1');
    await h.api.history('hired-1');
    assert.doesNotMatch(h.page.innerHTML, /data-action="prod-convert"/);
    h.api.personnelSubmit({ preventDefault() {} }, form('personnel-convert', conversionFields(), 'hired-1'));
    assert.equal(h.calls.filter(call => call.name === 'ats_convert_hired_to_personnel').length, 0);
  }
});

test('inactive departments and invalid dates cannot be submitted', async () => {
  const h = harness();
  hiredApplication(h);
  h.rows.departments.push({ id: 'inactive', name: 'Inactive', active: false });
  await h.api.loadPersonnel();
  await h.api.load();
  h.api.open('prod-convert', 'hired-1');
  assert.doesNotMatch(h.page.innerHTML, /value="inactive"/);
  const invalid = conversionFields();
  invalid.department_id = 'inactive';
  h.api.personnelSubmit({ preventDefault() {} }, form('personnel-convert', invalid, 'hired-1'));
  invalid.department_id = 'dept-1';
  invalid.effective_start_date = '2026-02-31';
  h.api.personnelSubmit({ preventDefault() {} }, form('personnel-convert', invalid, 'hired-1'));
  assert.equal(h.calls.filter(call => call.name === 'ats_convert_hired_to_personnel').length, 0);
});

test('reassignment refreshes separately rendered current and historical assignments', async () => {
  const h = harness('hr_intern');
  h.rows.personnel.push({ id: 'existing-1', profile_id: 'person-profile', personnel_type: 'intern', department_id: 'dept-1',
    status: 'active', details: { full_name: 'Existing Intern', ojt_application_id: 'ojt-1' } });
  h.rows.profiles.push({ id: 'person-profile', full_name: 'Existing Intern', position: 'Legacy position', email: 'person@example.invalid' });
  h.rows.personnel_assignments.push({ id: 'old-assignment', personnel_id: 'existing-1', department_id: 'dept-1',
    position: 'Old position', effective_start_date: '2026-01-01', effective_end_date: null, reason: 'Initial',
    notes: null, ats_application_id: null, assigned_by: 'user-1' });
  await h.api.loadPersonnel();
  h.api.setSection('assignments');
  h.api.render();
  assert.match(h.page.innerHTML, /Current assignments/);
  assert.match(h.page.innerHTML, /Old position/);
  assert.match(h.page.innerHTML, /HR Reviewer/);
  h.api.personnelSubmit({ preventDefault() {} }, form('personnel-reassign', {
    department_id: 'dept-1', position: 'New position', effective_start_date: '2026-03-01', effective_end_date: '2026-04-01', reason: 'Transfer'
  }, 'existing-1'));
  assert.match(h.notices.manpowerAtsNotice.textContent, /End dates cannot be saved/);
  assert.equal(h.calls.filter(call => call.name === 'personnel_reassign').length, 0);
  await h.api.personnelSubmit({ preventDefault() {} }, form('personnel-reassign', {
    department_id: 'dept-1', position: 'New position', effective_start_date: '2026-03-01', reason: 'Transfer', notes: 'Approved'
  }, 'existing-1'));
  const operation = h.calls.find(call => call.name === 'personnel_reassign');
  assert.equal(operation.args.p_reason, 'Transfer');
  assert.equal(operation.args.p_personnel_id, 'existing-1');
  assert.match(h.page.innerHTML, /Historical assignments/);
  assert.match(h.page.innerHTML, /Old position/);
  assert.match(h.page.innerHTML, /New position/);
  assert.equal(h.api.getProduction().assignments.length, 2);
  assert.equal(h.rows.personnel[0].details.ojt_application_id, 'ojt-1');
  h.api.setSection('personnel');
  h.api.render();
  assert.match(h.page.innerHTML, /New position/);
  assert.doesNotMatch(h.page.innerHTML, /Legacy position/);
});

test('assignment labels follow Manila calendar dates while ended assignments remain historical', async () => {
  for (const [now, tomorrowLabel] of [
    ['2026-03-01T15:59:59Z', 'Upcoming'],
    ['2026-03-01T16:00:00Z', 'Current']
  ]) {
    const h = harness('management', now);
    h.rows.personnel.push({ id: 'person-1', profile_id: null, personnel_type: 'employee',
      department_id: 'dept-1', status: 'active', details: { full_name: 'Person One' } });
    h.rows.personnel_assignments.push(
      { id: 'started', personnel_id: 'person-1', department_id: 'dept-1', position: 'Started position',
        effective_start_date: '2026-03-01', effective_end_date: null },
      { id: 'boundary', personnel_id: 'person-1', department_id: 'dept-1', position: 'Boundary position',
        effective_start_date: '2026-03-02', effective_end_date: null },
      { id: 'future', personnel_id: 'person-1', department_id: 'dept-1', position: 'Future position',
        effective_start_date: '2026-03-03', effective_end_date: null },
      { id: 'ended', personnel_id: 'person-1', department_id: 'dept-1', position: 'Ended position',
        effective_start_date: '2026-03-03', effective_end_date: '2026-03-05' }
    );
    const original = JSON.stringify(h.rows.personnel_assignments);
    await h.api.loadPersonnel();
    h.api.setSection('assignments');
    h.api.render();
    function checkAssignmentLabels(markup) {
      const current = markup.split('Current assignments')[1].split('Historical assignments')[0];
      const historical = markup.split('Historical assignments')[1];
      function row(html, position) {
        return html.split('<tr').find(part => part.includes(position)) || '';
      }
      assert.match(row(current, 'Started position'), />Current<\/td>/);
      assert.match(row(current, 'Boundary position'), new RegExp('>' + tomorrowLabel + '<\\/td>'));
      assert.match(row(current, 'Future position'), />Upcoming<\/td>/);
      assert.doesNotMatch(current, /Ended position/);
      assert.match(row(historical, 'Ended position'), />2026-03-05<\/td>/);
      assert.doesNotMatch(row(historical, 'Ended position'), />Upcoming<\/td>|>Current<\/td>/);
    }
    checkAssignmentLabels(h.page.innerHTML);
    h.api.setSection('personnel');
    h.api.open('prod-personnel-detail', 'person-1');
    checkAssignmentLabels(h.page.innerHTML.split('role="dialog"')[1]);
    assert.equal(JSON.stringify(h.rows.personnel_assignments), original);
    assert.equal(h.calls.some(call => call.kind === 'rpc'), false);
  }
});

test('assignment management is restricted to active Management and HR roles', async () => {
  for (const role of ['management', 'hr_admin', 'hr_intern', 'oic', 'independent_contractor', 'intern']) {
    const h = harness(role);
    const allowed = ['management', 'hr_admin', 'hr_intern'].includes(role);
    assert.equal(await h.api.loadPersonnel(), allowed, role);
    assert.equal(h.calls.some(call => call.table === 'personnel_assignments'), allowed, role);
    if (!allowed) {
      h.api.personnelSubmit({ preventDefault() {} }, form('personnel-reassign', {}, 'existing-1'));
      assert.equal(h.calls.some(call => call.kind === 'rpc'), false, role);
    }
  }
});

test('production frontend mounts live manpower ATS and loads its scripts after shared auth/data services', async () => {
  const h = harness('management');
  const target = {
    innerHTML: '',
    appendChild(node) { node.parentNode = this; this.child = node; },
    removeChild(node) { node.parentNode = null; this.child = null; }
  };
  assert.equal(h.window.MTManpowerATS.mount(target), true);
  assert.equal(target.child, h.page);
  assert.doesNotMatch(h.page.className, /hidden/);
  await h.api.loadPersonnel();
  assert.match(h.page.innerHTML, /Current Manpower &amp; ATS/);
  assert.match(appSource, /productionManpowerPage = productionMode && state\.page === "manpower"/);
  assert.match(appSource, /window\.MTManpowerATS\.mount\(manpowerHost\)/);
  assert.match(entrySource, /mt-data-service\.js[\s\S]*manpower-ats\.js[\s\S]*frontend only\/app\.js/);
  h.window.MTManpowerATS.unmount(target);
  assert.equal(target.child, null);
});

function clickPersonnelDetail(h, id) {
  const target = {
    dataset: { action: 'prod-personnel-detail', id },
    closest(selector) { return selector === '[data-action]' ? this : null; }
  };
  h.api.click({ target });
}

function statusButton(id, status) {
  return {
    dataset: { action: 'prod-personnel-status', id, status },
    textContent: 'Change status', disabled: false, isConnected: true,
    closest(selector) { return selector === '[data-action]' ? this : null; }
  };
}

async function statusHarness(status, role = 'management') {
  const h = harness(role);
  h.rows.personnel.push({ id: 'person-1', profile_id: 'profile-1', personnel_type: 'employee',
    department_id: 'dept-1', status, details: { full_name: 'Person One', phone: '12345' } });
  h.rows.profiles.push({ id: 'profile-1', full_name: 'Person One', email: 'person@example.invalid', status: 'pending' });
  await h.api.loadPersonnel();
  h.api.setSection('personnel');
  clickPersonnelDetail(h, 'person-1');
  return h;
}

test('all allowed personnel status transitions confirm, update only status, and refresh list and details', async () => {
  const transitions = [
    ['pending', 'active'], ['pending', 'offboarded'], ['active', 'inactive'],
    ['active', 'offboarded'], ['inactive', 'active'], ['inactive', 'offboarded']
  ];
  for (const [from, to] of transitions) {
    for (const role of ['management', 'hr_admin', 'hr_intern']) {
      const h = await statusHarness(from, role);
      assert.match(h.page.innerHTML, new RegExp('data-status="' + to + '"'));
      const button = statusButton('person-1', to);
      await h.api.click({ target: button });
      assert.equal(h.confirmations.length, 1, `${role}: ${from} to ${to}`);
      assert.match(h.confirmations[0], /does not change the linked account status/);
      const updates = h.calls.filter(call => call.kind === 'update');
      assert.equal(updates.length, 1);
      assert.equal(updates[0].table, 'personnel');
      assert.equal(JSON.stringify(updates[0].values), JSON.stringify({ status: to }));
      assert.equal(JSON.stringify(updates[0].options.filters), JSON.stringify([
        { column: 'id', value: 'person-1' }, { column: 'status', value: from }
      ]));
      assert.equal(updates[0].options.returning, 'id,status');
      assert.equal(updates[0].options.maybeSingle, true);
      assert.equal(h.rows.personnel[0].status, to);
      assert.equal(h.rows.personnel[0].details.phone, '12345');
      assert.equal(h.rows.profiles.find(row => row.id === 'profile-1').status, 'pending');
      assert.ok(h.calls.filter(call => call.table === 'personnel' && call.kind === 'select').length >= 2);
      const [list, details] = h.page.innerHTML.split('role="dialog"');
      assert.match(list, new RegExp('>' + to + '<\\/td>'));
      assert.match(details, new RegExp('>' + to + '<\\/dd>'));
      assert.match(h.notices.manpowerAtsNotice.textContent, /Personnel status updated/);
      assert.equal(h.calls.some(call => call.kind === 'rpc'), false);
    }
  }
});

test('offboarded is terminal and invalid transitions or cancelled confirmations do not update', async () => {
  const terminal = await statusHarness('offboarded');
  assert.match(terminal.page.innerHTML, /Offboarded personnel cannot be reactivated/);
  assert.doesNotMatch(terminal.page.innerHTML, /data-action="prod-personnel-status"/);
  await terminal.api.status(statusButton('person-1', 'active'));
  assert.match(terminal.notices.manpowerAtsNotice.textContent, /transition is not allowed/);
  assert.equal(terminal.calls.filter(call => call.kind === 'update').length, 0);

  const h = await statusHarness('pending');
  await h.api.status(statusButton('person-1', 'inactive'));
  assert.equal(h.confirmations.length, 0);
  assert.equal(h.calls.filter(call => call.kind === 'update').length, 0);
  h.window.confirm = () => false;
  await h.api.click({ target: statusButton('person-1', 'active') });
  assert.equal(h.calls.filter(call => call.kind === 'update').length, 0);
  assert.equal(h.rows.personnel[0].status, 'pending');
});

test('unauthorized or inactive roles cannot view or execute personnel status changes', async () => {
  for (const role of ['oic', 'independent_contractor', 'intern']) {
    const h = await statusHarness('pending');
    h.user.role = role;
    h.listeners.forEach(listener => listener({ user: h.user, initialized: true }));
    h.api.render();
    assert.doesNotMatch(h.page.innerHTML, /data-action="prod-personnel-status"/);
    await h.api.status(statusButton('person-1', 'active'));
    assert.equal(h.calls.filter(call => call.kind === 'update').length, 0, role);
  }
  const inactive = await statusHarness('pending', 'hr_admin');
  inactive.user.status = 'inactive';
  await inactive.api.status(statusButton('person-1', 'active'));
  assert.equal(inactive.calls.filter(call => call.kind === 'update').length, 0);
});

test('status update errors and stale records do not report success', async () => {
  const h = await statusHarness('pending');
  h.fail('update:personnel', 'Permission denied');
  const button = statusButton('person-1', 'active');
  await h.api.click({ target: button });
  assert.match(h.notices.manpowerAtsNotice.textContent, /could not be confirmed.*Permission denied/);
  assert.equal(h.rows.personnel[0].status, 'pending');
  assert.equal(button.disabled, false);
  h.fail('');
  h.rows.personnel[0].status = 'offboarded';
  await h.api.click({ target: statusButton('person-1', 'active') });
  assert.match(h.notices.manpowerAtsNotice.textContent, /changed or is no longer accessible/);
  assert.equal(h.rows.personnel[0].status, 'offboarded');
});

test('status updates cannot start or restore data after the HR session changes', async () => {
  const before = await statusHarness('pending');
  const pending = before.api.click({ target: statusButton('person-1', 'active') });
  before.user.role = 'intern';
  before.listeners.forEach(listener => listener({ user: before.user, initialized: true }));
  await pending;
  assert.equal(before.calls.filter(call => call.kind === 'update').length, 0);
  assert.equal(before.page.innerHTML, '');

  const during = await statusHarness('pending');
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const update = during.service.update;
  during.service.update = (...args) => update(...args).then(result => gate.then(() => result));
  const request = during.api.click({ target: statusButton('person-1', 'active') });
  await Promise.resolve();
  assert.equal(during.calls.filter(call => call.kind === 'update').length, 1);
  during.user.role = 'intern';
  during.listeners.forEach(listener => listener({ user: during.user, initialized: true }));
  release();
  await request;
  assert.equal(during.page.innerHTML, '');
  assert.equal(during.notices.manpowerAtsNotice, undefined);
});

test('a successful status update reports refresh failures without claiming the update failed', async () => {
  const h = await statusHarness('pending');
  const update = h.service.update;
  h.service.update = (...args) => update(...args).then(result => {
    h.fail('personnel');
    return result;
  });
  await h.api.click({ target: statusButton('person-1', 'active') });
  assert.equal(h.rows.personnel[0].status, 'active');
  assert.match(h.notices.manpowerAtsNotice.textContent, /updated, but the latest data could not be loaded/);
  assert.match(h.page.innerHTML, /Could not load manpower data/);
});

test('the separate OJT account activation remains Management-only and uses its eligibility RPC', async () => {
  const moduleSource = fs.readFileSync(path.join(__dirname, '..', 'modules.js'), 'utf8');
  const user = { id: 'manager-1', role: 'management' };
  const calls = [], refreshes = [];
  const elements = {
    activateOjtAccount: { disabled: false },
    editAccount: { disabled: false },
    accountFeedback: { outerHTML: '' }
  };
  let reject = false;
  const window = {
    MTAuth: { getUser: () => user, onAuthStateChange() {} },
    MTDataService: {
      rpc(name, args) {
        calls.push({ name, args });
        return reject ? Promise.reject(new Error('OJT eligibility not met')) : Promise.resolve({ data: null });
      }
    },
    confirm: () => true,
    addEventListener() {}
  };
  const document = { getElementById(id) { return elements[id] || null; } };
  const marker = '/* ---------- wiring ---------- */';
  assert.ok(moduleSource.includes(marker));
  const instrumented = moduleSource.replace(marker, `window.__testOjt = {
    activate: activateOjtAccount,
    setRefresh: function (fn) { liveMasterlist = fn; }
  };\n${marker}`);
  vm.runInNewContext(instrumented, { window, document, console });
  window.__testOjt.setRefresh((...args) => { refreshes.push(args); });
  const profile = { id: 'intern-1', role: 'intern', status: 'pending' };
  await window.__testOjt.activate({}, '', profile);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'activate_ojt_intern_account');
  assert.equal(calls[0].args.target_profile_id, 'intern-1');
  assert.equal(refreshes[0][2].selectedId, 'intern-1');
  user.role = 'hr_admin';
  await window.__testOjt.activate({}, '', profile);
  assert.equal(calls.length, 1);
  user.role = 'management';
  reject = true;
  await window.__testOjt.activate({}, '', profile);
  assert.match(elements.accountFeedback.outerHTML, /OJT eligibility not met/);
  assert.equal(elements.activateOjtAccount.disabled, false);
  await window.__testOjt.activate({}, '', { id: 'intern-2', role: 'intern', status: 'active' });
  assert.equal(calls.length, 2);
});

test('personnel details reuse profile components and display current and historical assignments', async () => {
  const h = harness('hr_admin');
  h.rows.personnel.push({ id: 'person-1', profile_id: 'profile-1', personnel_type: 'employee',
    department_id: 'dept-1', status: 'pending', details: { email: 'person@example.invalid', phone: '555-1234' } });
  h.rows.profiles.push({ id: 'profile-1', full_name: 'Person <One>', email: 'profile@example.invalid', position: 'Old profile position' });
  h.rows.personnel_assignments.push(
    { id: 'current', personnel_id: 'person-1', department_id: 'dept-1', position: 'Current position',
      effective_start_date: '2026-03-01', effective_end_date: null, reason: 'Transfer', assigned_by: 'user-1' },
    { id: 'history', personnel_id: 'person-1', department_id: 'dept-1', position: 'Historical position',
      effective_start_date: '2026-01-01', effective_end_date: '2026-02-28', reason: 'Initial', assigned_by: 'user-1' },
    { id: 'other', personnel_id: 'other-person', department_id: 'dept-1', position: 'Other person position',
      effective_start_date: '2026-01-01', effective_end_date: null, reason: 'Initial', assigned_by: 'user-1' }
  );
  await h.api.loadPersonnel();
  h.api.setSection('personnel');
  h.api.render();
  assert.match(h.page.innerHTML, />Edit<\/button>/);
  clickPersonnelDetail(h, 'person-1');
  assert.match(h.page.innerHTML, /Person &lt;One&gt;/);
  assert.match(h.page.innerHTML, /person@example\.invalid/);
  assert.match(h.page.innerHTML, /555-1234/);
  assert.match(h.page.innerHTML, /employee/);
  assert.match(h.page.innerHTML, /pending/);
  assert.match(h.page.innerHTML, /Engineering/);
  assert.match(h.page.innerHTML, /Current assignments/);
  assert.match(h.page.innerHTML, /Current position/);
  assert.match(h.page.innerHTML, /Historical assignments/);
  assert.match(h.page.innerHTML, /Historical position/);
  assert.doesNotMatch(h.page.innerHTML, /Other person position|Old profile position/);
  assert.deepEqual(h.profileCalls.map(call => [call.type, call.id]), [['details', 'profile-1'], ['requirements', 'profile-1']]);
  assert.equal(h.profileCalls[0].mount, h.profileMounts.details);
  assert.equal(h.profileCalls[1].mount, h.profileMounts.requirements);
  assert.match(h.page.innerHTML, /Personnel status is separate from account status/);
  assert.match(h.page.innerHTML, /data-action="prod-personnel-status"[^>]*data-status="active"/);
  assert.equal(h.calls.some(call => call.kind === 'rpc'), false);
});

test('current manpower position filter selects interns or employees by personnel type', async () => {
  const h = harness('hr_admin');
  h.rows.personnel.push(
    { id: 'i1', profile_id: null, personnel_type: 'intern', department_id: 'dept-1', status: 'active', details: { full_name: 'Intern Person' } },
    { id: 'e1', profile_id: null, personnel_type: 'employee', department_id: 'dept-1', status: 'active', details: { full_name: 'Employee Person' } },
    { id: 'c1', profile_id: null, personnel_type: 'independent_contractor', department_id: 'dept-1', status: 'active', details: { full_name: 'Contractor Person' } }
  );
  await h.api.loadPersonnel();
  h.api.setSection('personnel');
  h.api.render();
  assert.match(h.page.innerHTML, /value="intern"[^>]*>Intern<\/option>/);
  assert.match(h.page.innerHTML, /value="employee"[^>]*>Employee<\/option>/);
  function filter(value) {
    h.api.change({ target: { value, dataset: { prodFilter: 'position' }, matches: selector => selector === '[data-prod-filter]' } });
  }
  filter('intern');
  assert.match(h.page.innerHTML, /Intern Person/);
  assert.doesNotMatch(h.page.innerHTML, /Employee Person|Contractor Person/);
  filter('employee');
  assert.match(h.page.innerHTML, /Employee Person/);
  assert.doesNotMatch(h.page.innerHTML, /Intern Person|Contractor Person/);
  filter('');
  assert.match(h.page.innerHTML, /Intern Person/);
  assert.match(h.page.innerHTML, /Contractor Person/);
});

test('unlinked personnel display available contact information without profile requests', async () => {
  const h = harness();
  h.rows.personnel.push({ id: 'pending-1', profile_id: null, personnel_type: 'intern', department_id: 'dept-1',
    status: 'pending', details: { full_name: 'Pending Person', email: 'pending@example.invalid', phone: '12345' } });
  await h.api.loadPersonnel();
  h.api.setSection('personnel');
  clickPersonnelDetail(h, 'pending-1');
  assert.match(h.page.innerHTML, /Pending Person/);
  assert.match(h.page.innerHTML, /pending@example\.invalid/);
  assert.match(h.page.innerHTML, /12345/);
  assert.match(h.page.innerHTML, /No profile is linked/);
  assert.match(h.page.innerHTML, /No current assignments/);
  assert.match(h.page.innerHTML, /No historical assignments/);
  assert.equal(h.profileCalls.length, 0);
});

test('personnel details are limited to active Management and HR roles', async () => {
  for (const role of ['management', 'hr_admin', 'hr_intern', 'oic', 'independent_contractor', 'intern']) {
    const h = harness(role);
    h.rows.personnel.push({ id: 'person-1', profile_id: null, personnel_type: 'employee',
      department_id: 'dept-1', status: 'active', details: { full_name: 'Person One' } });
    await h.api.loadPersonnel();
    h.api.setSection('personnel');
    clickPersonnelDetail(h, 'person-1');
    const allowed = ['management', 'hr_admin', 'hr_intern'].includes(role);
    assert.equal(h.page.innerHTML.includes('Personnel details'), allowed, role);
  }
  const h = harness('hr_admin');
  h.rows.personnel.push({ id: 'person-1', profile_id: null, personnel_type: 'employee',
    department_id: 'dept-1', status: 'active', details: { full_name: 'Person One' } });
  await h.api.loadPersonnel();
  h.api.setSection('personnel');
  h.user.status = 'inactive';
  clickPersonnelDetail(h, 'person-1');
  assert.doesNotMatch(h.page.innerHTML, /Personnel details/);
});

test('personnel details surface unavailable profile components', async () => {
  const h = harness();
  h.rows.personnel.push({ id: 'person-1', profile_id: 'profile-1', personnel_type: 'employee',
    department_id: 'dept-1', status: 'active', details: {} });
  await h.api.loadPersonnel();
  delete h.window.MTProfileRecords;
  h.api.setSection('personnel');
  clickPersonnelDetail(h, 'person-1');
  assert.match(h.profileMounts.details.innerHTML, /unavailable/);
  assert.match(h.profileMounts.requirements.innerHTML, /unavailable/);
});

test('shared profile components preserve self-edit and HR requirement permissions', async () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'mt-profile-records.js'), 'utf8');
  const user = { id: 'hr-1', role: 'hr_intern', status: 'active' };
  const window = {
    MTAuth: { getUser: () => user, providerName: () => 'supabase' },
    MTDataService: {
      select(table) {
        return Promise.resolve({ data: table === 'profile_details'
          ? { profile_id: 'profile-1', contact_number: '555-1234' }
          : [{ id: 'req-1', profile_id: 'profile-1', title: 'Requirement', requirement_code: 'code', status: 'pending' }] });
      }
    }
  };
  vm.runInNewContext(source, { window });
  function container() {
    const attributes = {};
    const cancel = {}, editor = { open: true };
    const form = {
      resetCount: 0,
      reset() { this.resetCount++; },
      querySelector(selector) { return selector === '[data-profile-details-cancel]' ? cancel : null; }
    };
    return {
      innerHTML: '', isConnected: true, cancel, editor, form,
      setAttribute(name, value) { attributes[name] = value; },
      getAttribute(name) { return attributes[name]; },
      querySelector(selector) {
        if (selector === '[data-mt-profile-details-form]') return form;
        if (selector === '[data-profile-details-editor]') return editor;
        return null;
      }
    };
  }
  const details = container(), requirements = container();
  await window.MTProfileRecords.renderDetails(details, 'profile-1');
  await window.MTProfileRecords.renderRequirements(requirements, 'profile-1');
  assert.match(details.innerHTML, /555-1234/);
  assert.doesNotMatch(details.innerHTML, /data-mt-profile-details-form/);
  assert.match(requirements.innerHTML, /data-mt-requirement-create/);
  assert.match(requirements.innerHTML, /data-mt-requirement-update/);
  user.id = 'profile-1';
  user.role = 'independent_contractor';
  await window.MTProfileRecords.renderDetails(details, 'profile-1');
  await window.MTProfileRecords.renderRequirements(requirements, 'profile-1');
  assert.match(details.innerHTML, /data-mt-profile-details-form/);
  assert.match(details.innerHTML, /<details data-profile-details-editor>/);
  details.cancel.onclick();
  assert.equal(details.form.resetCount, 1);
  assert.equal(details.editor.open, false);
  assert.doesNotMatch(requirements.innerHTML, /data-mt-requirement-create|data-mt-requirement-update/);
  await window.MTProfileRecords.renderDetails(details, 'another-profile');
  assert.match(details.innerHTML, /do not have access/);
});

test('real data service admits both ATS tables', async () => {
  const dataSource = fs.readFileSync(path.join(__dirname, '..', 'mt-data-service.js'), 'utf8');
  let authListener;
  const client = {
    from(table) {
      return { select() { return Promise.resolve({ data: [table], error: null }); } };
    },
    rpc() {}
  };
  const window = { MTAuth: { onAuthStateChange(fn) { authListener = fn; } } };
  vm.runInNewContext(dataSource, { window, console });
  window.MTDataService.registerClient(client);
  authListener({ initialized: true, user: { status: 'active' } });
  for (const table of ['ats_applications', 'ats_application_history', 'personnel_assignments']) {
    const result = await window.MTDataService.select(table);
    assert.equal(result.data[0], table);
  }
  assert.throws(() => window.MTDataService.select('unsupported_table'), /supported Supabase table list/);
});

test('real data service applies personnel update filters and surfaces database errors', async () => {
  const dataSource = fs.readFileSync(path.join(__dirname, '..', 'mt-data-service.js'), 'utf8');
  let authListener, response = { data: { id: 'person-1', status: 'active' }, error: null };
  const operations = [];
  const query = {
    update(values) { operations.push(['update', values]); return this; },
    eq(column, value) { operations.push(['eq', column, value]); return this; },
    select(columns) { operations.push(['select', columns]); return this; },
    maybeSingle() { operations.push(['maybeSingle']); return this; },
    then(resolve, reject) { return Promise.resolve(response).then(resolve, reject); }
  };
  const client = {
    from(table) { operations.push(['from', table]); return query; },
    rpc() {}
  };
  const window = { MTAuth: { onAuthStateChange(fn) { authListener = fn; } } };
  vm.runInNewContext(dataSource, { window, console });
  window.MTDataService.registerClient(client);
  authListener({ initialized: true, user: { status: 'active' } });
  const options = { filters: [{ column: 'id', value: 'person-1' }, { column: 'status', value: 'pending' }],
    returning: 'id,status', maybeSingle: true };
  const result = await window.MTDataService.update('personnel', { status: 'active' }, options);
  assert.equal(result.data.status, 'active');
  assert.deepEqual(operations, [
    ['from', 'personnel'], ['update', { status: 'active' }], ['eq', 'id', 'person-1'],
    ['eq', 'status', 'pending'], ['select', 'id,status'], ['maybeSingle']
  ]);
  response = { data: null, error: { code: '42501', message: 'permission denied' } };
  await assert.rejects(window.MTDataService.update('personnel', { status: 'active' }, options),
    error => error.code === 'PERMISSION_DENIED' && error.message === 'permission denied');
  assert.throws(() => window.MTDataService.update('personnel', { status: 'active' }), /requires at least one filter/);
});
