
/**
 * UX fix: single profile, org modal, draggable sidebar, ATS requisitions
 */
(function () {
  'use strict';
  if (window.__mtUxFix) return;
  window.__mtUxFix = true;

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

  /* ===== PROFILE: one cover, working edit ===== */
  function cleanDuplicateCovers() {
    var host = document.getElementById('tab-eprofile-content') || document.getElementById('tab-profile-content');
    if (!host) return;
    var covers = host.querySelectorAll('#spCover, [id*="cover"], .h-28, .h-32, .h-40, .h-44, .h-52, .h-56');
    // keep first spCover only
    var found = false;
    host.querySelectorAll('div').forEach(function (d) {
      var st = (d.getAttribute('style') || '') + d.className;
      var isCover = d.id === 'spCover' || (/linear-gradient/i.test(st) && /h-2|h-3|h-4|h-5/i.test(d.className));
      if (!isCover) return;
      if (!found && d.id === 'spCover') { found = true; return; }
      if (!found && /linear-gradient/i.test(d.getAttribute('style') || '')) {
        if (d.id !== 'spCover') d.remove();
        return;
      }
      if (found && d.id !== 'spCover') d.remove();
    });
  }

  function ensureProfileWorking() {
    var host = document.getElementById('tab-eprofile-content') || document.getElementById('tab-profile-content');
    if (!host) return;
    // Re-run service profile if available
    if (typeof window.switchTab === 'function') {
      /* service profile hooks switchTab */
    }
    // Wire any Edit profile button
    host.querySelectorAll('button').forEach(function (b) {
      if (!/Edit profile/i.test(b.textContent || '')) return;
      b.onclick = function (e) {
        e.preventDefault();
        var box = host.querySelector('#spDetailsEdit') || host.querySelector('input, textarea');
        if (box) {
          host.querySelectorAll('input, textarea, select').forEach(function (el) {
            el.disabled = false;
            el.readOnly = false;
          });
          alert('You can edit the fields below, then click Save profile.');
        } else {
          // force rebuild via service profile
          localStorage.setItem('mt_force_profile', '1');
          if (window.switchTab) window.switchTab('eprofile');
        }
      };
    });
    // Ensure Save exists and works
    var save = document.getElementById('spSave');
    if (save && !save.dataset.ux) {
      save.dataset.ux = '1';
    }
    cleanDuplicateCovers();
  }

  /* ===== ORG CHART MODAL ===== */
  function orgModal() {
    if (document.getElementById('orgAddModal')) return document.getElementById('orgAddModal');
    var m = document.createElement('div');
    m.id = 'orgAddModal';
    m.style.cssText = 'display:none;position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.45);align-items:center;justify-content:center;';
    m.innerHTML =
      '<div style="background:#fff;border-radius:16px;padding:20px;width:min(440px,92vw);max-height:90vh;overflow:auto;box-shadow:0 20px 50px rgba(0,0,0,.25)">' +
      '<h3 style="font-weight:800;margin:0 0 12px;font-size:16px">Add New Employee / Intern</h3>' +
      '<label style="display:block;font-size:12px;font-weight:600;margin-bottom:8px">Name of Employee/Intern' +
      '<input id="omName" style="width:100%;margin-top:4px;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px"></label>' +
      '<label style="display:block;font-size:12px;font-weight:600;margin-bottom:8px">Department' +
      '<select id="omDept" style="width:100%;margin-top:4px;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px">' +
      '<option>HR & Admin</option><option>Marketing</option><option>Business development</option><option>Live Operation</option>' +
      '</select></label>' +
      '<label style="display:block;font-size:12px;font-weight:600;margin-bottom:8px">Position' +
      '<select id="omPos" style="width:100%;margin-top:4px;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px">' +
      '<option>Business Development Officer</option><option>Creative Marketing</option><option>KOL Specialist</option>' +
      '<option>KOL Affiliate Manager</option><option>Ecommerce Specialist/Account Handler</option>' +
      '<option>Brand Ambassador/Live Anchor</option><option>HR Admin Associate</option>' +
      '<option>Multimedia Artist Associates</option><option>KOL Associates</option>' +
      '<option>Ecommerce Associates</option><option>Live Operation Associates</option>' +
      '</select></label>' +
      '<p style="font-size:10px;color:#64748b;margin:0 0 8px">All Associates are considered interns.</p>' +
      '<label style="display:block;font-size:12px;font-weight:600;margin-bottom:8px">Reporting to' +
      '<select id="omReport" style="width:100%;margin-top:4px;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px">' +
      '<option>AJ Morales</option><option>Dana Palomo</option><option>Arrianne Castillo</option>' +
      '<option>Angelo Morales</option><option>Jayvee Casimina</option><option>Danmark Laurente</option>' +
      '<option>Joycel Reondon</option></select></label>' +
      '<div style="display:flex;gap:8px;margin-top:14px;justify-content:flex-end">' +
      '<button type="button" id="omCancel" style="padding:8px 14px;border-radius:10px;border:1px solid #e2e8f0;font-weight:700;font-size:12px">Cancel</button>' +
      '<button type="button" id="omSave" style="padding:8px 14px;border-radius:10px;background:#065f46;color:#fff;font-weight:700;font-size:12px;border:0">Add to Org Chart</button>' +
      '</div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) { if (e.target === m) m.style.display = 'none'; });
    document.getElementById('omCancel').onclick = function () { m.style.display = 'none'; };
    document.getElementById('omSave').onclick = function () {
      var name = document.getElementById('omName').value.trim();
      if (!name) { alert('Enter name'); return; }
      var pos = document.getElementById('omPos').value;
      var isIntern = /Associate/i.test(pos);
      var entry = {
        name: name,
        department: document.getElementById('omDept').value,
        position: pos,
        reportingTo: document.getElementById('omReport').value,
        isIntern: isIntern,
        at: new Date().toISOString()
      };
      try {
        var list = JSON.parse(localStorage.getItem('mt_org_custom') || '[]');
        list.push(entry);
        localStorage.setItem('mt_org_custom', JSON.stringify(list));
        var audit = JSON.parse(localStorage.getItem('mt_org_audit') || '[]');
        audit.unshift({ action: 'add', name: name, by: role(), at: entry.at });
        localStorage.setItem('mt_org_audit', JSON.stringify(audit.slice(0, 100)));
      } catch (e) {}
      m.style.display = 'none';
      document.getElementById('omName').value = '';
      alert('Added: ' + name + (isIntern ? ' (Intern)' : '') + '\nReports to: ' + entry.reportingTo);
      // try refresh org tab
      if (window.switchTab) window.switchTab('orgchart');
    };
    return m;
  }

  function wireOrgAddButtons() {
    if (!canEditOrg()) return;
    orgModal();
    document.querySelectorAll('button').forEach(function (b) {
      var t = (b.textContent || '').replace(/\s+/g, ' ').trim();
      if (!/Add New Employee\/Intern|Add person|\+ Add/i.test(t)) return;
      if (b.dataset.orgModal) return;
      b.dataset.orgModal = '1';
      b.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var m = orgModal();
        m.style.display = 'flex';
      }, true);
    });
  }

  /* ===== DRAGGABLE SIDEBAR NAV ===== */
  function makeSidebarSortable() {
    var nav = document.querySelector('aside nav');
    if (!nav || nav.dataset.sortable) return;
    nav.dataset.sortable = '1';
    var key = 'mt_nav_order_' + role();

    // Apply saved order
    try {
      var order = JSON.parse(localStorage.getItem(key) || '[]');
      if (order.length) {
        order.forEach(function (id) {
          var el = document.getElementById(id);
          if (el && el.parentElement === nav) nav.appendChild(el);
        });
      }
    } catch (e) {}

    var dragEl = null;
    nav.querySelectorAll('.nav-item, button[id^="nav-"]').forEach(function (btn) {
      btn.setAttribute('draggable', 'true');
      btn.style.cursor = 'grab';
      btn.addEventListener('dragstart', function (e) {
        dragEl = btn;
        e.dataTransfer.effectAllowed = 'move';
        btn.style.opacity = '0.5';
      });
      btn.addEventListener('dragend', function () {
        btn.style.opacity = '1';
        dragEl = null;
        // save order
        var ids = [];
        nav.querySelectorAll('[id^="nav-"]').forEach(function (el) { ids.push(el.id); });
        try { localStorage.setItem(key, JSON.stringify(ids)); } catch (e) {}
      });
      btn.addEventListener('dragover', function (e) {
        e.preventDefault();
        if (!dragEl || dragEl === btn) return;
        var rect = btn.getBoundingClientRect();
        var before = (e.clientY - rect.top) < rect.height / 2;
        if (before) nav.insertBefore(dragEl, btn);
        else nav.insertBefore(dragEl, btn.nextSibling);
      });
    });
  }

  /* ===== ATS Open Job Requisitions ===== */
  function enhanceATS() {
    var host = document.getElementById('tab-ats-content');
    if (!host) return;
    if (host.querySelector('#atsJobReq')) return;
    var box = document.createElement('div');
    box.id = 'atsJobReq';
    box.className = 'bg-white rounded-2xl border p-4 mt-4 text-xs';
    box.innerHTML =
      '<h3 class="font-bold text-sm mb-2">Open Job Requisitions</h3>' +
      '<div class="flex flex-wrap gap-2 mb-3">' +
      '<input id="atsJobTitle" class="border rounded-xl px-3 py-2" placeholder="Job title">' +
      '<input id="atsJobDept" class="border rounded-xl px-3 py-2" placeholder="Department">' +
      '<input id="atsJobOpen" class="border rounded-xl px-3 py-2 w-20" type="number" min="1" value="1">' +
      '<select id="atsJobUrg" class="border rounded-xl px-3 py-2"><option>High</option><option>Medium</option><option>Normal</option></select>' +
      '<button type="button" id="atsJobAdd" class="px-3 py-2 rounded-xl bg-emerald-800 text-white font-bold">Add</button></div>' +
      '<table class="w-full text-left"><thead><tr class="text-slate-500 border-b">' +
      '<th class="py-2">Job</th><th>Department</th><th>Openings</th><th>Urgency</th><th>Status</th><th></th></tr></thead>' +
      '<tbody id="atsJobBody"></tbody></table>';
    host.appendChild(box);

    function render() {
      var list = [];
      try { list = JSON.parse(localStorage.getItem('mt_ats_jobs') || '[]'); } catch (e) {}
      var body = document.getElementById('atsJobBody');
      if (!body) return;
      body.innerHTML = list.map(function (j, i) {
        return '<tr class="border-b"><td class="py-2 font-semibold">' + j.title + '</td><td>' + j.dept +
          '</td><td>' + j.openings + '</td><td>' + j.urgency + '</td><td><span class="px-2 py-0.5 rounded-full border text-[10px]">' +
          (j.status || 'Active Sourcing') + '</span></td><td><button type="button" data-del="' + i +
          '" class="text-rose-600 font-bold">×</button></td></tr>';
      }).join('') || '<tr><td colspan="6" class="py-3 text-slate-400">No open requisitions</td></tr>';
      body.querySelectorAll('[data-del]').forEach(function (b) {
        b.onclick = function () {
          var list2 = JSON.parse(localStorage.getItem('mt_ats_jobs') || '[]');
          list2.splice(parseInt(b.getAttribute('data-del'), 10), 1);
          localStorage.setItem('mt_ats_jobs', JSON.stringify(list2));
          render();
        };
      });
    }
    document.getElementById('atsJobAdd').onclick = function () {
      var title = document.getElementById('atsJobTitle').value.trim();
      if (!title) return;
      var list = [];
      try { list = JSON.parse(localStorage.getItem('mt_ats_jobs') || '[]'); } catch (e) {}
      list.push({
        title: title,
        dept: document.getElementById('atsJobDept').value.trim() || '—',
        openings: document.getElementById('atsJobOpen').value || '1',
        urgency: document.getElementById('atsJobUrg').value,
        status: 'Active Sourcing'
      });
      localStorage.setItem('mt_ats_jobs', JSON.stringify(list));
      document.getElementById('atsJobTitle').value = '';
      render();
    };
    render();
  }

  function onTab(id) {
    if (id === 'eprofile' || id === 'profile') {
      setTimeout(function () {
        ensureProfileWorking();
        cleanDuplicateCovers();
      }, 100);
      setTimeout(cleanDuplicateCovers, 400);
    }
    if (id === 'orgchart') setTimeout(wireOrgAddButtons, 150);
    if (id === 'ats' || id === 'interns') setTimeout(enhanceATS, 200);
    setTimeout(makeSidebarSortable, 300);
  }

  function boot() {
    var prev = window.switchTab;
    if (!window.__mtUxSwitch) {
      window.__mtUxSwitch = true;
      window.switchTab = function (id) {
        try { if (typeof prev === 'function') prev(id); } catch (e) {}
        setTimeout(function () { onTab(id); }, 50);
      };
    }
    setTimeout(makeSidebarSortable, 800);
    setTimeout(wireOrgAddButtons, 1000);
    console.log('[ThryveOne] UX fix loaded');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', function () { setTimeout(boot, 500); });
})();
