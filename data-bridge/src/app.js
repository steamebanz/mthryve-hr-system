import { createDemoStore } from './demo-store.js';
import { getModule, moduleRegistry } from './module-registry.js';
import { correctStagedRecord, createDemoBatch, createWorksheetSource, requestSubmission, updateSource } from './workflow.js';

const pageContent = document.querySelector('#pageContent');
const sourceDialog = document.querySelector('#sourceDialog');
const recordDialog = document.querySelector('#recordDialog');
const toastRegion = document.querySelector('#toastRegion');
const pageTitles = {
  overview: ['Overview', 'A clear view of your inbound data pipeline.'],
  sources: ['Sources', 'Manage independent Google Sheets worksheet configurations.'],
  mapping: ['Module mapping', 'Review target assignments and adapter readiness before any import work.'],
  review: ['Review & validation', 'Inspect staged rows and correct source values in this application.'],
  history: ['Import history', 'A traceable record of demo fetches, staged batches, and submission outcomes.'],
  settings: ['Settings', 'Environment and local demo workspace controls.']
};
const store = createDemoStore();
let state = store.getState();
let activeRoute = '';
let toastTimer;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);
const formatDate = value => value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Never';
const makeId = prefix => `${prefix}-${crypto.randomUUID()}`;
const sourceById = id => state.sources.find(source => source.id === id);
const moduleName = id => getModule(id)?.name ?? 'Unknown module';

