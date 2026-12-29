/**
 * Oct 6: English status, org controls, COE request, ATS pipeline
 */
(function () {
  'use strict';
  if (window.__mtOct6) return;
  window.__mtOct6 = true;

  function role() {
    try {
      if (typeof window.currentRole === 'function') return window.currentRole();
      return JSON.parse(localStorage.getItem('mt_demo_role') || '"management"');
    } catch (e) {
      return String(localStorage.getItem('mt_demo_role') || 'management').replace(/"/g, '');
    }
  }
  function canEditOrg() {
    var r = role();
    return r === 'management' || r === 'admin' || r === 'intern_admin';
  }

  /* ===== 1. English status badges ===== */
  function englishStatus() {
    var map = {
      'Patapos na': 'Near completion',
      'Kakastart lang': 'Just started',
      'Kakatapos': 'Completed',
      'Ongoing': 'In progress',
      'Aktibo': 'Active',
      'Hindi aktibo': 'Inactive'
    };
    document.querySelectorAll('span, td, div, button').forEach(function (el) {
      if (el.children.length > 0) return;
      var t = (el.textContent || '').trim();
      if (map[t]) el.textContent = map[t];
    });
  }

  /* ===== 3. Org chart admin toolbar (like screenshot) ===== */
  function orgAdminToolbar() {
    var host = document.getElementById('tab-orgchart-content');
    if (!host) return;
    if (!canEditOrg()) {
      var bar = host.querySelector('#orgAdminBar');
      if (bar) bar.style.display = 'none';
      return;
    }
    if (host.querySelector('#orgAdminBar')) return;
    var bar = document.createElement('div');
    bar.id = 'orgAdminBar';
    bar.className = 'flex flex-wrap gap-2 mb-3 text-xs items-center';
    bar.innerHTML =
      '<button type="button" class="px-3 py-1.5 rounded-lg border font-bold" id="orgManageDept">Manage Intern Department</button>' +
      '<button type="button" class="px-3 py-1.5 rounded-lg border font-bold text-rose-700" id="orgBulkRemove">Bulk Remove</button>' +
      '<button type="button" class="px-3 py-1.5 rounded-lg border font-bold" id="orgAuditLog">View Audit Log</button>' +
      '<button type="button" class="px-3 py-1.5 rounded-lg bg-emerald-800 text-white font-bold ml-auto" id="orgAddEmp">+ Add New Employee/Intern</button>';
    host.insertBefore(bar, host.firstChild);
    document.getElementById('orgAddEmp').onclick = function () {
      var name = prompt('Full name:');
      if (!name) return;
      var title = prompt('Title (e.g. Intern, Graphic Designer):', 'Intern') || 'Intern';
      var dept = prompt('Department:', 'HR & Admin') || 'HR & Admin';
      try {
        var c = JSON.parse(localStorage.getItem('mt_org_custom') || '[]');
        c.push({ name: name, title: title, dept: dept });
        localStorage.setItem('mt_org_custom', JSON.stringify(c));
        var log = JSON.parse(localStorage.getItem('mt_org_audit') || '[]');
        log.unshift({ action: 'add', name: name, at: new Date().toISOString(), by: role() });
        localStorage.setItem('mt_org_audit', JSON.stringify(log.slice(0, 100)));
      } catch (e) {}
      alert('Added: ' + name + '. Refresh Org Chart tab to see card.');
      if (window.switchTab) window.switchTab('orgchart');
    };
    document.getElementById('orgManageDept').onclick = function () {
      alert('Manage Intern Department: assign interns to IT, HR & Admin, Creatives, Marketing, Live Operations, Ecommerce.');
    };
    document.getElementById('orgBulkRemove').onclick = function () {
      if (!confirm('Clear all custom-added people from org chart?')) return;
      localStorage.removeItem('mt_org_custom');
      alert('Custom entries cleared.');
    };
    document.getElementById('orgAuditLog').onclick = function () {
      var log = [];
      try { log = JSON.parse(localStorage.getItem('mt_org_audit') || '[]'); } catch (e) {}
      alert(log.length ? log.map(function (x) {
        return (x.at || '') + ' · ' + (x.action || '') + ' · ' + (x.name || '') + ' · by ' + (x.by || '');
      }).join('\n') : 'No audit entries yet.');
    };
  }

  /* ===== 4. COE / Certificate of Completion request ===== */
  function injectCOE() {
    var r = role();
    if (!(r === 'oic' || r === 'employee' || r === 'intern' || r === 'management')) return;
    var host = document.getElementById('tab-requests-content');
    if (!host || host.querySelector('#coeRequestCard')) return;
    var card = document.createElement('div');
    card.id = 'coeRequestCard';
    card.className = 'bg-white rounded-2xl border p-4 mt-4 text-xs';
    card.innerHTML =
      '<h3 class="font-bold text-sm mb-2">Certificate Request</h3>' +
      '<p class="text-slate-500 mb-2">Certificate of Employment / Certificate of Completion</p>' +
      '<label class="block font-semibold mb-1">Type<select id="coeType" class="w-full border rounded-xl px-3 py-2 mt-1">' +
      '<option>Certificate of Employment</option><option>Certificate of Completion</option></select></label>' +
      '<label class="block font-semibold mb-1 mt-2">Reason for request<textarea id="coeReason" class="w-full border rounded-xl px-3 py-2 mt-1" rows="2" placeholder="Reason..."></textarea></label>' +
      '<label class="block font-semibold mb-1 mt-2">Date needed<input id="coeDate" type="date" class="w-full border rounded-xl px-3 py-2 mt-1"></label>' +
      '<button type="button" id="coeSubmit" class="mt-3 px-4 py-2 rounded-xl bg-emerald-800 text-white font-bold">Submit certificate request</button>';
    // place near top of requests
    var first = host.querySelector('.grid, h1, h2');
    if (first && first.parentNode) first.parentNode.insertBefore(card, first.nextSibling);
    else host.appendChild(card);
    document.getElementById('coeSubmit').onclick = function () {
      var type = document.getElementById('coeType').value;
      var reason = document.getElementById('coeReason').value.trim();
      var date = document.getElementById('coeDate').value;
      if (!reason || !date) { alert('Please fill reason and date.'); return; }
      try {
        var list = JSON.parse(localStorage.getItem('mt_coe_requests') || '[]');
        list.unshift({ type: type, reason: reason, date: date, role: role(), at: new Date().toISOString() });
        localStorage.setItem('mt_coe_requests', JSON.stringify(list));
      } catch (e) {}
      alert(type + ' request submitted for ' + date);
      document.getElementById('coeReason').value = '';
    };
  }

  /* ===== 5. ATS pipeline (HR-style) + rich Endorsement ===== */
  function enhanceATS() {
    if (role() !== 'intern_admin' && role() !== 'management') return;
    var el = document.getElementById('tab-ats-content');
    if (!el) {
      var main = document.querySelector('main');
      if (!main) return;
      el = document.createElement('div');
      el.id = 'tab-ats-content';
      el.className = 'tab-content space-y-6 hidden';
      main.appendChild(el);
    }
    // Always refresh content for Admin Intern tools
    if (el.dataset.atsReady === '1' && role() === 'intern_admin') {
      /* keep */ 
    }
    el.innerHTML =
      '<h1 class="text-xl font-extrabold mb-1">ATS · Hiring &amp; Managing Interns</h1>' +
      '<p class="text-xs text-slate-500 mb-4">Pipeline · Reports · Endorsement</p>' +
      '<div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4 text-xs">' +
      '<div class="bg-white rounded-2xl border p-3"><div class="text-slate-500 font-bold">TOTAL APPLICANTS</div><div class="text-2xl font-black">6</div></div>' +
      '<div class="bg-white rounded-2xl border p-3"><div class="text-slate-500 font-bold">IN PIPELINE</div><div class="text-2xl font-black">4</div></div>' +
      '<div class="bg-white rounded-2xl border p-3"><div class="text-slate-500 font-bold">ENDORSED</div><div class="text-2xl font-black text-emerald-700">1</div></div>' +
      '<div class="bg-white rounded-2xl border p-3"><div class="text-slate-500 font-bold">HIRED INTERNS</div><div class="text-2xl font-black">2</div></div></div>' +
      '<div class="flex gap-2 mb-3 text-xs font-bold">' +
      '<button type="button" data-ats-tab="pipe" class="px-3 py-1.5 rounded-full bg-emerald-800 text-white">Pipeline</button>' +
      '<button type="button" data-ats-tab="end" class="px-3 py-1.5 rounded-full border">Endorsement</button>' +
      '<button type="button" data-ats-tab="rep" class="px-3 py-1.5 rounded-full border">Reporting</button></div>' +
      '<div id="atsPipe" class="overflow-x-auto">' +
      '<div class="flex gap-2 min-w-[900px] text-xs">' +
      ['Sourced', 'Longlisted', 'Shortlisted', 'Screened', 'Interview', 'Offered', 'Hired'].map(function (col) {
        return '<div class="w-32 shrink-0 bg-white rounded-xl border p-2 min-h-[120px]"><div class="font-bold mb-2">' + col + '</div>' +
          (col === 'Sourced' ? '<div class="border rounded-lg p-2 mb-1">Applicant · Intern track</div>' : '') +
          '</div>';
      }).join('') + '</div>' +
      '<div class="mt-3 flex gap-2 text-xs"><input id="atsName" class="border rounded-xl px-3 py-2" placeholder="Applicant name">' +
      '<input id="atsPos" class="border rounded-xl px-3 py-2" placeholder="Position / Dept">' +
      '<button type="button" id="atsAdd" class="px-3 py-2 rounded-xl bg-emerald-800 text-white font-bold">Add applicant</button></div></div>' +
      '<div id="atsEnd" class="hidden bg-white rounded-2xl border p-5 text-xs max-w-xl">' +
      '<h2 class="font-bold text-sm mb-3">Intern Endorsement</h2>' +
      '<label class="block font-semibold mb-2">Name of Intern<input id="endName" class="w-full border rounded-xl px-3 py-2 mt-1"></label>' +
      '<label class="block font-semibold mb-2">Department<input id="endDept" class="w-full border rounded-xl px-3 py-2 mt-1" placeholder="IT / Creatives / HR..."></label>' +
      '<label class="block font-semibold mb-2">Assigned supervisor<input id="endSup" class="w-full border rounded-xl px-3 py-2 mt-1"></label>' +
      '<label class="block font-semibold mb-2">Start date<input id="endStart" type="date" class="w-full border rounded-xl px-3 py-2 mt-1"></label>' +
      '<label class="block font-semibold mb-2">Schedule<input id="endSched" class="w-full border rounded-xl px-3 py-2 mt-1" placeholder="Mon–Fri 9-6"></label>' +
      '<label class="block font-semibold mb-2">Training set up<textarea id="endTrain" class="w-full border rounded-xl px-3 py-2 mt-1" rows="3" placeholder="Onboarding modules, buddy, tools..."></textarea></label>' +
      '<button type="button" id="endSubmit" class="mt-2 px-4 py-2 rounded-xl bg-emerald-800 text-white font-bold">Submit Endorsement</button></div>' +
      '<div id="atsRep" class="hidden text-xs space-y-2">' +
      '<button type="button" class="w-full md:w-auto px-4 py-2 border rounded-xl font-bold">Weekly Intern Report</button> ' +
      '<button type="button" class="w-full md:w-auto px-4 py-2 border rounded-xl font-bold">Monthly Intern Report</button></div>';
    el.dataset.atsReady = '1';

    el.querySelectorAll('[data-ats-tab]').forEach(function (b) {
      b.onclick = function () {
        var t = b.getAttribute('data-ats-tab');
        document.getElementById('atsPipe').classList.toggle('hidden', t !== 'pipe');
        document.getElementById('atsEnd').classList.toggle('hidden', t !== 'end');
        document.getElementById('atsRep').classList.toggle('hidden', t !== 'rep');
        el.querySelectorAll('[data-ats-tab]').forEach(function (x) {
          x.className = 'px-3 py-1.5 rounded-full border font-bold text-xs';
        });
        b.className = 'px-3 py-1.5 rounded-full bg-emerald-800 text-white font-bold text-xs';
      };
    });
    document.getElementById('atsAdd').onclick = function () {
      var n = document.getElementById('atsName').value.trim();
      if (!n) return;
      alert('Added to Sourced: ' + n);
      document.getElementById('atsName').value = '';
    };
    document.getElementById('endSubmit').onclick = function () {
      var name = document.getElementById('endName').value.trim();
      if (!name) { alert('Enter intern name'); return; }
      try {
        var list = JSON.parse(localStorage.getItem('mt_endorsements') || '[]');
        list.unshift({
          name: name,
          dept: document.getElementById('endDept').value,
          supervisor: document.getElementById('endSup').value,
          start: document.getElementById('endStart').value,
          schedule: document.getElementById('endSched').value,
          training: document.getElementById('endTrain').value,
          at: new Date().toISOString()
        });
        localStorage.setItem('mt_endorsements', JSON.stringify(list));
      } catch (e) {}
      alert('Endorsement submitted for ' + name);
    };

    // Nav for admin intern
    if (role() === 'intern_admin') {
      var nav = document.querySelector('aside nav');
      if (nav && !document.getElementById('nav-ats')) {
        var b = document.createElement('button');
        b.id = 'nav-ats';
        b.type = 'button';
        b.className = 'nav-item w-full flex items-center px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:bg-thryve-800 hover:text-white';
        b.innerHTML = '<i class="fa-solid fa-clipboard-list w-5 mr-2"></i><span>ATS &amp; Endorsement</span>';
        b.onclick = function () {
          document.querySelectorAll('.tab-content').forEach(function (x) { x.classList.add('hidden'); });
          el.classList.remove('hidden');
        };
        nav.appendChild(b);
      }
    }
  }

  function onTab(id) {
    englishStatus();
    if (id === 'orgchart') setTimeout(orgAdminToolbar, 100);
    if (id === 'ats' || id === 'interns' || id === 'home') enhanceATS();
  }

  function boot() {
    englishStatus();
    var prev = window.switchTab;
    if (!window.__mtOct6Switch) {
      window.__mtOct6Switch = true;
      window.switchTab = function (id) {
        try { if (typeof prev === 'function') prev(id); } catch (e) {}
        setTimeout(function () { onTab(id); }, 60);
      };
    }
    setInterval(englishStatus, 3000);
    console.log('[ThryveOne] Oct6 enhancements loaded');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', function () { setTimeout(boot, 500); });
})();