/**
 * Critical UI recovery: Documents content, Masterlist, Font/Theme, sidebar dedupe
 */
(function () {
  'use strict';
  if (window.__mtCritical) return;
  window.__mtCritical = true;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ===== SIDEBAR: remove duplicates ===== */
  function dedupeNav() {
    const nav = document.querySelector('aside nav') || document.querySelector('aside .flex-1');
    if (!nav) return;
    const seen = new Set();
    [...nav.querySelectorAll('.nav-item, button[onclick*="switchTab"]')].forEach((btn) => {
      const key = (btn.id || '') + '|' + (btn.textContent || '').trim().toLowerCase();
      if (seen.has(key) || (btn.id && seen.has(btn.id))) {
        btn.remove();
        return;
      }
      seen.add(key);
      if (btn.id) seen.add(btn.id);
    });
  }

  /* ===== DOCUMENTS: rebuild if blank ===== */
  function documentsHTML() {
    return `
<div id="docMakerTopNav" class="sticky top-0 z-10 rounded-2xl p-3 mb-4 flex flex-wrap gap-2 text-xs font-bold border" style="background:var(--card,#fff);border-color:var(--line,#e2e8f0)">
  <span class="self-center mr-1" style="color:var(--mute,#64748b)">Document Maker</span>
  <button type="button" class="px-3 py-1.5 rounded-lg text-white" style="background:var(--acc,#1a5f2a)" onclick="document.getElementById('docGenContract')?.scrollIntoView({behavior:'smooth'})">Generate Contract</button>
  <button type="button" class="px-3 py-1.5 rounded-lg border" data-scroll="certificates">Certificates</button>
  <button type="button" class="px-3 py-1.5 rounded-lg border" data-scroll="infractions">Infractions / NTE</button>
  <button type="button" class="px-3 py-1.5 rounded-lg border" data-scroll="handbook">Playbook</button>
  <button type="button" class="px-3 py-1.5 rounded-lg border">Pending E-Signatures</button>
</div>
<div id="docGenContract" class="mb-6">
  <h1 class="text-xl font-extrabold mb-1" style="color:var(--ink,#0f172a)">Documents File</h1>
  <p class="text-xs mb-4" style="color:var(--mute,#64748b)">Generate contracts, certificates, infractions. Queue for e-sign.</p>
  <div class="rounded-2xl border p-5 mb-4" style="background:var(--card,#fff);border-color:var(--line,#e2e8f0)">
    <h2 class="font-bold text-sm mb-3">Generate Contract</h2>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
      <label class="block font-semibold">Employee / Contractor name
        <input id="docName" class="w-full mt-1 border rounded-xl px-3 py-2" placeholder="Full name" style="border-color:var(--line)">
      </label>
      <label class="block font-semibold">Position
        <select id="docPos" class="w-full mt-1 border rounded-xl px-3 py-2" style="border-color:var(--line)">
          <option>Live Anchor</option><option>Ecommerce Production Repacker</option>
          <option>Graphic Designer</option><option>KOL / Affiliate Manager</option>
          <option>Ecommerce Account Handler</option><option>Video Editor</option>
          <option>Multimedia Artist</option><option>HR / Admin</option>
        </select>
      </label>
      <label class="block font-semibold">Start date
        <input id="docStart" type="date" class="w-full mt-1 border rounded-xl px-3 py-2" style="border-color:var(--line)">
      </label>
      <label class="block font-semibold">Rate / notes
        <input id="docRate" class="w-full mt-1 border rounded-xl px-3 py-2" placeholder="PHP / notes" style="border-color:var(--line)">
      </label>
    </div>
    <button type="button" id="docGenBtn" class="mt-4 px-4 py-2.5 rounded-xl text-xs font-bold text-white" style="background:var(--acc,#1a5f2a)">Generate & queue for e-sign</button>
    <div id="docPreview" class="mt-4 text-xs hidden whitespace-pre-wrap border rounded-xl p-3" style="border-color:var(--line);background:var(--page,#f8fafc)"></div>
  </div>
  <div class="rounded-2xl border p-5" style="background:var(--card,#fff);border-color:var(--line,#e2e8f0)">
    <h2 class="font-bold text-sm mb-3">Download Ready Templates</h2>
    <div class="flex flex-wrap gap-2 text-xs">
      <a class="px-3 py-2 rounded-xl border font-semibold" href="03_COC_Internship_Template.docx" download>COC Internship Template</a>
      <a class="px-3 py-2 rounded-xl border font-semibold" href="01_Requisition_Form.docx" download>Requisition Form</a>
      <a class="px-3 py-2 rounded-xl border font-semibold" href="02_Accountability_Form.docx" download>Accountability Form</a>
      <a class="px-3 py-2 rounded-xl border font-semibold" href="Contract_Von_Mark_Sara_Production_Repacker_V2.docx" download>Sample Contract (Von Mark)</a>
    </div>
  </div>
</div>`;
  }

  function ensureDocuments() {
    let host = $('tab-documents-content');
    if (!host) {
      const main = document.querySelector('main') || $('appContainer');
      if (!main) return;
      host = document.createElement('div');
      host.id = 'tab-documents-content';
      host.className = 'tab-content space-y-6';
      main.appendChild(host);
    }
    const text = (host.textContent || '').replace(/\s+/g, ' ').trim();
    // Rebuild if essentially empty
    if (text.length < 40 || !host.querySelector('#docGenContract, #docMakerTopNav, input')) {
      host.innerHTML = documentsHTML();
      host.querySelector('#docGenBtn')?.addEventListener('click', () => {
        const name = $('docName')?.value?.trim();
        if (!name) { alert('Enter a name.'); return; }
        const pos = $('docPos')?.value || '';
        const start = $('docStart')?.value || '';
        const rate = $('docRate')?.value || '';
        const prev = $('docPreview');
        if (prev) {
          prev.classList.remove('hidden');
          prev.textContent =
            'INDEPENDENT CONTRACTOR AGREEMENT — M-THRYVE\n\n' +
            'Contractor: ' + name + '\nPosition: ' + pos + '\nStart: ' + start + '\nRate/Notes: ' + rate +
            '\n\nQueued for e-sign. Signatories: AJ Morales (Founder), Arrianne Castillo (HR), Contractor.';
        }
        alert('Contract drafted for ' + name + ' and queued for e-sign.');
      });
    }
    host.classList.remove('hidden');
    host.style.display = '';
    host.style.maxWidth = '920px';
    host.style.margin = '0 auto';
    // scroll main top
    const main = document.querySelector('main');
    if (main) main.scrollTop = 0;
  }

  /* ===== MASTERLIST: real people + Status column ===== */
  function fillMasterlist() {
    const people = (window.MT_ORG && window.MT_ORG.people) || [];
    if (!people.length) return;
    const tables = document.querySelectorAll('#tab-hr-content table, [id*="master"] table');
    tables.forEach((table) => {
      const thead = table.querySelector('thead tr');
      const tbody = table.querySelector('tbody');
      if (!thead || !tbody) return;
      // Rewrite header: Name, Role, Department, Position, Status, Profile complete
      thead.innerHTML = `
        <th class="p-3 text-left">Name</th>
        <th class="p-3 text-left">Role</th>
        <th class="p-3 text-left">Department</th>
        <th class="p-3 text-left">Position</th>
        <th class="p-3 text-left">Status</th>
        <th class="p-3 text-left">Profile complete</th>`;
      tbody.innerHTML = people.map((p) => {
        const status = p.status || 'Active';
        const complete = p.roleCard ? 'Yes' : '—';
        return `<tr>
          <td class="p-3"><button type="button" class="font-bold text-amber-700 hover:underline" data-vc="${esc(p.id)}">${esc(p.name)}</button></td>
          <td class="p-3">${/intern/i.test(p.title || '') ? 'Intern' : 'Contractor'}</td>
          <td class="p-3">${esc(p.dept || '')}</td>
          <td class="p-3">${esc(p.title || '')}</td>
          <td class="p-3"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${status === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}">${esc(status)}</span></td>
          <td class="p-3">${complete}</td>
        </tr>`;
      }).join('');
      tbody.querySelectorAll('[data-vc]').forEach((b) => {
        b.onclick = () => {
          if (window.openVCard) window.openVCard(b.getAttribute('data-vc'));
          else alert(b.textContent);
        };
      });
    });
  }

  /* ===== FONT + THEME — hard force ===== */
  const PACKS = {
    'deep-forest': { acc: '#1a5f2a', page: '#f3f6f4', card: '#fff', ink: '#0f172a', side: '#0f2918' },
    robot: { acc: '#0891b2', page: '#0f172a', card: '#1e293b', ink: '#e2e8f0', side: '#020617' },
    flower: { acc: '#db2777', page: '#fdf6f9', card: '#fff', ink: '#831843', side: '#4c0519' },
    dolphin: { acc: '#0284c7', page: '#f0f9ff', card: '#fff', ink: '#0c4a6e', side: '#0c4a6e' },
    dog: { acc: '#b45309', page: '#faf6f1', card: '#fff', ink: '#431407', side: '#431407' },
    elements: { acc: '#059669', page: '#f8fafc', card: '#fff', ink: '#0f172a', side: '#064e3b' },
    shapes: { acc: '#4f46e5', page: '#f1f5f9', card: '#fff', ink: '#1e1b4b', side: '#312e81' },
    cat: { acc: '#9333ea', page: '#faf5ff', card: '#fff', ink: '#3b0764', side: '#3b0764' },
    sweets: { acc: '#c026d3', page: '#faf5ff', card: '#fff', ink: '#701a75', side: '#701a75' },
    cupcake: { acc: '#db2777', page: '#fff7ed', card: '#fff', ink: '#9f1239', side: '#9f1239' },
    burger: { acc: '#c2410c', page: '#fff7ed', card: '#fff', ink: '#7c2d12', side: '#7c2d12' },
    fries: { acc: '#ca8a04', page: '#fef9c3', card: '#fff', ink: '#713f12', side: '#713f12' },
    chocolate: { acc: '#78350f', page: '#1c1410', card: '#292018', ink: '#fef3c7', side: '#1c1410' },
    stars: { acc: '#a78bfa', page: '#0b1026', card: '#151a32', ink: '#e0e7ff', side: '#0b1026' },
    marvel: { acc: '#dc2626', page: '#0c0a09', card: '#1c1917', ink: '#fef2f2', side: '#450a0a' }
  };

  function forcePack(raw) {
    const id = String(raw || 'deep-forest').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z-]/g, '');
    const key = Object.keys(PACKS).find((k) => id.includes(k) || k.includes(id)) || 'deep-forest';
    const p = PACKS[key];
    localStorage.setItem('mt_theme_pack', key);
    let st = $('mtCriticalTheme');
    if (!st) { st = document.createElement('style'); st.id = 'mtCriticalTheme'; document.head.appendChild(st); }
    st.textContent = `
      :root { --acc:${p.acc}; --page:${p.page}; --card:${p.card}; --ink:${p.ink}; --side:${p.side}; }
      body, #appContainer, main, .tab-content {
        background: ${p.page} !important;
        color: ${p.ink} !important;
      }
      aside, aside.bg-thryve-900, .bg-thryve-900, .bg-thryve-dark {
        background: ${p.side} !important;
      }
      .bg-white, .rounded-2xl.bg-white {
        background-color: ${p.card} !important;
        color: ${p.ink} !important;
      }
      button.bg-thryve-500, button.bg-thryve-600, .bg-emerald-800, .bg-thryve-500 {
        background: ${p.acc} !important;
        color: #fff !important;
      }
      h1,h2,h3,p,span,td,th,label,div { color: inherit; }
    `;
    document.documentElement.setAttribute('data-pack', key);
    return key;
  }

  function forceFont(name) {
    const f = name || localStorage.getItem('mt_font') || 'Inter';
    localStorage.setItem('mt_font', f);
    let link = $('mtCriticalFontLink');
    if (!link) {
      link = document.createElement('link');
      link.id = 'mtCriticalFontLink';
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    link.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(f).replace(/%20/g, '+') + ':wght@400;600;700;800&display=swap';
    let st = $('mtCriticalFont');
    if (!st) { st = document.createElement('style'); st.id = 'mtCriticalFont'; document.head.appendChild(st); }
    st.textContent = `html,body,button,input,select,textarea,h1,h2,h3,p,span,td,th,label,.nav-item{
      font-family:"${f}",system-ui,sans-serif !important;
    }`;
  }

  function wireSettingsHard() {
    const host = $('tab-settings-content');
    if (!host) return;
    const packSel = [...host.querySelectorAll('select')].find((s) =>
      [...s.options].some((o) => /dog|dolphin|robot|forest|flower|marvel/i.test(o.text + o.value))
    );
    const fontSel = [...host.querySelectorAll('select')].find((s) =>
      [...s.options].some((o) => /inter|roboto|open.?sans|montserrat|poppins/i.test(o.text + o.value))
    );
    if (packSel && !packSel.dataset.crit) {
      packSel.dataset.crit = '1';
      const apply = () => {
        const applied = forcePack(packSel.value);
        alert('Theme Pack applied: ' + applied);
      };
      packSel.addEventListener('change', apply);
      const btn = [...host.querySelectorAll('button')].find((b) => /Apply Theme/i.test(b.textContent || ''));
      if (btn) btn.onclick = (e) => { e.preventDefault(); apply(); };
    }
    if (fontSel && !fontSel.dataset.crit) {
      fontSel.dataset.crit = '1';
      fontSel.addEventListener('change', () => {
        forceFont(fontSel.value);
        alert('Font applied: ' + fontSel.value);
      });
    }
  }

  /* ===== HOOK ===== */
  function onTab(id) {
    dedupeNav();
    if (id === 'documents') {
      ensureDocuments();
      // hide other tabs explicitly
      document.querySelectorAll('.tab-content').forEach((el) => {
        if (el.id !== 'tab-documents-content') el.classList.add('hidden');
        else el.classList.remove('hidden');
      });
    }
    if (id === 'hr') setTimeout(fillMasterlist, 150);
    if (id === 'settings') setTimeout(wireSettingsHard, 100);
  }

  function boot() {
    dedupeNav();
    forceFont(localStorage.getItem('mt_font') || 'Inter');
    const pack = localStorage.getItem('mt_theme_pack');
    if (pack) forcePack(pack);

    const prev = window.switchTab;
    if (!window.__mtCritSwitch) {
      window.__mtCritSwitch = true;
      window.switchTab = function (id) {
        try {
          if (typeof prev === 'function') prev(id);
        } catch (e) {
          console.error(e);
          // fallback show
          document.querySelectorAll('.tab-content').forEach((el) => el.classList.add('hidden'));
          const t = document.getElementById('tab-' + id + '-content');
          if (t) t.classList.remove('hidden');
        }
        onTab(id);
      };
    }
    // Patch rebuildSidebar to dedupe after
    const rb = window.rebuildSidebar;
    if (typeof rb === 'function' && !window.__mtCritRB) {
      window.__mtCritRB = true;
      window.rebuildSidebar = function () {
        try { rb(); } catch (e) {}
        setTimeout(dedupeNav, 50);
      };
    }
    console.log('[ThryveOne] Critical fix loaded');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', () => setTimeout(boot, 500));
})();