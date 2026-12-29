/**
 * Runtime stabilizers: missing fns, role switch, single switchTab tip
 */
(function () {
  'use strict';
  if (window.__mtRuntimeStable) return;
  window.__mtRuntimeStable = true;

  // addInternModal if missing
  if (typeof window.addInternModal !== 'function') {
    window.addInternModal = function () {
      const name = prompt('Intern full name:');
      if (!name) return;
      const dept = prompt('Department (IT / Creatives / Marketing / HR & Admin):', 'Marketing') || 'Marketing';
      try {
        const list = JSON.parse(localStorage.getItem('mt_interns_extra') || '[]');
        list.push({ name: name, dept: dept, at: new Date().toISOString() });
        localStorage.setItem('mt_interns_extra', JSON.stringify(list));
      } catch (e) {}
      alert('Intern added: ' + name + ' (' + dept + '). Visible after refresh on Intern Manpower.');
    };
  }

  // Ensure docGenContract target exists
  function ensureDocGenId() {
    const host = document.getElementById('tab-documents-content');
    if (!host) return;
    if (!document.getElementById('docGenContract')) {
      const el = host.querySelector('h1, .sticky, #docMakerTopNav') || host.firstElementChild;
      if (el && !el.id) el.id = 'docGenContract';
      else {
        const a = document.createElement('div');
        a.id = 'docGenContract';
        host.insertBefore(a, host.firstChild);
      }
    }
  }

  // Role switch reliability on modeSel
  function wireRole() {
    const ms = document.getElementById('modeSel');
    if (!ms || ms.dataset.stableRole) return;
    ms.dataset.stableRole = '1';
    ms.addEventListener('change', function () {
      const map = {
        admin: 'management',
        emp: 'employee',
        intern: 'intern',
        prev_oic: 'oic',
        prev_ia: 'intern_admin',
        management: 'management',
        oic: 'oic'
      };
      const role = map[ms.value] || ms.value || 'management';
      try {
        localStorage.setItem('mt_demo_role', JSON.stringify(role));
      } catch (e) {
        localStorage.setItem('mt_demo_role', role);
      }
      // LS helpers often JSON.parse — store both
      try {
        const raw = localStorage.getItem('mt_demo_role');
        if (raw && raw.charAt(0) !== '"') localStorage.setItem('mt_demo_role', JSON.stringify(role));
      } catch (e) {}
      if (window.__MT && window.__MT.me) window.__MT.me.role = role;
      if (typeof window.rebuildSidebar === 'function') {
        window.__thryveSidebarOnce = false;
        try { window.rebuildSidebar(); } catch (e) { console.warn(e); }
      }
      try {
        if (role === 'employee') window.switchTab && window.switchTab('ehome');
        else if (role === 'intern') window.switchTab && window.switchTab('home');
        else window.switchTab && window.switchTab('home');
      } catch (e) {}
    });
  }

  // Soft-wrap switchTab once more only for ensureDocGen — avoid infinite chain issues by flag
  const prev = window.switchTab;
  if (typeof prev === 'function' && !window.__mtStableSwitch) {
    window.__mtStableSwitch = true;
    window.switchTab = function (id) {
      try { prev(id); } catch (err) { console.error('[switchTab]', id, err); }
      if (id === 'documents') setTimeout(ensureDocGenId, 50);
      if (id === 'interns') { /* ok */ }
    };
  }

  function boot() {
    wireRole();
    ensureDocGenId();
    // Expose people list safely for any leftover shadow bugs
    if (typeof window.mtPeople !== 'function') {
      window.mtPeople = function () {
        return (window.MT_ORG && window.MT_ORG.people) || [];
      };
    }
    console.log('[ThryveOne] Runtime stable loaded');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', function () { setTimeout(boot, 400); });
})();
