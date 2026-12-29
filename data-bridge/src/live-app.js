import { getModule, moduleRegistry } from './module-registry.js';
import { getModuleFields } from './module-review-profile.js';

const config = window.__dataBridgeConfiguration || {};
const pageContent = document.querySelector('#pageContent');
const toastRegion = document.querySelector('#toastRegion');
const sourceDialog = document.querySelector('#sourceDialog');
const sourceForm = document.querySelector('#sourceForm');
const recordDialog = document.querySelector('#recordDialog');
const recordForm = document.querySelector('#recordForm');
const LEGACY_SESSION_KEY = 'mthryve-data-bridge-session-v1';
const pages = {
  overview: ['Overview', 'A controlled view of authenticated inbound migration activity.'],
  sources: ['Sources', 'Manage independent Google Sheets worksheet configurations.'],
  mapping: ['Module mapping', 'Map module review fields without enabling official submission.'],
  review: ['Review & validation', 'Inspect staged rows and correct data inside the Data Bridge.'],
  history: ['Import history', 'Review durable jobs, staging outcomes, and checkpoints.'],
  settings: ['Settings', 'Manage authenticated accounts and service readiness.']
};
const state = {
  session: null,
  user: null,
  role: null,
  accounts: [],
  sources: [],
  jobs: [],
  records: [],
  departments: [],
  mapping: null,
  mappingSourceId: '',
  recordCursor: null,
  recordCursorStack: [],
  processingJobs: new Set(),
  error: null,
  toastTimer: null
};
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const sourceById = id => state.sources.find(source => source.id === id);
const moduleName = id => getModule(id)?.name || 'Unknown module';
const formatDate = value => value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Never';

function showToast(message, kind = 'success') {
  toastRegion.innerHTML = `<div class="toast toast-${kind}">${escapeHtml(message)}</div>`;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => { toastRegion.innerHTML = ''; }, 4500);
}

function saveSession(session) {
  state.session = session;
  state.user = session?.user || null;
}

async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body !== undefined) headers.set('content-type', 'application/json');
  const response = await fetch(`/api/inbound/${path}`, {
    ...options,
    headers,
    body: options.body === undefined || typeof options.body === 'string' ? options.body : JSON.stringify(options.body),
    cache: 'no-store',
    credentials: 'same-origin'
  });
  const result = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('auth/')) saveSession(null);
    const error = new Error(result.error || `The server returned ${response.status}.`);
    error.code = result.code || 'API_ERROR';
    error.status = response.status;
    throw error;
  }
  return result;
}

async function signIn(email, password) {
  const result = await api('auth/login', { method: 'POST', body: { email, password } });
  state.role = result.actor.role;
  saveSession({ user: { id: result.actor.id, email: result.actor.email } });
  await loadWorkspace();
}

async function loadWorkspace() {
  state.error = null;
  try {
    const [workspace, accounts, sources, history, records] = await Promise.all([
      api('workspace'),
      api('accounts?limit=100'),
      api('sources?limit=200'),
      api('history?limit=100'),
      api('records?limit=200')
    ]);
    state.role = workspace.actor?.role || null;
    state.accounts = accounts.accounts || [];
    state.sources = sources.sources || [];
    state.jobs = history.jobs || [];
    state.records = records.records || [];
    state.recordCursor = records.cursor || null;
    state.mappingSourceId = state.mappingSourceId || state.sources.find(source => getModuleFields(source.moduleId).length)?.id || '';
  } catch (error) {
    if (error.status === 401) saveSession(null);
    state.error = error.message;
    throw error;
  }
  render();
}

function setLiveIdentity() {
  const pill = document.querySelector('.live-pill, .demo-pill');
  pill.className = 'live-pill tag tag-green';
  pill.innerHTML = '<span class="environment-dot"></span> LIVE API';
  document.querySelector('.environment-heading').innerHTML = '<span class="environment-dot environment-dot-live"></span>AUTHENTICATED WORKSPACE';
  document.querySelector('.environment-card p').textContent = 'Google reads and staging are server-side. Official submission remains disabled.';
  document.querySelector('.sidebar-footer strong').textContent = 'MThryve account';
  document.querySelector('.sidebar-footer small').textContent = state.user?.email || 'Authenticated';
  document.querySelector('.topbar-user span:last-child').textContent = state.user?.email || 'Authenticated user';
  document.querySelector('.app-footer').textContent = 'MThryve Data Bridge · Live inbound workspace · official submission disabled';
}

function loginView() {
  const message = state.error ? `<div class="notice notice-warning page-notice"><span>!</span><span>${escapeHtml(state.error)}</span></div>` : '';
  return `<section class="panel login-panel"><div class="panel-heading"><div><p class="eyebrow">MTHRYVE AUTHENTICATION</p><h2>Sign in to Data Bridge</h2><p>Use your MThryve account. Credentials are exchanged server-side; access is verified against the active profile and role.</p></div><span class="tag tag-green">Live API</span></div>${message}
    <form id="loginForm" class="form-grid"><label class="form-field full-width">MThryve email<input type="email" name="email" autocomplete="username" required></label><label class="form-field full-width">Password<input type="password" name="password" autocomplete="current-password" required></label><div class="modal-actions full-width"><button class="button button-primary" type="submit">Sign in</button></div></form>
    <p class="table-footnote">Only Management, HR Admin, and HR Intern profiles can use inbound migration. Your password is sent over HTTPS to the Data Bridge server for MThryve authentication and is never stored. Supabase tokens remain encrypted server-side.</p>
  </section>`;
}

function heading(route, action = '') {
  const [title, subtitle] = pages[route] || pages.overview;
  return `<div class="page-heading"><div><p class="eyebrow">MTHRYVE DATA BRIDGE <span>/</span> ${escapeHtml(title.toUpperCase())}</p><h1>${escapeHtml(title)}</h1><p class="page-subtitle">${escapeHtml(subtitle)}</p></div>${action}</div>`;
}

function statusBadge(status) {
  const labels = {
    active: 'Connected', connected: 'Connected', paused: 'Paused', disconnected: 'Disconnected',
    needs_reconnect: 'Reconnect required'
  };
  return `<span class="status-badge status-${escapeHtml(status === 'needs_reconnect' ? 'disconnected' : status)}"><span></span>${labels[status] || escapeHtml(status)}</span>`;
}

