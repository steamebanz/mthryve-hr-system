const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const calendarSource = fs.readFileSync(path.join(__dirname, '..', 'mt-event-calendar.js'), 'utf8');
const announcementsSource = fs.readFileSync(path.join(__dirname, '..', 'mt-finance-announcements.js'), 'utf8');
const authSource = fs.readFileSync(path.join(__dirname, '..', 'mt-auth.js'), 'utf8');
const accessSource = fs.readFileSync(path.join(__dirname, '..', 'mt-access-control.js'), 'utf8');
const indexSource = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const legacyCloudSource = fs.readFileSync(path.join(__dirname, '..', 'cloud.js'), 'utf8');
const legacyBatchSource = fs.readFileSync(path.join(__dirname, '..', 'mt-batch6.js'), 'utf8');
const legacyFinalSource = fs.readFileSync(path.join(__dirname, '..', 'mt-final.js'), 'utf8');
const legacyPolishSource = fs.readFileSync(path.join(__dirname, '..', 'mt-ui-polish.js'), 'utf8');

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function storageThatMustNotBeUsed() {
  return {
    getItem() { throw new Error('Production features must not read localStorage.'); },
    setItem() { throw new Error('Production features must not write localStorage.'); }
  };
}

function createDocument() {
  return {
    readyState: 'loading',
    addEventListener() {},
    getElementById() { return null; }
  };
}

function createCalendar(role = 'oic', document = createDocument()) {
  const user = { id: 'user-1', role, status: 'active' };
  const window = {
    MTAuth: { providerName: () => 'supabase', getUser: () => user }
  };
  vm.runInNewContext(calendarSource, {
    window,
    document,
    localStorage: storageThatMustNotBeUsed(),
    confirm() { return true; }
  });
  return { window, user, api: window.MTEventCalendar };
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.dataset = {};
    this.children = [];
    this.listeners = {};
    this.parentNode = null;
    this.root = this;
    this.value = '';
    this.type = '';
    this.textContent = '';
    this.classList = {
      hidden: true,
      add() { this.hidden = true; },
      remove() { this.hidden = false; }
    };
  }

  set innerHTML(value) {
    this._innerHTML = value;
    this.children = [];
    if (this.id === 'mtCalendarBody') {
      this.children = [...value.matchAll(/<button[^>]*data-event-id="([^"]+)"/g)].map((match, index) => {
        const button = new FakeElement('event-card-' + index);
        button.tagName = 'BUTTON';
        button.dataset.eventId = match[1];
        button.root = this.root;
        button.parentNode = this;
        return button;
      });
      return;
    }
    const buttons = [...value.matchAll(/<button\b([^>]*)>/g)].map((match, index) => {
      const attributes = match[1];
      const idMatch = attributes.match(/\bid="([^"]+)"/);
      const button = new FakeElement(idMatch ? idMatch[1] : 'button-' + index);
      button.tagName = 'BUTTON';
      const typeMatch = attributes.match(/\btype="([^"]+)"/);
      button.type = typeMatch ? typeMatch[1] : 'button';
      [...attributes.matchAll(/\bdata-([a-z-]+)="([^"]*)"/g)].forEach((dataMatch) => {
        const key = dataMatch[1].replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
        button.dataset[key] = dataMatch[2];
      });
      button.root = this.root;
      button.parentNode = this;
      return button;
    });
    if (this.id === 'mtCalendarBody' || this.id === 'tab-hub-content' ||
        this.id === 'p9AnnouncementRows') this.children = buttons;
    if (this.id === 'p9ModalBody') {
      const formMatch = value.match(/<form\b[^>]*id="([^"]+)"/);
      if (formMatch) {
        const form = new FakeElement(formMatch[1]);
        form.tagName = 'FORM';
        form.root = this.root;
        form.parentNode = this;
        this.children.unshift(form);
        buttons.forEach((button) => {
          button.form = form;
          button.parentNode = form;
          form.children.push(button);
        });
      } else {
        this.children = buttons;
      }
    }
  }

  get innerHTML() {
    return this._innerHTML || '';
  }

  contains(element) {
    return element === this || element.root === this || this.children.some(child => child.contains(element));
  }

  addEventListener(type, handler) {
    (this.listeners[type] || (this.listeners[type] = [])).push(handler);
  }

  closest(selector) {
    if (selector === 'button' && this.tagName === 'BUTTON') return this;
    if (selector === '[data-event-id]' && this.dataset.eventId) return this;
    return null;
  }

  dispatch(type) {
    let result;
    let stopped = false;
    const event = {
      target: this,
      preventDefault() {},
      stopPropagation() { stopped = true; }
    };
    for (let element = this; element && !stopped; element = element.parentNode) {
      (element.listeners[type] || []).forEach(handler => {
        const handlerResult = handler(event);
        if (handlerResult !== undefined) result = handlerResult;
      });
    }
    return result;
  }

  click() {
    if (this.type === 'submit' && this.form && this.form.onsubmit) {
      return this.form.onsubmit({ target: this.form, preventDefault() {} });
    }
    return this.dispatch('click');
  }

  isVisible() {
    for (let element = this; element; element = element.parentNode) {
      if (element.classList.hidden) return false;
    }
    return true;
  }
}

