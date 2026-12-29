
(function () {
  'use strict';
  if (window.__mtDocsReq2) return;
  window.__mtDocsReq2 = true;

  function role() {
    try {
      if (typeof window.currentRole === 'function') return window.currentRole();
      return JSON.parse(localStorage.getItem('mt_demo_role') || '"management"');
    } catch (e) {
      return String(localStorage.getItem('mt_demo_role') || 'management').replace(/"/g, '');
    }
  }

  function docsHTML() {
    return (
      '<div id="reqDocsSection" class="bg-white rounded-2xl border border-slate-200 p-5 mt-4">' +
      '<h2 class="text-lg font-extrabold text-slate-900 mb-1">Documents File</h2>' +
      '<p class="text-xs text-slate-500 mb-3">Management only · Contracts, certificates, templates</p>' +
      '<div class="flex flex-wrap gap-2 text-xs font-bold mb-4">' +
      '<button type="button" class="px-3 py-1.5 rounded-full bg-emerald-800 text-white">Generate Contract</button>' +
      '<button type="button" class="px-3 py-1.5 rounded-full border">Certificates</button>' +
      '<button type="button" class="px-3 py-1.5 rounded-full border">Infractions / NTE</button>' +
      '<button type="button" class="px-3 py-1.5 rounded-full border">Playbook</button>' +
      '<button type="button" class="px-3 py-1.5 rounded-full border">Pending E-Signatures</button>' +
      '<button type="button" class="px-3 py-1.5 rounded-full border">Extract / Download</button></div>' +
      '<div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs mb-3">' +
      '<label class="font-semibold">Employee / Contractor name<input id="reqDocName" class="w-full mt-1 border rounded-xl px-3 py-2"></label>' +
      '<label class="font-semibold">Position<select id="reqDocPos" class="w-full mt-1 border rounded-xl px-3 py-2">' +
      '<option>Live Anchor</option><option>Ecommerce Production Repacker</option><option>Graphic Designer</option>' +
      '<option>KOL / Affiliate Manager</option><option>HR / Admin</option></select></label>' +
      '<label class="font-semibold">Start date<input id="reqDocStart" type="date" class="w-full mt-1 border rounded-xl px-3 py-2"></label>' +
      '<label class="font-semibold">Rate / notes<input id="reqDocRate" class="w-full mt-1 border rounded-xl px-3 py-2"></label></div>' +
      '<button type="button" id="reqDocGen" class="px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold">Generate &amp; queue for e-sign</button>' +
      '<div class="mt-4 flex flex-wrap gap-2 text-xs">' +
      '<a class="px-3 py-2 border rounded-xl font-semibold" href="03_COC_Internship_Template.docx" download>COC Template</a>' +
      '<a class="px-3 py-2 border rounded-xl font-semibold" href="01_Requisition_Form.docx" download>Requisition Form</a>' +
      '<a class="px-3 py-2 border rounded-xl font-semibold" href="02_Accountability_Form.docx" download>Accountability Form</a></div></div>'
    );
  }

  function placeDocs() {
    if (role() !== 'management' && role() !== 'admin') return;
    var host = document.getElementById('tab-requests-content');
    if (!host) return;
    var existing = document.getElementById('reqDocsSection');
    if (existing) existing.remove();

    // Find Resignation Queue block and insert Documents right after it
    var anchor = null;
    host.querySelectorAll('h2, h3, div, section').forEach(function (el) {
      var t = (el.textContent || '').trim();
      if (/Resignation Queue/i.test(t) && t.length < 80) {
        anchor = el.closest('.rounded-2xl') || el.closest('.bg-white') || el.parentElement || el;
      }
    });
    var html = docsHTML();
    if (anchor && anchor.parentNode) {
      anchor.insertAdjacentHTML('afterend', html);
    } else {
      host.insertAdjacentHTML('beforeend', html);
    }
    var btn = document.getElementById('reqDocGen');
    if (btn) {
      btn.onclick = function () {
        var n = (document.getElementById('reqDocName') && document.getElementById('reqDocName').value || '').trim();
        if (!n) { alert('Enter a name'); return; }
        alert('Contract drafted for ' + n + ' and queued for e-sign.');
      };
    }
  }

  /* Admin Intern: ATS + Reporting + Endorsement */
  function adminInternPanels() {
    if (role() !== 'intern_admin') return;
    var main = document.querySelector('main');
    if (!main) return;

    // Ensure tab exists
    var id = 'tab-ats-content';
    var el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      el.className = 'tab-content space-y-6 hidden';
      main.appendChild(el);
    }
    el.innerHTML =
      '<h1 class="text-xl font-extrabold mb-1">ATS · Reporting · Endorsement</h1>' +
      '<p class="text-xs text-slate-500 mb-4">Admin Intern tools</p>' +
      '<div class="grid md:grid-cols-3 gap-4">' +
      '<div class="bg-white rounded-2xl border p-4">' +
      '<h2 class="font-bold text-sm mb-2">ATS (Applicant Tracking)</h2>' +
      '<p class="text-xs text-slate-500 mb-2">Track intern / contractor applicants</p>' +
      '<input class="w-full border rounded-xl px-3 py-2 text-xs mb-2" placeholder="Candidate name">' +
      '<select class="w-full border rounded-xl px-3 py-2 text-xs mb-2"><option>Applied</option><option>Interview</option><option>Offered</option><option>Hired</option><option>Rejected</option></select>' +
      '<button type="button" class="w-full py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold">Add to ATS</button></div>' +
      '<div class="bg-white rounded-2xl border p-4">' +
      '<h2 class="font-bold text-sm mb-2">Reporting</h2>' +
      '<p class="text-xs text-slate-500 mb-2">Intern attendance &amp; performance summary</p>' +
      '<button type="button" class="w-full py-2 rounded-xl border text-xs font-bold mb-2">Weekly Intern Report</button>' +
      '<button type="button" class="w-full py-2 rounded-xl border text-xs font-bold">Monthly Intern Report</button></div>' +
      '<div class="bg-white rounded-2xl border p-4">' +
      '<h2 class="font-bold text-sm mb-2">Endorsement</h2>' +
      '<p class="text-xs text-slate-500 mb-2">Endorse intern for regularization / next step</p>' +
      '<input class="w-full border rounded-xl px-3 py-2 text-xs mb-2" placeholder="Intern name">' +
      '<textarea class="w-full border rounded-xl px-3 py-2 text-xs mb-2" rows="2" placeholder="Endorsement notes"></textarea>' +
      '<button type="button" class="w-full py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold">Submit Endorsement</button></div></div>';

    // Add nav item if missing
    var nav = document.querySelector('aside nav');
    if (nav && !document.getElementById('nav-ats')) {
      var b = document.createElement('button');
      b.id = 'nav-ats';
      b.type = 'button';
      b.className = 'nav-item w-full flex items-center px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors hover:bg-thryve-800 hover:text-white text-slate-300';
      b.innerHTML = '<i class="fa-solid fa-clipboard-list w-5 mr-2"></i><span>ATS &amp; Endorsement</span>';
      b.onclick = function () {
        if (window.switchTab) {
          // show ats panel
          document.querySelectorAll('.tab-content').forEach(function (x) { x.classList.add('hidden'); });
          el.classList.remove('hidden');
          document.querySelectorAll('.nav-item').forEach(function (n) {
            n.className = 'nav-item w-full flex items-center px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors hover:bg-thryve-800 hover:text-white text-slate-300';
          });
          b.className = 'nav-item w-full flex items-center px-3.5 py-2.5 rounded-xl text-sm font-bold transition-colors bg-thryve-500 text-slate-950 shadow-md';
        }
      };
      var settings = document.getElementById('nav-settings');
      if (settings) nav.insertBefore(b, settings);
      else nav.appendChild(b);
    }
  }

  function boot() {
    var prev = window.switchTab;
    if (!window.__mtDocsReqSwitch2) {
      window.__mtDocsReqSwitch2 = true;
      window.switchTab = function (id) {
        try { if (typeof prev === 'function') prev(id); } catch (e) {}
        if (id === 'requests') setTimeout(placeDocs, 60);
        if (id === 'home' || id === 'teamoverview') setTimeout(adminInternPanels, 80);
      };
    }
    var rb = window.rebuildSidebar;
    if (typeof rb === 'function' && !window.__mtDocsRB) {
      window.__mtDocsRB = true;
      window.rebuildSidebar = function () {
        try { rb(); } catch (e) {}
        setTimeout(function () {
          adminInternPanels();
        }, 100);
      };
    }
    setTimeout(adminInternPanels, 600);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', function () { setTimeout(boot, 400); });
})();