function renderOverview() {
  const pending = state.records.filter(record => !['valid', 'imported'].includes(record.status)).length;
  const issues = state.records.filter(record => (record.validationErrors || []).length).length;
  const successful = state.jobs.filter(job => job.status === 'completed').length;
  const activities = state.jobs.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 5);
  return `<section class="metrics-grid" aria-label="Import overview metrics">
    <article class="metric-card"><div class="metric-top"><span class="metric-icon icon-green">▤</span><span class="metric-caption">CONNECTED SOURCES</span></div><strong class="metric-value">${state.sources.filter(source => source.status === 'active').length}</strong><span class="metric-footnote">Independent worksheet configurations</span></article>
    <article class="metric-card"><div class="metric-top"><span class="metric-icon icon-blue">↓</span><span class="metric-caption">PENDING RECORDS</span></div><strong class="metric-value">${pending}</strong><span class="metric-footnote">Staged; none submitted</span></article>
    <article class="metric-card"><div class="metric-top"><span class="metric-icon icon-amber">!</span><span class="metric-caption">VALIDATION ISSUES</span></div><strong class="metric-value">${issues}</strong><span class="metric-footnote">Review needed in Data Bridge</span></article>
    <article class="metric-card"><div class="metric-top"><span class="metric-icon icon-violet">✓</span><span class="metric-caption">COMPLETED FETCHES</span></div><strong class="metric-value">${successful}</strong><span class="metric-footnote">Official MThryve imports: none</span></article>
  </section>
  <section class="pipeline-card"><div class="section-title-row"><div><p class="eyebrow">CONTROLLED DATA FLOW</p><h2>Every record stays reviewable</h2></div><span class="tag tag-green">Inbound only</span></div><div class="pipeline-steps">
    ${[['01', 'Google Sheets', 'Read-only access'], ['02', 'Fetch & stage', 'Durable job'], ['03', 'Normalize', 'Module review profile'], ['04', 'Validate & review', 'Human controlled'], ['05', 'Authorized submit', 'Disabled pending verification'], ['06', 'Import history', 'Durable checkpoints']].map((step, index) => `<div class="pipeline-step"><span class="step-number">${step[0]}</span><strong>${step[1]}</strong><small>${step[2]}</small>${index < 5 ? '<span class="step-connector" aria-hidden="true">→</span>' : ''}</div>`).join('')}
  </div><div class="notice notice-warning"><span aria-hidden="true">!</span><span><strong>Submission disabled for all modules:</strong> review profiles use frontend-observed fields only. Destination schema, authorization, and import workflows are not verified. Nothing is approved or written to MThryve.</span></div></section>
  <div class="content-columns"><section class="panel"><div class="panel-heading"><div><h2>Recent jobs</h2><p>Latest fetch and reconciliation progress</p></div><a class="text-link" href="#/history">View history →</a></div>${activities.length ? `<ul class="activity-list">${activities.map(job => `<li><span class="activity-icon">↓</span><div><strong>${escapeHtml(job.kind)} · ${escapeHtml(job.status)} · ${job.progress?.staged || 0} staged</strong><small>${formatDate(job.updatedAt)}</small></div></li>`).join('')}</ul>` : '<div class="empty-inline">No fetch jobs yet. Add a source and run a backfill.</div>'}</section>
  <section class="panel"><div class="panel-heading"><div><h2>Sources</h2><p>Server-managed Google Sheets connections</p></div><a class="text-link" href="#/sources">Manage →</a></div>${state.sources.length ? `<ul class="compact-source-list">${state.sources.slice(0, 4).map(source => `<li><span class="source-avatar">▤</span><div class="compact-source-info"><strong>${escapeHtml(source.worksheetName)}</strong><small>${escapeHtml(source.spreadsheetName)} · ${escapeHtml(moduleName(source.moduleId))}</small></div>${statusBadge(source.status)}</li>`).join('')}</ul>` : '<div class="empty-inline">No sources configured.</div>'}<button class="button button-secondary button-wide" data-action="add-source">＋ Add worksheet source</button></section></div>`;
}

function renderSources() {
  const action = '<button class="button button-primary" data-action="add-source">＋ Add source</button>';
  if (!state.sources.length) return `${heading('sources', action)}<section class="empty-state"><span class="empty-illustration">▤</span><h2>No worksheet sources yet</h2><p>Connect a Google account, then add a separate configuration for each worksheet and target module.</p><button class="button button-primary" data-action="add-source">＋ Add your first source</button></section>`;
  return `${heading('sources', action)}<section class="panel table-panel"><div class="panel-heading"><div><h2>Worksheet configurations <span class="count-chip">${state.sources.length}</span></h2><p>Each row is independent, even when worksheets share a spreadsheet.</p></div><span class="tag tag-green">Live API</span></div><div class="table-scroll"><table><thead><tr><th>WORKSHEET / SPREADSHEET</th><th>GOOGLE ACCOUNT</th><th>TARGET MODULE</th><th>STATUS</th><th>LAST SUCCESSFUL FETCH</th><th>ACTIONS</th></tr></thead><tbody>${state.sources.map(source => {
    const account = state.accounts.find(item => item.id === source.accountId);
    const needsReconnect = source.status === 'needs_reconnect' || account?.status !== 'connected';
    const toggleAction = needsReconnect ? 'reconnect-source' : source.status === 'active' ? 'pause-source' : 'resume-source';
    const toggleLabel = needsReconnect ? 'Reconnect Google' : source.status === 'active' ? 'Pause' : 'Resume';
    const inactive = source.status !== 'active';
    return `<tr><td><div class="table-primary">${escapeHtml(source.worksheetName)}</div><div class="table-secondary">${escapeHtml(source.spreadsheetName)}</div></td><td>${escapeHtml(account?.email || 'Unavailable')}</td><td>${escapeHtml(moduleName(source.moduleId))}<div class="table-secondary">Review-only; destination contract unverified</div></td><td>${statusBadge(needsReconnect ? 'needs_reconnect' : source.status)}</td><td>${formatDate(source.lastSuccessfulFetch)}</td><td><div class="row-actions"><button class="button button-small button-secondary" data-action="edit-source" data-id="${escapeHtml(source.id)}">Edit</button><button class="button button-small button-quiet" data-action="${toggleAction}" data-id="${escapeHtml(source.id)}">${toggleLabel}</button><button class="button button-small button-quiet" data-action="backfill" data-id="${escapeHtml(source.id)}" ${inactive ? 'disabled' : ''}>Backfill</button><button class="button button-small button-quiet" data-action="poll-source" data-id="${escapeHtml(source.id)}" ${inactive ? 'disabled' : ''}>Poll now</button><button class="button button-small button-quiet button-danger-text" data-action="disconnect-source" data-id="${escapeHtml(source.id)}" ${source.status === 'disconnected' ? 'disabled' : ''}>Disconnect</button></div></td></tr>`;
  }).join('')}</tbody></table></div></section>
  <section class="notice notice-neutral page-notice"><span aria-hidden="true">i</span><span>Google OAuth tokens are encrypted server-side. Data Bridge uses read-only Sheets permissions and does not edit spreadsheet cells.</span></section>`;
}