function createCalendarDocument() {
  const ids = [
    'tab-schedule-content', 'mtAddEvent', 'mtPrev', 'mtNext', 'mtToday',
    'mtCalendarSearch', 'mtFilterFrom', 'mtFilterTo', 'mtModalClose',
    'mtEventModal', 'mtModalTitle', 'mtModalSubtitle', 'mtModalBody',
    'mtCalendarBody', 'mtCalendarLabel', 'mtEventForm', 'mtEventTitle',
    'mtEventDescription', 'mtEventStart', 'mtEventEnd', 'mtEventVisibility'
  ];
  const elements = Object.fromEntries(ids.map(id => [id, new FakeElement(id)]));
  const document = {
    readyState: 'loading',
    addEventListener() {},
    querySelectorAll() { return []; },
    getElementById(id) {
      if (['mtEditEvent', 'mtDeleteEventDetails', 'mtDeleteEvent', 'mtEventForm'].includes(id) &&
          !elements.mtModalBody.innerHTML.includes('id="' + id + '"')) return null;
      if (!elements[id] && elements.mtModalBody.innerHTML.includes('id="' + id + '"')) {
        elements[id] = new FakeElement(id);
      }
      return elements[id] || null;
    }
  };
  return { document, elements };
}

function createAnnouncementDocument() {
  const host = new FakeElement('tab-hub-content');
  const rows = new FakeElement('p9AnnouncementRows');
  const main = new FakeElement('main');
  main.classList.hidden = false;
  const modal = new FakeElement('p9Modal');
  modal.parentNode = main;
  modal.root = main;
  main.children.push(modal);
  const modalTitle = new FakeElement('p9ModalTitle');
  const modalSub = new FakeElement('p9ModalSub');
  const modalBody = new FakeElement('p9ModalBody');
  const controlIds = [
    'p9AnnSearch', 'p9AnnAudience', 'p9AnnStatus',
    'p9AnnTitle', 'p9AnnBody', 'p9AnnAudienceEdit', 'p9AnnPublished'
  ];
  const controls = Object.fromEntries(controlIds.map(id => [id, new FakeElement(id)]));
  ['p9AnnSearch', 'p9AnnAudience', 'p9AnnStatus'].forEach(id => {
    controls[id].parentNode = host;
    controls[id].root = host;
  });
  ['p9AnnTitle', 'p9AnnBody', 'p9AnnAudienceEdit', 'p9AnnPublished'].forEach(id => {
    controls[id].parentNode = modalBody;
    controls[id].root = modalBody;
  });
  const document = {
    readyState: 'loading',
    addEventListener() {},
    getElementById(id) {
      if (id === 'tab-hub-content') return host;
      if (id === 'p9Modal') return modal;
      if (id === 'p9ModalTitle') return modalTitle;
      if (id === 'p9ModalSub') return modalSub;
      if (id === 'p9ModalBody') return modalBody;
      if (id === 'p9AnnouncementRows') {
        if (!host.innerHTML.includes('id="p9AnnouncementRows"')) return null;
        if (rows.parentNode !== host) {
          rows.parentNode = host;
          rows.root = host;
          host.children.push(rows);
        }
        return rows;
      }
      if (id === 'p9CreateAnnouncement' || id === 'p9AnnRefresh') {
        return host.children.find(element => element.id === id) || null;
      }
      if (id === 'p9AnnouncementForm') {
        return modalBody.children.find(element => element.id === id) || null;
      }
      if (controlIds.includes(id)) {
        const source = id.startsWith('p9Ann') && ['p9AnnSearch', 'p9AnnAudience', 'p9AnnStatus'].includes(id)
          ? host.innerHTML
          : modalBody.innerHTML;
        return source.includes('id="' + id + '"') ? controls[id] : null;
      }
      return rows.children.find(element => element.id === id) ||
        host.children.find(element => element.id === id) ||
        modalBody.children.find(element => element.id === id) || null;
    }
  };
  return { document, host, rows, main, modal, modalTitle, modalSub, modalBody, controls };
}

