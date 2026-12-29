/**
 * MT-Access Enhancement Layer
 * Org Chart · VCard · Design lock · OIC dept filter · Resignation panel · Request Hub assets
 * Does NOT invent Master List data — uses org-data.js + "Needs Admin Confirmation"
 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const LS = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };

  function people() {
    return (window.MT_ORG && window.MT_ORG.people) || [];
  }
  function byId(id) {
    return people().find((p) => p.id === id) || null;
  }
  function directReports(id) {
    return people().filter((p) => p.reportsTo === id);
  }

  /* ========== VCARD PANEL ========== */
  function ensureVCardUI() {
    if ($('mtVCardOverlay')) return;
    const div = document.createElement('div');
    div.id = 'mtVCardOverlay';
    div.className = 'fixed inset-0 z-[100] hidden';
    div.innerHTML = `
      <div class="absolute inset-0 bg-black/50 backdrop-blur-sm" data-close="1"></div>
      <div class="absolute right-0 top-0 h-full w-full max-w-md bg-white shadow-2xl overflow-y-auto border-l border-slate-200" id="mtVCardPanel" style="background:var(--card,#fff);color:var(--ink,#0c1a12)">
        <div class="sticky top-0 z-10 flex items-center justify-between p-4 border-b border-slate-200 bg-white/95" style="background:var(--card,#fff);border-color:var(--line,#e2e8f0)">
          <span class="font-bold text-sm">V-Card</span>
          <button data-close="1" class="p-2 rounded-lg hover:bg-slate-100 text-slate-500"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div id="mtVCardBody" class="p-5 space-y-4 text-sm"></div>
      </div>`;
    document.body.appendChild(div);
    div.addEventListener('click', (e) => {
      if (e.target.dataset.close) div.classList.add('hidden');
    });
  }

  function openVCard(personId) {
    ensureVCardUI();
    const p = byId(personId);
    const body = $('mtVCardBody');
    const overlay = $('mtVCardOverlay');
    if (!p || !body) return;
    const mgr = p.reportsTo ? byId(p.reportsTo) : null;
    const reports = directReports(p.id);
    const rc = p.roleCard || {};
    const na = 'Not yet available';
    const nac = 'Needs Admin Confirmation';

    body.innerHTML = `
      <div class="flex items-center gap-4">
        <div class="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-800 to-emerald-600 text-white flex items-center justify-center text-xl font-black shadow-lg">
          ${(p.name || '?').split(' ').map(w => w[0]).slice(0, 2).join('')}
        </div>
        <div>
          <div class="font-extrabold text-lg text-slate-900">${esc(p.name)}</div>
          <div class="text-emerald-700 font-semibold text-xs">${esc(p.title || nac)}</div>
          <div class="text-[11px] text-slate-500">${esc(p.dept || nac)}</div>
        </div>
      </div>
      <div class="grid grid-cols-2 gap-2 text-xs">
        <div class="p-2 rounded-xl bg-slate-50 border border-slate-100"><div class="text-slate-400 font-bold text-[10px]">EMPLOYEE NO.</div>${esc(p.empNo || nac)}</div>
        <div class="p-2 rounded-xl bg-slate-50 border border-slate-100"><div class="text-slate-400 font-bold text-[10px]">STATUS</div>${esc(p.status || nac)}</div>
      </div>
      ${p.titleHistory ? `<p class="text-[10px] text-slate-400">Title history: ${esc(p.titleHistory.join(', '))}</p>` : ''}

      <div>
        <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Reporting</div>
        <div class="space-y-1 text-xs">
          <div>Reports To:
            ${mgr ? `<button class="text-emerald-700 font-bold underline" data-vc="${mgr.id}">${esc(mgr.name)}</button> <span class="text-slate-400">(${esc(mgr.title)})</span>` : `<span class="text-slate-500">${p.reportsTo === null ? '—' : nac}</span>`}
          </div>
          <div>Direct Reports:
            ${reports.length ? reports.map(r => `<button class="text-emerald-700 font-bold underline mr-2" data-vc="${r.id}">${esc(r.name)}</button>`).join('') : '<span class="text-slate-500">None listed</span>'}
          </div>
        </div>
      </div>

      <div>
        <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Role</div>
        <p class="text-xs text-slate-700 mb-2">${esc(rc.jd || na)}</p>
        <div class="text-[10px] font-bold text-slate-500">Responsibilities</div>
        <ul class="list-disc pl-4 text-xs text-slate-600">${(rc.responsibilities || []).map(x => `<li>${esc(x)}</li>`).join('') || `<li class="text-slate-400">${na}</li>`}</ul>
        <div class="text-[10px] font-bold text-slate-500 mt-2">Key Outputs</div>
        <ul class="list-disc pl-4 text-xs text-slate-600">${(rc.outputs || []).map(x => `<li>${esc(x)}</li>`).join('') || `<li class="text-slate-400">${na}</li>`}</ul>
      </div>

      <div>
        <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">KPI</div>
        ${(rc.kpis || []).length ? `<table class="w-full text-[11px]"><tr class="text-slate-400"><th class="text-left py-1">KPI</th><th>Target</th><th>Weight</th></tr>${rc.kpis.map(k => `<tr class="border-t border-slate-100"><td class="py-1">${esc(k.name)}</td><td>${esc(k.target)}</td><td>${esc(k.weight || nac)}</td></tr>`).join('')}</table>` : `<p class="text-xs text-slate-400">${na} — load V2 Role Cards to populate.</p>`}
      </div>

      <div class="text-xs">
        <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">SOP / Escalation / Rights</div>
        <p>SOP: ${esc(rc.sop || na)}</p>
        <p>Escalation: ${esc(rc.escalation || na)}</p>
        <p>AI / Copilot: ${esc(rc.ai || na)}</p>
        <p>Decision Rights: ${esc(rc.rights || na)}</p>
      </div>
      <div class="text-[10px] px-2 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-100">V2 Role Cards & KPI System · September 2026</div>
      <p class="text-[10px] text-slate-400 border-t pt-3">Data from confirmed company records only. Gaps marked for Admin update (Master List / V2 Role Cards).</p>
    `;
    body.querySelectorAll('[data-vc]').forEach((btn) => {
      btn.onclick = () => openVCard(btn.dataset.vc);
    });
    overlay.classList.remove('hidden');
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  /* ========== ORG CHART ========== */
  function orgChartHTML() {
    const list = people();
    const roots = list.filter((p) => !p.reportsTo);
    function node(p, depth) {
      const kids = directReports(p.id);
      return `
        <div class="flex flex-col items-center">
          <button type="button" data-vc="${p.id}" class="group text-left bg-white border border-slate-200 hover:border-emerald-500 hover:shadow-lg rounded-2xl p-3 min-w-[160px] max-w-[200px] transition shadow-sm">
            <div class="flex items-center gap-2">
              <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-900 to-emerald-600 text-white text-xs font-black flex items-center justify-center">${(p.name || '?').split(' ').map(w => w[0]).slice(0, 2).join('')}</div>
              <div class="min-w-0">
                <div class="font-bold text-xs text-slate-900 truncate group-hover:text-emerald-800">${esc(p.name)}</div>
                <div class="text-[10px] text-emerald-700 font-semibold truncate">${esc(p.title)}</div>
                <div class="text-[9px] text-slate-400 truncate">${esc(p.dept)}</div>
              </div>
            </div>
          </button>
          ${kids.length ? `<div class="w-px h-4 bg-slate-300"></div><div class="flex flex-wrap justify-center gap-4 pt-1 border-t border-slate-200">${kids.map((k) => node(k, depth + 1)).join('')}</div>` : ''}
        </div>`;
    }
    return `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h1 class="text-xl font-extrabold text-slate-900">Organizational Chart & SOP</h1>
          <p class="text-xs text-slate-500">Interactive · Click any person for V-Card. Leadership seeded from confirmed records only.</p>
        </div>
        <span class="text-[10px] px-2 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold">Upload Master List + V2 Role Cards to complete roster</span>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-6 overflow-x-auto">
        <div class="flex flex-wrap justify-center gap-8 min-w-[280px]">
          ${roots.map((r) => node(r, 0)).join('') || '<p class="text-sm text-slate-400">No org data loaded.</p>'}
        </div>
      </div>
      <div class="mt-4 bg-slate-50 rounded-xl p-4 text-xs text-slate-600">
        <strong>Directory</strong>
        <div class="mt-2 grid sm:grid-cols-2 gap-2">
          ${list.map((p) => `<button data-vc="${p.id}" class="text-left p-2 rounded-lg bg-white border border-slate-100 hover:border-emerald-400"><span class="font-bold text-slate-800">${esc(p.name)}</span> · ${esc(p.title)} · <span class="text-slate-400">${esc(p.dept)}</span></button>`).join('')}
        </div>
      </div>`;
  }

  function bindOrgClicks(root) {
    (root || document).querySelectorAll('[data-vc]').forEach((btn) => {
      btn.onclick = (e) => {
        e.preventDefault();
        openVCard(btn.dataset.vc);
      };
    });
  }

  /* ========== OIC MENU (strict) ========== */
  const OIC_NAV = [
    { id: 'teamoverview', label: 'Team Overview', icon: 'fa-chart-pie' },
    { id: 'home', label: 'Home', icon: 'fa-house' },
    { id: 'eprofile', label: 'Profile', icon: 'fa-id-card' },
    { id: 'chat', label: 'Messenger', icon: 'fa-comments' },
    { id: 'documents', label: 'Documents File', icon: 'fa-file-signature' },
    // dept-specific injected below
    { id: 'handbook', label: 'Handbook', icon: 'fa-book' },
    { id: 'schedule', label: 'Calendar Assignment', icon: 'fa-calendar-days' },
    { id: 'ai', label: 'Matt', icon: 'fa-robot' },
    { id: 'orgchart', label: 'Organizational Chart & SOP', icon: 'fa-sitemap' },
    { id: 'requests', label: 'Request Hub', icon: 'fa-inbox' },
    { id: 'settings', label: 'Settings', icon: 'fa-gear' }
  ];

  function oicDeptTabs(dept) {
    const d = (dept || '').toLowerCase();
    const tabs = [];
    if (/hr|admin/.test(d)) tabs.push({ id: 'hr', label: 'HR Management', icon: 'fa-user-tie' });
    if (/market|ecom|kol|creative/.test(d)) {
      tabs.push({ id: 'ecommerce', label: 'E-commerce', icon: 'fa-store' });
      tabs.push({ id: 'creatives', label: 'Creatives Media', icon: 'fa-palette' });
    }
    if (/live|ops|anchor/.test(d)) tabs.push({ id: 'liveops', label: 'Live Operations', icon: 'fa-video' });
    if (/intern|admin/.test(d)) tabs.push({ id: 'interns', label: 'Intern Manpower', icon: 'fa-graduation-cap' });
    // If unknown dept, show Department Analytics placeholder only
    if (!tabs.length) tabs.push({ id: 'hr', label: 'Department Analytics', icon: 'fa-chart-line' });
    return tabs;
  }

  /* ========== RESIGNATION OIC QUEUE ========== */
  function resignationQueueHTML() {
    const list = LS.get('mt_resignations', []);
    if (!list.length) return '<p class="text-xs text-slate-400">No pending resignations.</p>';
    return list.map((r) => `
      <div class="p-3 border border-slate-200 rounded-xl mb-2 text-xs bg-white">
        <div class="font-bold">${esc(r.name)}</div>
        <div class="text-slate-500">${esc(r.reason || '')}</div>
        <div class="text-amber-700 font-semibold mt-1">${esc(r.status)}</div>
        <div class="flex flex-wrap gap-2 mt-2">
          <button class="px-2 py-1 bg-slate-800 text-white rounded-lg" onclick="oicResignAction(${r.id},'acknowledge')">Acknowledge</button>
          <button class="px-2 py-1 bg-emerald-600 text-white rounded-lg" onclick="oicResignAction(${r.id},'accept')">Accept</button>
          <button class="px-2 py-1 bg-rose-600 text-white rounded-lg" onclick="oicResignAction(${r.id},'reject')">Reject</button>
        </div>
      </div>`).join('');
  }

  /* ========== DESIGN: force premium green theme, kill pink ========== */
  function lockDesign() {
    // Remove pink palette options from any select
    document.querySelectorAll('#palSel option, #settingsPal option').forEach((opt) => {
      if (/pink|bubblegum/i.test(opt.value + opt.textContent)) opt.remove();
    });
    // Instagram pink stats → emerald
    document.querySelectorAll('.text-pink-600').forEach((el) => {
      el.classList.remove('text-pink-600');
      el.classList.add('text-emerald-600');
    });
    // Inject corporate CSS once
    if ($('mt-corporate-css')) return;
    const st = document.createElement('style');
    st.id = 'mt-corporate-css';
    st.textContent = `
      :root, html[data-pal="premium"], html {
        --ink: #0c1a12; --mute: #5c6b63; --page: #f4f7f5; --card: #ffffff;
        --line: #c8d9ce; --acc: #1a5f2a; --acc2: #c9a227; --onacc: #ffffff;
        --side: #0a2814; --side2: #143d22;
      }
      #authContainer .text-pink-500, #authContainer .bg-pink-500 { display: none !important; }
      .nav-item.bg-thryve-500, .bg-thryve-500, .bg-thryve-600 {
        background: linear-gradient(135deg, #1a5f2a, #0b3c18) !important;
        color: #fff !important;
      }
      aside { background: linear-gradient(180deg, #0a2814 0%, #022c0e 100%) !important; }
    `;
    document.head.appendChild(st);
  }

  /* ========== HOOK switchTab for orgchart / vcard ========== */
  
  function fillMasterlistFromOrg() {
    if (!window.MT_CONFIG || window.MT_CONFIG.authMode !== 'demo') return;
    const list = people(); // TDZ fix
    // Try common masterlist tbody selectors
    const tables = document.querySelectorAll('#tab-hr-content table tbody, [id*="master"] tbody, #tab-hr-content tbody');
    tables.forEach(tb => {
      if (!tb || tb.dataset.orgFilled) return;
      // only fill if looks empty or demo names
      const text = tb.textContent || '';
      if (people.length && (text.includes('Ana Reyes') || text.includes('Angela Vance') || tb.children.length < 3)) {
        tb.innerHTML = people.map(p => `<tr>
          <td class="p-3"><button type="button" class="font-bold text-emerald-700 hover:underline" data-vc="${p.id}">${p.name}</button></td>
          <td class="p-3">Contractor</td>
          <td class="p-3">${p.dept||''}</td>
          <td class="p-3">${p.title||''}</td>
          <td class="p-3">${p.empNo||'—'}</td>
          <td class="p-3">Active</td>
        </tr>`).join('');
        tb.dataset.orgFilled = '1';
        bindOrgClicks(tb);
      }
    });
  }

  function enhanceSwitch() {
    if (window.__mtEnhanceHooked) return;
    window.__mtEnhanceHooked = true;
    const prev = window.switchTab;
    window.switchTab = function (id) {
      if (typeof prev === 'function') prev(id);
      if (id === 'orgchart') {
        let el = $('tab-orgchart-content');
        if (!el) {
          const host = document.querySelector('main');
          if (host) {
            el = document.createElement('div');
            el.id = 'tab-orgchart-content';
            el.className = 'tab-content space-y-6';
            host.appendChild(el);
          }
        }
        if (el) {
          el.innerHTML = orgChartHTML();
          el.classList.remove('hidden');
          bindOrgClicks(el);
        }
      }
      if (id === 'vcard') {
        const first = people()[0];
        if (first) openVCard(first.id);
      }
      if (id === 'requests') {
        // inject resignation queue for oic/management
        setTimeout(() => {
          const main = $('tab-requests-content') || document.querySelector('#tab-requests-content');
          if (main && !main.querySelector('#resignQueue')) {
            const box = document.createElement('div');
            box.id = 'resignQueue';
            box.className = 'mt-4 bg-white rounded-2xl border border-slate-200 p-4';
            box.innerHTML = '<h3 class="font-bold text-sm mb-2">Resignation Queue (OIC / Management)</h3>' + resignationQueueHTML();
            main.appendChild(box);
          }
        }, 100);
      }
    };
  }

  

  /* ========== FULL SETTINGS PAGE ========== */
  function renderFullSettings() {
    const host = $('tab-settings-content');
    if (!host) return;
    const role = (window.__MT && window.__MT.me && window.__MT.me.role) || localStorage.getItem('mt_demo_role') || 'management';
    const isMgmt = /management|admin|oic/i.test(role);
    const acc = JSON.parse(localStorage.getItem('mt_account') || '{}');
    const lang = localStorage.getItem('mt_lang') || 'en';
    const pal = document.documentElement.getAttribute('data-pal') || 'premium';

    host.innerHTML = `
      <h1 class="text-xl font-extrabold text-slate-900 mb-1">Settings</h1>
      <p class="text-xs text-slate-500 mb-4">Language, theme, colors, and account security</p>

      <div class="grid lg:grid-cols-2 gap-4">
        <!-- Language -->
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 class="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2"><i class="fa-solid fa-language text-emerald-700"></i> Language</h2>
          <select id="setLang" class="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
            <option value="en" ${lang==='en'?'selected':''}>English</option>
            <option value="fil" ${lang==='fil'?'selected':''}>Tagalog (Filipino)</option>
          </select>
          <p class="text-[10px] text-slate-400 mt-2">Applies labels across the app where translations exist.</p>
        </div>

        <!-- Theme -->
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 class="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2"><i class="fa-solid fa-moon text-emerald-700"></i> Theme</h2>
          <select id="setThemeMode" class="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
            <option value="light">Light</option>
            <option value="dark">Dark</option>
            <option value="system">System</option>
          </select>
        </div>

        <!-- Color palette -->
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm lg:col-span-2">
          <h2 class="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2"><i class="fa-solid fa-palette text-emerald-700"></i> Color</h2>
          <div class="flex flex-wrap gap-2" id="setColorGrid">
            ${[['premium','Premium Emerald/Gold'],['emerald','Emerald'],['gold','Gold'],['aesthetic','Aesthetic'],['pastel-mint','Pastel Mint'],['pastel-cream','Pastel Cream'],['cloud','Cloud'],['dark-premium','Dark Premium'],['dark-gold','Dark Gold'],['dark-blue','Dark Blue']].map(([v,l]) =>
              `<button type="button" data-pal="${v}" class="px-3 py-2 rounded-xl text-xs font-bold border ${pal===v?'border-emerald-600 bg-emerald-50 text-emerald-900':'border-slate-200 bg-white text-slate-700'} hover:border-emerald-400">${l}</button>`
            ).join('')}
          </div>
          <p class="text-[10px] text-slate-400 mt-2">Whole app updates: sidebar, cards, buttons, calendar, tables. No pink.</p>
        </div>

        <!-- Font + Theme Pack -->
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 class="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2"><i class="fa-solid fa-font text-emerald-700"></i> Font</h2>
          <select id="setFont" class="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
            ${['Inter','Roboto','Poppins','Open Sans','Montserrat','Nunito'].map(f => `<option value="${f}" ${((localStorage.getItem('mt_font')||'Inter')===f)?'selected':''}>${f}</option>`).join('')}
          </select>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 class="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2"><i class="fa-solid fa-swatchbook text-emerald-700"></i> Theme Pack</h2>
          <select id="setThemePack" class="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
            ${[['deep-forest','🌲 Deep Forest'],['robot','🤖 Robot'],['flower','🌸 Flower'],['dog','🐶 Dog'],['elements','🧩 Elements'],['dolphin','🐬 Dolphin'],['shapes','🔷 Shapes'],['cat','🐱 Cat'],['sweets','🍬 Sweets'],['cupcake','🧁 Cupcake'],['burger','🍔 Burger'],['fries','🍟 Fries'],['chocolate','🍫 Chocolate'],['stars','⭐ Stars'],['marvel','🦸 Marvel']].map(([v,l]) => `<option value="${v}" ${((localStorage.getItem('mt_theme_pack')||'deep-forest')===v)?'selected':''}>${l}</option>`).join('')}
          </select>
          <p class="text-[10px] text-slate-400 mt-2">Applies pack accents across the app.</p>
        </div>

        <!-- Account -->
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm lg:col-span-2">
          <h2 class="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2"><i class="fa-solid fa-user-shield text-emerald-700"></i> Account Settings</h2>

          <div class="mb-4">
            <h3 class="text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-2">Privacy</h3>
            <label class="flex items-center gap-2 text-xs text-slate-700 mb-2"><input type="checkbox" id="setPrivProfile" ${acc.hideProfile?'':'checked'}> Show my profile to teammates</label>
            <label class="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" id="setPrivEmail" ${acc.hideEmail?'':'checked'}> Show email to Management / OIC only</label>
          </div>

          <div class="grid sm:grid-cols-2 gap-3 mb-4">
            <div>
              <label class="text-[11px] font-bold text-slate-500">Email</label>
              <input id="setEmail" type="email" class="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl" value="${acc.email||''}" placeholder="name@company.com">
            </div>
            <div>
              <label class="text-[11px] font-bold text-slate-500">New Password</label>
              <input id="setPass" type="password" class="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl" placeholder="Leave blank to keep">
            </div>
            <div>
              <label class="text-[11px] font-bold text-slate-500">Security PIN (4 digits)</label>
              <input id="setPin" type="password" maxlength="4" inputmode="numeric" class="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl" placeholder="••••">
            </div>
            <div class="flex items-end">
              <button type="button" id="setSaveAccount" class="w-full py-2.5 rounded-xl bg-emerald-800 text-white text-sm font-bold hover:bg-emerald-700">Save Account</button>
            </div>
          </div>

          ${isMgmt ? `
          <div class="border-t border-slate-100 pt-4 mt-2">
            <h3 class="text-[11px] font-bold uppercase tracking-wide text-amber-700 mb-2">Management — Unlock / Reset Contractor</h3>
            <p class="text-[10px] text-slate-500 mb-2">Use when a contractor is locked out of PIN or password.</p>
            <div class="flex flex-wrap gap-2 items-end">
              <div class="flex-1 min-w-[140px]">
                <label class="text-[11px] font-bold text-slate-500">Contractor name or Emp No.</label>
                <input id="setUnlockWho" class="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl" placeholder="e.g. MT047 or Junela">
              </div>
              <div>
                <label class="text-[11px] font-bold text-slate-500">Temp PIN</label>
                <input id="setUnlockPin" maxlength="4" class="w-24 mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl" placeholder="1234">
              </div>
              <button type="button" id="setUnlockBtn" class="px-4 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-bold">Reset PIN</button>
            </div>
            <p id="setUnlockMsg" class="text-[11px] text-emerald-700 mt-2"></p>
          </div>` : ''}
        </div>

        <!-- Danger zone -->
        <div class="bg-white rounded-2xl border border-rose-200 p-5 shadow-sm lg:col-span-2">
          <h2 class="font-bold text-sm text-rose-700 mb-2 flex items-center gap-2"><i class="fa-solid fa-triangle-exclamation"></i> Delete Profile</h2>
          <p class="text-xs text-slate-500 mb-3">Permanently removes local profile data on this device. Management may still retain HR records.</p>
          <button type="button" id="setDeleteProfile" class="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700">Delete My Profile</button>
        </div>
      </div>
    `;

    // Bind
    const langEl = $('setLang');
    if (langEl) langEl.onchange = () => {
      localStorage.setItem('mt_lang', langEl.value);
      const ls = $('langSel'); if (ls) { ls.value = langEl.value; ls.dispatchEvent(new Event('change')); }
    };
    const tm = $('setThemeMode');
    if (tm) {
      tm.value = localStorage.getItem('mt_theme_mode') || 'light';
      tm.onchange = () => {
        localStorage.setItem('mt_theme_mode', tm.value);
        document.documentElement.classList.toggle('dark', tm.value === 'dark');
      };
    }
    const setFont = $('setFont');
    if (setFont) setFont.onchange = () => {
      localStorage.setItem('mt_font', setFont.value);
      document.documentElement.style.setProperty('--font-main', setFont.value);
      document.body.style.fontFamily = "'" + setFont.value + "', system-ui, sans-serif";
      if (window.setFont) try { window.setFont(setFont.value); } catch(e) {}
    };
    const setPack = $('setThemePack');
    if (setPack) setPack.onchange = () => {
      const v = setPack.value;
      localStorage.setItem('mt_theme_pack', v);
      document.documentElement.setAttribute('data-pack', v);
      const packMap = {
        'deep-forest': 'premium', 'robot': 'dark-blue', 'ocean': 'cloud',
        'royal': 'pastel-lilac', 'sunset': 'gold', 'midnight': 'dark-premium'
      };
      const pal = packMap[v] || 'premium';
      document.documentElement.setAttribute('data-pal', pal);
      localStorage.setItem('mt_pal', pal);
      if (window.setPal) try { window.setPal(pal); } catch(e) {}
      if (window.applyPal) try { window.applyPal(pal); } catch(e) {}
    };
    // apply saved font on open
    const savedFont = localStorage.getItem('mt_font') || 'Inter';
    document.body.style.fontFamily = "'" + savedFont + "', system-ui, sans-serif";

    host.querySelectorAll('#setColorGrid [data-pal]').forEach(btn => {

      btn.onclick = () => {
        const v = btn.getAttribute('data-pal');
        document.documentElement.setAttribute('data-pal', v);
        localStorage.setItem('mt_pal', v);
        if (window.setPal) try { window.setPal(v); } catch(e) {}
        const ps = $('palSel'); if (ps) { ps.value = v; ps.dispatchEvent(new Event('change')); }
        renderFullSettings();
      };
    });
    const save = $('setSaveAccount');
    if (save) save.onclick = async () => {
      const next = {
        email: ($('setEmail')||{}).value || '',
        hideProfile: !($('setPrivProfile')||{}).checked,
        hideEmail: !($('setPrivEmail')||{}).checked
      };
      const pin = ($('setPin')||{}).value;
      if (pin && !/^\d{4}$/.test(pin)) return alert('PIN must be 4 digits.');
      if (pin) next.pin = pin;
      const pass = ($('setPass')||{}).value;
      if (pass) next.passwordSet = true;
      if (window.MT_FRONTEND_MODE === 'production') {
        if (!window.MTAuth) return alert('Authentication is unavailable.');
        const user = window.MTAuth.getUser ? window.MTAuth.getUser() : null;
        if (!user) return alert('Sign in before changing account settings.');
        save.disabled = true;
        try {
          if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.email) && next.email !== String(user.email || '').trim()) {
            const emailResult = await window.MTAuth.updateEmail(next.email);
            if (!emailResult || !emailResult.ok) throw new Error(emailResult && emailResult.error || 'Email address could not be changed.');
            if (window.MTDataService) {
              await window.MTDataService.update('profiles', { email: next.email }, {
                filters: [{ column: 'id', value: user.id }],
                returning: 'id,email',
                maybeSingle: true
              });
            }
            user.email = next.email;
          }
          if (pass) {
            const passwordResult = await window.MTAuth.changePassword(pass);
            if (!passwordResult || !passwordResult.ok) throw new Error(passwordResult && passwordResult.error || 'Password could not be changed.');
          }
          alert('Account settings saved successfully.');
        } catch (error) {
          alert(error && error.message ? error.message : 'Account settings could not be saved.');
        } finally {
          save.disabled = false;
        }
        return;
      }
      localStorage.setItem('mt_account', JSON.stringify(next));
      if (pin) {
        try {
          const pins = JSON.parse(localStorage.getItem('mt_pin')||'{}');
          pins.demo = pin;
          localStorage.setItem('mt_pin', JSON.stringify(pins));
        } catch(e) {}
      }
      alert('Account settings saved.');
    };
    const un = $('setUnlockBtn');
    if (un) un.onclick = () => {
      const who = (($('setUnlockWho')||{}).value || '').trim();
      const pin = (($('setUnlockPin')||{}).value || '').trim();
      if (!who || !/^\d{4}$/.test(pin)) return alert('Enter contractor + 4-digit temp PIN.');
      const map = JSON.parse(localStorage.getItem('mt_mgmt_pin_resets')||'{}');
      map[who.toLowerCase()] = { pin, at: new Date().toISOString(), by: 'management' };
      localStorage.setItem('mt_mgmt_pin_resets', JSON.stringify(map));
      const msg = $('setUnlockMsg');
      if (msg) msg.textContent = 'Temporary PIN set for "' + who + '". Contractor can log in with PIN ' + pin + '.';
    };
    const del = $('setDeleteProfile');
    if (del) del.onclick = () => {
      if (!confirm('Delete local profile data? This cannot be undone on this device.')) return;
      ['mt_account','mt_pin','mt_demo_role'].forEach(k => localStorage.removeItem(k));
      alert('Profile data cleared. You will return to login.');
      if (window.logout) window.logout();
      else location.reload();
    };
  }

  // Hook settings tab
  if (!window.__mtSettingsHooked) {
  window.__mtSettingsHooked = true;
  const _st = window.switchTab;
  window.switchTab = function(id) {
    if (typeof _st === 'function') _st(id);
    if (id === 'settings') setTimeout(renderFullSettings, 100);
    if (id === 'hr' || id === 'teamoverview') setTimeout(fillMasterlistFromOrg, 200);
  };
  }
  window.renderFullSettings = renderFullSettings;

function boot() {
    lockDesign();
    enhanceSwitch();
    ensureVCardUI();
    // Ensure org chart tab exists
    if (!$('tab-orgchart-content')) {
      const host = document.querySelector('main');
      if (host) {
        const el = document.createElement('div');
        el.id = 'tab-orgchart-content';
        el.className = 'tab-content space-y-6 hidden';
        host.appendChild(el);
      }
    }
    const _f = localStorage.getItem('mt_font') || 'Inter';
    document.body.style.fontFamily = "'" + _f + "', system-ui, sans-serif";
    const _pk = localStorage.getItem('mt_theme_pack');
    if (_pk) document.documentElement.setAttribute('data-pack', _pk);
    console.log('[MT-Access Enhance] Org Chart + VCard ready. People:', people().length);
    if ($('tab-settings-content') && !$('tab-settings-content').classList.contains('hidden')) renderFullSettings();
  }

  if (window.__mtEnhanceBooted) return;
  window.__mtEnhanceBooted = true;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.openVCard = openVCard;
  window.MT_openOrgChart = () => window.switchTab && switchTab('orgchart');
})();