function renderMapping() {
  const reviewSources = state.sources.filter(source => getModuleFields(source.moduleId).length);
  const selected = sourceById(state.mappingSourceId);
  if (!reviewSources.length) return `${heading('mapping')}<section class="notice notice-warning"><span>!</span><span>No worksheet sources with a registered review profile are configured.</span></section><section class="empty-state"><h2>No review source assigned</h2><p>Create a source and assign it to one of the registered modules to configure field mapping.</p><button class="button button-primary" data-action="add-source">＋ Add source</button></section>`;
  const fieldsForSource = getModuleFields(selected?.moduleId);
  const fields = state.mapping?.fields || {};
  return `${heading('mapping')}<section class="notice notice-warning mapping-notice"><span>!</span><span><strong>Review-only profiles.</strong> Candidate field mappings support staged normalization and in-app correction only. Existing destination schemas and import workflows remain unverified.</span></section>
    <section class="panel mapping-panel"><div class="panel-heading"><div><h2>${escapeHtml(moduleName(selected?.moduleId))} field mapping</h2><p>Mapping versions are saved with staged records for repeatable review.</p></div><label class="form-field">Worksheet source<select id="mappingSourceSelect">${reviewSources.map(source => `<option value="${escapeHtml(source.id)}" ${source.id === state.mappingSourceId ? 'selected' : ''}>${escapeHtml(moduleName(source.moduleId))}: ${escapeHtml(source.worksheetName)} — ${escapeHtml(source.spreadsheetName)}</option>`).join('')}</select></label></div>
    ${selected?.headers?.length ? `<form id="mappingForm"><div class="mapping-fields">${fieldsForSource.map(field => {
      const current = fields[field.id]?.sourceIndex;
      const requiredness = field.required === null ? 'Requiredness unverified' : field.required ? 'Required for OJT review' : 'Optional for OJT review';
      return `<label class="form-field">${escapeHtml(field.label)} <span class="field-note">${requiredness}</span><select name="${escapeHtml(field.id)}"><option value="">Not mapped</option>${selected.headers.map((header, index) => `<option value="${index}" ${Number(current) === index ? 'selected' : ''}>${escapeHtml(header || `Column ${index + 1}`)}</option>`).join('')}</select><span class="field-note">${escapeHtml(field.evidence || 'OJT review field; does not enable destination submission.')}</span></label>`;
    }).join('')}</div><div class="mapping-preview-controls"><label class="form-field">Preview worksheet row<input name="rowNumber" type="number" min="${(selected.headerRowNumber || 1) + 1}" max="20000" value="${(selected.headerRowNumber || 1) + 1}"></label><button class="button button-secondary" type="button" data-action="preview-mapping">Preview normalization</button><button class="button button-primary" type="submit">Save mapping</button></div><div id="mappingPreview"></div></form>` : '<div class="empty-inline">This source has no readable headers. Reconnect or review the worksheet header row before mapping.</div>'}</section>`;
}

function recordIssues(record) {
  const source = sourceById(record.sourceId);
  const moduleFields = getModuleFields(source?.moduleId);
  return (record.validationErrors || []).map(error => {
    const field = moduleFields.find(item => item.id === error.field);
    const label = field?.label || (error.code === 'duplicate_source_key' ? 'Source key' : error.field ? 'Field' : 'Record');
    return { label, message: error.message };
  });
}

function recordStatusPresentation(record) {
  const statuses = {
    valid: ['Valid for review', 'tag-green'],
    'needs-correction': ['Incomplete — correction needed', 'tag-warning'],
    'duplicate-review': ['Duplicate — review required', 'tag-warning'],
    conflict: ['Conflicting source row', 'tag-warning'],
    unresolved: ['Source identity unresolved', 'tag-warning'],
    submitted: ['Submitted', 'tag-green'],
    failed: ['Submission failed', 'tag-warning'],
    'submission-failed': ['Submission failed', 'tag-warning']
  };
  const [label, className] = statuses[record.status] || [record.status, 'tag-neutral'];
  return `<span class="tag ${className}">${escapeHtml(label)}</span>`;
}