function createAnnouncements(role = 'management', document = createDocument()) {
  const user = { id: 'user-1', role, status: 'active' };
  const window = {
    MTAuth: { providerName: () => 'supabase', getUser: () => user }
  };
  vm.runInNewContext(announcementsSource, {
    window,
    document,
    localStorage: storageThatMustNotBeUsed(),
    alert() {},
    confirm() { return true; }
  });
  return { window, user, api: window.MTAnnouncements };
}

test('all six roles can reach the announcement hub, with HR-only announcement management', () => {
  const window = {};
  vm.runInNewContext(authSource, { window });
  const roles = ['management', 'hr_admin', 'hr_intern', 'oic', 'independent_contractor', 'intern'];

  for (const role of roles) {
    assert.equal(window.MTAuth.canAccess(role, 'hub'), true, role);
  }
  const { api } = createAnnouncements();
  for (const role of roles) {
    assert.equal(api.canManage(role), ['management', 'hr_admin', 'hr_intern'].includes(role), role);
  }

  assert.match(accessSource, /hub:\s*'#\/announcements'/);
  assert.match(accessSource, /\{\s*id:\s*'hub',\s*label:\s*'Announcements'/);
});

test('legacy announcement and event renderers cannot replace the canonical pages', () => {
  assert.doesNotMatch(indexSource, /MTX\.(?:post|del)|LS\.set\('mt_(?:ann|ev)'/);
  assert.doesNotMatch(legacyCloudSource, /hubUI|from\(['"]announcements['"]\)/);
  assert.doesNotMatch(legacyBatchSource, /renderAnnouncements/);
  assert.doesNotMatch(legacyFinalSource, /ensureEl\('hub'/);
  assert.doesNotMatch(legacyPolishSource, /renderWhatsNew/);
});

test('calendar roles receive only supported visibility choices and ownership actions', () => {
  const { api } = createCalendar();
  const roles = ['management', 'hr_admin', 'hr_intern', 'oic', 'independent_contractor', 'intern'];
  const event = { id: 'event-1', created_by: 'owner-1', visibility: 'private' };

  for (const role of roles) {
    assert.equal(api.canCreate({ id: 'user-1', role }), true, role);
  }
  assert.equal(api.canCreate({ id: 'user-1', role: 'unknown' }), false);
  assert.deepEqual(plain(api.allowedVisibilities({ role: 'management' })), [
    'all', 'management', 'hr', 'oic', 'private'
  ]);
  assert.deepEqual(plain(api.allowedVisibilities({ role: 'oic' })), ['private', 'oic']);
  assert.deepEqual(plain(api.allowedVisibilities({ role: 'intern' })), ['private']);
  assert.equal(api.canEditEvent({ id: 'owner-1', role: 'intern' }, event), true);
  assert.equal(api.canEditEvent({ id: 'other-1', role: 'intern' }, event), false);
  assert.equal(api.canDeleteEvent({ id: 'other-1', role: 'intern' }, event), false);
  assert.equal(api.canEditEvent({ id: 'hr-1', role: 'hr_admin' }, event), true);
});

test('calendar validates dates and persists only verified columns through MTDataService', async () => {
  const { window, user, api } = createCalendar();
  const values = {
    title: 'Planning session',
    description: 'Quarterly planning',
    startsAt: '2026-10-10T09:00:00.000Z',
    endsAt: '2026-10-10T10:00:00.000Z',
    visibility: 'oic'
  };
  const payload = plain(api.buildEventPayload(user, values));
  assert.deepEqual(payload, {
    title: 'Planning session',
    description: 'Quarterly planning',
    starts_at: values.startsAt,
    ends_at: values.endsAt,
    visibility: 'oic'
  });
  assert.throws(() => api.buildEventPayload(user, { ...values, title: ' ' }), /title/);
  assert.throws(() => api.buildEventPayload(user, {
    ...values,
    endsAt: '2026-10-10T08:00:00.000Z'
  }), /earlier than the start/);
  assert.throws(() => api.buildEventPayload(user, { ...values, visibility: 'management' }), /cannot create/);

  const calls = [];
  window.MTDataService = {
    async insert(table, record) {
      calls.push({ operation: 'insert', table, record: plain(record) });
      return { data: { id: 'event-1' }, error: null };
    },
    async update(table, record, options) {
      calls.push({ operation: 'update', table, record: plain(record), options: plain(options) });
      return { data: null, error: null };
    },
    async select() { return { data: [], error: null }; },
    async delete() { return { data: null, error: null }; }
  };

  await api.persistEvent(user, payload, null);
  assert.equal(calls[0].table, 'calendar_events');
  assert.deepEqual(calls[0].record, payload);
  assert.equal(Object.hasOwn(calls[0].record, 'created_by'), false);

  await api.persistEvent(user, payload, { id: 'event-1', created_by: user.id });
  assert.equal(calls[1].table, 'calendar_events');
  assert.deepEqual(calls[1].options.filters, [{ column: 'id', value: 'event-1' }]);
  assert.equal(calls[1].record.updated_at, new Date(calls[1].record.updated_at).toISOString());
  assert.equal(calls[1].record.title, payload.title);
  assert.equal(Object.hasOwn(calls[1].record, 'created_at'), false);
});

test('calendar uses RLS-returned rows and exposes MTDataService failures', async () => {
  const { window, api } = createCalendar();
  const rows = [
    { id: 'own', created_by: 'user-1', title: 'Private', starts_at: '2026-10-10T09:00:00Z', ends_at: null, visibility: 'private' },
    { id: 'visible', created_by: 'user-2', title: 'Open', starts_at: '2026-10-11T09:00:00Z', ends_at: null, visibility: 'all' }
  ];
  let failing = false;
  const calls = [];
  window.MTDataService = {
    async select(table, options) {
      calls.push({ table, options: plain(options) });
      if (failing) throw new Error('RLS denied access');
      return { data: rows, error: null };
    },
    async insert() { return { data: null, error: null }; },
    async update() { return { data: null, error: null }; },
    async delete() { return { data: null, error: null }; }
  };

  const loaded = await api.loadEvents();
  assert.equal(loaded.ok, true);
  assert.equal(calls[0].table, 'calendar_events');
  assert.equal(Object.hasOwn(calls[0].options, 'filters'), false);
  failing = true;
  const failed = await api.loadEvents();
  assert.equal(failed.ok, false);
  assert.match(failed.error, /RLS denied access/);
});

test('clicking a rendered event opens management details, edit, and delete actions', async () => {
  const { document, elements } = createCalendarDocument();
  const { window, user, api } = createCalendar('management', document);
  const start = new Date();
  start.setHours(9, 0, 0, 0);
  const dateKey = [
    start.getFullYear(),
    String(start.getMonth() + 1).padStart(2, '0'),
    String(start.getDate()).padStart(2, '0')
  ].join('-');
  let eventRow = {
    id: 'event-1',
    created_by: 'another-user',
    title: 'Existing event',
    description: 'Open details from this card',
    starts_at: start.toISOString(),
    ends_at: null,
    visibility: 'all'
  };
  const calls = [];
  window.MTDataService = {
    async select(table, options) {
      calls.push({ operation: 'select', table, options: plain(options) });
      return { data: eventRow ? [eventRow] : [], error: null };
    },
    async update(table, values, options) {
      calls.push({ operation: 'update', table, values: plain(values), options: plain(options) });
      eventRow = { ...eventRow, ...values };
      return { data: eventRow, error: null };
    },
    async delete(table, options) {
      calls.push({ operation: 'delete', table, options: plain(options) });
      eventRow = null;
      return { data: null, error: null };
    },
    async insert() { return { data: null, error: null }; }
  };

  assert.equal((await api.loadEvents()).ok, true);
  const calendarBody = elements.mtCalendarBody;
  assert.equal(calendarBody.children.length, 1);
  assert.equal(typeof calendarBody.onclick, 'function');
  let stopped = false;
  calendarBody.onclick({
    target: { closest: () => calendarBody.children[0] },
    stopPropagation() { stopped = true; }
  });

  assert.equal(stopped, true);
  assert.equal(elements.mtModalTitle.textContent, 'Existing event');
  assert.match(elements.mtModalBody.innerHTML, /id="mtEditEvent"/);
  assert.match(elements.mtModalBody.innerHTML, /id="mtDeleteEventDetails"/);

  elements.mtEditEvent.onclick();
  assert.equal(elements.mtModalTitle.textContent, 'Edit Event');
  assert.match(elements.mtModalBody.innerHTML, /id="mtEventForm"/);
  elements.mtEventTitle.value = 'Updated event';
  elements.mtEventDescription.value = 'Updated description';
  elements.mtEventStart.value = dateKey + 'T09:00';
  elements.mtEventEnd.value = '';
  elements.mtEventVisibility.value = 'all';
  await elements.mtEventForm.onsubmit({ preventDefault() {} });
  assert.equal(calls.filter(call => call.operation === 'update').length, 1);
  assert.equal(calls.filter(call => call.operation === 'select').length, 2);

  const updatedCard = calendarBody.children[0];
  calendarBody.onclick({ target: { closest: () => updatedCard }, stopPropagation() {} });
  await elements.mtDeleteEventDetails.onclick();
  assert.equal(calls.filter(call => call.operation === 'delete').length, 1);
  assert.equal(calls.filter(call => call.operation === 'select').length, 3);
  assert.equal(calls.filter(call => call.table === 'calendar_events').length, 5);
  assert.equal(user.role, 'management');
});

test('announcements map validated audiences and published_at draft state to supported schema fields', () => {
  const { api, user } = createAnnouncements();
  assert.deepEqual(plain(api.audiences), ['all', 'management', 'hr', 'oic', 'contractors', 'interns']);
  assert.deepEqual(plain(api.buildPayload(user, {
    title: '  Policy update ',
    body: '  Read the updated policy. ',
    audience: 'hr',
    published_at: null,
    unsupported_status: 'archived'
  })), {
    title: 'Policy update',
    body: 'Read the updated policy.',
    audience: 'hr',
    published_at: null
  });
  assert.equal(api.isPublished({ published_at: null }), false);
  assert.equal(api.isPublished({ published_at: '2026-10-10T12:00:00Z' }), true);
  assert.throws(() => api.buildPayload(user, { title: '', body: 'Body', audience: 'all' }), /required/);
  assert.throws(() => api.buildPayload(user, { title: 'Title', body: ' ', audience: 'all' }), /required/);
  assert.throws(() => api.buildPayload(user, { title: 'Title', body: 'Body', audience: 'everyone' }), /supported/);
  assert.throws(() => api.buildPayload({ id: 'user-1', role: 'oic' }, {
    title: 'Title', body: 'Body', audience: 'all'
  }), /Only HR/);
});

test('announcement creation and editing use supported Supabase fields and HR permissions', async () => {
  const { window, user, api } = createAnnouncements('hr_admin');
  const calls = [];
  window.MTDataService = {
    async insert(table, record) {
      calls.push({ operation: 'insert', table, record: plain(record) });
      return { data: null, error: null };
    },
    async update(table, record, options) {
      calls.push({ operation: 'update', table, record: plain(record), options: plain(options) });
      return { data: null, error: null };
    },
    async select(table) {
      if (table === 'announcements') return { data: [{
        id: 'announcement-1', author_id: 'user-1', title: 'Old', body: 'Old body',
        audience: 'all', published_at: null, created_at: '2026-10-01', updated_at: '2026-10-01'
      }], error: null };
      return { data: [], error: null };
    },
    async delete() { return { data: null, error: null }; }
  };

  const draft = plain(api.buildPayload(user, { title: 'New', body: 'Body', audience: 'interns', published_at: null }));
  await api.persist(user, draft, null);
  assert.equal(calls[0].table, 'announcements');
  assert.deepEqual(calls[0].record, draft);
  assert.equal(Object.hasOwn(calls[0].record, 'author_id'), false);

  await api.refresh();
  const published = plain(api.buildPayload(user, {
    title: 'Updated', body: 'Updated body', audience: 'hr', published_at: '2026-10-11T10:00:00Z'
  }));
  await api.persist(user, published, { id: 'announcement-1' });
  assert.equal(calls[1].table, 'announcements');
  assert.deepEqual(calls[1].options.filters, [{ column: 'id', value: 'announcement-1' }]);
  assert.equal(calls[1].record.published_at, '2026-10-11T10:00:00.000Z');
  assert.equal(calls[1].record.updated_at, new Date(calls[1].record.updated_at).toISOString());
  assert.equal(Object.hasOwn(calls[1].record, 'author_id'), false);

  await assert.rejects(api.persist({ id: 'user-2', role: 'oic' }, draft, null), /Only HR/);
});

test('rendered Create Announcement control opens the form for each HR role after rerender', async () => {
  assert.match(announcementsSource, /main\.insertAdjacentHTML\('beforeend','<div id="p9Modal"/);
  assert.doesNotMatch(announcementsSource, /finance\.insertAdjacentHTML\('beforeend','<div id="p9Modal"/);

  for (const role of ['management', 'hr_admin', 'hr_intern']) {
    const dom = createAnnouncementDocument();
    const { window, api } = createAnnouncements(role, dom.document);
    const insertCalls = [];
    window.MTDataService = {
      async select(table) { return { data: [], error: null }; },
      async insert(table, record) {
        insertCalls.push({ table, record: plain(record) });
        return { data: null, error: null };
      },
      async update() { return { data: null, error: null }; },
      async delete() { return { data: null, error: null }; }
    };

    assert.equal((await api.refresh()).ok, true, role);
    const refresh = dom.document.getElementById('p9AnnRefresh');
    assert.ok(refresh, 'Refresh control renders for ' + role);
    await refresh.click();

    const create = dom.document.getElementById('p9CreateAnnouncement');
    assert.ok(create, 'Create control renders for ' + role);
    await create.click();
    assert.equal(dom.modalTitle.textContent, 'Create Announcement', role);
    assert.equal(dom.modal.isVisible(), true, role);
    assert.ok(dom.document.getElementById('p9AnnouncementForm'), role);
    dom.controls.p9AnnTitle.value = 'New announcement';
    dom.controls.p9AnnBody.value = 'Announcement body';
    dom.controls.p9AnnAudienceEdit.value = 'all';
    dom.controls.p9AnnPublished.value = 'draft';
    await dom.modalBody.children[0].children[0].click();
    assert.deepEqual(insertCalls, [{
      table: 'announcements',
      record: {
        title: 'New announcement', body: 'Announcement body',
        audience: 'all', published_at: null
      }
    }], role);
    assert.equal(dom.modal.isVisible(), false, role);
  }
});

test('rendered announcement controls refresh, filter, publish, edit, delete, and acknowledge', async () => {
  const dom = createAnnouncementDocument();
  const { window, user, api } = createAnnouncements('hr_admin', dom.document);
  const records = [
    {
      id: 'draft-1', author_id: 'author-1', title: 'Draft notice', body: 'Draft body',
      audience: 'hr', published_at: null, created_at: '2026-10-10', updated_at: '2026-10-10'
    },
    {
      id: 'published-1', author_id: 'author-2', title: 'Published notice', body: 'Published body',
      audience: 'all', published_at: '2026-10-09T12:00:00Z',
      created_at: '2026-10-09', updated_at: '2026-10-09'
    }
  ];
  const acknowledgements = [];
  const calls = [];
  window.MTDataService = {
    async select(table, options) {
      calls.push({ operation: 'select', table, options: plain(options) });
      if (table === 'announcements') return { data: records.slice(), error: null };
      return {
        data: acknowledgements.filter(item => item.user_id === user.id &&
          (!options.filters.some(filter => filter.column === 'announcement_id') ||
            options.filters.some(filter => filter.column === 'announcement_id' &&
              filter.value === item.announcement_id))),
        error: null
      };
    },
    async insert(table, record) {
      calls.push({ operation: 'insert', table, record: plain(record) });
      if (table === 'announcement_acknowledgements') acknowledgements.push({
        ...record, acknowledged_at: '2026-10-11T12:00:00Z'
      });
      return { data: null, error: null };
    },
    async update(table, values, options) {
      calls.push({ operation: 'update', table, values: plain(values), options: plain(options) });
      Object.assign(records.find(item => item.id === options.filters[0].value), values);
      return { data: null, error: null };
    },
    async delete(table, options) {
      calls.push({ operation: 'delete', table, options: plain(options) });
      const index = records.findIndex(item => item.id === options.filters[0].value);
      if (index >= 0) records.splice(index, 1);
      return { data: null, error: null };
    }
  };

  assert.equal((await api.refresh()).ok, true);
  assert.match(dom.host.innerHTML, /p9-ann-stats/);
  assert.match(dom.host.innerHTML, /aria-label="Refresh announcements"/);
  assert.doesNotMatch(dom.rows.innerHTML, /author-1|author-2|2026-10-09T12:00:00Z/);
  assert.match(dom.rows.innerHTML, /aria-label="Announcement actions"/);
  const selectCount = () => calls.filter(call =>
    call.operation === 'select' && call.table === 'announcements').length;
  const refresh = dom.document.getElementById('p9AnnRefresh');
  const beforeRefresh = selectCount();
  await refresh.click();
  assert.ok(selectCount() > beforeRefresh, 'Refresh reloads announcements');

  dom.controls.p9AnnSearch.value = 'no matching title';
  dom.controls.p9AnnSearch.dispatch('input');
  assert.match(dom.rows.innerHTML, /No announcements match/);
  dom.controls.p9AnnSearch.value = '';
  dom.controls.p9AnnStatus.value = 'Published';
  dom.controls.p9AnnStatus.dispatch('change');
  assert.match(dom.rows.innerHTML, /Published notice/);
  assert.doesNotMatch(dom.rows.innerHTML, /Draft notice/);
  dom.controls.p9AnnStatus.value = '';
  dom.controls.p9AnnStatus.dispatch('change');

  const edit = dom.rows.children.find(button => button.dataset.annEdit === 'draft-1');
  await edit.click();
  assert.equal(dom.modalTitle.textContent, 'Edit Announcement');
  dom.controls.p9AnnTitle.value = 'Now published';
  dom.controls.p9AnnBody.value = 'Updated body';
  dom.controls.p9AnnAudienceEdit.value = 'hr';
  dom.controls.p9AnnPublished.value = 'published';
  const submit = dom.modalBody.children[0].children[0];
  assert.equal(submit.type, 'submit');
  await submit.click();
  const update = calls.find(call => call.operation === 'update');
  assert.equal(update.table, 'announcements');
  assert.equal(update.values.title, 'Now published');
  assert.ok(update.values.published_at, 'Publish uses the actual published_at field');
  assert.ok(selectCount() >= beforeRefresh + 2, 'successful publish refreshes the list');

  const deleteButton = dom.rows.children.find(button => button.dataset.annDelete === 'draft-1');
  await deleteButton.click();
  assert.equal(calls.filter(call => call.operation === 'delete' && call.table === 'announcements').length, 1);
  assert.equal(records.some(item => item.id === 'draft-1'), false);

  const acknowledge = dom.rows.children.find(button => button.dataset.annAck === 'published-1');
  await acknowledge.click();
  const acknowledgementInsert = calls.find(call =>
    call.operation === 'insert' && call.table === 'announcement_acknowledgements');
  assert.deepEqual(acknowledgementInsert.record, {
    announcement_id: 'published-1', user_id: 'user-1'
  });
  assert.match(dom.rows.innerHTML, /Acknowledged/);
});

test('announcement acknowledgement reads only the current user and makes repeated acknowledgements idempotent', async () => {
  const { window, user, api } = createAnnouncements('intern');
  const announcement = {
    id: 'announcement-1', author_id: 'author-1', title: 'Required', body: 'Please read.',
    audience: 'interns', published_at: '2026-10-10T09:00:00Z',
    created_at: '2026-10-10T08:00:00Z', updated_at: '2026-10-10T08:00:00Z'
  };
  const ackRecords = [];
  const calls = [];
  window.MTDataService = {
    async select(table, options) {
      calls.push({ operation: 'select', table, options: plain(options) });
      if (table === 'announcements') return { data: [announcement], error: null };
      return {
        data: ackRecords.filter(record =>
          record.user_id === user.id &&
          (!options.filters.some(filter => filter.column === 'announcement_id') ||
            options.filters.some(filter => filter.column === 'announcement_id' && filter.value === record.announcement_id))),
        error: null
      };
    },
    async insert(table, record) {
      calls.push({ operation: 'insert', table, record: plain(record) });
      ackRecords.push({ ...record, acknowledged_at: '2026-10-10T10:00:00Z' });
      return { data: ackRecords[ackRecords.length - 1], error: null };
    },
    async update() { return { data: null, error: null }; },
    async delete() { return { data: null, error: null }; }
  };

  assert.equal((await api.refresh()).ok, true);
  const first = api.acknowledge(user, announcement.id);
  const concurrent = api.acknowledge(user, announcement.id);
  const results = await Promise.all([first, concurrent]);
  assert.equal(results.length, 2);
  assert.equal(calls.filter(call => call.operation === 'insert').length, 1);
  assert.equal(calls.filter(call => call.table === 'announcement_acknowledgements').every(call =>
    call.operation !== 'select' || call.options.filters.every(filter => filter.column !== 'user_id' || filter.value === user.id)
  ), true);
  assert.equal(results[1].already, false);
  assert.equal((await api.acknowledge(user, announcement.id)).already, true);
  assert.equal(calls.filter(call => call.operation === 'insert').length, 1);
  await assert.rejects(api.acknowledge(user, 'draft-or-hidden'), /visible published/);
});

test('announcement RLS and acknowledgement service failures are surfaced', async () => {
  const { window, user, api } = createAnnouncements();
  const announcement = {
    id: 'announcement-1', author_id: 'author-1', title: 'Required', body: 'Please read.',
    audience: 'all', published_at: '2026-10-10T09:00:00Z',
    created_at: '2026-10-10T08:00:00Z', updated_at: '2026-10-10T08:00:00Z'
  };
  let failAnnouncements = false;
  window.MTDataService = {
    async select(table) {
      if (table === 'announcements') {
        if (failAnnouncements) throw new Error('RLS denied access');
        return { data: [announcement], error: null };
      }
      throw new Error('RLS denied access');
    },
    async insert() { throw new Error('RLS denied insert'); },
    async update() { throw new Error('RLS denied update'); },
    async delete() { throw new Error('RLS denied delete'); }
  };

  const refreshed = await api.refresh();
  assert.equal(refreshed.ok, true);
  assert.match(refreshed.acknowledgementError, /RLS denied access/);
  await assert.rejects(api.loadOwnAcknowledgements(user), /RLS denied access/);
  await assert.rejects(api.acknowledge(user, 'announcement-1'), /RLS denied access/);
  failAnnouncements = true;
  await assert.rejects(api.load(), /RLS denied access/);
});
