const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('documents mounts are inside the application viewport', () => {
  const html = read('index.html');
  const mainStart = html.indexOf('<main ');
  const mainEnd = html.indexOf('</main>', mainStart);
  const documents = html.indexOf('id="tab-documents-content"');
  const phase = html.indexOf('id="mt-phase7-documents"');
  const legacy = html.indexOf('id="mt-legacy-documents"');
  assert.ok(mainStart < documents && documents < phase && phase < legacy && legacy < mainEnd);
  assert.equal((html.match(/id="tab-documents-content"/g) || []).length, 1);
});

test('legacy initialization and tab switching cannot replace the Phase 7 mount', async () => {
  const elements = {};
  const timers = [];
  const sections = ['contracts', 'certificates'].map(value => ({ dataset: { docSection: value } }));
  const main = { scrollTop: 0 };
  function node(id) {
    if (!elements[id]) {
      let html = '';
      elements[id] = {
        id, isConnected: true, style: {}, dataset: {}, value: '', textContent: '',
        classList: { add() {}, remove() {} },
        get innerHTML() { return html; },
        set innerHTML(value) {
          html = value;
          if (id === 'tab-documents-content') {
            node('mt-phase7-documents').isConnected = false;
            node('mt-legacy-documents').isConnected = false;
          }
        },
        querySelector(selector) { return selector === '#docPanel' ? node('docPanel') : null; },
        querySelectorAll() { return []; }
      };
    }
    return elements[id];
  }
  node('tab-documents-content');
  node('mt-phase7-documents');
  node('mt-legacy-documents');
  const document = {
    readyState: 'loading', head: { appendChild() {} },
    addEventListener() {},
    createElement() { return {}; },
    getElementById(id) {
      if (id === 'tab-history-content') return null;
      const el = node(id);
      return el.isConnected ? el : null;
    },
    querySelector(selector) { return selector === 'main' ? main : null; },
    querySelectorAll(selector) { return selector === '[data-doc-section]' ? sections : []; }
  };
  const user = { id: 'profile-1', role: 'management', status: 'active', fullName: 'HR' };
  const window = {
    MTAuth: {
      getUser: () => user, providerName: () => 'supabase', canAccess: () => true,
      onAuthStateChange(fn) { fn({ user, initialized: true }); }
    },
    MTDataService: { async select() { return { data: [] }; } },
    addEventListener() {}
  };
  const localStorage = { getItem() { return null; }, setItem() {} };
  const context = {
    window, document, localStorage, console: { log() {}, error() {} },
    setTimeout(fn, delay) { timers.push({ fn, delay }); }, alert() {}
  };
  function expose(file, marker, assignment) {
    const source = read(file);
    assert.ok(source.includes(marker));
    vm.runInNewContext(source.replace(marker, assignment + '\n' + marker), context, { filename: file });
  }
  expose('mt-batch4.js', "  if (document.readyState === 'loading') document.addEventListener", '  window.__batch = { onTab: onTab };');
  expose('mt-final.js', "  if (document.readyState === 'loading') document.addEventListener", '  window.__final = { ensureDocuments: ensureDocuments };');
  expose('mt-contracts-documents.js', "if(document.readyState==='loading')document.addEventListener", 'window.__phase = { boot: boot };');
  window.switchTab = id => { window.__batch.onTab(id); window.__final.ensureDocuments(); };

  window.__phase.boot();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(node('mt-phase7-documents').innerHTML, /Contracts & Certificates/);
  assert.equal(node('mt-phase7-documents').isConnected, true);

  window.switchTab('documents');
  timers.sort((a, b) => a.delay - b.delay).forEach(timer => timer.fn());
  assert.equal(node('mt-phase7-documents').isConnected, true);
  assert.match(node('mt-phase7-documents').innerHTML, /Contracts & Certificates/);
  assert.match(node('mt-legacy-documents').innerHTML, /id="docPanel"/);
  assert.match(node('docPanel').innerHTML, /Generate Contract/);

  const legacy = node('mt-legacy-documents').innerHTML;
  sections.find(button => button.dataset.docSection === 'certificates').onclick();
  assert.match(node('mtDocSection').innerHTML, /Certificates of Completion & Employment/);
  sections.find(button => button.dataset.docSection === 'contracts').onclick();
  assert.match(node('mtDocSection').innerHTML, />Contracts</);
  assert.equal(node('mt-legacy-documents').innerHTML, legacy);
  assert.equal(node('mt-phase7-documents').isConnected, true);
});