function renderReview() {
  const records = state.records.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  if (!records.length) return `${heading('review', '<button class="button button-secondary" data-action="refresh-workspace">↻ Refresh</button>')}<section class="empty-state"><span class="empty-illustration">✓</span><h2>No staged records</h2><p>Run a backfill or scheduled poll from a configured worksheet source.</p><a class="button button-primary" href="#/sources">Manage sources</a></section>`;
  return `${heading('review', '<button class="button button-secondary" data-action="refresh-workspace">↻ Refresh</button>')}<section class="notice notice-neutral review-intro"><span>i</span><span>Corrections are stored in the Data Bridge. This view never writes to Google Sheets or submits to MThryve. Submitted or failed submission states cannot occur until each destination contract is verified.</span></section>
  <div class="review-batch-list">${records.map(record => {
    const source = sourceById(record.sourceId);
    const errors = recordIssues(record);
    const sourceHeaders = record.sourceHeaders?.length ? record.sourceHeaders : source?.headers || [];
    const sourceKeyIndex = Number.isInteger(source?.stableKeyColumnIndex) ? source.stableKeyColumnIndex : -1;
    const sourceKey = record.sourceRecordKey || (sourceKeyIndex >= 0 ? record.sourceRow?.[sourceKeyIndex] : null);
    const latestHeaders = record.latestSourceHeaders?.length ? record.latestSourceHeaders : sourceHeaders;
    const fieldErrors = (record.validationErrors || []).filter(error => error.field);
    const latestSource = record.sourceChanged && Array.isArray(record.latestSourceRow)
      ? `<div class="review-latest-source"><strong>Latest observed source row ${escapeHtml(record.latestSourceRowNumber || '—')}</strong><div class="source-values">${record.latestSourceRow.map((value, index) => `<span><small>${escapeHtml(latestHeaders[index] || `Column ${index + 1}`)}</small>${escapeHtml(value)}</span>`).join('')}</div></div>`
      : '';
    return `<section class="panel review-batch"><div class="review-batch-header"><div><p class="eyebrow">ORIGINAL WORKSHEET ROW ${escapeHtml(record.sourceRowNumber)}</p><h2>${escapeHtml(source?.spreadsheetName || 'Spreadsheet unavailable')} <span class="review-arrow">/</span> ${escapeHtml(source?.worksheetName || 'Worksheet unavailable')} <span class="review-arrow">→</span> ${escapeHtml(moduleName(source?.moduleId))}</h2><p class="review-source-info">Source record key: <strong>${escapeHtml(sourceKey || 'Not configured / unresolved')}</strong> · Last reviewed ${formatDate(record.updatedAt)}</p></div><div class="batch-actions">${recordStatusPresentation(record)}<button class="button button-small button-secondary" data-action="edit-record" data-id="${escapeHtml(record.id)}">Correct values</button>${record.sourceChanged ? `<button class="button button-small button-secondary" data-action="resolve-source" data-id="${escapeHtml(record.id)}" data-resolution="keep-staged">Keep staged</button><button class="button button-small button-secondary" data-action="resolve-source" data-id="${escapeHtml(record.id)}" data-resolution="use-latest-source">Use latest sheet</button>` : ''}<button class="button button-small button-primary" disabled title="Official submission is not verified">Submit</button></div></div>
      <div class="table-scroll"><table class="review-table"><thead><tr><th>ORIGINAL SOURCE VALUES</th><th>NORMALIZED VALUES</th><th>FIELD VALIDATION</th></tr></thead><tbody><tr><td><div class="source-values">${(record.sourceRow || []).map((value, index) => `<span><small>${escapeHtml(sourceHeaders[index] || `Column ${index + 1}`)}</small>${escapeHtml(value)}</span>`).join('')}</div>${latestSource}</td><td><div class="source-values">${Object.entries(record.normalizedValues || {}).map(([key, value]) => `<span><small>${escapeHtml(getModuleFields(source?.moduleId).find(field => field.id === key)?.label || key)}</small>${escapeHtml(value)}</span>`).join('')}</div></td><td>${errors.length ? errors.map(error => `<div class="issue-text"><span aria-hidden="true">!</span><strong>${escapeHtml(error.label)}:</strong> ${escapeHtml(error.message)}</div>`).join('') : '<span class="tag tag-green">No review-profile validation issues</span>'}${record.possibleDuplicate ? '<div class="issue-text">Possible duplicate: confirm identity before review.</div>' : ''}${record.sourceMissing ? '<div class="issue-text">Stable key missing from latest completed worksheet reconciliation.</div>' : ''}</td></tr></tbody></table></div>
      <div class="review-batch-foot"><span>Submission status: <strong>Not submitted</strong>${fieldErrors.length ? ' · Correct field errors before review' : ''}</span><span class="review-block-reason">Destination contract unverified; no destination writes will be made.</span></div></section>`;
  }).join('')}</div>${state.recordCursor ? '<button class="button button-secondary" data-action="next-records">Load more staged records</button>' : ''}`;
}

function renderHistory() {
  const jobs = state.jobs.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return `${heading('history', '<button class="button button-secondary" data-action="refresh-workspace">↻ Refresh</button>')}<section class="panel table-panel"><div class="panel-heading"><div><h2>Fetch and reconciliation jobs <span class="count-chip">${jobs.length}</span></h2><p>Progress checkpoints and retry-safe outcomes. Official import history is not connected.</p></div></div>${jobs.length ? `<div class="table-scroll"><table><thead><tr><th>JOB</th><th>SOURCE</th><th>CREATED / UPDATED</th><th>PROGRESS</th><th>OUTCOME</th><th>ACTIONS</th></tr></thead><tbody>${jobs.map(job => {
    const source = sourceById(job.sourceId);
    const progress = job.progress || {};
    const firstDataRow = (source?.headerRowNumber || 1) + 1;
    const done = (progress.nextRow || firstDataRow) - firstDataRow;
    const total = progress.totalRows ? Math.max(0, progress.totalRows - firstDataRow + 1) : 0;
    const percent = total ? Math.min(100, Math.round(done / total * 100)) : 100;
    const canPause = ['queued', 'running', 'retryable'].includes(job.status);
    const canResume = ['paused', 'retryable'].includes(job.status);
    return `<tr><td><div class="table-primary">${escapeHtml(job.kind)} · ${escapeHtml(job.id.slice(0, 8))}</div><div class="table-secondary">${escapeHtml(job.id)}</div></td><td>${escapeHtml(source?.worksheetName || 'Source unavailable')}</td><td>${formatDate(job.updatedAt)}</td><td>${progress.scanned || 0} scanned · ${progress.staged || 0} staged<div class="table-secondary">${percent}% · ${progress.chunks || 0} chunks</div></td><td><span class="tag ${['completed'].includes(job.status) ? 'tag-green' : ['failed', 'limit-reached'].includes(job.status) ? 'tag-warning' : 'tag-neutral'}">${escapeHtml(job.status)}</span>${job.lastError ? `<div class="table-secondary">${escapeHtml(job.lastError.message)}</div>` : ''}</td><td><div class="row-actions">${canPause ? `<button class="button button-small button-secondary" data-action="pause-job" data-id="${escapeHtml(job.id)}">Pause</button>` : ''}${canResume ? `<button class="button button-small button-secondary" data-action="${job.status === 'paused' ? 'resume-job' : 'retry-job'}" data-id="${escapeHtml(job.id)}">${job.status === 'paused' ? 'Resume' : 'Retry'}</button>` : ''}${['queued', 'running', 'reconciling'].includes(job.status) ? `<button class="button button-small button-secondary" data-action="advance-job" data-id="${escapeHtml(job.id)}">Process next chunk</button>` : ''}</div></td></tr>`;
  }).join('')}</tbody></table></div>` : '<div class="empty-inline table-empty">No fetch jobs yet.</div>'}</section>`;
}

