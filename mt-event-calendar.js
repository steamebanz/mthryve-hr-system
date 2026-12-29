(function () {
  'use strict';

  var STORAGE_KEY = 'mt_event_calendar_v1';
  var VISIBILITIES = ['all', 'management', 'hr', 'oic', 'private'];
  function pad(n) { return String(n).padStart(2, '0'); }
  var state = {
    status: 'idle',
    events: [],
    selectedDate: todayKey(),
    view: 'month',
    search: '',
    dateFrom: '',
    dateTo: '',
    error: '',
    feedback: ''
  };
  var modalMode = 'create';
  var activeEventId = null;
  var loadSequence = 0;
  var actionPending = false;

  var esc = function (value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  function todayKey() {
    var date = new Date();
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }
  function parseDate(key) {
    var parts = String(key || '').split('-').map(Number);
    return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  }
  function toDateKey(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }
  function addDays(key, days) {
    var date = parseDate(key);
    date.setDate(date.getDate() + days);
    return date;
  }
  function fmtDate(key) {
    return parseDate(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  function fmtTime(value) {
    if (!value) return '';
    var date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  function localDateTime(value) {
    if (!value) return '';
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
      'T' + pad(date.getHours()) + ':' + pad(date.getMinutes());
  }
  function currentUser() {
    return window.MTAuth && typeof window.MTAuth.getUser === 'function' ? window.MTAuth.getUser() : null;
  }
  function currentRole() {
    var user = currentUser();
    return user ? user.role : '';
  }
  function isDemoMode() {
    return !!(window.MTAuth && window.MTAuth.providerName() === 'demo');
  }
  function isHrRole(role) {
    return ['management', 'hr_admin', 'hr_intern'].indexOf(role) !== -1;
  }
  function canManage(role) {
    return isHrRole(role || currentRole());
  }
  function canCreate(user) {
    return !!(user && user.id &&
      ['management', 'hr_admin', 'hr_intern', 'oic', 'independent_contractor', 'intern'].indexOf(user.role) !== -1);
  }
  function canEditEvent(user, event) {
    return !!(user && event && event.id &&
      (isHrRole(user.role) || event.created_by === user.id));
  }
  function canDeleteEvent(user, event) {
    return canEditEvent(user, event);
  }
  function allowedVisibilities(user, existing) {
    if (user && isHrRole(user.role)) return VISIBILITIES.slice();
    var allowed = user && user.role === 'oic' ? ['private', 'oic'] : ['private'];
    if (existing && VISIBILITIES.indexOf(existing.visibility) !== -1 &&
        allowed.indexOf(existing.visibility) === -1) {
      allowed.push(existing.visibility);
    }
    return allowed;
  }
  function validateEvent(values) {
    if (!String(values.title || '').trim()) throw new Error('Enter an event title.');
    if (!values.startsAt) throw new Error('Choose a start date and time.');
    var start = new Date(values.startsAt);
    if (Number.isNaN(start.getTime())) throw new Error('Enter a valid start date and time.');
    if (values.endsAt) {
      var end = new Date(values.endsAt);
      if (Number.isNaN(end.getTime())) throw new Error('Enter a valid end date and time.');
      if (end < start) throw new Error('End date and time must not be earlier than the start.');
    }
  }
  function buildEventPayload(user, values, existing) {
    if (!canCreate(user)) throw new Error('Sign in with an active account to manage events.');
    validateEvent(values);
    var visibility = values.visibility || (isHrRole(user.role) ? 'all' : user.role === 'oic' ? 'oic' : 'private');
    if (VISIBILITIES.indexOf(visibility) === -1 ||
        allowedVisibilities(user, existing).indexOf(visibility) === -1) {
      throw new Error('Your role cannot create an event with that visibility.');
    }
    return {
      title: String(values.title).trim(),
      description: String(values.description || '').trim() || null,
      starts_at: new Date(values.startsAt).toISOString(),
      ends_at: values.endsAt ? new Date(values.endsAt).toISOString() : null,
      visibility: visibility
    };
  }
  function mapEventRow(row) {
    return {
      id: row.id,
      shortId: row.short_id || (window.MTShortIds ? window.MTShortIds.displayId(row, 'event') : 'EVT-' + String(row.id || '').slice(0, 8)),
      created_by: row.created_by,
      title: row.title,
      description: row.description || '',
      starts_at: row.starts_at,
      ends_at: row.ends_at,
      visibility: row.visibility,
      created_at: row.created_at,
      updated_at: row.updated_at,
      startDate: toDateKey(new Date(row.starts_at)),
      startTime: localDateTime(row.starts_at).slice(11),
      endDate: toDateKey(new Date(row.ends_at || row.starts_at)),
      endTime: row.ends_at ? localDateTime(row.ends_at).slice(11) : ''
    };
  }
  function dataService() {
    var service = window.MTDataService;
    if (!service || ['select', 'insert', 'update', 'delete'].some(function (method) {
      return typeof service[method] !== 'function';
    })) {
      throw new Error('The authenticated event data service is unavailable.');
    }
    return service;
  }
  function mapDemoEvent(event) {
    return mapEventRow(event);
  }
  function defaultDemoEvents() {
    var today = todayKey();
    var nextDay = toDateKey(addDays(today, 1));
    var user = currentUser();
    return [
      {
        id: 'DEMO-EVT-1', short_id: 'EVT-0001', created_by: user && user.id || 'demo-management',
        title: 'Company orientation', description: 'Welcome and onboarding session.',
        starts_at: new Date(today + 'T09:00:00').toISOString(),
        ends_at: new Date(today + 'T11:00:00').toISOString(),
        visibility: 'all', created_at: new Date().toISOString(), updated_at: new Date().toISOString()
      },
      {
        id: 'DEMO-EVT-2', short_id: 'EVT-0002', created_by: user && user.id || 'demo-management',
        title: 'Team planning', description: 'Weekly planning meeting.',
        starts_at: new Date(nextDay + 'T13:00:00').toISOString(),
        ends_at: new Date(nextDay + 'T14:00:00').toISOString(),
        visibility: 'management', created_at: new Date().toISOString(), updated_at: new Date().toISOString()
      }
    ];
  }
  function readDemoEvents() {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultDemoEvents();
    var saved = JSON.parse(raw);
    if (!Array.isArray(saved)) throw new Error('Saved demo calendar data is not a list.');
    return saved.map(mapDemoEvent);
  }
  function saveDemoEvents() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.events.map(function (event) {
      return {
        id: event.id,
        created_by: event.created_by,
        title: event.title,
        description: event.description || null,
        starts_at: event.starts_at,
        ends_at: event.ends_at,
        visibility: event.visibility,
        created_at: event.created_at,
        updated_at: event.updated_at
      };
    })));
  }
  async function persistEvent(user, payload, existing) {
    if (existing && !canEditEvent(user, existing)) throw new Error('You cannot edit this event.');
    if (isDemoMode()) {
      var now = new Date().toISOString();
      if (existing) {
        var index = state.events.findIndex(function (event) { return event.id === existing.id; });
        if (index >= 0) state.events[index] = mapEventRow(Object.assign({}, state.events[index], payload, { updated_at: now }));
      } else {
        var eventNumbers = state.events.filter(function (item) { return /^EVT-\d{4}$/.test(item.shortId || item.id || ''); }).length;
        state.events.push(mapEventRow(Object.assign({
          id: 'DEMO-EVT-' + Date.now(),
          short_id: 'EVT-' + String(eventNumbers + 1).padStart(4, '0'),
          created_by: user.id,
          created_at: now,
          updated_at: now
        }, payload)));
      }
      saveDemoEvents();
    } else if (existing) {
      var updateResult = await dataService().update('calendar_events', Object.assign({}, payload, {
        updated_at: new Date().toISOString()
      }), {
        filters: [{ column: 'id', value: existing.id }]
      });
      if (updateResult.error) throw updateResult.error;
    } else {
      var insertResult = await dataService().insert('calendar_events', payload);
      if (insertResult.error) throw insertResult.error;
    }
  }
  async function loadEvents() {
    var user = currentUser();
    var sequence = ++loadSequence;
    state.status = 'loading';
    state.error = '';
    render();
    try {
      var events;
      if (isDemoMode()) {
        events = readDemoEvents();
      } else {
        if (!user || !user.id) throw new Error('Sign in to load calendar events.');
        var result = await dataService().select('calendar_events', {
          columns: 'id,created_by,title,description,starts_at,ends_at,visibility,created_at,updated_at',
          order: { column: 'starts_at', ascending: true }
        });
        events = (result.data || []).map(mapEventRow);
      }
      if (sequence !== loadSequence) return { ok: false, stale: true };
      state.events = events;
      state.status = 'ready';
    } catch (error) {
      if (sequence !== loadSequence) return { ok: false, stale: true };
      state.events = [];
      state.status = 'error';
      state.error = error.message || 'Calendar events could not be loaded.';
    }
    render();
    return { ok: state.status === 'ready', error: state.error };
  }
  function filteredEvents() {
    var search = state.search.trim().toLowerCase();
    return state.events.filter(function (event) {
      if (state.dateFrom && event.endDate < state.dateFrom) return false;
      if (state.dateTo && event.startDate > state.dateTo) return false;
      return !search || (event.title + ' ' + (event.description || '')).toLowerCase().indexOf(search) !== -1;
    });
  }
  function eventsForDate(key) {
    return filteredEvents().filter(function (event) {
      return event.startDate <= key && event.endDate >= key;
    }).sort(function (a, b) { return a.starts_at.localeCompare(b.starts_at); });
  }
  function eventChip(event, compact) {
    return '<button class="mt-event-chip" data-event-id="' + esc(event.id) + '">' +
      (compact ? '' : '<span class="text-[9px] text-slate-500">' + esc(fmtTime(event.starts_at)) +
        (event.ends_at ? ' - ' + esc(fmtTime(event.ends_at)) : '') + '</span>') +
      '<strong>' + esc(event.title) + '</strong>' +
      '<span class="text-[9px] text-slate-500">' + esc(event.visibility) + '</span></button>';
  }
  function renderDay(body) {
    var key = state.selectedDate, events = eventsForDate(key);
    body.innerHTML = events.length ? '<div class="mt-day-list">' + events.map(function (event) {
      return '<button class="mt-day-event text-left" data-event-id="' + esc(event.id) + '">' +
        '<div><span class="text-xs font-black text-slate-800">' + esc(fmtTime(event.starts_at)) +
        '</span><br><span class="text-[10px] text-slate-500">' +
        esc(event.ends_at ? fmtTime(event.ends_at) : 'No end time') + '</span></div>' +
        '<div><strong class="text-sm text-slate-800">' + esc(event.title) + '</strong><p class="text-[11px] text-slate-500">' +
        esc(event.visibility) + '</p></div><div class="text-right text-[10px] text-slate-500">' +
        esc(event.description || '') + '</div></button>';
    }).join('') + '</div>' : '<div class="mt-empty">No events scheduled for ' + esc(fmtDate(key)) + '.</div>';
  }
  function startOfWeek(date) {
    var start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return start;
  }
  function renderWeek(body) {
    var start = startOfWeek(parseDate(state.selectedDate));
    var head = '<div class="mt-calendar-grid week">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (day, i) {
      var date = addDays(toDateKey(start), i);
      return '<div class="mt-calendar-head">' + day + ' ' + date.getDate() + '</div>';
    }).join('') + '</div>';
    var cells = '';
    for (var i = 0; i < 7; i++) {
      var key = toDateKey(addDays(toDateKey(start), i)), events = eventsForDate(key);
      cells += '<div class="mt-calendar-cell ' + (key === todayKey() ? 'today' : '') + '" data-date="' + key + '">' +
        '<button class="mt-calendar-daynum" data-select-date="' + key + '">' + parseDate(key).getDate() + '</button>' +
        events.map(function (event) { return eventChip(event, false); }).join('') +
        (events.length ? '' : '<span class="block mt-3 text-[10px] text-slate-400">No events</span>') + '</div>';
    }
    body.innerHTML = '<div class="mt-week-wrap">' + head + '<div class="mt-calendar-grid week">' + cells + '</div></div>';
  }
  function renderMonth(body) {
    var date = parseDate(state.selectedDate), first = new Date(date.getFullYear(), date.getMonth(), 1);
    var offset = (first.getDay() + 6) % 7;
    var gridStart = new Date(date.getFullYear(), date.getMonth(), 1 - offset), cells = '';
    for (var i = 0; i < 42; i++) {
      var day = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      var key = toDateKey(day), outside = day.getMonth() !== date.getMonth(), events = eventsForDate(key);
      cells += '<div class="mt-calendar-cell ' + (outside ? 'outside ' : '') +
        (key === todayKey() ? 'today' : '') + '" data-date="' + key + '">' +
        '<button class="mt-calendar-daynum" data-select-date="' + key + '">' + day.getDate() + '</button>' +
        events.slice(0, 4).map(function (event) { return eventChip(event, true); }).join('') +
        (events.length > 4 ? '<button class="text-[9px] font-bold text-thryve-700 mt-1" data-select-date="' + key + '">+' +
          (events.length - 4) + ' more</button>' : '') + '</div>';
    }
    body.innerHTML = '<div class="mt-calendar-grid month">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (day) {
      return '<div class="mt-calendar-head">' + day + '</div>';
    }).join('') + '</div><div class="mt-calendar-grid month">' + cells + '</div>';
  }
  function renderYear(body) {
    var year = parseDate(state.selectedDate).getFullYear(), html = '';
    for (var month = 0; month < 12; month++) {
      var first = new Date(year, month, 1), offset = (first.getDay() + 6) % 7;
      var days = new Date(year, month + 1, 0).getDate(), mini = '';
      for (var i = 0; i < 42; i++) {
        if (i < offset || i >= offset + days) {
          mini += '<span class="mt-mini-day outside"></span>';
          continue;
        }
        var day = i - offset + 1, key = toDateKey(new Date(year, month, day));
        mini += '<button class="mt-mini-day ' + (eventsForDate(key).length ? 'has-event' : '') +
          '" data-year-date="' + key + '">' + day + '</button>';
      }
      html += '<div class="mt-calendar-card mt-mini-month p-2"><button class="w-full text-left text-xs font-extrabold text-slate-800 mb-1" data-year-month="' +
        year + '-' + pad(month + 1) + '">' + first.toLocaleDateString('en-US', { month: 'long' }) +
        '</button><div class="mt-mini-grid">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(function (day) {
          return '<span class="mt-mini-head">' + day + '</span>';
        }).join('') + mini + '</div></div>';
    }
    body.innerHTML = '<div class="mt-year-grid">' + html + '</div>';
  }
  function renderSchedule(body) {
    var today = todayKey(), events = filteredEvents().slice().sort(function (a, b) {
      return a.starts_at.localeCompare(b.starts_at);
    }), grouped = {};
    events.forEach(function (event) {
      (grouped[event.startDate] || (grouped[event.startDate] = [])).push(event);
    });
    var keys = Object.keys(grouped).sort();
    body.innerHTML = keys.length ? '<div class="mt-schedule-list">' + keys.map(function (key) {
      var rows = grouped[key].map(function (event) {
        return '<button class="mt-schedule-row text-left" data-event-id="' + esc(event.id) + '">' +
          '<div><strong class="text-slate-800">' + esc(event.title) + '</strong><br><span class="text-[10px] text-slate-500">' +
          esc(event.visibility) + '</span></div><span>' + esc(fmtTime(event.starts_at)) + (event.ends_at ? ' - ' + esc(fmtTime(event.ends_at)) : '') +
          '</span><span>' + esc(event.description || '') + '</span><span></span><span class="' +
          (key < today ? 'text-slate-400' : 'text-thryve-700') + ' text-[10px] font-bold">' +
          (key < today ? 'Past' : 'Upcoming') + '</span></button>';
      }).join('');
      return '<div class="mt-schedule-group"><div class="mt-schedule-group-title">' + esc(fmtDate(key)) + '</div>' + rows + '</div>';
    }).join('') : '<div class="mt-empty">No events match the current search and date filters.</div>';
  }
  function renderCalendar() {
    var body = document.getElementById('mtCalendarBody'), label = document.getElementById('mtCalendarLabel');
    if (!body || !label) return;
    var date = parseDate(state.selectedDate);
    if (state.view === 'day') label.textContent = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    if (state.view === 'week') {
      var start = startOfWeek(date), end = addDays(toDateKey(start), 6);
      label.textContent = fmtDate(toDateKey(start)) + ' - ' + fmtDate(toDateKey(end));
    }
    if (state.view === 'month') label.textContent = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    if (state.view === 'year') label.textContent = String(date.getFullYear());
    if (state.view === 'schedule') label.textContent = 'Upcoming and past events';
    if (state.view === 'day') renderDay(body);
    if (state.view === 'week') renderWeek(body);
    if (state.view === 'month') renderMonth(body);
    if (state.view === 'year') renderYear(body);
    if (state.view === 'schedule') renderSchedule(body);
  }
  function eventForm(existing) {
    var user = currentUser();
    var canEditVisibility = !existing || canManage(user && user.role);
    var options = allowedVisibilities(user, existing).map(function (value) {
      return '<option value="' + value + '"' + (value === (existing ? existing.visibility :
        isHrRole(user && user.role) ? 'all' : user && user.role === 'oic' ? 'oic' : 'private') ? ' selected' : '') +
        '>' + value + '</option>';
    }).join('');
    var initialStart = existing ? localDateTime(existing.starts_at) : state.selectedDate + 'T09:00';
    var initialEnd = existing ? localDateTime(existing.ends_at) : state.selectedDate + 'T10:00';
    return '<form id="mtEventForm"><div class="mt-form-grid">' +
      '<label class="mt-field full">Event Title<input id="mtEventTitle" value="' + esc(existing ? existing.title : '') + '" required></label>' +
      '<label class="mt-field full">Description<textarea id="mtEventDescription">' + esc(existing ? existing.description : '') + '</textarea></label>' +
      '<label class="mt-field">Start Date &amp; Time<input id="mtEventStart" type="datetime-local" value="' + esc(initialStart) + '" required></label>' +
      '<label class="mt-field">End Date &amp; Time<input id="mtEventEnd" type="datetime-local" value="' + esc(initialEnd) + '"></label>' +
      '<label class="mt-field">Visibility<select id="mtEventVisibility"' + (!canEditVisibility ? ' disabled' : '') + '>' + options + '</select></label>' +
      '</div><div class="flex justify-end gap-2 mt-4">' +
      (existing && canDeleteEvent(user, existing) ? '<button type="button" id="mtDeleteEvent" class="mt-calendar-tab text-rose-600">Delete</button>' : '') +
      '<button type="submit" class="mt-calendar-tab active">' + (existing ? 'Save Changes' : 'Create Event') + '</button></div></form>';
  }
  function shellTemplate() {
    var user = currentUser(), eventCount = filteredEvents().length;
    var calendar = '<div class="mt-calendar-shell">' +
      '<div class="mt-calendar-toolbar mb-4"><div><h1 class="text-xl font-extrabold text-slate-900">Event Calendar</h1>' +
      '<p class="text-xs text-slate-500">Events visible to your account.</p></div>' +
      (canCreate(user) ? '<button id="mtAddEvent" class="px-3 py-2 bg-thryve-600 text-white text-xs font-bold rounded-lg"><i class="fa-solid fa-plus mr-1"></i> Add Event</button>' : '') + '</div>' +
      (state.feedback ? '<div class="mt-note" role="status">' + esc(state.feedback) + '</div>' : '') +
      (state.error ? '<div class="mt-note border-rose-200 text-rose-700" role="alert">' + esc(state.error) + '</div>' : '') +
      '<div class="mt-calendar-card p-3 mb-4"><div class="flex items-center justify-between gap-3 flex-wrap">' +
      '<div class="mt-calendar-controls">' + ['day', 'week', 'month', 'year', 'schedule'].map(function (view) {
        return '<button class="mt-view-tab ' + (state.view === view ? 'active' : '') + '" data-view="' + view + '">' +
          view[0].toUpperCase() + view.slice(1) + '</button>';
      }).join('') + '</div></div><div class="mt-calendar-controls mt-3">' +
      '<input id="mtCalendarSearch" class="mt-calendar-select mt-calendar-search" value="' + esc(state.search) + '" placeholder="Search title or description">' +
      '<input id="mtFilterFrom" type="date" class="mt-calendar-select" value="' + esc(state.dateFrom) + '" title="Start date">' +
      '<input id="mtFilterTo" type="date" class="mt-calendar-select" value="' + esc(state.dateTo) + '" title="End date">' +
      '</div></div><div class="mt-calendar-card p-3"><div class="mt-calendar-toolbar mb-3">' +
      '<div class="mt-calendar-controls"><button id="mtPrev" class="mt-calendar-tab" aria-label="Previous"><i class="fa-solid fa-chevron-left"></i></button>' +
      '<button id="mtToday" class="mt-calendar-tab">Today</button><button id="mtNext" class="mt-calendar-tab" aria-label="Next"><i class="fa-solid fa-chevron-right"></i></button></div>' +
      '<div id="mtCalendarLabel" class="text-sm font-extrabold text-slate-800"></div>' +
      '<div class="text-[11px] text-slate-500">' + eventCount + ' events</div></div>' +
      (state.status === 'loading' || state.status === 'idle'
        ? '<div class="mt-empty" role="status">Loading events…</div>'
        : state.status === 'error'
          ? '<div class="mt-empty">Calendar data is unavailable.</div>'
          : '<div id="mtCalendarBody"></div>') + '</div>';
    if (document.getElementById('mtEventModal')) return calendar;
    return calendar;
  }
  function render() {
    var tab = document.getElementById('tab-schedule-content');
    if (!tab) return;
    tab.innerHTML = shellTemplate() + '<div id="mtEventModal" class="mt-modal-backdrop hidden" role="dialog" aria-modal="true">' +
      '<div class="mt-modal"><div class="mt-modal-header"><div><h2 id="mtModalTitle" class="font-extrabold text-sm">Event details</h2>' +
      '<p id="mtModalSubtitle" class="text-[10px] text-slate-500"></p></div><button id="mtModalClose" class="mt-calendar-tab" aria-label="Close">&times;</button></div>' +
      '<div id="mtModalBody" class="mt-modal-body"></div></div></div>';
    wireShell();
    renderCalendar();
  }
  function wireShell() {
    var add = document.getElementById('mtAddEvent');
    if (add) add.onclick = function () { openEditor(null); };
    document.querySelectorAll('[data-view]').forEach(function (button) {
      button.onclick = function () { state.view = button.dataset.view; render(); };
    });
    var prev = document.getElementById('mtPrev'), next = document.getElementById('mtNext');
    if (prev) prev.onclick = function () { navigate(-1); };
    if (next) next.onclick = function () { navigate(1); };
    document.getElementById('mtToday').onclick = function () { state.selectedDate = todayKey(); render(); };
    var search = document.getElementById('mtCalendarSearch');
    search.oninput = function (event) { state.search = event.target.value; renderCalendar(); };
    document.getElementById('mtFilterFrom').onchange = function (event) { state.dateFrom = event.target.value; render(); };
    document.getElementById('mtFilterTo').onchange = function (event) { state.dateTo = event.target.value; render(); };
    document.getElementById('mtModalClose').onclick = closeModal;
    document.getElementById('mtEventModal').onclick = function (event) {
      if (event.target.id === 'mtEventModal') closeModal();
    };
    var calendarBody = document.getElementById('mtCalendarBody');
    if (calendarBody) calendarBody.onclick = function (event) {
      var target = event.target;
      var eventButton = target && typeof target.closest === 'function' ? target.closest('[data-event-id]') : null;
      if (!eventButton || !calendarBody.contains(eventButton)) return;
      event.stopPropagation();
      openDetails(eventButton.dataset.eventId);
    };
    document.querySelectorAll('[data-select-date]').forEach(function (element) {
      element.onclick = function (event) {
        event.stopPropagation(); state.selectedDate = element.dataset.selectDate; state.view = 'day'; render();
      };
    });
    document.querySelectorAll('[data-year-date]').forEach(function (element) {
      element.onclick = function () { state.selectedDate = element.dataset.yearDate; state.view = 'day'; render(); };
    });
    document.querySelectorAll('[data-year-month]').forEach(function (element) {
      element.onclick = function () { state.selectedDate = element.dataset.yearMonth + '-01'; state.view = 'month'; render(); };
    });
  }
  function navigate(direction) {
    var date = parseDate(state.selectedDate);
    if (state.view === 'day') date.setDate(date.getDate() + direction);
    if (state.view === 'week') date.setDate(date.getDate() + 7 * direction);
    if (state.view === 'month') date.setMonth(date.getMonth() + direction);
    if (state.view === 'year') date.setFullYear(date.getFullYear() + direction);
    if (state.view === 'schedule') date.setDate(date.getDate() + 7 * direction);
    state.selectedDate = toDateKey(date);
    render();
  }
  function openModal(body, title, subtitle) {
    document.getElementById('mtModalTitle').textContent = title;
    document.getElementById('mtModalSubtitle').textContent = subtitle || '';
    document.getElementById('mtModalBody').innerHTML = body;
    document.getElementById('mtEventModal').classList.remove('hidden');
  }
  function closeModal() {
    document.getElementById('mtEventModal').classList.add('hidden');
    activeEventId = null;
  }
  function openEditor(event) {
    var user = currentUser();
    if (!canCreate(user) || (event && !canEditEvent(user, event))) return;
    modalMode = event ? 'edit' : 'create';
    activeEventId = event ? event.id : null;
    openModal(eventForm(event), event ? 'Edit Event' : 'Create Event', 'Only fields supported by the event record can be saved.');
    document.getElementById('mtEventForm').onsubmit = function (formEvent) {
      formEvent.preventDefault();
      return saveEvent(event);
    };
    var deleteButton = document.getElementById('mtDeleteEvent');
    if (deleteButton) deleteButton.onclick = function () { return deleteEvent(event.id); };
  }
  function showEventToast(message) {
    var toast = document.createElement('div');
    toast.className = 'mt-toast-bottom-right';
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(function () {
      toast.style.opacity = '0';
      setTimeout(function () { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 220);
    }, 3000);
  }
  async function saveEvent(existing) {
    if (actionPending) return;
    var user = currentUser();
    var values = {
      title: document.getElementById('mtEventTitle').value,
      description: document.getElementById('mtEventDescription').value,
      startsAt: document.getElementById('mtEventStart').value,
      endsAt: document.getElementById('mtEventEnd').value,
      visibility: document.getElementById('mtEventVisibility').value
    };
    var payload;
    try {
      if (existing && !canEditEvent(user, existing)) throw new Error('You cannot edit this event.');
      payload = buildEventPayload(user, values, existing);
    } catch (error) {
      state.feedback = error.message;
      render();
      openEditor(existing);
      return;
    }
    actionPending = true;
    try {
      await persistEvent(user, payload, existing);
      closeModal();
      state.feedback = existing ? 'Event updated.' : 'Event created.';
      if (!existing) showEventToast('Event created successfully.');
      var refreshed = await loadEvents();
      if (!refreshed.ok) state.feedback = (existing ? 'Event updated' : 'Event created') +
        ', but the calendar could not be refreshed: ' + refreshed.error;
      render();
    } catch (error) {
      state.feedback = 'The event was not saved: ' + (error.message || 'The data service failed.');
      render();
    } finally {
      actionPending = false;
    }
  }
  async function deleteEvent(id) {
    if (actionPending || !confirm('Delete this event? This cannot be undone.')) return;
    var user = currentUser();
    var event = state.events.find(function (item) { return item.id === id; });
    if (!event || !canDeleteEvent(user, event)) {
      state.feedback = 'You cannot delete this event.';
      render();
      return;
    }
    actionPending = true;
    try {
      if (isDemoMode()) {
        state.events = state.events.filter(function (item) { return item.id !== id; });
        saveDemoEvents();
      } else {
        var result = await dataService().delete('calendar_events', { filters: [{ column: 'id', value: id }] });
        if (result.error) throw result.error;
      }
      closeModal();
      state.feedback = 'Event deleted.';
      var refreshed = await loadEvents();
      if (!refreshed.ok) state.feedback = 'Event deleted, but the calendar could not be refreshed: ' + refreshed.error;
      render();
    } catch (error) {
      state.feedback = 'The event was not deleted: ' + (error.message || 'The data service failed.');
      render();
    } finally {
      actionPending = false;
    }
  }
  function openDetails(id) {
    var event = state.events.find(function (item) { return item.id === id; });
    if (!event) return;
    var user = currentUser();
    var actions = canEditEvent(user, event)
      ? '<div class="flex justify-end gap-2 mt-4"><button id="mtEditEvent" class="mt-calendar-tab">Edit Event</button>' +
        '<button id="mtDeleteEventDetails" class="mt-calendar-tab text-rose-600">Delete Event</button></div>'
      : '';
    var body = '<dl class="grid grid-cols-[8rem_1fr] gap-y-2 text-xs"><dt class="text-slate-500">Event ID</dt><dd class="font-bold">' +
      esc(event.shortId || event.id) + '</dd><dt class="text-slate-500">Title</dt><dd class="font-bold">' + esc(event.title) +
      '</dd><dt class="text-slate-500">Description</dt><dd>' + esc(event.description || '—') +
      '</dd><dt class="text-slate-500">Starts</dt><dd>' + esc(fmtDate(event.startDate)) + ' ' + esc(fmtTime(event.starts_at)) +
      '</dd><dt class="text-slate-500">Ends</dt><dd>' + esc(event.ends_at ? fmtDate(event.endDate) + ' ' + fmtTime(event.ends_at) : '—') +
      '</dd><dt class="text-slate-500">Visibility</dt><dd>' + esc(event.visibility) +
      '</dd><dt class="text-slate-500">Created By</dt><dd>' + esc(event.created_by || '—') + '</dd></dl>' + actions;
    openModal(body, event.title, 'Event details');
    var editButton = document.getElementById('mtEditEvent');
    if (editButton) editButton.onclick = function () { openEditor(event); };
    var deleteButton = document.getElementById('mtDeleteEventDetails');
    if (deleteButton) deleteButton.onclick = function () { return deleteEvent(event.id); };
  }
  function requestHubApi() {
    return {
      visibilities: VISIBILITIES.slice(),
      isHrRole: isHrRole,
      canCreate: canCreate,
      canEditEvent: canEditEvent,
      canDeleteEvent: canDeleteEvent,
      allowedVisibilities: allowedVisibilities,
      validateEvent: validateEvent,
      buildEventPayload: buildEventPayload,
      persistEvent: persistEvent,
      mapEvent: mapEventRow,
      loadEvents: loadEvents
    };
  }
  window.MTEventCalendar = requestHubApi();

  function boot() {
    var css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'mt-event-calendar.css?v=1';
    document.head.appendChild(css);
    if (document.getElementById('tab-schedule-content')) render();
    var oldSwitch = window.switchTab;
    window.switchTab = function (id) {
      if (typeof oldSwitch === 'function') oldSwitch(id);
      if (id === 'schedule') {
        render();
        loadEvents();
      }
    };
    if (currentUser()) loadEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 600); });
  } else {
    setTimeout(boot, 600);
  }
})();
