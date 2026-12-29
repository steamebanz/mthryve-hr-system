/**
 * COE under Resignation Queue + HR Create Profile / Recruiter Notes
 */
(function () {
  'use strict';
  if (window.__mtFixHrProf) return;
  window.__mtFixHrProf = true;

  function role() {
    try {
      if (typeof window.currentRole === 'function') return window.currentRole();
      return JSON.parse(localStorage.getItem('mt_demo_role') || '"management"');
    } catch (e) {
      return String(localStorage.getItem('mt_demo_role') || 'management').replace(/"/g, '');
    }
  }

  function placeCOE() {
    var host = document.getElementById('tab-requests-content');
    if (!host) return;
    var coe = document.getElementById('coeRequestCard');
    if (!coe) {
      coe = document.createElement('div');
      coe.id = 'coeRequestCard';
      coe.className = 'bg-white rounded-2xl border border-slate-200 p-4 mt-4 text-xs';
      coe.innerHTML =
        '<h3 class="font-bold text-sm mb-1">Certificate Request</h3>' +
        '<p class="text-slate-500 mb-2">Certificate of Employment / Certificate of Completion</p>' +
        '<label class="block font-semibold mb-1">Type<select id="coeType" class="w-full border rounded-xl px-3 py-2 mt-1">' +
        '<option>Certificate of Employment</option><option>Certificate of Completion</option></select></label>' +
        '<label class="block font-semibold mb-1 mt-2">Reason for request<textarea id="coeReason" class="w-full border rounded-xl px-3 py-2 mt-1" rows="2" placeholder="Reason..."></textarea></label>' +
        '<label class="block font-semibold mb-1 mt-2">Date needed<input id="coeDate" type="date" class="w-full border rounded-xl px-3 py-2 mt-1"></label>' +
        '<button type="button" id="coeSubmit" class="mt-3 px-4 py-2 rounded-xl bg-emerald-800 text-white font-bold">Submit certificate request</button>';
    }
    var anchor = null;
    host.querySelectorAll('div, h2, h3, section').forEach(function (el) {
      var t = (el.textContent || '').trim();
      if (/Resignation Queue/i.test(t) && t.length < 100) {
        anchor = el.closest('.rounded-2xl') || el.closest('.bg-white') || el.parentElement || el;
      }
    });
    if (coe.parentNode) coe.parentNode.removeChild(coe);
    if (anchor && anchor.parentNode) anchor.insertAdjacentElement('afterend', coe);
    else host.appendChild(coe);

    var btn = document.getElementById('coeSubmit');
    if (btn && !btn.dataset.w) {
      btn.dataset.w = '1';
      btn.onclick = function () {
        var reason = (document.getElementById('coeReason') && document.getElementById('coeReason').value || '').trim();
        var date = document.getElementById('coeDate') && document.getElementById('coeDate').value;
        if (!reason || !date) { alert('Please fill reason and date.'); return; }
        try {
          var list = JSON.parse(localStorage.getItem('mt_coe_requests') || '[]');
          list.unshift({ type: document.getElementById('coeType').value, reason: reason, date: date, at: new Date().toISOString() });
          localStorage.setItem('mt_coe_requests', JSON.stringify(list));
        } catch (e) {}
        alert('Certificate request submitted.');
      };
    }
    var docs = document.getElementById('reqDocsSection');
    if (docs && coe.parentNode) {
      if (docs.parentNode) docs.parentNode.removeChild(docs);
      coe.insertAdjacentElement('afterend', docs);
    }
  }

  function restoreHR() {
    var host = document.getElementById('tab-hr-content');
    if (!host) return;
    var bars = host.querySelectorAll('#hrCreateBar');
    for (var i = 1; i < bars.length; i++) bars[i].remove();

    if (!host.querySelector('#hrCreateBar')) {
      var bar = document.createElement('div');
      bar.id = 'hrCreateBar';
      bar.className = 'flex flex-wrap gap-2 mb-3';
      bar.innerHTML =
        '<button type="button" id="hrCreateProfile" class="px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold">Create Profile</button>' +
        '<button type="button" id="hrCreateResume" class="px-4 py-2 rounded-xl border border-emerald-700 text-emerald-800 text-xs font-bold">Create using Resume</button>' +
        '<button type="button" id="hrCreateReq" class="px-4 py-2 rounded-xl border text-xs font-bold">Create Requisition</button>';
      var titleRow = host.querySelector('.flex.items-center.justify-between') || host.firstElementChild;
      if (titleRow) titleRow.insertAdjacentElement('afterend', bar);
      else host.insertBefore(bar, host.firstChild);

      document.getElementById('hrCreateProfile').onclick = function () {
        var n = prompt('Candidate / employee name:');
        if (n) alert('Profile created for ' + n + '.');
      };
      document.getElementById('hrCreateResume').onclick = function () {
        var n = prompt('Name from resume:');
        if (n) alert('Profile drafted from resume for ' + n + '.');
      };
      document.getElementById('hrCreateReq').onclick = function () {
        var dept = prompt('Department:');
        if (!dept) return;
        var roleName = prompt('Role / Position:') || '';
        var num = prompt('Number of manpower needed:') || '1';
        try {
          var list = JSON.parse(localStorage.getItem('mt_manpower_req') || '[]');
          list.unshift({ department: dept, role: roleName, number: num, at: new Date().toISOString() });
          localStorage.setItem('mt_manpower_req', JSON.stringify(list));
        } catch (e) {}
        alert('Requisition created.');
      };
    }

    if (!host.querySelector('#recruiterNotesBox')) {
      var notes = document.createElement('div');
      notes.id = 'recruiterNotesBox';
      notes.className = 'bg-white rounded-2xl border border-slate-200 p-4 mt-4 text-xs';
      notes.innerHTML =
        '<h3 class="font-bold text-sm mb-2">Recruiter Notes</h3>' +
        '<input id="rnCandidate" class="w-full border rounded-xl px-3 py-2 mb-2" placeholder="Candidate name">' +
        '<textarea id="rnText" class="w-full border rounded-xl px-3 py-2 mb-2" rows="3" placeholder="Recruiter notes..."></textarea>' +
        '<button type="button" id="rnSave" class="px-4 py-2 rounded-xl bg-emerald-800 text-white font-bold">Save note</button>' +
        '<div id="rnList" class="mt-3 space-y-2"></div>';
      host.appendChild(notes);
      function renderNotes() {
        var list = [];
        try { list = JSON.parse(localStorage.getItem('mt_recruiter_notes') || '[]'); } catch (e) {}
        var box = document.getElementById('rnList');
        if (!box) return;
        box.innerHTML = list.map(function (n) {
          return '<div class="border rounded-xl p-2"><b>' + (n.name || '') + '</b><p class="text-slate-600 mt-1">' + (n.text || '') + '</p></div>';
        }).join('') || '<p class="text-slate-400">No notes yet</p>';
      }
      document.getElementById('rnSave').onclick = function () {
        var name = document.getElementById('rnCandidate').value.trim();
        var text = document.getElementById('rnText').value.trim();
        if (!name || !text) { alert('Enter candidate and note'); return; }
        try {
          var list = JSON.parse(localStorage.getItem('mt_recruiter_notes') || '[]');
          list.unshift({ name: name, text: text, at: new Date().toISOString() });
          localStorage.setItem('mt_recruiter_notes', JSON.stringify(list.slice(0, 50)));
        } catch (e) {}
        document.getElementById('rnCandidate').value = '';
        document.getElementById('rnText').value = '';
        renderNotes();
      };
      renderNotes();
    }
  }

  function onTab(id) {
    if (id === 'hr' && window.MTAuth && window.MTAuth.providerName() === 'demo') setTimeout(restoreHR, 80);
  }

  function boot() {
    var prev = window.switchTab;
    if (!window.__mtFixHrSwitch) {
      window.__mtFixHrSwitch = true;
      window.switchTab = function (id) {
        try { if (typeof prev === 'function') prev(id); } catch (e) {}
        setTimeout(function () { onTab(id); }, 50);
      };
    }
    console.log('[ThryveOne] HR/COE fix loaded');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', function () { setTimeout(boot, 400); });
})();
