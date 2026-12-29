
/**
 * Team Overview Dashboard — role + position specific KPIs
 */
(function () {
  'use strict';
  if (window.__mtDash) return;
  window.__mtDash = true;

  function role() {
    try {
      if (typeof window.currentRole === 'function') return window.currentRole();
      return JSON.parse(localStorage.getItem('mt_demo_role') || '"management"');
    } catch (e) {
      return String(localStorage.getItem('mt_demo_role') || 'management').replace(/"/g, '');
    }
  }

  function profile() {
    try { return JSON.parse(localStorage.getItem('mt_sp_profile') || '{}'); } catch (e) { return {}; }
  }

  function jobFamily() {
    var p = profile();
    var title = (p.position || p.title || p.department || localStorage.getItem('mt_job_title') || '').toLowerCase();
    var dept = (p.department || '').toLowerCase();
    if (/live anchor|brand ambassador|live op/.test(title + ' ' + dept)) return 'live_anchor';
    if (/account handler|ecommerce specialist|ecom|account rating/.test(title + ' ' + dept)) return 'account_handler';
    if (/creative|multimedia|graphic|video|banner/.test(title + ' ' + dept)) return 'creatives';
    if (/intern|associate/.test(title)) return 'associate';
    var r = role();
    if (r === 'intern' || r === 'intern_admin') return 'associate';
    if (r === 'management' || r === 'admin') return 'management';
    if (r === 'oic') return 'oic';
    return 'live_anchor'; // demo default for contractor
  }

  function loadTargets() {
    try { return JSON.parse(localStorage.getItem('mt_kpi_targets') || '{}'); } catch (e) { return {}; }
  }
  function saveTargets(t) {
    localStorage.setItem('mt_kpi_targets', JSON.stringify(t));
  }
  function loadPromoEvents() {
    try {
      return JSON.parse(localStorage.getItem('mt_promo_events') || 'null') || {
        promotions: {
          current: ['Shop Anniversary – Live Push', 'Voucher 11.11 Prep'],
          upcoming: ['Year-End GMV Race'],
          expired: ['Mid-Year Clearance']
        },
        events: {
          current: ['Weekly Townhall'],
          upcoming: ['Team Building Q4'],
          expired: ['Onboarding Batch Sep']
        }
      };
    } catch (e) {
      return { promotions: { current: [], upcoming: [], expired: [] }, events: { current: [], upcoming: [], expired: [] } };
    }
  }

  function periodKey() {
    return localStorage.getItem('mt_dash_period') || 'daily';
  }

  function metricCard(label, value, sub) {
    return (
      '<div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">' +
      '<p class="text-[10px] uppercase font-bold text-slate-500 tracking-wide">' + label + '</p>' +
      '<p class="text-2xl font-black text-slate-900 mt-1">' + value + '</p>' +
      (sub ? '<p class="text-[11px] text-slate-500 mt-1">' + sub + '</p>' : '') +
      '</div>'
    );
  }

  function listBlock(title, items) {
    var lis = (items || []).map(function (x) {
      return '<li class="py-1 border-b border-slate-50 last:border-0">' + x + '</li>';
    }).join('') || '<li class="text-slate-400">None</li>';
    return (
      '<div class="bg-white rounded-2xl border p-4 text-xs">' +
      '<h4 class="font-bold text-sm mb-2">' + title + '</h4><ul>' + lis + '</ul></div>'
    );
  }

  function promoEventsHTML() {
    var pe = loadPromoEvents();
    return (
      '<div class="grid md:grid-cols-2 gap-4 mt-4">' +
      '<div class="space-y-3">' +
      '<h3 class="font-extrabold text-sm">Promotions</h3>' +
      listBlock('Current', pe.promotions.current) +
      listBlock('Upcoming', pe.promotions.upcoming) +
      listBlock('Expired', pe.promotions.expired) +
      '</div>' +
      '<div class="space-y-3">' +
      '<h3 class="font-extrabold text-sm">Events</h3>' +
      listBlock('Current', pe.events.current) +
      listBlock('Upcoming', pe.events.upcoming) +
      listBlock('Expired', pe.events.expired) +
      '</div></div>'
    );
  }

  function demoMult(period) {
    return { daily: 1, weekly: 7, monthly: 30, yearly: 365 }[period] || 1;
  }

  function kpisFor(family, period) {
    var m = demoMult(period);
    var targets = loadTargets();
    if (family === 'live_anchor') {
      return [
        metricCard('GMV', '₱' + (125000 * m).toLocaleString(), 'Target: ₱' + ((targets.gmv || 150000) * m).toLocaleString()),
        metricCard('Viewers', (3200 * m).toLocaleString(), 'Live sessions'),
        metricCard('CTR', (3.2 + (m % 3) * 0.1).toFixed(1) + '%', 'Click-through rate'),
        metricCard('Best selling product', 'Vitamin C Serum', 'Today / period top SKU')
      ].join('');
    }
    if (family === 'account_handler') {
      return [
        metricCard('Account rating', '4.8 / 5', 'Per account avg'),
        metricCard('Packed & shipped', String(48 * m), 'Orders'),
        metricCard('Pending inquiries', String(12), 'Needs reply'),
        metricCard('Inquiries answered', String(86 * m), 'Resolved'),
        metricCard('Account violations', '0', 'Compliance'),
        metricCard('Accounts optimized', String(3), 'This period')
      ].join('');
    }
    if (family === 'creatives') {
      return [
        metricCard('Posted videos', String(14 * Math.max(1, Math.floor(m / 7))), 'Current accounts'),
        metricCard('Pending videos', '5', 'In queue'),
        metricCard('Banners', String(8 * Math.max(1, Math.floor(m / 7))), 'Delivered'),
        metricCard('New accounts', '2', 'Assigned')
      ].join('');
    }
    if (family === 'associate') {
      return [
        metricCard('Hours rendered', String(20 * Math.min(m, 7)), 'Toward requirement'),
        metricCard('Tasks completed', String(6 * Math.max(1, Math.floor(m / 7))), 'Assigned tasks'),
        metricCard('Attendance rate', '96%', 'Period'),
        metricCard('Learning modules', '3 / 5', 'Training progress')
      ].join('');
    }
    // management / oic company rollup
    return [
      metricCard('Company GMV', '₱' + (2.4e6 * m).toLocaleString(), 'All channels'),
      metricCard('Team attendance', '94%', 'Active roster'),
      metricCard('Open requisitions', '3', 'Hiring'),
      metricCard('On-target roles', '78%', 'KPI hit rate')
    ].join('');
  }

  function teamBlocks(r) {
    var own =
      '<div class="bg-white rounded-2xl border p-4 text-xs mt-4">' +
      '<h3 class="font-bold text-sm mb-2">My performance</h3>' +
      '<p class="text-slate-500">Individual KPI summary for selected period. Targets set by OIC / Management.</p></div>';
    var teammates =
      '<div class="bg-white rounded-2xl border p-4 text-xs mt-3">' +
      '<h3 class="font-bold text-sm mb-2">Teammates</h3>' +
      '<div class="space-y-1">' +
      '<div class="flex justify-between border-b py-1"><span>A. Santos</span><span class="font-bold text-emerald-700">On target</span></div>' +
      '<div class="flex justify-between border-b py-1"><span>B. Reyes</span><span class="font-bold text-amber-600">Watch</span></div>' +
      '<div class="flex justify-between py-1"><span>C. Lim</span><span class="font-bold text-emerald-700">On target</span></div>' +
      '</div></div>';
    var dept =
      '<div class="bg-white rounded-2xl border p-4 text-xs mt-3">' +
      '<h3 class="font-bold text-sm mb-2">Department performance</h3>' +
      '<p>Dept avg vs target · contribution to company KPI</p>' +
      '<div class="mt-2 h-2 rounded-full bg-slate-100"><div class="h-2 rounded-full bg-emerald-600" style="width:72%"></div></div>' +
      '<p class="mt-1 text-slate-500">72% of department target</p></div>';
    var other =
      '<div class="bg-white rounded-2xl border p-4 text-xs mt-3">' +
      '<h3 class="font-bold text-sm mb-2">Other departments</h3>' +
      '<div class="grid grid-cols-2 gap-2">' +
      '<div class="border rounded-xl p-2">Live Ops · 81%</div>' +
      '<div class="border rounded-xl p-2">Ecommerce · 76%</div>' +
      '<div class="border rounded-xl p-2">Creatives · 69%</div>' +
      '<div class="border rounded-xl p-2">HR & Admin · 90%</div>' +
      '</div></div>';
    if (r === 'management' || r === 'admin' || r === 'oic') {
      return own + teammates + dept + other;
    }
    return own + teammates + dept + other;
  }

  function managementTools() {
    return (
      '<div class="bg-white rounded-2xl border p-4 mt-4 text-xs">' +
      '<h3 class="font-bold text-sm mb-2">Management controls</h3>' +
      '<p class="text-slate-500 mb-2">Edit targets · Import / Export performance files</p>' +
      '<div class="flex flex-wrap gap-2">' +
      '<button type="button" id="dashEditTargets" class="px-3 py-2 rounded-xl bg-emerald-800 text-white font-bold">Edit targets</button>' +
      '<button type="button" id="dashExport" class="px-3 py-2 rounded-xl border font-bold">Export CSV</button>' +
      '<label class="px-3 py-2 rounded-xl border font-bold cursor-pointer">Import<input id="dashImport" type="file" accept=".csv,.json" class="hidden"></label>' +
      '</div></div>'
    );
  }

  function oicTools() {
    return (
      '<div class="bg-white rounded-2xl border p-4 mt-4 text-xs">' +
      '<h3 class="font-bold text-sm mb-2">OIC analytics & targets</h3>' +
      '<p class="text-slate-500 mb-2">Progress report visible on team dashboards. Edit targets for your line.</p>' +
      '<textarea id="oicProgress" class="w-full border rounded-xl p-2 mb-2" rows="3" placeholder="Progress report notes...">' +
      (localStorage.getItem('mt_oic_progress') || '') +
      '</textarea>' +
      '<div class="flex flex-wrap gap-2">' +
      '<button type="button" id="oicSaveProgress" class="px-3 py-2 rounded-xl bg-emerald-800 text-white font-bold">Save progress report</button>' +
      '<button type="button" id="oicEditTargets" class="px-3 py-2 rounded-xl border font-bold">Edit team targets</button>' +
      '</div></div>'
    );
  }

  function renderDashboard() {
    var host = document.getElementById('tab-teamoverview-content') ||
      document.getElementById('tab-team-content') ||
      document.getElementById('tab-overview-content');
    if (!host) {
      // try find by heading
      document.querySelectorAll('.tab-content').forEach(function (el) {
        if (/Team Overview/i.test(el.textContent || '') && el.id) host = el;
      });
    }
    if (!host) return;

    var r = role();
    var family = jobFamily();
    var period = periodKey();
    var familyLabel = {
      live_anchor: 'Live Anchor / Brand Ambassador',
      account_handler: 'Account Handler / Ecommerce',
      creatives: 'Creatives',
      associate: 'Intern / Associate',
      management: 'Management rollup',
      oic: 'OIC rollup'
    }[family] || family;

    var shell = host.querySelector('#mtRoleDashboard');
    if (!shell) {
      shell = document.createElement('div');
      shell.id = 'mtRoleDashboard';
      host.insertBefore(shell, host.firstChild);
    }

    shell.innerHTML =
      '<div class="mb-4">' +
      '<div class="flex flex-wrap items-center justify-between gap-2">' +
      '<div><h1 class="text-xl font-extrabold text-slate-900">Team Overview · Dashboard</h1>' +
      '<p class="text-xs text-slate-500">Performance vs KPI · ' + familyLabel + '</p></div>' +
      '<div class="flex gap-1 text-xs font-bold" id="dashPeriodBar">' +
      ['daily', 'weekly', 'monthly', 'yearly'].map(function (p) {
        var on = p === period;
        return '<button type="button" data-period="' + p + '" class="px-3 py-1.5 rounded-full ' +
          (on ? 'bg-emerald-800 text-white' : 'border border-slate-200') + '">' +
          p.charAt(0).toUpperCase() + p.slice(1) + '</button>';
      }).join('') +
      '</div></div></div>' +
      '<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">' + kpisFor(family, period) + '</div>' +
      teamBlocks(r) +
      promoEventsHTML() +
      (r === 'management' || r === 'admin' ? managementTools() : '') +
      (r === 'oic' ? oicTools() : '') +
      ((r === 'intern_admin') ? '<div class="bg-amber-50 border border-amber-200 rounded-2xl p-3 mt-4 text-xs"><b>Admin Intern:</b> You can help set intern/associate targets with Management & OIC. Targets appear on Associate dashboards.</div>' : '');

    shell.querySelectorAll('[data-period]').forEach(function (b) {
      b.onclick = function () {
        localStorage.setItem('mt_dash_period', b.getAttribute('data-period'));
        renderDashboard();
      };
    });

    var editT = document.getElementById('dashEditTargets') || document.getElementById('oicEditTargets');
    if (editT) {
      editT.onclick = function () {
        var t = loadTargets();
        var gmv = prompt('GMV target (daily base number):', t.gmv || 150000);
        if (gmv == null) return;
        t.gmv = Number(gmv) || 150000;
        var viewers = prompt('Viewers target:', t.viewers || 4000);
        if (viewers != null) t.viewers = Number(viewers) || 4000;
        saveTargets(t);
        alert('Targets saved. Visible on individual dashboards.');
        renderDashboard();
      };
    }
    var exp = document.getElementById('dashExport');
    if (exp) {
      exp.onclick = function () {
        var csv = 'metric,value,period\nGMV,demo,' + period + '\nAttendance,94%,' + period + '\n';
        var a = document.createElement('a');
        a.href = 'data:text/csv,' + encodeURIComponent(csv);
        a.download = 'thryve-performance-' + period + '.csv';
        a.click();
      };
    }
    var imp = document.getElementById('dashImport');
    if (imp) {
      imp.onchange = function () {
        alert('Import received (demo). Wire to backend for production parse.');
        imp.value = '';
      };
    }
    var op = document.getElementById('oicSaveProgress');
    if (op) {
      op.onclick = function () {
        var ta = document.getElementById('oicProgress');
        localStorage.setItem('mt_oic_progress', ta ? ta.value : '');
        alert('Progress report saved — reflects on team Dashboard.');
      };
    }
  }

  function boot() {
    var prev = window.switchTab;
    if (!window.__mtDashSwitch) {
      window.__mtDashSwitch = true;
      window.switchTab = function (id) {
        try { if (typeof prev === 'function') prev(id); } catch (e) {}
        if (id === 'teamoverview' || id === 'team' || id === 'overview' || id === 'home') {
          setTimeout(renderDashboard, 80);
        }
      };
    }
    // also try when team overview already visible
    setTimeout(function () {
      var host = document.getElementById('tab-teamoverview-content');
      if (host && !host.classList.contains('hidden')) renderDashboard();
    }, 1200);
    console.log('[ThryveOne] Role dashboard loaded');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', function () { setTimeout(boot, 400); });
})();