function renderSettings() {
  const configStatus = config.configured ? 'Google, MThryve auth, and encrypted token storage configured' : config.message || 'Google OAuth and server integration require deployment configuration.';
  return `${heading('settings')}<section class="settings-grid">  <article class="panel settings-panel"><div class="panel-heading"><div><h2>Environment</h2><p>Trusted server-side configuration</p></div><span class="tag ${config.configured ? 'tag-green' : 'tag-warning'}">${config.configured ? 'Configured' : 'Partial'}</span></div><dl class="settings-list"><div><dt>Service readiness</dt><dd>${escapeHtml(configStatus)}</dd></div><div><dt>Google Sheets</dt><dd>Read-only server API</dd></div><div><dt>Token storage</dt><dd>Encrypted in isolated Netlify Blobs store</dd></div><div><dt>MThryve authorization</dt><dd>${escapeHtml(state.role || 'Not signed in')}</dd></div><div><dt>Official submission</dt><dd>Disabled pending all destination contract verifications</dd></div></dl></article>
  <article class="panel settings-panel"><div class="panel-heading"><div><h2>Google accounts</h2><p>Each connected account is scoped to this MThryve profile</p></div><button class="button button-small button-primary" data-action="connect-google">＋ Connect Google</button></div>${state.accounts.length ? `<ul class="compact-source-list">${state.accounts.map(account => `<li><span class="source-avatar">G</span><div class="compact-source-info"><strong>${escapeHtml(account.email)}</strong><small>${escapeHtml(account.status)} · ${escapeHtml((account.scopes || []).length)} granted scopes</small></div><button class="button button-small button-quiet button-danger-text" data-action="disconnect-account" data-id="${escapeHtml(account.id)}">Disconnect</button></li>`).join('')}</ul>` : '<div class="empty-inline">No Google accounts connected.</div>'}</article></section>
  <section class="panel settings-panel"><div class="panel-heading"><div><h2>Active session</h2><p>${escapeHtml(state.user?.email || '')} · ${escapeHtml(state.role || '')}</p></div><button class="button button-small button-danger" data-action="sign-out">Sign out</button></div><p class="muted">The Supabase access token stays server-side in encrypted storage. The browser receives only a short-lived HttpOnly session cookie; role and active status are rechecked from the MThryve profile.</p></section>`;
}

const renderers = { overview: renderOverview, sources: renderSources, mapping: renderMapping, review: renderReview, history: renderHistory, settings: renderSettings };

