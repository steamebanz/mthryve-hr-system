/**
 * ThryveOne Core — Role-based navigation, themes, resignation, requisition, Matt
 * Loads after modules.js / cloud.js
 */
(function () {
  'use strict';

  const LS = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };

  /* ========== THEMES: Aesthetic · Pastel · Premium (+ logo green/gold) ========== */
  const PALS = [
    ['emerald', 'Logo · Emerald'],
    ['gold', 'Logo · Gold'],
    ['premium', 'Premium · Deep Forest'],
    ['aesthetic', 'Aesthetic · Sage'],
    ['pastel-mint', 'Pastel · Mint'],
    ['pastel-cream', 'Pastel · Cream'],
    ['pastel-lilac', 'Pastel · Lilac'],
    ['cloud', 'Aesthetic · Sky'],
    ['dark-blue', 'Dark · Navy'],
    ['dark-silver', 'Dark · Silver'],
    ['dark-gold', 'Dark · Gold'],
    ['dark-premium', 'Dark · Premium']
  ];

  const PAL_CSS = {
    emerald: { ink:'#0b1220', mute:'#64748b', page:'#f0fdf4', card:'#ffffff', line:'#d1fae5', acc:'#10b981', acc2:'#047857', onacc:'#06260f', side:'#022c0e', side2:'#0b3c18' },
    gold: { ink:'#1a1200', mute:'#78716c', page:'#fffbeb', card:'#ffffff', line:'#fde68a', acc:'#d4a017', acc2:'#a16207', onacc:'#1f1500', side:'#2a2108', side2:'#3d3010' },
    premium: { ink:'#0c1a12', mute:'#5c6b63', page:'#f4f7f5', card:'#ffffff', line:'#c8d9ce', acc:'#1a5f2a', acc2:'#c9a227', onacc:'#ffffff', side:'#0a2814', side2:'#143d22' },
    aesthetic: { ink:'#1c1917', mute:'#78716c', page:'#f5f5f4', card:'#fafaf9', line:'#e7e5e4', acc:'#4d7c5a', acc2:'#3f6b4a', onacc:'#fff', side:'#1c2e22', side2:'#2a4033' },
    'pastel-mint': { ink:'#1e3a2f', mute:'#6b8f7a', page:'#ecfdf5', card:'#f0fdf4', line:'#a7f3d0', acc:'#6ee7b7', acc2:'#059669', onacc:'#064e3b', side:'#134e3a', side2:'#166534' },
    'pastel-cream': { ink:'#44403c', mute:'#a8a29e', page:'#fefce8', card:'#fffef5', line:'#fef08a', acc:'#facc15', acc2:'#ca8a04', onacc:'#422006', side:'#422006', side2:'#713f12' },
    'pastel-lilac': { ink:'#3b0764', mute:'#7c3aed', page:'#faf5ff', card:'#f5f3ff', line:'#e9d5ff', acc:'#a78bfa', acc2:'#7c3aed', onacc:'#fff', side:'#2e1065', side2:'#4c1d95' },
    cloud: { ink:'#0c4a6e', mute:'#64748b', page:'#f0f9ff', card:'#ffffff', line:'#bae6fd', acc:'#0ea5e9', acc2:'#0369a1', onacc:'#fff', side:'#0c4a6e', side2:'#075985' },
    'dark-blue': { ink:'#f1f5f9', mute:'#94a3b8', page:'#0b1220', card:'#131c2e', line:'#243049', acc:'#3b82f6', acc2:'#60a5fa', onacc:'#fff', side:'#0a0f1a', side2:'#131c2e' },
    'dark-silver': { ink:'#f1f5f9', mute:'#94a3b8', page:'#0f1419', card:'#1a222d', line:'#2d3748', acc:'#94a3b8', acc2:'#cbd5e1', onacc:'#0b1220', side:'#0a0f1a', side2:'#1a222d' },
    'dark-gold': { ink:'#faf6eb', mute:'#a8a29e', page:'#12100a', card:'#1c1810', line:'#3d3420', acc:'#e0b13a', acc2:'#f0c85a', onacc:'#1a1200', side:'#0f0d08', side2:'#1c1810' },
    'dark-premium': { ink:'#ecfdf5', mute:'#86efac', page:'#05140a', card:'#0a1f12', line:'#14532d', acc:'#c9a227', acc2:'#e8c547', onacc:'#05140a', side:'#022c0e', side2:'#0a2814' }
  };

  function applyPal(p) {
    const c = PAL_CSS[p] || PAL_CSS.premium;
    const r = document.documentElement;
    Object.entries(c).forEach(([k, v]) => r.style.setProperty('--' + k, v));
    r.dataset.pal = p;
    r.classList.toggle('dark', p.startsWith('dark'));
    document.body.style.backgroundColor = c.page;
    LS.set('mt_pal', p);
    const sel = document.getElementById('palSel');
    if (sel && sel.value !== p) sel.value = p;
  }

  window.setPal = applyPal;
  window.__THRYVE_PALS = PALS;

  /* ========== ROLE NAV MAP ========== */
  // Keys match existing tab ids where possible; new ones we create stubs for
  const NAV = {
    management: [
      { id: 'teamoverview', label: 'Team Overview', icon: 'fa-chart-pie' },
      { id: 'home', label: 'Home', icon: 'fa-house' },
      { id: 'eprofile', label: 'Profile', icon: 'fa-id-card' },
      { id: 'hub', label: "What's New!", icon: 'fa-bullhorn' },
      { id: 'chat', label: 'MyKatalk', icon: 'fa-comments' },
      { id: 'hr', label: 'HR Management', icon: 'fa-user-tie' },
      { id: 'ecommerce', label: 'E-commerce', icon: 'fa-store' },
      { id: 'creatives', label: 'Creatives Media', icon: 'fa-palette' },
      { id: 'liveops', label: 'Live Operations', icon: 'fa-video' },
      { id: 'interns', label: 'Intern Manpower', icon: 'fa-graduation-cap' },
      { id: 'handbook', label: 'Playbook', icon: 'fa-book' },
      { id: 'schedule', label: 'Calendar Assignment', icon: 'fa-calendar-days' },
      { id: 'ai', label: 'Matt', icon: 'fa-robot' },
      { id: 'orgchart', label: 'Organizational Chart & SOP', icon: 'fa-sitemap' },
      { id: 'requests', label: 'Request Hub', icon: 'fa-inbox' },
      { id: 'settings', label: 'Settings', icon: 'fa-gear' }
    ],
    oic: [
      { id: 'teamoverview', label: 'Team Overview', icon: 'fa-chart-pie' },
      { id: 'home', label: 'Home', icon: 'fa-house' },
      { id: 'eprofile', label: 'Profile', icon: 'fa-id-card' },
      { id: 'hub', label: "What's New!", icon: 'fa-bullhorn' },
      { id: 'chat', label: 'MyKatalk', icon: 'fa-comments' },
      { id: 'deptanalytics', label: 'Department Analytics', icon: 'fa-chart-line' },
      { id: 'handbook', label: 'Playbook', icon: 'fa-book' },
      { id: 'schedule', label: 'Calendar Assignment', icon: 'fa-calendar-days' },
      { id: 'ai', label: 'Matt', icon: 'fa-robot' },
      { id: 'orgchart', label: 'Organizational Chart & SOP', icon: 'fa-sitemap' },
      { id: 'requests', label: 'Request Hub', icon: 'fa-inbox' },
      { id: 'settings', label: 'Settings', icon: 'fa-gear' }
    ],
    intern_admin: [
      { id: 'teamoverview', label: 'Team Overview', icon: 'fa-chart-pie' },
      { id: 'home', label: 'Home', icon: 'fa-house' },
      { id: 'eprofile', label: 'Profile', icon: 'fa-id-card' },
      { id: 'hub', label: "What's New!", icon: 'fa-bullhorn' },
      { id: 'interns', label: 'Intern Management', icon: 'fa-graduation-cap' },
      { id: 'schedule', label: 'Calendar Assignment', icon: 'fa-calendar-days' },
      { id: 'chat', label: 'MyKatalk', icon: 'fa-comments' },
      { id: 'ai', label: 'Matt', icon: 'fa-robot' },
      { id: 'requests', label: 'Request Hub', icon: 'fa-inbox' },
      { id: 'orgchart', label: 'Organizational Chart & SOP', icon: 'fa-sitemap' },
      { id: 'settings', label: 'Settings', icon: 'fa-gear' }
    ],
    intern: [
      { id: 'home', label: 'Home', icon: 'fa-house' },
      { id: 'eprofile', label: 'Profile', icon: 'fa-id-card' },
      { id: 'hub', label: "What's New!", icon: 'fa-bullhorn' },
      { id: 'chat', label: 'MyKatalk', icon: 'fa-comments' },
      { id: 'ai', label: 'Matt', icon: 'fa-robot' },
      { id: 'handbook', label: 'Handbook for Interns', icon: 'fa-book' },
      { id: 'orgchart', label: 'Organizational Chart & SOP', icon: 'fa-sitemap' },
      { id: 'requests', label: 'Request Hub', icon: 'fa-inbox' },
      { id: 'settings', label: 'Settings', icon: 'fa-gear' }
    ],
    employee: [
      { id: 'teamoverview', label: 'Team Overview', icon: 'fa-chart-pie' },
      { id: 'home', label: 'Home', icon: 'fa-house' },
      { id: 'eprofile', label: 'Profile', icon: 'fa-id-card' },
      { id: 'hub', label: "What's New!", icon: 'fa-bullhorn' },
      { id: 'chat', label: 'MyKatalk', icon: 'fa-comments' },
      { id: 'orgchart', label: 'Organizational Chart & SOP', icon: 'fa-sitemap' },
      { id: 'vcard', label: 'V-Card', icon: 'fa-id-badge' },
      { id: 'ai', label: 'Matt', icon: 'fa-robot' },
      { id: 'requests', label: 'Request Hub', icon: 'fa-inbox' },
      { id: 'settings', label: 'Settings', icon: 'fa-gear' }
    ]
  };

  function currentRole() {
    const me = (window.__MT && window.__MT.me) || {};
    let r = me.role || LS.get('mt_demo_role', null);
    // Header mode selector
    const ms = document.getElementById('modeSel');
    if (ms && ms.value) {
      const map = {
        admin: 'management',
        emp: 'employee',
        employee: 'employee',
        intern: 'intern',
        prev_oic: 'oic',
        oic: 'oic',
        prev_ia: 'intern_admin',
        intern_admin: 'intern_admin'
      };
      if (map[ms.value]) r = map[ms.value];
    }
    if (!r) r = 'management';
    if (r === 'admin') r = 'management';
    if (r === 'emp') r = 'employee';
    if (r === 'contractor') r = 'employee';
    return r;
  }

  window.rebuildSidebar = function rebuildSidebar() {
    const nav = document.querySelector('aside nav');
    if (!nav) return;
    const role = currentRole();
    const items = NAV[role] || NAV.management;
    if (!items || !items.length) { console.warn('[ThryveOne] no nav items for role', role); return; }

    const roleLabels = {
      management: 'Management',
      oic: 'OIC',
      intern_admin: 'Admin Intern',
      intern: 'Intern',
      employee: 'Employee / Contractor'
    };

    nav.innerHTML = '';
    const badge = document.createElement('div');
    badge.className = 'px-3 py-2 mb-2 text-[10px] font-bold uppercase tracking-wider text-emerald-400/90';
    badge.textContent = 'Role · ' + (roleLabels[role] || role);
    nav.appendChild(badge);

    const seen = new Set();
    items.forEach((item) => {
      const key = item.id + '|' + item.label;
      if (seen.has(key)) return;
      seen.add(key);
      const btn = document.createElement('button');
      btn.id = 'nav-' + item.id;
      btn.className = 'nav-item w-full flex items-center px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors hover:bg-thryve-800 hover:text-white text-slate-300';
      btn.setAttribute('onclick', "switchTab('" + item.id + "')");
      btn.innerHTML = '<i class="fa-solid ' + item.icon + ' w-5 text-center mr-3 text-base text-thryve-500"></i><span>' + item.label + '</span>';
      nav.appendChild(btn);
    });
    console.log('[ThryveOne] Sidebar role:', role, 'items:', items.length);
  }

  /* ========== STUB TABS CONTENT ========== */
  function ensureTab(id, html) {
    let el = document.getElementById('tab-' + id + '-content');
    if (!el) {
      const host = document.querySelector('main') || document.getElementById('tab-home-content')?.parentNode;
      if (!host) return;
      el = document.createElement('div');
      el.id = 'tab-' + id + '-content';
      el.className = 'tab-content space-y-6 hidden';
      host.appendChild(el);
    }
    if (html) el.innerHTML = html;
    return el;
  }

  function teamOverviewHTML() {
    const people = (window.MT_ORG && window.MT_ORG.people) || [];
    const period = window.__perfPeriod || 'Weekly';
    function hash(s){ let h=0; for(let i=0;i<s.length;i++) h=((h<<5)-h)+s.charCodeAt(i)|0; return Math.abs(h); }
    const rows = people.slice(0, 15).map(p => {
      const h = hash(p.name + period);
      const kpi = 70 + (h % 30);
      const att = 85 + (h % 15);
      let badge = 'On Target', cls = 'bg-emerald-100 text-emerald-800';
      if (kpi < 80) { badge = 'Below Target'; cls = 'bg-rose-100 text-rose-800'; }
      else if (kpi < 90) { badge = 'Needs Improvement'; cls = 'bg-amber-100 text-amber-800'; }
      else if (kpi >= 95) { badge = 'Top Performer'; cls = 'bg-emerald-100 text-emerald-800'; }
      return { name: p.name, role: p.title, kpi, att, badge, cls };
    });
    const avgKpi = rows.length ? Math.round(rows.reduce((a,r)=>a+r.kpi,0)/rows.length) : 0;
    const avgAtt = rows.length ? Math.round(rows.reduce((a,r)=>a+r.att,0)/rows.length) : 0;
    const performing = rows.filter(r=>r.kpi>=90).length;
    const watch = rows.filter(r=>r.kpi<80).length;
    const periods = ['Daily','Weekly','Monthly','Yearly'];
    return `
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 class="text-xl font-extrabold text-slate-900">Team Overview</h1>
        <div class="flex flex-wrap gap-1 text-xs" id="perfPeriodBtns">
          ${periods.map(x => `<button type="button" data-period="${x}" class="px-3 py-1.5 rounded-lg font-bold ${x===period?'bg-emerald-800 text-white':'bg-slate-100 text-slate-700'}">${x}</button>`).join('')}
        </div>
      </div>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm"><div class="text-[10px] text-slate-500 font-bold">ATTENDANCE</div><div class="text-2xl font-black text-emerald-600">${avgAtt}%</div></div>
        <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm"><div class="text-[10px] text-slate-500 font-bold">TEAM KPI (${period})</div><div class="text-2xl font-black text-amber-600">${avgKpi}%</div></div>
        <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm"><div class="text-[10px] text-slate-500 font-bold">PERFORMING</div><div class="text-2xl font-black text-emerald-600">${performing}</div></div>
        <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm"><div class="text-[10px] text-slate-500 font-bold">WATCH / FAILING</div><div class="text-2xl font-black text-amber-600">${watch}</div></div>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table class="w-full text-xs min-w-[640px]">
          <thead class="bg-slate-800 text-white"><tr><th class="p-3 text-left">Name</th><th class="text-left">Role</th><th>Attendance</th><th>KPI</th><th>Status</th></tr></thead>
          <tbody class="divide-y">
            ${rows.map(r => `<tr><td class="p-3 font-bold text-emerald-800">${r.name}</td><td class="p-3">${r.role}</td><td class="text-center">${r.att}%</td><td class="text-center font-bold">${r.kpi}%</td><td class="text-center"><span class="px-2 py-0.5 rounded-full ${r.cls} font-bold text-[10px]">${r.badge}</span></td></tr>`).join('') || '<tr><td colspan="5" class="p-4 text-slate-400">No roster</td></tr>'}
          </tbody>
        </table>
      </div>`;
  }

  function resignHTML() {
    return `
      <div class="bg-white rounded-2xl border border-slate-200 p-5 max-w-lg">
        <h2 class="font-bold text-slate-800 mb-2">Submit Resignation</h2>
        <p class="text-xs text-slate-500 mb-3">OIC and Management will be notified automatically. OIC must acknowledge, schedule final coaching, then recommend Accept or Reject.</p>
        <textarea id="resignReason" rows="3" class="w-full text-xs p-2 border rounded-xl mb-2" placeholder="Reason / last working day..."></textarea>
        <button onclick="submitResignation()" class="px-4 py-2 bg-rose-600 text-white text-xs font-bold rounded-xl">Submit Resignation Letter</button>
      </div>`;
  }

  window.submitResignation = function () {
    const reason = document.getElementById('resignReason')?.value || '';
    const list = LS.get('mt_resignations', []);
    list.unshift({ id: Date.now(), name: (window.__MT?.me?.full_name) || 'Contractor', reason, status: 'Pending OIC Acknowledge', at: new Date().toISOString() });
    LS.set('mt_resignations', list);
    alert('Resignation saved in this browser only. OIC and Management have not been notified.');
  };

  window.oicResignAction = function (id, action) {
    const list = LS.get('mt_resignations', []);
    const r = list.find(x => x.id === id);
    if (!r) return;
    if (action === 'acknowledge') {
      r.status = 'Acknowledged — Schedule coaching';
      alert('Acknowledged. Please schedule a final coaching session on the Calendar, add notes, then send recommendation to Management.');
    } else if (action === 'accept') {
      r.status = 'Accepted — Turnover checklist sent';
      alert('Accepted. Contractor & OIC notified of turnover checklist. HR notified.');
    } else if (action === 'reject') {
      r.status = 'Rejected';
      alert('Rejected. Contractor and HR notified.');
    }
    LS.set('mt_resignations', list);
    if (typeof switchTab === 'function') switchTab('requests');
  };

  function buildStubTabs() {
    ensureTab('teamoverview', teamOverviewHTML());
    ensureTab('handbook', `
      <h1 class="text-xl font-extrabold text-slate-900">Company Handbook</h1>
      <p class="text-xs text-slate-500 mb-4">2026 Edition — policies, conduct, leave, NCNS, asset accountability.</p>
      <div class="bg-white rounded-2xl border p-5 text-sm space-y-2">
        <p>Full handbook is available in Documents File. Contractors/Interns must acknowledge.</p>
        <button class="px-3 py-2 bg-thryve-600 text-white text-xs font-bold rounded-xl">Acknowledge Handbook</button>
      </div>`);
    ensureTab('orgchart', `
      <h1 class="text-xl font-extrabold text-slate-900">Organizational Chart & SOP</h1>
      <div class="bg-white rounded-2xl border p-6 text-center text-sm text-slate-500">
        <i class="fa-solid fa-sitemap text-4xl text-thryve-600 mb-3"></i>
        <p>Org chart and department SOPs (POD model, Live Ops, Creatives, Ecommerce, HR).</p>
      </div>`);
    ensureTab('vcard', `
      <h1 class="text-xl font-extrabold text-slate-900">V-Card — Job Description & KPIs</h1>
      <div class="bg-white rounded-2xl border p-5 text-sm">
        <p class="font-bold mb-2">Your role KPIs and job scope (from your Independent Contractor Agreement).</p>
        <ul class="list-disc pl-5 text-xs text-slate-600 space-y-1">
          <li>Live Hours / Output targets</li>
          <li>SOP & Script adherence</li>
          <li>Attendance & Performance Allowance rules</li>
        </ul>
      </div>`);
    ensureTab('settings', `
      <h1 class="text-xl font-extrabold text-slate-900">Settings</h1>
      <div class="bg-white rounded-2xl border p-5 space-y-4 text-sm max-w-md">
        <div>
          <label class="font-bold text-xs text-slate-600">Theme (after login only)</label>
          <select id="settingsPal" class="w-full mt-1 p-2 border rounded-xl text-xs"></select>
        </div>
        <p class="text-[10px] text-slate-500">Landing page design is fixed (logo colors). Themes apply only inside the app after login.</p>
      </div>`);
  }

  /* ========== REQUEST HUB: Requisition Assets / Non-assets ========== */
  function enhanceRequestModal() {
    const sel = document.getElementById('reqTypeSelect');
    if (!sel) return;
    const needed = ['Schedule Change', 'Equipment', 'Resignation', 'Requisition (Assets/Non-Assets)'];
    needed.forEach(v => {
      if (![...sel.options].some(o => o.value === v || o.text.includes(v.split(' ')[0]))) {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = v;
        sel.appendChild(o);
      }
    });
    if (!document.getElementById('reqAssetType')) {
      const wrap = document.createElement('div');
      wrap.id = 'reqAssetExtra';
      wrap.className = 'hidden space-y-2';
      wrap.innerHTML = `
        <label class="block text-xs font-bold text-slate-700">Material type</label>
        <select id="reqAssetType" class="w-full text-xs p-2.5 bg-slate-50 border rounded-xl">
          <option value="non-asset">Non-asset (supplies, consumables)</option>
          <option value="asset">Asset (phone, laptop, PC, camera, etc.)</option>
        </select>
        <p id="reqAssetNote" class="text-[10px] text-amber-700 hidden">Assets require an Accountability Form upon issuance.</p>
        <a href="01_Requisition_Form.docx" download class="text-[10px] text-thryve-600 font-bold">Download Requisition Form template</a>
        <a href="02_Accountability_Form.docx" download class="text-[10px] text-thryve-600 font-bold block">Download Accountability Form</a>`;
      const reason = document.getElementById('reqReason');
      if (reason && reason.parentNode) reason.parentNode.parentNode.appendChild(wrap);
      sel.addEventListener('change', () => {
        const show = /Equipment|Requisition|Asset/i.test(sel.value);
        wrap.classList.toggle('hidden', !show);
      });
      document.getElementById('reqAssetType')?.addEventListener('change', e => {
        document.getElementById('reqAssetNote')?.classList.toggle('hidden', e.target.value !== 'asset');
      });
    }
  }

  /* ========== LANDING: premium logo colors, no pink, subtle motion ========== */
  function polishLanding() {
    const auth = document.getElementById('authContainer');
    if (!auth) return;
    auth.style.backgroundImage = `
      linear-gradient(135deg, rgba(2,44,14,0.94) 0%, rgba(10,40,20,0.90) 40%, rgba(26,95,42,0.85) 70%, rgba(5,20,10,0.95) 100%),
      url('https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?q=80&w=2070&auto=format&fit=crop')`;
    auth.style.backgroundSize = 'cover';
    auth.style.animation = 'thryveBgShift 28s ease-in-out infinite alternate';
    if (!document.getElementById('thryveLandingStyle')) {
      const st = document.createElement('style');
      st.id = 'thryveLandingStyle';
      st.textContent = `
        @keyframes thryveBgShift {
          0% { background-position: 0% 50%; }
          100% { background-position: 100% 50%; }
        }
        #authContainer { background-size: 120% 120%; }
        #authContainer .glass-dark {
          border-color: rgba(201,162,39,0.35) !important;
          box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5), 0 0 0 1px rgba(26,95,42,0.3);
        }
        #authContainer .text-thryve-500 { color: #c9a227 !important; }
        #authContainer .bg-thryve-500, #authContainer .from-thryve-600, #authContainer .to-thryve-500 {
          background: linear-gradient(135deg, #1a5f2a, #c9a227) !important;
        }
        #authContainer .bg-thryve-800 { background-color: rgba(26,95,42,0.5) !important; }
        #authContainer .border-thryve-500\\/40 { border-color: rgba(201,162,39,0.4) !important; }
        /* Kill pink accents on landing only */
        #authContainer .bg-pink-500, #authContainer .text-pink-500 { display: none !important; }
      `;
      document.head.appendChild(st);
    }
  }

  /* ========== HOOK switchTab + boot ========== */
  function boot() {
    polishLanding();
    buildStubTabs();
    enhanceRequestModal();

    // Theme select in header
    const tryThemeBar = () => {
      let ps = document.getElementById('palSel');
      if (ps) {
        ps.innerHTML = PALS.map(p => `<option value="${p[0]}">${p[1]}</option>`).join('');
        const saved = LS.get('mt_pal', 'premium');
        ps.value = saved;
        applyPal(saved);
        ps.onchange = () => applyPal(ps.value);
      }
      const sp = document.getElementById('settingsPal');
      if (sp) {
        sp.innerHTML = PALS.map(p => `<option value="${p[0]}">${p[1]}</option>`).join('');
        sp.value = LS.get('mt_pal', 'premium');
        sp.onchange = () => applyPal(sp.value);
      }
    };
    tryThemeBar();
    setTimeout(tryThemeBar, 600);
    setTimeout(tryThemeBar, 1500);

    // ONE-TIME sidebar rebuild after login (no MutationObserver — that froze the page)
    window.__thryveSidebarOnce = window.__thryveSidebarOnce || false;
    function tryRebuildOnce() {
      if (window.__thryveSidebarOnce) return;
      const auth = document.getElementById('authContainer');
      const hidden = auth && (auth.classList.contains('hidden') || auth.style.display === 'none');
      if (hidden) {
        window.__thryveSidebarOnce = true;
        try { rebuildSidebar(); } catch (e) { console.warn(e); }
      }
    }
    setTimeout(tryRebuildOnce, 500);
    setTimeout(tryRebuildOnce, 1500);
    // Hook enterDemoLogin to rebuild once
    const _ed = window.enterDemoLogin;
    if (typeof _ed === 'function') {
      window.enterDemoLogin = function () {
        _ed();
        window.__thryveSidebarOnce = false;
        setTimeout(tryRebuildOnce, 100);
      };
    }

    // Override switchTab lightly
    const prev = window.switchTab;
    window.switchTab = function (id) {
      if (typeof prev === 'function') prev(id);
      document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
      const t = document.getElementById('tab-' + id + '-content');
      if (t) {
        t.classList.remove('hidden');
        if (id === 'teamoverview') {
          t.innerHTML = teamOverviewHTML();
          t.querySelectorAll('#perfPeriodBtns [data-period]').forEach(btn => {
            btn.onclick = () => {
              window.__perfPeriod = btn.getAttribute('data-period');
              t.innerHTML = teamOverviewHTML();
              t.querySelectorAll('#perfPeriodBtns [data-period]').forEach(b2 => {
                b2.onclick = btn.onclick;
                const on = b2.getAttribute('data-period') === window.__perfPeriod;
                b2.className = 'px-3 py-1.5 rounded-lg font-bold ' + (on ? 'bg-emerald-800 text-white' : 'bg-slate-100 text-slate-700');
              });
              // rebind after redraw
              const re = () => { t.innerHTML = teamOverviewHTML(); wire(); };
              const wire = () => t.querySelectorAll('#perfPeriodBtns [data-period]').forEach(b => {
                b.onclick = () => { window.__perfPeriod = b.getAttribute('data-period'); re(); };
              });
              wire();
            };
          });
        }
        if (id === 'settings') {
          const sp = document.getElementById('settingsPal');
          if (sp && !sp.options.length) {
            sp.innerHTML = PALS.map(p => `<option value="${p[0]}">${p[1]}</option>`).join('');
            sp.value = LS.get('mt_pal', 'premium');
            sp.onchange = () => applyPal(sp.value);
          }
        }
      }
      const bc = document.getElementById('currentBreadcrumb');
      if (bc) {
        const map = { teamoverview: 'Team Overview', documents: 'Documents File', schedule: 'Calendar Assignment', ai: 'Matt', orgchart: 'Org Chart & SOP', handbook: 'Handbook', vcard: 'V-Card', settings: 'Settings', assets: 'Assets' };
        if (map[id]) bc.textContent = map[id];
      }
    };

    // Rename AI nav if present
    document.querySelectorAll('#nav-ai span, [onclick*="ai"]').forEach(el => {
      if (el.textContent && /AI Assist/i.test(el.textContent)) el.textContent = el.textContent.replace(/AI Assist\s*&?\s*FAQ/i, 'Matt');
    });

    // Demo role switcher for testing (Settings / console)
    window.setThryveRole = function (r) {
      if (!window.MTAuth || window.MTAuth.providerName() !== 'demo') {
        console.warn('[ThryveOne] Role preview is available only in demo mode.');
        return;
      }
      LS.set('mt_demo_role', r);
      if (window.__MT && window.__MT.me) window.__MT.me.role = r;
      rebuildSidebar();
      alert('Role set to: ' + r + ' — sidebar refreshed.');
    };

    // Wire header view mode → role sidebar
    function wireModeSel() {
      if (!window.MTAuth || window.MTAuth.providerName() !== 'demo') return;
      const ms = document.getElementById('modeSel');
      if (!ms || ms.dataset.roleWired) return;
      ms.dataset.roleWired = '1';
      // Ensure OIC / Admin Intern options exist
      if (![...ms.options].some(o => o.value === 'prev_oic')) {
        ms.insertAdjacentHTML('beforeend', '<option value="prev_oic">OIC View</option><option value="prev_ia">Admin Intern View</option>');
      }
      if (![...ms.options].some(o => o.value === 'emp')) {
        /* already has emp usually */
      }
      ms.addEventListener('change', function () {
        const map = { admin: 'management', emp: 'employee', intern: 'intern', prev_oic: 'oic', prev_ia: 'intern_admin' };
        const role = map[ms.value] || 'management';
        LS.set('mt_demo_role', role);
        if (window.__MT && window.__MT.me) window.__MT.me.role = role;
        window.__thryveSidebarOnce = false;
        rebuildSidebar();
        // employee home vs admin home
        try {
          if (role === 'employee' || role === 'intern') switchTab(role === 'intern' ? 'home' : 'ehome');
          else switchTab('home');
        } catch (e) {}
      });
    }
    wireModeSel();
    setTimeout(wireModeSel, 800);
    setTimeout(wireModeSel, 2000);

    console.log('[ThryveOne] Core loaded. Themes:', PALS.map(p => p[0]).join(', '), '| setThryveRole("management"|"oic"|"intern_admin"|"intern"|"employee")');
  }

  if (window.__thryveCoreBooted) return;
  window.__thryveCoreBooted = true;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
