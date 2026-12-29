/**
 * UI polish: Org chart (screenshot style), Settings themes, Profile, What's New, MyKatalk
 */
(function () {
  'use strict';
  if (window.__mtUiPolish) return;
  window.__mtUiPolish = true;

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };

  function role() {
    try {
      if (typeof window.currentRole === 'function') return window.currentRole();
      var r = localStorage.getItem('mt_demo_role') || '"management"';
      return JSON.parse(r);
    } catch (e) {
      return String(localStorage.getItem('mt_demo_role') || 'management').replace(/"/g, '');
    }
  }
  function canEditOrg() {
    var r = role();
    return r === 'management' || r === 'admin' || r === 'intern_admin';
  }

  /* ========== ORG CHART (screenshot style) ========== */
  function orgTreeData() {
    return {
      name: 'AJ Morales', title: 'CEO / Founder', dept: 'Executive Leadership',
      kids: [
        {
          name: 'Dana Palomo', title: 'COO', dept: 'Executive Leadership',
          kids: [
            {
              name: 'Arrianne Castillo', title: 'HR Manager', dept: 'HR & Admin',
              kids: [
                { name: 'Samuel V. Andaya', title: 'Intern', dept: 'IT' },
                { name: 'Denric R. Bensani', title: 'Intern', dept: 'IT' },
                { name: 'Shaun Rumbaoa', title: 'Intern', dept: 'IT' },
                { name: 'Kyrosh Cassandra Gutierrez', title: 'Intern', dept: 'HR & Admin' },
                { name: 'Casandra Nicole B. Silagan', title: 'Intern', dept: 'HR & Admin' }
              ]
            },
            {
              name: 'Angelo Morales', title: 'Creatives Director', dept: 'Creatives',
              kids: [
                { name: 'Jayvee Samonte Casimina', title: 'Multimedia Artist OIC', dept: 'Creatives' },
                { name: 'Ryan Brix L. Ochenta', title: 'Graphic Designer / SMM', dept: 'Creatives' },
                { name: 'Dwayne Kelly Dalisay', title: 'Intern', dept: 'Creatives' },
                { name: 'Hanz Christopher Pambid', title: 'Intern', dept: 'Creatives' }
              ]
            },
            {
              name: 'Danmark Laurente', title: 'Business Development OIC', dept: 'Ecommerce',
              kids: [
                { name: 'Nicole Pluma Lucapa', title: 'Business Development Officer', dept: 'Ecommerce' },
                { name: 'Jhon Arby Hipolito', title: 'Ecommerce Account Handler', dept: 'Ecommerce' },
                { name: 'Krizza Joy T. Urmaza', title: 'Ecommerce Account Handler', dept: 'Ecommerce' },
                { name: 'Venus Tungol', title: 'Ecommerce Account Handler', dept: 'Ecommerce' },
                { name: 'Christian Reymar M. Paran', title: 'Production Repacker', dept: 'Ecommerce' },
                { name: 'Von Mark M. Sara', title: 'Production Repacker', dept: 'Ecommerce' },
                { name: 'Alissa Mae Estorpe', title: 'Intern', dept: 'Marketing' },
                { name: 'Adyline Reinne D. Enriquez', title: 'Intern', dept: 'Marketing' },
                { name: 'Adrianne M. Magno', title: 'Intern', dept: 'Marketing' },
                { name: 'Fiona Mae C. Laviana', title: 'Intern', dept: 'Marketing' }
              ]
            },
            {
              name: 'Marie Flor Jarino', title: 'KOL Specialist Manager', dept: 'Ecommerce',
              kids: [
                { name: 'Princess Keith Venus Manos Lagata', title: 'KOL Specialist Manager', dept: 'Ecommerce' }
              ]
            },
            {
              name: 'Joycel Sardan Reondon', title: 'Brand Moderator OIC', dept: 'Live Operations',
              kids: [
                { name: 'Julie Ann D. Betito', title: 'Brand Moderator', dept: 'Live Operations' },
                { name: 'Junela Z. Bueno', title: 'Brand Ambassador / Live Anchor', dept: 'Live Operations' },
                { name: 'Bush Lije G. Casimina', title: 'Brand Ambassador / Live Anchor', dept: 'Live Operations' },
                { name: 'Yesha Aivhonne De Guzman', title: 'Brand Ambassador / Live Anchor', dept: 'Live Operations' },
                { name: 'Joshua Rose Jamindang', title: 'Brand Ambassador / Live Anchor', dept: 'Live Operations' }
              ]
            }
          ]
        }
      ]
    };
  }

  function initials(name) {
    return (name || '?').split(/\s+/).map(function (x) { return x[0]; }).slice(0, 2).join('').toUpperCase();
  }

  function personCard(n, reportsTo) {
    return (
      '<button type="button" class="mt-org-card inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-left shadow-sm hover:border-emerald-500 hover:shadow transition max-w-[220px]" data-org-name="' + esc(n.name) + '" data-reports="' + esc(reportsTo || '') + '">' +
      '<span class="w-9 h-9 rounded-full flex items-center justify-center text-[11px] font-bold text-white bg-emerald-800 shrink-0">' + esc(initials(n.name)) + '</span>' +
      '<span class="min-w-0"><span class="block font-bold text-[12px] text-slate-900 truncate">' + esc(n.name) + '</span>' +
      '<span class="block text-[10px] text-slate-600 truncate">' + esc(n.title) + '</span>' +
      '<span class="block text-[9px] text-slate-400 truncate">' + esc(n.dept || '') + '</span></span></button>'
    );
  }

  function renderLevel(nodes, parentName) {
    if (!nodes || !nodes.length) return '';
    return (
      '<div class="flex flex-wrap justify-center gap-3 my-3 relative">' +
      nodes.map(function (n) {
        return (
          '<div class="flex flex-col items-center">' +
          personCard(n, parentName) +
          (n.kids && n.kids.length
            ? '<div class="w-px h-4 bg-slate-200"></div>' + renderLevel(n.kids, n.name)
            : '') +
          '</div>'
        );
      }).join('') +
      '</div>'
    );
  }

  function openOrgVCard(name, reportsTo) {
    var people = (window.MT_ORG && window.MT_ORG.people) || [];
    var p = people.filter(function (x) { return x.name.indexOf(name.split(' ')[0]) >= 0 || name.indexOf(x.name.split(' ')[0]) >= 0; })[0];
    var rc = (p && p.roleCard) || {};
    var kpis = (rc.kpis || []).map(function (k) {
      return '<li>' + esc(k.name || k) + (k.weight ? ' · ' + esc(k.weight) : '') + (k.target ? ' — ' + esc(k.target) : '') + '</li>';
    }).join('') || '<li>See contract / V2 Role Card</li>';
    var m = document.createElement('div');
    m.className = 'fixed inset-0 z-[200] flex items-center justify-center p-4';
    m.style.background = 'rgba(0,0,0,.45)';
    m.innerHTML =
      '<div class="bg-white rounded-2xl shadow-2xl w-full max-w-md p-5 max-h-[85vh] overflow-y-auto" onclick="event.stopPropagation()">' +
      '<div class="flex justify-between items-start mb-3"><div><h3 class="font-extrabold text-lg">' + esc(name) + '</h3>' +
      '<p class="text-xs text-slate-500">Reports to: <b>' + esc(reportsTo || '—') + '</b></p></div>' +
      '<button type="button" class="text-lg" data-x>✕</button></div>' +
      '<p class="text-xs font-bold text-emerald-800 mb-1">Job description</p>' +
      '<p class="text-xs text-slate-600 mb-3">' + esc(rc.jd || (p && p.title) || '—') + '</p>' +
      '<p class="text-xs font-bold text-emerald-800 mb-1">V2 KPIs</p><ul class="text-xs list-disc pl-4 space-y-1 mb-3">' + kpis + '</ul>' +
      (canEditOrg() ? '<button type="button" class="w-full py-2 rounded-xl text-xs font-bold border mt-2" data-edit>Edit placement (Admin)</button>' : '') +
      '</div>';
    m.onclick = function () { m.remove(); };
    m.querySelector('[data-x]').onclick = function () { m.remove(); };
    var ed = m.querySelector('[data-edit]');
    if (ed) {
      ed.onclick = function (e) {
        e.stopPropagation();
        var to = prompt('Reports to (manager full name):', reportsTo || '');
        if (to == null) return;
        try {
          var map = JSON.parse(localStorage.getItem('mt_org_reports') || '{}');
          map[name] = to;
          localStorage.setItem('mt_org_reports', JSON.stringify(map));
          alert('Updated reports-to for ' + name);
          m.remove();
          renderOrgChart();
        } catch (err) {}
      };
    }
    document.body.appendChild(m);
  }

  function renderOrgChart() {
    var host = $('tab-orgchart-content');
    if (!host) {
      var main = document.querySelector('main');
      if (!main) return;
      host = document.createElement('div');
      host.id = 'tab-orgchart-content';
      host.className = 'tab-content space-y-6';
      main.appendChild(host);
    }
    var tree = orgTreeData();
    var editBar = canEditOrg()
      ? '<div class="mb-3 flex flex-wrap gap-2 text-xs items-center">' +
        '<input id="orgAddName" class="border rounded-xl px-3 py-1.5" placeholder="Full name">' +
        '<input id="orgAddTitle" class="border rounded-xl px-3 py-1.5" placeholder="Title">' +
        '<input id="orgAddDept" class="border rounded-xl px-3 py-1.5" placeholder="Department">' +
        '<button type="button" id="orgAddBtn" class="px-3 py-1.5 rounded-xl font-bold text-white bg-emerald-800">Add to chart</button>' +
        '<span class="text-slate-500">Management / Admin Intern / OIC can edit</span></div>'
      : '';
    var custom = [];
    try { custom = JSON.parse(localStorage.getItem('mt_org_custom') || '[]'); } catch (e) {}

    host.innerHTML =
      '<div class="flex flex-wrap items-start justify-between gap-2 mb-2">' +
      '<div><h1 class="text-xl font-extrabold text-slate-800">Organizational Chart &amp; SOP</h1>' +
      '<p class="text-xs text-slate-500">Interactive · Click any person for V-Card · Reports-to &amp; KPIs</p></div>' +
      '<span class="text-[10px] px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">Master List structure</span></div>' +
      editBar +
      '<div class="rounded-2xl border border-slate-100 bg-slate-50/50 p-4 overflow-x-auto">' +
      '<div class="flex flex-col items-center">' + personCard(tree, '') +
      '<div class="w-px h-4 bg-slate-200"></div>' + renderLevel(tree.kids, tree.name) + '</div></div>' +
      (custom.length ? '<h3 class="font-bold text-sm mt-4 mb-2">Added by Admin</h3><div class="flex flex-wrap gap-2">' +
        custom.map(function (c) { return personCard(c, c.reportsTo || ''); }).join('') + '</div>' : '');

    host.querySelectorAll('.mt-org-card').forEach(function (btn) {
      btn.onclick = function () {
        openOrgVCard(btn.getAttribute('data-org-name'), btn.getAttribute('data-reports'));
      };
    });
    var addBtn = $('orgAddBtn');
    if (addBtn) {
      addBtn.onclick = function () {
        var name = ($('orgAddName') && $('orgAddName').value || '').trim();
        if (!name) return;
        custom.push({
          name: name,
          title: ($('orgAddTitle') && $('orgAddTitle').value) || 'Team member',
          dept: ($('orgAddDept') && $('orgAddDept').value) || ''
        });
        localStorage.setItem('mt_org_custom', JSON.stringify(custom));
        renderOrgChart();
      };
    }
  }

  /* ========== SETTINGS: Language + single Theme list ========== */
  var THEMES = [
    'Robot', 'Flower', 'Dog', 'Cat', 'Penguin', 'Dolphin', 'Airplane', 'Car', 'Tree',
    'Cakes and Cupcakes', 'Cloud', 'Ocean', 'Fire', 'Water', 'Mountain', 'Star', 'Burger and Fries'
  ];
  var THEME_CSS = {
    Robot: { page: '#0f172a', side: '#020617', acc: '#0891b2', ink: '#e2e8f0' },
    Flower: { page: '#fdf6f9', side: '#4c0519', acc: '#db2777', ink: '#831843' },
    Dog: { page: '#faf6f1', side: '#431407', acc: '#b45309', ink: '#431407' },
    Cat: { page: '#faf5ff', side: '#3b0764', acc: '#9333ea', ink: '#3b0764' },
    Penguin: { page: '#f1f5f9', side: '#0f172a', acc: '#334155', ink: '#0f172a' },
    Dolphin: { page: '#f0f9ff', side: '#0c4a6e', acc: '#0284c7', ink: '#0c4a6e' },
    Airplane: { page: '#f0f9ff', side: '#1e3a5f', acc: '#3b82f6', ink: '#1e3a5f' },
    Car: { page: '#fef2f2', side: '#7f1d1d', acc: '#dc2626', ink: '#7f1d1d' },
    Tree: { page: '#f3f6f4', side: '#14532d', acc: '#16a34a', ink: '#14532d' },
    'Cakes and Cupcakes': { page: '#fff7ed', side: '#9f1239', acc: '#db2777', ink: '#9f1239' },
    Cloud: { page: '#f8fafc', side: '#475569', acc: '#64748b', ink: '#334155' },
    Ocean: { page: '#ecfeff', side: '#164e63', acc: '#06b6d4', ink: '#164e63' },
    Fire: { page: '#fff7ed', side: '#9a3412', acc: '#ea580c', ink: '#9a3412' },
    Water: { page: '#eff6ff', side: '#1e40af', acc: '#2563eb', ink: '#1e3a8a' },
    Mountain: { page: '#f5f5f4', side: '#44403c', acc: '#78716c', ink: '#292524' },
    Star: { page: '#0b1026', side: '#0b1026', acc: '#a78bfa', ink: '#e0e7ff' },
    'Burger and Fries': { page: '#fffbeb', side: '#78350f', acc: '#d97706', ink: '#78350f' }
  };

  function applyTheme(name) {
    var p = THEME_CSS[name] || THEME_CSS.Tree;
    localStorage.setItem('mt_bg_theme', name);
    var st = $('mtBgTheme');
    if (!st) { st = document.createElement('style'); st.id = 'mtBgTheme'; document.head.appendChild(st); }
    st.textContent =
      '/* app only — landing locked */' +
      '#appContainer, #appContainer main, #appContainer .tab-content{background:' + p.page + '!important;color:' + p.ink + '!important;}' +
      '#appContainer aside,.bg-thryve-900{background:' + p.side + '!important;}' +
      '#appContainer button.bg-thryve-500,#appContainer button.bg-thryve-600,#appContainer .bg-emerald-800,#appContainer .bg-thryve-500{background:' + p.acc + '!important;color:#fff!important;}' +
      '#authContainer, #authContainer * { /* themes do not override landing */ }';
  }

  function applyLang(code) {
    code = code || 'en';
    localStorage.setItem('mt_lang', code);
    var map = {
      fil: { 'Settings': 'Mga Setting', 'Home': 'Home', 'Profile': 'Profile', "What's New!": "What's New!", 'Request Hub': 'Mga Request' },
      tl: { 'Settings': 'Settings / Setting', 'Home': 'Home', "What's New!": "What's New!" },
      en: {}
    };
    // soft label swap on nav
    var dict = map[code] || {};
    document.querySelectorAll('aside .nav-item span').forEach(function (el) {
      var t = el.getAttribute('data-en') || el.textContent.trim();
      if (!el.getAttribute('data-en')) el.setAttribute('data-en', t);
      el.textContent = dict[t] || el.getAttribute('data-en');
    });
  }

  function polishSettings() {
    var host = $('tab-settings-content');
    if (!host) return;
    // Hide live preview
    host.querySelectorAll('*').forEach(function (el) {
      if (/LIVE PREVIEW/i.test(el.textContent || '') && (el.textContent || '').length < 80) {
        (el.closest('.rounded-2xl') || el.closest('.border') || el).style.display = 'none';
      }
    });
    // Ensure language select
    if (!$('mtLangSelect')) {
      var box = document.createElement('div');
      box.className = 'bg-white rounded-2xl border p-4 mb-4';
      box.innerHTML =
        '<div class="font-bold text-sm mb-2">Language</div>' +
        '<select id="mtLangSelect" class="w-full border rounded-xl px-3 py-2 text-xs">' +
        '<option value="en">English</option><option value="fil">Tagalog</option><option value="tl">Taglish</option></select>';
      host.insertBefore(box, host.firstChild);
      $('mtLangSelect').value = localStorage.getItem('mt_lang') || 'en';
      if (!localStorage.getItem('mt_lang')) localStorage.setItem('mt_lang', 'en');
      $('mtLangSelect').onchange = function () { applyLang(this.value); };
    }
    // Single theme dropdown
    if (!$('mtThemeSelect')) {
      var tbox = document.createElement('div');
      tbox.className = 'bg-white rounded-2xl border p-4 mb-4';
      tbox.innerHTML =
        '<div class="font-bold text-sm mb-2">Theme (website background)</div>' +
        '<select id="mtThemeSelect" class="w-full border rounded-xl px-3 py-2 text-xs">' +
        THEMES.map(function (t) { return '<option value="' + t + '">' + t + '</option>'; }).join('') +
        '</select>' +
        '<button type="button" id="mtThemeApply" class="mt-2 w-full py-2 rounded-xl text-xs font-bold text-white bg-emerald-800">Apply Theme</button>';
      host.insertBefore(tbox, host.children[1] || null);
      var cur = localStorage.getItem('mt_bg_theme') || 'Tree';
      $('mtThemeSelect').value = cur;
      $('mtThemeApply').onclick = function () {
        applyTheme($('mtThemeSelect').value);
        alert('Theme: ' + $('mtThemeSelect').value);
      };
      $('mtThemeSelect').onchange = function () { applyTheme(this.value); };
    }
  }

  /* ========== PROFILE layout ========== */
  function polishProfile() {
    var host = $('tab-eprofile-content') || $('tab-profile-content');
    if (!host || host.dataset.profPolish) return;
    host.dataset.profPolish = '1';
    host.innerHTML =
      '<div class="rounded-2xl h-32 mb-0 relative overflow-hidden" style="background:linear-gradient(90deg,#065f46,#059669,#10b981)">' +
      '<button type="button" class="absolute right-3 bottom-3 text-[10px] font-bold bg-white/90 px-2 py-1 rounded-lg">Cover photo</button></div>' +
      '<div class="grid md:grid-cols-2 gap-4 -mt-8 px-2 relative z-10">' +
      '<div class="bg-white rounded-2xl border p-4 shadow-sm">' +
      '<div class="flex gap-3 items-start"><div class="w-16 h-16 rounded-full bg-emerald-800 text-white flex items-center justify-center font-bold text-lg shrink-0">SP</div>' +
      '<div class="text-xs"><div class="font-extrabold text-sm">Service Provider Details</div>' +
      '<p class="text-slate-500 mt-1">Name, role, department, contact</p>' +
      '<button type="button" class="mt-2 text-emerald-700 font-bold">Edit profile</button></div></div></div>' +
      '<div class="bg-white rounded-2xl border p-4 shadow-sm text-xs">' +
      '<div class="font-extrabold text-sm mb-2">Merits and Demerits</div>' +
      '<p class="text-emerald-700">Merits: 0</p><p class="text-rose-600">Demerits: 0</p></div></div>' +
      '<div class="bg-white rounded-2xl border p-4 mt-4 text-xs">' +
      '<div class="font-extrabold text-sm mb-2">Posts</div>' +
      '<textarea class="w-full border rounded-xl p-2" rows="2" placeholder="Share an update..."></textarea>' +
      '<button type="button" class="mt-2 px-3 py-1.5 rounded-lg bg-emerald-800 text-white font-bold">Post</button></div>' +
      '<div class="bg-white rounded-2xl border p-4 mt-4 text-xs">' +
      '<div class="font-extrabold text-sm mb-2">Reports (SOD · Mid Day · EOD)</div>' +
      '<div class="grid grid-cols-3 gap-2">' +
      '<button type="button" class="border rounded-xl py-3 font-bold hover:bg-emerald-50">SOD</button>' +
      '<button type="button" class="border rounded-xl py-3 font-bold hover:bg-emerald-50">Mid Day</button>' +
      '<button type="button" class="border rounded-xl py-3 font-bold hover:bg-emerald-50">EOD</button></div></div>';
  }

  function injectHomeCelebrations() {
    var home = $('tab-home-content') || $('tab-ehome-content');
    if (!home || home.querySelector('#homeCelebrations')) return;
    var box = document.createElement('div');
    box.id = 'homeCelebrations';
    box.className = 'bg-white rounded-2xl border p-4 mt-4 text-xs';
    box.innerHTML =
      '<div class="font-bold text-sm mb-2">What\'s New · Events &amp; Celebrations</div>' +
      '<div class="flex flex-wrap gap-2">' +
      '<span class="px-2 py-1 rounded-lg bg-pink-50 text-pink-800">🎂 Birthdays</span>' +
      '<span class="px-2 py-1 rounded-lg bg-amber-50 text-amber-800">🏆 Small wins</span>' +
      '<span class="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800">📢 Announcements</span></div>';
    home.appendChild(box);
  }

  /* ========== MYKATALK emoji/GIF + delete ========== */
  var EMOJIS = '😀😃😄😁😆😅😂🤣😊😇🙂😉😍🥰😘😋🤗🤔😴😎🥳👍👎👏🙏💪❤️🔥✨🎉✅❌'.split('');
  var GIFS = [
    { q: 'ok yes', u: 'https://media.giphy.com/media/3o7abKhOpu0NwenH3O/giphy.gif' },
    { q: 'party', u: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif' },
    { q: 'clap', u: 'https://media.giphy.com/media/3orieYRyiOYXbAu2kw/giphy.gif' },
    { q: 'lol', u: 'https://media.giphy.com/media/10JhviFuU2dRk4/giphy.gif' },
    { q: 'work', u: 'https://media.giphy.com/media/13HgwGsXF0aiGY/giphy.gif' },
    { q: 'thanks', u: 'https://media.giphy.com/media/3oz8xIsloV7QXwRsqk/giphy.gif' }
  ];

  function emojiPanel(onPick) {
    var p = document.createElement('div');
    p.className = 'absolute bottom-12 left-0 z-[180] w-[280px] max-h-48 rounded-xl border bg-white shadow-xl flex flex-col overflow-hidden';
    p.innerHTML =
      '<div class="p-2 border-b flex gap-1"><button type="button" data-m="e" class="px-2 py-1 text-[10px] font-bold rounded bg-emerald-800 text-white">Emoji</button>' +
      '<button type="button" data-m="g" class="px-2 py-1 text-[10px] font-bold rounded border">GIF</button>' +
      '<input data-q class="flex-1 text-xs border rounded px-2" placeholder="Search..."><button type="button" data-c class="text-xs">✕</button></div>' +
      '<div data-b class="p-2 overflow-y-auto flex flex-wrap gap-1 flex-1"></div>';
    var mode = 'e';
    var body = p.querySelector('[data-b]');
    var q = p.querySelector('[data-q]');
    function paint() {
      var term = (q.value || '').toLowerCase();
      if (mode === 'e') {
        body.innerHTML = EMOJIS.map(function (e) { return '<button type="button" class="text-lg p-0.5">' + e + '</button>'; }).join('');
        body.querySelectorAll('button').forEach(function (b) { b.onclick = function () { onPick(b.textContent); }; });
      } else {
        var list = GIFS.filter(function (g) { return !term || g.q.indexOf(term) >= 0; });
        body.innerHTML = list.map(function (g) {
          return '<button type="button" class="w-16 h-12 rounded overflow-hidden border" data-u="' + g.u + '"><img src="' + g.u + '" class="w-full h-full object-cover"></button>';
        }).join('');
        body.querySelectorAll('[data-u]').forEach(function (b) {
          b.onclick = function () { onPick('[GIF](' + b.getAttribute('data-u') + ')'); };
        });
      }
    }
    p.querySelectorAll('[data-m]').forEach(function (b) {
      b.onclick = function () { mode = b.getAttribute('data-m'); paint(); };
    });
    q.oninput = paint;
    p.querySelector('[data-c]').onclick = function () { p.remove(); };
    paint();
    return p;
  }

  function enhanceChat() {
    var root = $('tab-chat-content');
    if (!root) return;
    if (root.dataset.chatEnh) return;
    root.dataset.chatEnh = '1';

    if (!root.querySelector('#chatLog')) {
      root.innerHTML =
        '<div class="flex items-center justify-between mb-3"><h1 class="text-xl font-extrabold">MyKatalk</h1>' +
        '<button type="button" id="delGroupBtn" class="text-xs text-rose-600 font-bold border border-rose-200 px-2 py-1 rounded-lg">Delete group chat</button></div>' +
        '<div class="grid md:grid-cols-3 gap-3 min-h-[360px]">' +
        '<div class="bg-white rounded-2xl border p-2 text-xs space-y-1" id="chatChannels">' +
        '<button type="button" class="w-full text-left px-3 py-2 rounded-xl bg-emerald-800 text-white font-bold" data-ch="HR"># HR Team</button>' +
        '<button type="button" class="w-full text-left px-3 py-2 rounded-xl border" data-ch="All"># All Hands</button>' +
        '<button type="button" class="w-full text-left px-3 py-2 rounded-xl border" data-ch="Live"># Live Operations</button></div>' +
        '<div class="md:col-span-2 bg-white rounded-2xl border flex flex-col">' +
        '<div id="chatLog" class="flex-1 p-3 text-xs space-y-2 overflow-y-auto"></div>' +
        '<div class="p-2 border-t flex gap-2 relative">' +
        '<button type="button" id="egBtn" class="px-2 text-lg">😊</button>' +
        '<input id="msgInput" class="flex-1 border rounded-xl px-3 py-2 text-xs" placeholder="Message...">' +
        '<button type="button" id="msgSend" class="px-3 py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold">Send</button></div></div></div>';
    }

    function addMsg(text, mine) {
      var log = $('chatLog');
      if (!log) return;
      var row = document.createElement('div');
      row.className = 'flex items-start gap-2 group ' + (mine ? 'justify-end' : '');
      var bubble = document.createElement('div');
      bubble.className = 'px-3 py-1.5 rounded-xl max-w-[80%] ' + (mine ? 'bg-emerald-50' : 'bg-slate-100');
      if (/\[GIF\]\((https?:[^)]+)\)/.test(text)) {
        bubble.innerHTML = '<img src="' + RegExp.$1 + '" class="max-w-[120px] rounded-lg">';
      } else {
        bubble.textContent = text;
      }
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'text-[10px] text-rose-500 opacity-0 group-hover:opacity-100';
      del.textContent = 'Delete';
      del.onclick = function () { row.remove(); };
      if (mine) { row.appendChild(del); row.appendChild(bubble); }
      else { row.appendChild(bubble); row.appendChild(del); }
      log.appendChild(row);
      log.scrollTop = log.scrollHeight;
    }

    var send = $('msgSend');
    if (send && !send.dataset.w) {
      send.dataset.w = '1';
      send.onclick = function () {
        var inp = $('msgInput');
        if (!inp || !inp.value.trim()) return;
        addMsg(inp.value.trim(), true);
        inp.value = '';
      };
    }
    var eg = $('egBtn');
    if (eg && !eg.dataset.w) {
      eg.dataset.w = '1';
      eg.onclick = function (e) {
        e.preventDefault();
        var existing = root.querySelector('.mt-eg-pop');
        if (existing) { existing.remove(); return; }
        var panel = emojiPanel(function (v) {
          var inp = $('msgInput');
          if (inp) inp.value += v;
        });
        panel.classList.add('mt-eg-pop');
        eg.parentElement.appendChild(panel);
      };
    }
    var dg = $('delGroupBtn');
    if (dg && !dg.dataset.w) {
      dg.dataset.w = '1';
      dg.onclick = function () {
        if (confirm('Delete this group chat history?')) {
          var log = $('chatLog');
          if (log) log.innerHTML = '';
        }
      };
    }
  }

  /* ========== HOOK ========== */
  function onTab(id) {
    if (id === 'orgchart') renderOrgChart();
    if (id === 'settings') polishSettings();
    if (id === 'eprofile' || id === 'profile') polishProfile();
    if (id === 'chat') enhanceChat();
    if (id === 'home' || id === 'ehome') injectHomeCelebrations();
  }

  function boot() {
    var t = localStorage.getItem('mt_bg_theme');
    if (t) applyTheme(t);
    var prev = window.switchTab;
    if (!window.__mtUiSwitch) {
      window.__mtUiSwitch = true;
      window.switchTab = function (id) {
        try { if (typeof prev === 'function') prev(id); } catch (e) {}
        setTimeout(function () { onTab(id); }, 60);
      };
    }
    console.log('[ThryveOne] UI polish loaded');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', function () { setTimeout(boot, 400); });
})();