function render() {
  setLiveIdentity();
  const routeName = location.hash.replace(/^#\/?/, '');
  const route = renderers[routeName] ? routeName : 'overview';
  document.querySelectorAll('[data-route]').forEach(link => {
    const selected = link.dataset.route === route;
    link.classList.toggle('nav-active', selected);
    if (selected) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  document.querySelector('#pageBreadcrumb').textContent = pages[route][0];
  document.querySelector('#reviewCount').textContent = String(state.records.filter(record => !['valid', 'imported'].includes(record.status)).length);
  if (!state.session) {
    pageContent.innerHTML = loginView();
    return;
  }
  if (state.error) {
    pageContent.innerHTML = `${heading(route)}<section class="empty-state"><span class="empty-illustration">!</span><h2>Authenticated API unavailable</h2><p>${escapeHtml(state.error)}</p><button class="button button-secondary" data-action="refresh-workspace">Retry API connection</button><button class="button button-quiet" data-action="sign-out">Sign out</button></section>`;
    return;
  }
  pageContent.innerHTML = heading(route) + renderers[route]();
}

function showSourceDialog(source = null) {
  const isEditing = Boolean(source);
  sourceForm.innerHTML = `<div class="modal-heading"><div><p class="eyebrow">WORKSHEET CONFIGURATION</p><h2 id="sourceDialogTitle">${isEditing ? 'Edit source' : 'Add source'}</h2><p class="muted">${isEditing ? 'Update its target, stable key, or polling schedule.' : 'Each worksheet receives its own independent source configuration.'}</p></div><button class="icon-button" type="button" data-close-dialog aria-label="Close dialog">×</button></div>
    <input type="hidden" name="sourceId" value="${escapeHtml(source?.id || '')}">
    ${isEditing ? `<div class="form-grid"><label class="form-field full-width">Worksheet<input value="${escapeHtml(source.worksheetName)} — ${escapeHtml(source.spreadsheetName)}" disabled></label><input type="hidden" name="originalHeaderRowNumber" value="${escapeHtml(source.headerRowNumber || 1)}"><label class="form-field">Header row<input name="headerRowNumber" type="number" min="1" max="20000" value="${escapeHtml(source.headerRowNumber || 1)}" required><span class="field-note">Changing this refreshes this source’s headers and clears its mapping/key selection; staged records remain unchanged.</span></label><label class="form-field">Target module<select name="moduleId">${moduleRegistry.map(module => `<option value="${escapeHtml(module.id)}" ${module.id === source.moduleId ? 'selected' : ''}>${escapeHtml(module.name)} — review only</option>`).join('')}</select></label><label class="form-field">Stable key column<select name="stableKeyColumnIndex"><option value="">Not configured — unresolved identity</option>${(source.headers || []).map((header, index) => `<option value="${index}" ${source.stableKeyColumnIndex === index ? 'selected' : ''}>${escapeHtml(header || `Column ${index + 1}`)}</option>`).join('')}</select></label><label class="form-field">Poll interval<select name="pollIntervalMinutes">${[15,30,60,120,240,360,720,1440].map(value => `<option value="${value}" ${source.pollIntervalMinutes === value ? 'selected' : ''}>${value < 60 ? `${value} minutes` : `${value / 60} hour${value === 60 ? '' : 's'}`}</option>`).join('')}</select></label><label class="form-field">Automatic polling<select name="pollingEnabled"><option value="false" ${source.pollingConfigured ? '' : 'selected'}>Disabled</option><option value="true" ${source.pollingConfigured ? 'selected' : ''}>Enabled</option></select></label></div>` :
      `<div class="form-grid"><label class="form-field">Google account<select name="accountId" required>${state.accounts.filter(item => item.status === 'connected').map(item => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.email)}</option>`).join('')}</select><span class="field-note"><button type="button" class="text-link" data-action="connect-google">Connect another account</button></span></label><label class="form-field">Target module<select name="moduleId" required>${moduleRegistry.map(module => `<option value="${escapeHtml(module.id)}">${escapeHtml(module.name)} — review only</option>`).join('')}</select></label><label class="form-field full-width">Spreadsheet URL or ID<input name="spreadsheetReference" placeholder="https://docs.google.com/spreadsheets/d/…" required></label><div class="form-field full-width"><button type="button" class="button button-secondary" data-action="load-worksheets">Load worksheets</button></div><label class="form-field full-width" id="worksheetField" hidden>Worksheet<select name="worksheetName" required><option value="">Load a spreadsheet first</option></select></label><label class="form-field">Header row number<input name="headerRowNumber" type="number" min="1" max="20000" value="1" required><span class="field-note">Select this worksheet’s actual column-header row. Rows above it are ignored by preview, fetch and mapping.</span></label><label class="form-field">Automatic polling<select name="pollingEnabled"><option value="false">Disabled</option><option value="true">Enabled</option></select></label><label class="form-field">Poll interval<select name="pollIntervalMinutes">${[15,30,60,120,240,360,720,1440].map(value => `<option value="${value}" ${value === 60 ? 'selected' : ''}>${value < 60 ? `${value} minutes` : `${value / 60} hour${value === 60 ? '' : 's'}`}</option>`).join('')}</select></label></div><div class="notice notice-neutral"><span>i</span><span>Choose a stable unique key after adding the source. Without one, rows remain marked unresolved.</span></div>`}
    <div class="modal-actions"><button class="button button-secondary" type="button" data-close-dialog>Cancel</button><button class="button button-primary" type="submit">${isEditing ? 'Save changes' : 'Create source'}</button></div>`;
  sourceDialog.showModal();
}

function showRecordDialog(record) {
  const source = sourceById(record.sourceId);
  const departments = state.departments;
  const moduleFields = getModuleFields(source?.moduleId);
  recordForm.innerHTML = `<div class="modal-heading"><div><p class="eyebrow">STAGED SOURCE ROW ${record.sourceRowNumber}</p><h2 id="recordDialogTitle">Correct staged values</h2><p class="muted">Corrections are stored in the Data Bridge, never in the spreadsheet.</p></div><button class="icon-button" type="button" data-close-dialog aria-label="Close dialog">×</button></div><input type="hidden" name="recordId" value="${escapeHtml(record.id)}"><div class="record-fields">${moduleFields.map(field => {
    const currentValue = record.corrections?.[field.id] ?? record.normalizedValues?.[field.id] ?? '';
    const inputValue = typeof currentValue === 'string' || typeof currentValue === 'number' ? currentValue : '';
    const fieldErrors = (record.validationErrors || []).filter(error => error.field === field.id);
    const input = field.type === 'department'
      ? `<select name="${escapeHtml(field.id)}"><option value="">Choose verified department</option>${departments.map(item => `<option value="${escapeHtml(item.id)}" ${String(inputValue) === item.id ? 'selected' : ''}>${escapeHtml(item.name)}</option>`).join('')}</select>`
      : `<input name="${escapeHtml(field.id)}" type="${field.type === 'email' ? 'email' : field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}" value="${escapeHtml(inputValue)}">`;
    return `<label class="form-field">${escapeHtml(field.label)}${field.required === null ? ' <span class="field-note">Requiredness unverified</span>' : field.required ? ' <span class="field-note">Required for OJT review</span>' : ''}${input}${fieldErrors.map(error => `<span class="issue-text" role="alert">${escapeHtml(error.message)}</span>`).join('')}<span class="field-note">Review only; destination submission remains disabled.</span></label>`;
  }).join('')}</div><div class="notice notice-warning"><span>!</span><span>All changes are revalidated on the server. No MThryve record will be created.</span></div><div class="modal-actions"><button class="button button-secondary" type="button" data-close-dialog>Cancel</button><button class="button button-primary" type="submit">Save corrections</button></div>`;
  recordDialog.showModal();
}

async function loadMapping(sourceId) {
  state.mappingSourceId = sourceId;
  state.mapping = null;
  if (!sourceId) return render();
  try {
    const result = await api(`sources/${encodeURIComponent(sourceId)}/mapping`);
    state.mapping = result.mapping;
  } catch (error) {
    showToast(error.message, 'error');
  }
  render();
}

async function startGoogleOAuth(reconnectSourceId = '') {
  const result = await api('accounts/oauth/start', { method: 'POST', body: {} });
  if (reconnectSourceId) sessionStorage.setItem('dataBridgeReconnectSource', reconnectSourceId);
  location.assign(result.url);
}

async function finishOAuthCallback() {
  const url = new URL(location.href);
  if (url.searchParams.get('inbound_google') !== 'complete') return;
  const stateParam = url.searchParams.get('state');
  const denied = url.searchParams.get('result') === 'denied';
  history.replaceState(null, '', `${url.pathname}${url.hash || '#/settings'}`);
  if (denied) {
    sessionStorage.removeItem('dataBridgeReconnectSource');
    showToast('Google account connection was cancelled.', 'error');
    return;
  }
  if (!stateParam) throw new Error('Google connection state is missing. Start the connection again.');
  const result = await api('accounts/oauth/finish', { method: 'POST', body: { state: stateParam } });
  const reconnectId = sessionStorage.getItem('dataBridgeReconnectSource');
  if (reconnectId) {
    await api(`sources/${encodeURIComponent(reconnectId)}/reconnect`, { method: 'POST', body: { accountId: result.account.id } });
    sessionStorage.removeItem('dataBridgeReconnectSource');
  }
  await loadWorkspace();
  showToast('Google account connected with read-only spreadsheet permissions.');
}

async function processOneChunk(jobId, action = 'advance') {
  if (state.processingJobs.has(jobId)) return;
  state.processingJobs.add(jobId);
  let latestJob;
  try {
    let nextAction = action;
    for (let chunk = 0; chunk < 5; chunk++) {
      const result = await api(`jobs/${encodeURIComponent(jobId)}/${nextAction}`, { method: 'POST', body: {} });
      latestJob = result.job;
      const index = state.jobs.findIndex(job => job.id === jobId);
      if (index >= 0) state.jobs[index] = latestJob;
      else state.jobs.unshift(latestJob);
      nextAction = 'advance';
      if (['completed', 'failed', 'limit-reached', 'cancelled', 'paused', 'retryable'].includes(latestJob.status)) break;
    }
    state.records = await api('records?limit=200').then(data => data.records || []);
    render();
    if (latestJob && ['completed', 'failed', 'limit-reached', 'cancelled', 'paused', 'retryable'].includes(latestJob.status)) {
      showToast(`Job ${latestJob.status}${latestJob.lastError?.message ? `: ${latestJob.lastError.message}` : '.'}`, latestJob.status === 'completed' ? 'success' : 'error');
    } else if (latestJob) {
      showToast(`Job running: ${latestJob.progress?.staged || 0} rows staged. Processing will continue from its durable checkpoint.`);
      setTimeout(() => processOneChunk(jobId).catch(error => showToast(error.message, 'error')), 300);
    }
  } finally {
    state.processingJobs.delete(jobId);
  }
}

async function handleAction(action, id, element) {
  if (action === 'add-source') return showSourceDialog();
  if (action === 'edit-source') return showSourceDialog(sourceById(id));
  if (action === 'connect-google') return startGoogleOAuth();
  if (action === 'reconnect-source') return startGoogleOAuth(id);
  if (action === 'pause-source' || action === 'resume-source' || action === 'disconnect-source') {
    const status = action === 'pause-source' ? 'paused' : action === 'resume-source' ? 'active' : 'disconnected';
    await api(`sources/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status } });
    await loadWorkspace();
    showToast(`Source ${status === 'active' ? 'resumed' : status}.`);
    return;
  }
  if (action === 'backfill' || action === 'poll-source') {
    const route = action === 'backfill' ? 'backfill' : 'poll';
    const result = await api(`sources/${encodeURIComponent(id)}/${route}`, {
      method: 'POST',
      headers: { 'idempotency-key': crypto.randomUUID() },
      body: {}
    });
    const job = result.job;
    const index = state.jobs.findIndex(item => item.id === job.id);
    if (index >= 0) state.jobs[index] = job;
    else state.jobs.unshift(job);
    location.hash = '#/history';
    render();
    await processOneChunk(job.id);
    return;
  }
  if (action === 'advance-job') return processOneChunk(id);
  if (action === 'resume-job') return processOneChunk(id, 'resume');
  if (action === 'retry-job') return processOneChunk(id);
  if (action === 'pause-job') {
    const result = await api(`jobs/${encodeURIComponent(id)}/pause`, { method: 'POST', body: {} });
    state.jobs = state.jobs.map(job => job.id === id ? result.job : job);
    render();
    showToast('Job paused at its last durable checkpoint.');
    return;
  }
  if (action === 'edit-record') {
    if (!state.departments.length) state.departments = (await api('departments')).departments || [];
    const record = state.records.find(item => item.id === id);
    if (record) showRecordDialog(record);
    return;
  }
  if (action === 'resolve-source') {
    await api(`records/${encodeURIComponent(id)}/resolve`, { method: 'POST', body: { action: element.dataset.resolution } });
    state.records = await api('records?limit=200').then(data => data.records || []);
    render();
    showToast('Source conflict resolution saved; no source or destination writes were made.');
    return;
  }
  if (action === 'preview-mapping') {
    const form = document.querySelector('#mappingForm');
    const fields = mappingFieldsFromForm(form, getModuleFields(sourceById(state.mappingSourceId)?.moduleId));
    const rowNumber = Number(form.elements.rowNumber.value || 2);
    const result = await api(`sources/${encodeURIComponent(state.mappingSourceId)}/mapping-preview`, {
      method: 'POST', body: { fields, rowNumber }
    });
    const target = document.querySelector('#mappingPreview');
    target.innerHTML = `<section class="notice ${result.validationErrors.length ? 'notice-warning' : 'notice-neutral'} page-notice"><span>i</span><span><strong>Review preview for row ${result.rowNumber}:</strong> ${Object.entries(result.normalizedValues || {}).map(([key, value]) => `${escapeHtml(key)}: ${escapeHtml(value)}`).join(' · ') || 'No normalized values'}${result.validationErrors.length ? `<br>${result.validationErrors.map(error => escapeHtml(error.message)).join('<br>')}` : ''}<br>Official submission remains disabled.</span></section>`;
    return;
  }
  if (action === 'disconnect-account') {
    if (!confirm('Disconnect this Google account and request token revocation? Sources using it will be disconnected.')) return;
    const result = await api(`accounts/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadWorkspace();
    showToast(result.warning || 'Google account disconnected.');
    return;
  }
  if (action === 'sign-out') {
    await api('auth/logout', { method: 'POST' });
    saveSession(null);
    state.role = null;
    state.error = null;
    render();
    return;
  }
  if (action === 'refresh-workspace') return loadWorkspace();
  if (action === 'next-records') {
    if (!state.recordCursor) return;
    state.recordCursorStack.push(state.recordCursor);
    const result = await api(`records?limit=200&cursor=${encodeURIComponent(state.recordCursor)}`);
    state.records = [...state.records, ...(result.records || [])];
    state.recordCursor = result.cursor || null;
    render();
  }
  if (action === 'load-worksheets') {
    const form = sourceForm;
    const accountId = form.elements.accountId.value;
    const reference = form.elements.spreadsheetReference.value.trim();
    if (!accountId || !reference) return showToast('Choose a Google account and enter a spreadsheet URL or ID.', 'error');
    const result = await api(`accounts/worksheets?accountId=${encodeURIComponent(accountId)}&spreadsheetReference=${encodeURIComponent(reference)}`);
    const worksheetField = document.querySelector('#worksheetField');
    const select = form.elements.worksheetName;
    select.innerHTML = result.worksheets.map(sheet => `<option value="${escapeHtml(sheet.title)}">${escapeHtml(sheet.title)} · ${sheet.rowCount} rows</option>`).join('');
    worksheetField.hidden = false;
    showToast(`${result.worksheets.length} worksheets loaded from ${result.spreadsheetName}.`);
  }
}

function mappingFieldsFromForm(form, moduleFields) {
  const fields = {};
  for (const field of moduleFields) {
    const value = form.elements[field.id]?.value;
    if (value !== '' && value !== undefined) {
      const transform = field.type === 'email' ? 'email-lowercase' : field.type === 'phone' ? 'phone-text'
        : field.type === 'date' ? 'strict-date' : field.type === 'number' ? 'strict-number'
          : field.type === 'department' ? 'department-id' : 'trim';
      fields[field.id] = { sourceIndex: Number(value), transform };
    }
  }
  return fields;
}

document.querySelector('#menuButton').addEventListener('click', event => {
  const open = document.body.classList.toggle('sidebar-open');
  event.currentTarget.setAttribute('aria-expanded', String(open));
});
document.querySelector('#mobileBackdrop').addEventListener('click', () => document.body.classList.remove('sidebar-open'));
document.querySelectorAll('[data-route]').forEach(link => link.addEventListener('click', () => document.body.classList.remove('sidebar-open')));
window.addEventListener('hashchange', render);
window.addEventListener('hashchange', () => {
  if (location.hash === '#/mapping' && state.mappingSourceId && !state.mapping) {
    loadMapping(state.mappingSourceId).catch(error => showToast(error.message, 'error'));
  }
});
document.addEventListener('click', async event => {
  const closeButton = event.target.closest('[data-close-dialog]');
  if (closeButton) {
    closeButton.closest('dialog')?.close();
    return;
  }
  const actionButton = event.target.closest('[data-action]');
  if (!actionButton) return;
  const action = actionButton.dataset.action;
  if (actionButton.tagName === 'SELECT') return;
  if (actionButton.type === 'button') event.preventDefault();
  try { await handleAction(action, actionButton.dataset.id, actionButton); }
  catch (error) { showToast(error.message, 'error'); }
});

document.addEventListener('submit', async event => {
  const form = event.target;
  if (!['loginForm', 'sourceForm', 'recordForm', 'mappingForm'].includes(form.id)) return;
  event.preventDefault();
  try {
    if (form.id === 'loginForm') {
      await signIn(form.elements.email.value.trim(), form.elements.password.value);
      await finishOAuthCallback();
      showToast('Signed in. Server-side role and account status verified.');
      return;
    }
    if (form.id === 'sourceForm') {
      const data = Object.fromEntries(new FormData(form));
      if (data.sourceId) {
        await api(`sources/${encodeURIComponent(data.sourceId)}`, {
          method: 'PATCH',
          body: {
            moduleId: data.moduleId,
            stableKeyColumnIndex: Number(data.headerRowNumber) !== Number(data.originalHeaderRowNumber)
              ? null : data.stableKeyColumnIndex === '' ? null : Number(data.stableKeyColumnIndex),
            headerRowNumber: Number(data.headerRowNumber),
            pollIntervalMinutes: Number(data.pollIntervalMinutes),
            pollingEnabled: data.pollingEnabled === 'true'
          }
        });
        document.addEventListener('change', event => {
          if (event.target.id === 'mappingSourceSelect') loadMapping(event.target.value).catch(error => showToast(error.message, 'error'));
        });
      } else {
        await api('sources', {
          method: 'POST',
          body: {
            accountId: data.accountId,
            spreadsheetReference: data.spreadsheetReference.trim(),
            worksheetName: data.worksheetName,
            moduleId: data.moduleId,
            pollingEnabled: data.pollingEnabled === 'true',
            pollIntervalMinutes: Number(data.pollIntervalMinutes),
            headerRowNumber: Number(data.headerRowNumber)
          }
        });
      }
      sourceDialog.close();
      await loadWorkspace();
      showToast(data.sourceId ? 'Source configuration saved.' : 'Worksheet source created. Set its stable key and mapping before review.');
      return;
    }
    if (form.id === 'recordForm') {
      const recordId = form.elements.recordId.value;
      const corrections = {};
      const record = state.records.find(item => item.id === recordId);
      const moduleFields = getModuleFields(sourceById(record?.sourceId)?.moduleId);
      for (const field of moduleFields) corrections[field.id] = form.elements[field.id]?.value || null;
      await api(`records/${encodeURIComponent(recordId)}/corrections`, { method: 'PATCH', body: { corrections } });
      recordDialog.close();
      state.records = await api('records?limit=200').then(data => data.records || []);
      render();
      showToast('Corrections saved and revalidated on the server.');
      return;
    }
    if (form.id === 'mappingForm') {
      const fields = mappingFieldsFromForm(form, getModuleFields(sourceById(state.mappingSourceId)?.moduleId));
      const result = await api(`sources/${encodeURIComponent(state.mappingSourceId)}/mapping`, { method: 'POST', body: { fields } });
      state.mapping = result.mapping;
      render();
      showToast(`Mapping version ${result.mapping.version} saved.`);
    }
  } catch (error) {
    showToast(error.message, 'error');
  }
});

async function initialize() {
  document.querySelectorAll('[data-close-dialog]').forEach(button => button.addEventListener('click', () => button.closest('dialog')?.close()));
  const url = new URL(location.href);
  sessionStorage.removeItem(LEGACY_SESSION_KEY);
  saveSession(null);
  try {
    const current = await api('auth/session');
    state.role = current.actor.role;
    saveSession({ user: { id: current.actor.id, email: current.actor.email } });
    await loadWorkspace();
    await finishOAuthCallback();
    if (location.hash === '#/mapping' && state.mappingSourceId) await loadMapping(state.mappingSourceId);
  } catch (error) {
    if (error.status !== 401) state.error = error.message;
    if (url.searchParams.has('inbound_google')) {
      history.replaceState(null, '', `${url.pathname}${url.hash || '#/overview'}`);
      showToast('Sign in with the same MThryve account used to start Google connection.', 'error');
    }
    render();
  }
}

initialize().catch(error => {
  state.error = error.message;
  render();
});