function showToast(message, kind = 'success') {
  toastRegion.innerHTML = `<div class="toast toast-${kind}">${escapeHtml(message)}</div>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastRegion.innerHTML = ''; }, 3600);
}

function recordActivity(message, kind = 'activity') {
  state.activities.unshift({ id: makeId('activity'), message, kind, createdAt: new Date().toISOString() });
  state.activities = state.activities.slice(0, 30);
}

function persist(message, kind) {
  try {
    state = store.update(current => {
      const next = { ...current, ...state };
      if (message) recordActivity(message, kind);
      return next;
    });
  } catch (error) {
    showToast(`Could not save this demo change: ${error.message}`, 'error');
    state = store.getState();
    return false;
  }
  return true;
}

function pageHeading(route) {
  const [title, subtitle] = pageTitles[route] ?? pageTitles.overview;
  return `<div class="page-heading"><div><p class="eyebrow">MTHRYVE DATA BRIDGE <span>/</span> ${escapeHtml(title.toUpperCase())}</p><h1>${escapeHtml(title)}</h1><p class="page-subtitle">${escapeHtml(subtitle)}</p></div>${route === 'sources' ? '<button class="button button-primary" data-action="add-source"><span aria-hidden="true">＋</span> Add source</button>' : route === 'review' ? '<button class="button button-secondary" data-action="demo-fetch"><span aria-hidden="true">↻</span> Run demo fetch</button>' : ''}</div>`;
}

function statusBadge(sourceStatus) {
  const labels = { connected: 'Demo connected', paused: 'Paused', disconnected: 'Disconnected' };
  return `<span class="status-badge status-${escapeHtml(sourceStatus)}"><span></span>${labels[sourceStatus] ?? 'Unknown'}</span>`;
}

function activityIcon(kind) {
  return ({ source: '▤', fetch: '↓', correction: '✎', settings: '⚙', activity: '•' })[kind] ?? '•';
}

function renderOverview() {
  const connected = state.sources.filter(source => source.status === 'connected').length;
  const pending = state.batches.flatMap(batch => batch.records).filter(record => record.status !== 'imported').length;
  const issues = state.batches.flatMap(batch => batch.records).filter(record => record.validationIssues.length).length;
  const successful = state.batches.flatMap(batch => batch.records).filter(record => record.status === 'imported').length;
  const activities = state.activities.slice(0, 5);
  return `<section class="metrics-grid" aria-label="Import overview metrics">
    <article class="metric-card"><div class="metric-top"><span class="metric-icon icon-green">▤</span><span class="metric-caption">SOURCE CONFIGURATIONS</span></div><strong class="metric-value">${connected}</strong><span class="metric-footnote">Demo-connected worksheets</span></article>
    <article class="metric-card"><div class="metric-top"><span class="metric-icon icon-blue">↓</span><span class="metric-caption">PENDING RECORDS</span></div><strong class="metric-value">${pending}</strong><span class="metric-footnote">Staged; none submitted</span></article>
    <article class="metric-card"><div class="metric-top"><span class="metric-icon icon-amber">!</span><span class="metric-caption">VALIDATION ISSUES</span></div><strong class="metric-value">${issues}</strong><span class="metric-footnote">Blocked by unverified adapters</span></article>
    <article class="metric-card"><div class="metric-top"><span class="metric-icon icon-violet">✓</span><span class="metric-caption">SUCCESSFUL IMPORTS</span></div><strong class="metric-value">${successful}</strong><span class="metric-footnote">Production imports: none</span></article>
  </section>
  <section class="pipeline-card"><div class="section-title-row"><div><p class="eyebrow">CONTROLLED DATA FLOW</p><h2>Every record stays reviewable</h2></div><span class="tag tag-demo">Inbound only</span></div><div class="pipeline-steps">
    ${[['01', 'Google Sheets', 'External source'], ['02', 'Fetch & stage', 'Demo simulation'], ['03', 'Normalize', 'Adapter required'], ['04', 'Validate & review', 'Human controlled'], ['05', 'Authorized submit', 'Not configured'], ['06', 'Import history', 'Traceable record']].map((step, index) => `<div class="pipeline-step"><span class="step-number">${step[0]}</span><strong>${step[1]}</strong><small>${step[2]}</small>${index < 5 ? '<span class="step-connector" aria-hidden="true">→</span>' : ''}</div>`).join('')}
  </div><div class="notice notice-warning"><span aria-hidden="true">!</span><span><strong>Demo mode:</strong> Sample rows only. Google OAuth, module adapters, reviewer authorization, and the MThryve integration are not configured. No records can be submitted.</span></div></section>
  <div class="content-columns"><section class="panel"><div class="panel-heading"><div><h2>Recent activity</h2><p>Latest source and staging events</p></div><a class="text-link" href="#/history">View history →</a></div>${activities.length ? `<ul class="activity-list">${activities.map(item => `<li><span class="activity-icon">${activityIcon(item.kind)}</span><div><strong>${escapeHtml(item.message)}</strong><small>${formatDate(item.createdAt)}</small></div></li>`).join('')}</ul>` : '<div class="empty-inline">No activity yet. Add a source or run a demo fetch to get started.</div>'}</section>
  <section class="panel"><div class="panel-heading"><div><h2>Sources</h2><p>Worksheet configurations ready for demo fetch</p></div><a class="text-link" href="#/sources">Manage →</a></div>${state.sources.length ? `<ul class="compact-source-list">${state.sources.slice(0, 4).map(source => `<li><span class="source-avatar">▤</span><div class="compact-source-info"><strong>${escapeHtml(source.worksheetName)}</strong><small>${escapeHtml(source.spreadsheetName)} · ${escapeHtml(moduleName(source.moduleId))}</small></div>${statusBadge(source.status)}</li>`).join('')}</ul>` : '<div class="empty-inline">No sources configured.</div>'}<button class="button button-secondary button-wide" data-action="add-source">＋ Add worksheet source</button></section></div>`;
}

function renderSources() {
  if (!state.sources.length) {
    return `<section class="empty-state"><span class="empty-illustration">▤</span><h2>No worksheet sources yet</h2><p>Create a separate configuration for each worksheet, Google account, and target module combination.</p><button class="button button-primary" data-action="add-source">＋ Add your first source</button></section>`;
  }
  return `<section class="panel table-panel"><div class="panel-heading"><div><h2>Worksheet configurations <span class="count-chip">${state.sources.length}</span></h2><p>Each row is independent, even when worksheets share a spreadsheet.</p></div><span class="tag tag-neutral">Local demo configurations</span></div><div class="table-scroll"><table><thead><tr><th>WORKSHEET / SPREADSHEET</th><th>GOOGLE ACCOUNT</th><th>TARGET MODULE</th><th>STATUS</th><th>LAST SUCCESSFUL FETCH</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${state.sources.map(source => `<tr><td><div class="table-primary">${escapeHtml(source.worksheetName)}</div><div class="table-secondary">${escapeHtml(source.spreadsheetName)}</div></td><td>${escapeHtml(source.accountEmail)}</td><td>${escapeHtml(moduleName(source.moduleId))}<div class="table-secondary">Adapter not verified</div></td><td>${statusBadge(source.status)}</td><td>${formatDate(source.lastSuccessfulFetch)}</td><td><div class="row-actions"><button class="button button-small button-secondary" data-action="edit-source" data-id="${escapeHtml(source.id)}">Edit</button><button class="button button-small button-quiet" data-action="${source.status === 'connected' ? 'pause-source' : source.status === 'paused' ? 'resume-source' : 'reconnect-source'}" data-id="${escapeHtml(source.id)}">${source.status === 'connected' ? 'Pause' : source.status === 'paused' ? 'Resume' : 'Reconnect'}</button><button class="button button-small button-quiet button-danger-text" data-action="disconnect-source" data-id="${escapeHtml(source.id)}" ${source.status === 'disconnected' ? 'disabled' : ''}>Disconnect</button></div></td></tr>`).join('')}</tbody></table></div><div class="table-footnote"><span class="environment-dot"></span>Connection states shown here are simulated. No live Google account is connected.</div></section>
  <section class="notice notice-neutral page-notice"><span aria-hidden="true">i</span><span>Spreadsheet references are stored only in this browser demo. They are never sent to Google or an MThryve service.</span></section>`;
}

function renderMapping() {
  const assignmentCounts = new Map(moduleRegistry.map(item => [item.id, state.sources.filter(source => source.moduleId === item.id).length]));
  return `<section class="notice notice-warning mapping-notice"><span aria-hidden="true">!</span><span><strong>Target schemas are intentionally not assumed.</strong> Every module adapter is marked verification required until its target fields, duplicate rules, and existing approval workflow are confirmed.</span></section>
  <section class="mapping-grid">${moduleRegistry.map(module => {
    const assigned = assignmentCounts.get(module.id);
    return `<article class="module-card"><div class="module-card-top"><span class="module-icon">${escapeHtml(module.name.slice(0, 1))}</span><span class="tag tag-warning">Verification required</span></div><h2>${escapeHtml(module.name)}</h2><p>${escapeHtml(module.description)}</p><div class="module-card-footer"><span>${assigned} worksheet${assigned === 1 ? '' : 's'} assigned</span><button class="text-link" data-action="view-module-sources" data-id="${escapeHtml(module.id)}">${assigned ? 'View assignment' : 'Assign source'} →</button></div></article>`;
  }).join('')}</section>
  <section class="panel mapping-guide"><div class="panel-heading"><div><h2>What is needed before a module can import?</h2><p>Module-specific discovery is a Prompt 2 task; no columns or database schema are inferred here.</p></div></div><div class="requirements-grid"><div><span class="requirement-number">01</span><strong>Confirm the destination</strong><p>Identify the supported MThryve service and its existing data model.</p></div><div><span class="requirement-number">02</span><strong>Verify the workflow</strong><p>Preserve current approval, authorization, and record ownership rules.</p></div><div><span class="requirement-number">03</span><strong>Build a reviewed adapter</strong><p>Define normalization, validation, duplicate handling, and safe retries.</p></div></div></section>`;
}

function renderReview() {
  const batches = state.batches.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!batches.length) return `<section class="empty-state"><span class="empty-illustration">✓</span><h2>No staged records</h2><p>Add a worksheet source, then run a demo fetch to create sample rows for review.</p><a class="button button-primary" href="#/sources">Manage sources</a></section>`;
  return `<section class="notice notice-neutral review-intro"><span aria-hidden="true">i</span><span>Review and corrections happen here—not in Google Sheets. All sample records remain local. Every adapter currently blocks import because its target workflow is unverified.</span></section>
  <div class="review-batch-list">${batches.map(batch => {
    const source = sourceById(batch.sourceId);
    const submission = requestSubmission(batch);
    return `<section class="panel review-batch"><div class="review-batch-header"><div><p class="eyebrow">BATCH ${escapeHtml(batch.id.slice(-12).toUpperCase())}</p><h2>${escapeHtml(source?.worksheetName ?? 'Disconnected source')} <span class="review-arrow">→</span> ${escapeHtml(moduleName(batch.moduleId))}</h2><p>Staged ${formatDate(batch.createdAt)} · ${batch.records.length} sample rows</p></div><div class="batch-actions"><span class="tag ${batch.status === 'blocked' ? 'tag-warning' : 'tag-green'}">${batch.status === 'blocked' ? 'Blocked' : 'Ready for review'}</span><button class="button button-small button-secondary" data-action="submit-batch" data-id="${escapeHtml(batch.id)}" title="${escapeHtml(submission.reason)}" ${submission.ok ? '' : 'disabled'}>Submit approved records</button></div></div>
      <div class="table-scroll"><table class="review-table"><thead><tr><th>ROW</th><th>STAGED SOURCE VALUES</th><th>VALIDATION</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${batch.records.map(record => `<tr><td class="row-number">${record.sourceRowNumber}</td><td><div class="source-values">${Object.entries(record.sourceRow).map(([key, value]) => `<span><small>${escapeHtml(key)}</small>${escapeHtml(value)}</span>`).join('')}</div></td><td><span class="issue-text"><span aria-hidden="true">!</span>${escapeHtml(record.validationIssues[0] ?? 'No issues')}</span></td><td><button class="button button-small button-quiet" data-action="edit-record" data-batch-id="${escapeHtml(batch.id)}" data-id="${escapeHtml(record.id)}">Correct values</button></td></tr>`).join('')}</tbody></table></div>
      <div class="review-batch-foot"><span>Submission status: <strong>Not submitted</strong></span><span class="review-block-reason">${escapeHtml(submission.reason)}</span></div>
    </section>`;
  }).join('')}</div>`;
}

function renderHistory() {
  const batches = state.batches.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return `<section class="panel table-panel"><div class="panel-heading"><div><h2>Staged batch history <span class="count-chip">${batches.length}</span></h2><p>Fetch attempts and staging outcomes. Production import history is not connected.</p></div></div>${batches.length ? `<div class="table-scroll"><table><thead><tr><th>BATCH</th><th>SOURCE</th><th>TARGET MODULE</th><th>CREATED</th><th>RECORDS</th><th>OUTCOME</th><th>SUBMISSION</th></tr></thead><tbody>${batches.map(batch => {
    const source = sourceById(batch.sourceId);
    const issues = batch.records.reduce((sum, record) => sum + record.validationIssues.length, 0);
    return `<tr><td><span class="table-primary">${escapeHtml(batch.id.slice(-14))}</span><div class="table-secondary">Idempotency protected</div></td><td>${escapeHtml(source?.worksheetName ?? 'Disconnected source')}</td><td>${escapeHtml(moduleName(batch.moduleId))}</td><td>${formatDate(batch.createdAt)}</td><td>${batch.records.length}</td><td><span class="tag ${issues ? 'tag-warning' : 'tag-green'}">${issues ? `${issues} issue${issues === 1 ? '' : 's'}` : 'Ready'}</span></td><td><span class="tag tag-neutral">Not submitted</span></td></tr>`;
  }).join('')}</tbody></table></div>` : '<div class="empty-inline table-empty">No fetches have been staged yet. Run a demo fetch from Review & validation.</div>'}</section>
  <section class="panel activity-history"><div class="panel-heading"><div><h2>Activity log</h2><p>Local demo configuration and staging events</p></div></div>${state.activities.length ? `<ul class="activity-list">${state.activities.map(item => `<li><span class="activity-icon">${activityIcon(item.kind)}</span><div><strong>${escapeHtml(item.message)}</strong><small>${formatDate(item.createdAt)}</small></div></li>`).join('')}</ul>` : '<div class="empty-inline">No activity yet.</div>'}</section>`;
}

function renderSettings() {
  return `<section class="settings-grid"><article class="panel settings-panel"><div class="panel-heading"><div><h2>Environment</h2><p>Services required for production use</p></div><span class="tag tag-warning">Demo only</span></div><dl class="settings-list"><div><dt>Google OAuth</dt><dd><span class="settings-status">Not configured</span></dd></div><div><dt>Server-side Sheets API</dt><dd><span class="settings-status">Not configured</span></dd></div><div><dt>MThryve integration</dt><dd><span class="settings-status">Not configured</span></dd></div><div><dt>Reviewer authorization</dt><dd><span class="settings-status">Not configured</span></dd></div><div><dt>Token encryption</dt><dd><span class="settings-status">No tokens stored</span></dd></div></dl></article>
  <article class="panel settings-panel"><div class="panel-heading"><div><h2>Demo workspace</h2><p>Sample data stored in this browser only</p></div><span class="tag tag-neutral">Local storage</span></div><dl class="settings-list"><div><dt>Workspace</dt><dd>Local preview</dd></div><div><dt>Accounts</dt><dd>${state.accounts.length}</dd></div><div><dt>Worksheet configurations</dt><dd>${state.sources.length}</dd></div><div><dt>Staged batches</dt><dd>${state.batches.length}</dd></div><div><dt>Server-side authorization</dt><dd>Unavailable in demo mode</dd></div></dl><div class="settings-danger-zone"><div><strong>Reset sample workspace</strong><p>Restore the sample source and starter batch, removing local changes.</p></div><button class="button button-small button-danger" data-action="reset-demo">Reset demo data</button></div></article></section>
  <section class="notice notice-neutral page-notice"><span aria-hidden="true">i</span><span>Never enter real employee data, Google credentials, refresh tokens, or secrets in this demo. Production authentication and data access must be enforced by a trusted server.</span></section>`;
}

const renderers = { overview: renderOverview, sources: renderSources, mapping: renderMapping, review: renderReview, history: renderHistory, settings: renderSettings };

function render() {
  const requested = location.hash.replace(/^#\/?/, '');
  const route = renderers[requested] ? requested : 'overview';
  activeRoute = route;
  document.querySelectorAll('[data-route]').forEach(link => {
    const selected = link.dataset.route === route;
    link.classList.toggle('nav-active', selected);
    if (selected) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  document.querySelector('#pageBreadcrumb').textContent = pageTitles[route][0];
  document.querySelector('#reviewCount').textContent = state.batches.flatMap(batch => batch.records).filter(record => record.status !== 'imported').length;
  pageContent.innerHTML = pageHeading(route) + renderers[route]();
}

function openSourceDialog(source, defaultModuleId = moduleRegistry[0].id) {
  const form = document.querySelector('#sourceForm');
  const select = document.querySelector('#sourceModuleSelect');
  select.innerHTML = moduleRegistry.map(module => `<option value="${escapeHtml(module.id)}">${escapeHtml(module.name)} — verification required</option>`).join('');
  form.reset();
  form.elements.sourceId.value = source?.id ?? '';
  form.elements.accountEmail.value = source?.accountEmail ?? '';
  form.elements.spreadsheetName.value = source?.spreadsheetName ?? '';
  form.elements.spreadsheetRef.value = source?.spreadsheetRef ?? '';
  form.elements.worksheetName.value = source?.worksheetName ?? '';
  form.elements.moduleId.value = source?.moduleId ?? defaultModuleId;
  document.querySelector('#sourceDialogTitle').textContent = source ? 'Edit worksheet source' : 'Add source';
  sourceDialog.showModal();
}

function runDemoFetch() {
  const source = state.sources.find(item => item.status === 'connected');
  if (!source) {
    showToast('Add or reconnect a source configuration before running a demo fetch.', 'error');
    return;
  }
  const now = new Date().toISOString();
  const { batch, duplicate } = createDemoBatch({
    source,
    existingBatches: state.batches,
    id: makeId('batch'),
    idempotencyKey: makeId(`demo-fetch-${source.id}`),
    createdAt: now
  });
  if (duplicate) {
    showToast('This fetch was already staged. No duplicate batch was created.', 'info');
    return;
  }
  state.batches.unshift(batch);
  state.sources = updateSource(state.sources, source.id, { lastSuccessfulFetch: now });
  persist(`Demo fetch staged ${batch.records.length} sample rows for ${source.worksheetName}.`, 'fetch');
  render();
  showToast('Demo fetch complete: sample rows staged. No Google API was called.', 'success');
}

function performSourceAction(action, id) {
  const source = sourceById(id);
  if (!source) return showToast('Source configuration not found.', 'error');
  if (action === 'edit-source') return openSourceDialog(source);
  const statusByAction = { 'pause-source': 'paused', 'resume-source': 'connected', 'reconnect-source': 'connected', 'disconnect-source': 'disconnected' };
  const nextStatus = statusByAction[action];
  if (!nextStatus) return;
  state.sources = updateSource(state.sources, id, { status: nextStatus });
  persist(`Worksheet “${source.worksheetName}” ${nextStatus === 'connected' ? 'reconnected in demo mode' : nextStatus}.`, 'source');
  render();
  showToast(`Source ${nextStatus === 'connected' ? 'reconnected in demo mode' : nextStatus}. No external service was contacted.`);
}

function editRecord(batchId, recordId) {
  const batch = state.batches.find(item => item.id === batchId);
  const record = batch?.records.find(item => item.id === recordId);
  if (!record) return showToast('Staged record not found.', 'error');
  const fields = document.querySelector('#recordFields');
  fields.innerHTML = Object.entries(record.sourceRow).map(([key, value], index) => `<label class="form-field">Source value · ${escapeHtml(key)}<input name="column-${index}" data-column="${escapeHtml(key)}" value="${escapeHtml(value)}" required></label>`).join('');
  const form = document.querySelector('#recordForm');
  form.elements.recordId.value = `${batchId}::${recordId}`;
  recordDialog.showModal();
}

document.addEventListener('click', event => {
  const closeButton = event.target.closest('[data-close-dialog]');
  if (closeButton) return closeButton.closest('dialog').close();
  const actionButton = event.target.closest('[data-action]');
  if (!actionButton) return;
  const { action, id } = actionButton.dataset;
  if (action === 'add-source') openSourceDialog();
  else if (action === 'demo-fetch') runDemoFetch();
  else if (action === 'edit-record') editRecord(actionButton.dataset.batchId, id);
  else if (action === 'submit-batch') {
    const batch = state.batches.find(item => item.id === id);
    const result = batch && requestSubmission(batch);
    showToast(result?.reason ?? 'Batch not found.', 'error');
  } else if (action === 'reset-demo') {
    if (!confirm('Reset this browser’s demo workspace to its original sample data?')) return;
    try {
      state = store.reset();
      activeRoute = 'overview';
      location.hash = '#/overview';
      render();
      showToast('Demo workspace reset.');
    } catch (error) {
      showToast(`Could not reset the demo workspace: ${error.message}`, 'error');
    }
  } else if (action === 'view-module-sources') {
    const sources = state.sources.filter(source => source.moduleId === id);
    if (!sources.length) openSourceDialog(null, id);
    else {
      location.hash = '#/sources';
      showToast(`${sources.length} worksheet configuration${sources.length === 1 ? '' : 's'} assigned to ${moduleName(id)}.`);
    }
  } else performSourceAction(action, id);
});

document.querySelector('#sourceForm').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  const email = data.accountEmail.trim().toLowerCase();
  const sourceId = data.sourceId || makeId('source');
  try {
    if (data.sourceId) {
      const source = sourceById(data.sourceId);
      if (!source) throw new Error('Source configuration was not found.');
      state.sources = updateSource(state.sources, sourceId, {
        accountEmail: email,
        spreadsheetName: data.spreadsheetName.trim(),
        spreadsheetRef: data.spreadsheetRef.trim(),
        worksheetName: data.worksheetName.trim(),
        moduleId: data.moduleId
      });
    } else {
      let account = state.accounts.find(item => item.email.toLowerCase() === email);
      if (!account) {
        account = { id: makeId('account'), email };
        state.accounts.push(account);
      }
      state.sources.unshift(createWorksheetSource({
        id: sourceId,
        accountId: account.id,
        accountEmail: email,
        spreadsheetName: data.spreadsheetName.trim(),
        spreadsheetRef: data.spreadsheetRef.trim(),
        worksheetName: data.worksheetName.trim(),
        moduleId: data.moduleId,
        createdAt: new Date().toISOString()
      }));
    }
    if (persist(`${data.sourceId ? 'Updated' : 'Added'} worksheet configuration “${data.worksheetName.trim()}”.`, 'source')) {
      sourceDialog.close();
      render();
      showToast('Worksheet configuration saved in this browser demo.');
    }
  } catch (error) {
    showToast(error.message, 'error');
  }
});

document.querySelector('#recordForm').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const [batchId, recordId] = form.elements.recordId.value.split('::');
  const batchIndex = state.batches.findIndex(batch => batch.id === batchId);
  if (batchIndex < 0) return showToast('Batch not found.', 'error');
  const currentRecord = state.batches[batchIndex].records.find(record => record.id === recordId);
  const sourceRow = { ...currentRecord.sourceRow };
  form.querySelectorAll('[data-column]').forEach(input => { sourceRow[input.dataset.column] = input.value.trim(); });
  state.batches[batchIndex] = correctStagedRecord(state.batches[batchIndex], recordId, sourceRow);
  if (persist(`Corrected staged row ${currentRecord.sourceRowNumber} in batch ${batchId}.`, 'correction')) {
    recordDialog.close();
    render();
    showToast('Correction saved in the local staged record. Adapter verification is still required.');
  }
});

document.querySelector('#menuButton').addEventListener('click', event => {
  const open = document.body.classList.toggle('sidebar-open');
  event.currentTarget.setAttribute('aria-expanded', String(open));
});
document.querySelector('#mobileBackdrop').addEventListener('click', () => document.body.classList.remove('sidebar-open'));
document.querySelectorAll('[data-route]').forEach(link => link.addEventListener('click', () => document.body.classList.remove('sidebar-open')));
window.addEventListener('hashchange', render);

try {
  render();
  if (!location.hash) location.hash = '#/overview';
} catch (error) {
  pageContent.innerHTML = `<section class="empty-state"><span class="empty-illustration">!</span><h1>Workspace unavailable</h1><p>${escapeHtml(error.message)}</p><p>Reset the local demo data from Settings if the saved workspace format is invalid.</p></section>`;
}
