/**
 * ThryveOne FINAL fixes on accurate base (WORKING 14)
 * Documents content · Masterlist Status · Font/Theme · Nav dedupe · Org hierarchy
 */
(function () {
  'use strict';
  if (window.__mtFinal) return;
  window.__mtFinal = true;

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };
  var people = function () {
    return (window.MT_ORG && window.MT_ORG.people) || [];
  };
  var canEditOrg = function () {
    var r = '';
    try {
      if (typeof window.currentRole === 'function') r = window.currentRole();
      else r = JSON.parse(localStorage.getItem('mt_demo_role') || '"management"');
    } catch (e) { r = localStorage.getItem('mt_demo_role') || 'management'; }
    r = String(r || '').replace(/"/g, '');
    return r === 'management' || r === 'admin' || r === 'intern_admin' || r === 'oic';
  };

  function dedupeNav() {
    var nav = document.querySelector('aside nav') || document.querySelector('aside .flex-1');
    if (!nav) return;
    var seen = {};
    [].slice.call(nav.querySelectorAll('.nav-item, button[onclick*="switchTab"]')).forEach(function (btn) {
      var label = (btn.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
      var key = (btn.id || '') + '::' + label;
      if (seen[key] || (btn.id && seen['id:' + btn.id])) {
        btn.parentNode && btn.parentNode.removeChild(btn);
        return;
      }
      seen[key] = true;
      if (btn.id) seen['id:' + btn.id] = true;
    });
  }

  function docsHTML() {
    return (
      '<div id="docMakerTopNav" class="sticky top-0 z-10 rounded-2xl p-3 mb-4 flex flex-wrap gap-2 text-xs font-bold border" style="background:#fff;border-color:#e2e8f0">' +
      '<span class="self-center mr-1 text-slate-500">Document Maker</span>' +
      '<button type="button" class="px-3 py-1.5 rounded-lg text-white bg-emerald-800" id="btnScrollContract">Generate Contract</button>' +
      '<button type="button" class="px-3 py-1.5 rounded-lg border">Certificates</button>' +
      '<button type="button" class="px-3 py-1.5 rounded-lg border">Infractions / NTE</button>' +
      '<button type="button" class="px-3 py-1.5 rounded-lg border">Playbook</button>' +
      '<button type="button" class="px-3 py-1.5 rounded-lg border">Pending E-Signatures</button>' +
      '</div>' +
      '<div id="docGenContract">' +
      '<h1 class="text-xl font-extrabold text-slate-900 mb-1">Documents File</h1>' +
      '<p class="text-xs text-slate-500 mb-4">Generate contracts, certificates, infractions. Queue for e-sign.</p>' +
      '<div class="bg-white rounded-2xl border border-slate-200 p-5 mb-4">' +
      '<h2 class="font-bold text-sm mb-3">Generate Contract</h2>' +
      '<div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">' +
      '<label class="block font-semibold">Employee / Contractor name<input id="docName" class="w-full mt-1 border border-slate-200 rounded-xl px-3 py-2" placeholder="Full name"></label>' +
      '<label class="block font-semibold">Position<select id="docPos" class="w-full mt-1 border border-slate-200 rounded-xl px-3 py-2">' +
      '<option>Live Anchor</option><option>Ecommerce Production Repacker</option><option>Graphic Designer</option>' +
      '<option>KOL / Affiliate Manager</option><option>Ecommerce Account Handler</option><option>Video Editor</option>' +
      '<option>Multimedia Artist</option><option>HR / Admin</option></select></label>' +
      '<label class="block font-semibold">Start date<input id="docStart" type="date" class="w-full mt-1 border border-slate-200 rounded-xl px-3 py-2"></label>' +
      '<label class="block font-semibold">Rate / notes<input id="docRate" class="w-full mt-1 border border-slate-200 rounded-xl px-3 py-2" placeholder="PHP / notes"></label>' +
      '</div>' +
      '<button type="button" id="docGenBtn" class="mt-4 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-800">Generate &amp; queue for e-sign</button>' +
      '<div id="docPreview" class="mt-4 text-xs hidden whitespace-pre-wrap border rounded-xl p-3 bg-slate-50"></div>' +
      '</div>' +
      '<div class="bg-white rounded-2xl border border-slate-200 p-5">' +
      '<h2 class="font-bold text-sm mb-3">Download Ready Templates</h2>' +
      '<div class="flex flex-wrap gap-2 text-xs">' +
      '<a class="px-3 py-2 rounded-xl border font-semibold" href="03_COC_Internship_Template.docx" download>COC Internship Template</a>' +
      '<a class="px-3 py-2 rounded-xl border font-semibold" href="01_Requisition_Form.docx" download>Requisition Form</a>' +
      '<a class="px-3 py-2 rounded-xl border font-semibold" href="02_Accountability_Form.docx" download>Accountability Form</a>' +
      '<a class="px-3 py-2 rounded-xl border font-semibold" href="Contract_Von_Mark_Sara_Production_Repacker_V2.docx" download>Sample Contract (Von Mark)</a>' +
      '</div></div></div>'
    );
  }

  function ensureDocuments() {
    var host = $('mt-legacy-documents');
    if (!host) return;
    var text = (host.textContent || '').replace(/\s+/g, ' ').trim();
    if (text.length < 50 || !host.querySelector('#docGenContract, #docName')) {
      host.innerHTML = docsHTML();
      var btn = $('docGenBtn');
      if (btn) {
        btn.onclick = function () {
          var name = ($('docName') && $('docName').value || '').trim();
          if (!name) { alert('Enter a name.'); return; }
          var prev = $('docPreview');
          if (prev) {
            prev.classList.remove('hidden');
            prev.textContent =
              'INDEPENDENT CONTRACTOR AGREEMENT — M-THRYVE\n\nContractor: ' + name +
              '\nPosition: ' + ($('docPos') && $('docPos').value) +
              '\nStart: ' + ($('docStart') && $('docStart').value) +
              '\nRate: ' + ($('docRate') && $('docRate').value) +
              '\n\nQueued for e-sign.';
          }
          alert('Contract drafted for ' + name);
        };
      }
    }
    host.classList.remove('hidden');
    host.style.display = 'block';
    host.style.maxWidth = '920px';
    host.style.marginLeft = 'auto';
    host.style.marginRight = 'auto';
    var mainEl = document.querySelector('main');
    if (mainEl) mainEl.scrollTop = 0;
  }

  function fillMasterlist() {
    if (!window.MT_CONFIG || window.MT_CONFIG.authMode !== 'demo') return;
    var list = people();
    if (!list.length) return;
    var tables = document.querySelectorAll('#tab-hr-content table');
    tables.forEach(function (table) {
      var thead = table.querySelector('thead tr');
      var tbody = table.querySelector('tbody');
      if (!thead || !tbody) return;
      thead.innerHTML =
        '<th class="p-3 text-left">Name</th>' +
        '<th class="p-3 text-left">Role</th>' +
        '<th class="p-3 text-left">Department</th>' +
        '<th class="p-3 text-left">Position</th>' +
        '<th class="p-3 text-left">Status</th>' +
        '<th class="p-3 text-left">Profile complete</th>';
      tbody.innerHTML = list.map(function (p) {
        var status = p.status || 'Active';
        var complete = p.roleCard ? 'Yes' : '—';
        var role = /intern/i.test(p.title || '') ? 'Intern' : 'Contractor';
        return '<tr>' +
          '<td class="p-3"><button type="button" class="font-bold text-amber-800 hover:underline" data-vc="' + esc(p.id) + '">' + esc(p.name) + '</button></td>' +
          '<td class="p-3">' + role + '</td>' +
          '<td class="p-3">' + esc(p.dept || '') + '</td>' +
          '<td class="p-3">' + esc(p.title || '') + '</td>' +
          '<td class="p-3"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ' +
          (status === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600') + '">' + esc(status) + '</span></td>' +
          '<td class="p-3">' + complete + '</td></tr>';
      }).join('');
      tbody.querySelectorAll('[data-vc]').forEach(function (b) {
        b.onclick = function () {
          if (window.openVCard) window.openVCard(b.getAttribute('data-vc'));
          else alert(b.textContent);
        };
      });
    });
  }

  var PACKS = {
    'deep-forest': { acc: '#1a5f2a', page: '#f3f6f4', card: '#ffffff', ink: '#0f172a', side: '#0f2918' },
    robot: { acc: '#0891b2', page: '#0f172a', card: '#1e293b', ink: '#e2e8f0', side: '#020617' },
    flower: { acc: '#db2777', page: '#fdf6f9', card: '#ffffff', ink: '#831843', side: '#4c0519' },
    dolphin: { acc: '#0284c7', page: '#f0f9ff', card: '#ffffff', ink: '#0c4a6e', side: '#0c4a6e' },
    dog: { acc: '#b45309', page: '#faf6f1', card: '#ffffff', ink: '#431407', side: '#431407' },
    elements: { acc: '#059669', page: '#f8fafc', card: '#ffffff', ink: '#0f172a', side: '#064e3b' },
    shapes: { acc: '#4f46e5', page: '#f1f5f9', card: '#ffffff', ink: '#1e1b4b', side: '#312e81' },
    cat: { acc: '#9333ea', page: '#faf5ff', card: '#ffffff', ink: '#3b0764', side: '#3b0764' },
    sweets: { acc: '#c026d3', page: '#faf5ff', card: '#ffffff', ink: '#701a75', side: '#701a75' },
    cupcake: { acc: '#db2777', page: '#fff7ed', card: '#ffffff', ink: '#9f1239', side: '#9f1239' },
    burger: { acc: '#c2410c', page: '#fff7ed', card: '#ffffff', ink: '#7c2d12', side: '#7c2d12' },
    fries: { acc: '#ca8a04', page: '#fef9c3', card: '#ffffff', ink: '#713f12', side: '#713f12' },
    chocolate: { acc: '#78350f', page: '#1c1410', card: '#292018', ink: '#fef3c7', side: '#1c1410' },
    stars: { acc: '#a78bfa', page: '#0b1026', card: '#151a32', ink: '#e0e7ff', side: '#0b1026' },
    marvel: { acc: '#dc2626', page: '#0c0a09', card: '#1c1917', ink: '#fef2f2', side: '#450a0a' }
  };

  function forcePack(raw) {
    var id = String(raw || 'deep-forest').toLowerCase().replace(/\s+/g, '-');
    var key = Object.keys(PACKS).filter(function (k) { return id.indexOf(k) >= 0 || k.indexOf(id) >= 0; })[0] || 'deep-forest';
    var p = PACKS[key];
    localStorage.setItem('mt_theme_pack', key);
    var st = $('mtFinalTheme');
    if (!st) { st = document.createElement('style'); st.id = 'mtFinalTheme'; document.head.appendChild(st); }
    st.textContent =
      ':root{--acc:' + p.acc + ';--page:' + p.page + ';--card:' + p.card + ';--ink:' + p.ink + ';}' +
      '#appContainer,#appContainer main{background:' + p.page + '!important;color:' + p.ink + '!important;}' +
      'aside,.bg-thryve-900,.bg-thryve-dark{background:' + p.side + '!important;}' +
      '.bg-white{background-color:' + p.card + '!important;}' +
      'button.bg-thryve-500,button.bg-thryve-600,.bg-emerald-800,.bg-thryve-500{background:' + p.acc + '!important;color:#fff!important;}';
    return key;
  }

  function forceFont(name) {
    var f = name || localStorage.getItem('mt_font') || 'Inter';
    localStorage.setItem('mt_font', f);
    var link = $('mtFinalFontLink');
    if (!link) {
      link = document.createElement('link');
      link.id = 'mtFinalFontLink';
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    link.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(f).replace(/%20/g, '+') + ':wght@400;600;700;800&display=swap';
    var st = $('mtFinalFont');
    if (!st) { st = document.createElement('style'); st.id = 'mtFinalFont'; document.head.appendChild(st); }
    st.textContent = 'html,body,button,input,select,textarea,h1,h2,h3,p,span,td,th,label,.nav-item{font-family:"' + f + '",system-ui,sans-serif!important;}';
  }

  function wireSettings() {
    var host = $('tab-settings-content');
    if (!host) return;
    var sf = $('setFont');
    if (sf && !sf.dataset.final) {
      sf.dataset.final = '1';
      sf.addEventListener('change', function () { forceFont(sf.value); });
    }
    var sp = $('setPack');
    if (sp && !sp.dataset.final) {
      sp.dataset.final = '1';
      sp.addEventListener('change', function () { forcePack(sp.value); });
    }
    var spa = $('setPackApply');
    if (spa && !spa.dataset.final) {
      spa.dataset.final = '1';
      spa.onclick = function () { alert('Theme: ' + forcePack(sp && sp.value)); };
    }

    var selects = host.querySelectorAll('select');
    var packSel = null, fontSel = null;
    selects.forEach(function (s) {
      var opts = [].map.call(s.options, function (o) { return (o.text + o.value).toLowerCase(); }).join(' ');
      if (/dog|dolphin|robot|forest|flower|marvel/.test(opts)) packSel = s;
      if (/inter|roboto|open.?sans|montserrat|poppins/.test(opts)) fontSel = s;
    });
    if (packSel && !packSel.dataset.final) {
      packSel.dataset.final = '1';
      packSel.addEventListener('change', function () {
        alert('Theme: ' + forcePack(packSel.value));
      });
      [].forEach.call(host.querySelectorAll('button'), function (b) {
        if (/Apply Theme/i.test(b.textContent || '')) {
          b.onclick = function (e) {
            e.preventDefault();
            alert('Theme: ' + forcePack(packSel.value));
          };
        }
      });
    }
    if (fontSel && !fontSel.dataset.final) {
      fontSel.dataset.final = '1';
      fontSel.addEventListener('change', function () {
        forceFont(fontSel.value);
        alert('Font: ' + fontSel.value);
      });
    }
    // Hide System Theme card
    [].forEach.call(host.querySelectorAll('.rounded-2xl, .rounded-xl'), function (card) {
      var t = (card.textContent || '').slice(0, 100);
      if (/\bTheme\b/.test(t) && /System|Light|Dark/.test(t) && !/Theme Pack/i.test(t)) {
        var sel = card.querySelector('select');
        if (sel && /system|light|dark/i.test([].map.call(sel.options, function (o) { return o.text; }).join(' '))) {
          card.style.display = 'none';
        }
      }
    });
  }

  function renderOrg() {
    var host = $('tab-orgchart-content');
    if (!host) return;
    function box(n) {
      return '<div style="width:148px;min-height:88px;box-sizing:border-box" class="rounded-xl border border-slate-200 bg-white p-2 text-center text-xs">' +
        '<div class="w-8 h-8 rounded-full mx-auto mb-1 flex items-center justify-center text-[10px] font-bold text-white bg-emerald-800">' +
        esc((n.name || '?').split(/\s+/).map(function (x) { return x[0]; }).slice(0, 2).join('')) + '</div>' +
        '<div class="font-bold leading-tight text-[11px]">' + esc(n.name) + '</div>' +
        '<div class="text-[9px] text-slate-500 leading-tight mt-0.5">' + esc(n.title) + '</div></div>';
    }
    function level(nodes) {
      if (!nodes || !nodes.length) return '';
      return '<div class="flex flex-wrap justify-center gap-3 my-2">' + nodes.map(function (n) {
        return '<div class="flex flex-col items-center">' + box(n) +
          (n.kids && n.kids.length ? '<div class="w-px h-4 bg-slate-300"></div>' + level(n.kids) : '') +
          '</div>';
      }).join('') + '</div>';
    }
    var tree = [{
      name: 'AJ Morales', title: 'CEO / Founder',
      kids: [
        {
          name: 'Dana Palomo', title: 'COO',
          kids: [
            { name: 'Arrianne Castillo', title: 'HR Manager' },
            {
              name: 'Angelo Morales', title: 'Marketing Head',
              kids: [{
                name: 'Jayvee Samonte Casimina', title: 'Marketing OIC',
                kids: [{ name: 'Ryan Brix L. Ochenta', title: 'Graphic Designer' }]
              }]
            },
            {
              name: 'Joycel Sardan Reondon', title: 'Live Operations OIC',
              kids: [
                { name: 'Junela Z. Bueno', title: 'Brand Ambassador' },
                { name: 'Bush Lije G. Casimina', title: 'Brand Ambassador' },
                { name: 'Yesha Aivhonne De Guzman', title: 'Brand Ambassador' },
                { name: 'Joshua Rose Jamindang', title: 'Brand Ambassador' },
                { name: 'Julie Ann D. Betito', title: 'Brand Moderator' }
              ]
            },
            { name: 'Krizza Joy T. Urmaza', title: 'Ecommerce Specialist' },
            { name: 'Jhon Arby Hipolito', title: 'Ecommerce Specialist' }
          ]
        },
        {
          name: 'Danmark Laurente', title: 'Business Development',
          kids: [
            { name: 'Christian Reymar M. Paran', title: 'BD / Production' },
            { name: 'Von Mark M. Sara', title: 'Production Repacker' }
          ]
        }
      ]
    }];
    var others = [
      { name: 'Marie Flor Jarino', title: 'KOL Specialist Manager' },
      { name: 'Princess Keith Venus Manos Lagata', title: 'KOL Specialist Manager' },
      { name: 'Nicole Pluma Lucapa', title: 'Business Development Officer' },
      { name: 'Venus Tungol', title: 'Ecommerce Account Handler' }
    ];
    var editBar = canEditOrg()
      ? '<div class="mb-3 flex flex-wrap gap-2 text-xs">' +
        '<input id="orgAddName" class="border rounded-lg px-2 py-1" placeholder="Full name">' +
        '<input id="orgAddTitle" class="border rounded-lg px-2 py-1" placeholder="Title">' +
        '<button type="button" id="orgAddBtn" class="px-3 py-1 rounded-lg font-bold text-white bg-emerald-800">Add person</button>' +
        '<span class="text-slate-500 self-center">Management / OIC / Admin Intern can edit</span></div>'
      : '<p class="text-xs text-slate-500 mb-3">View only</p>';
    var custom = [];
    try { custom = JSON.parse(localStorage.getItem('mt_org_custom') || '[]'); } catch (e) {}
    host.innerHTML =
      '<h1 class="text-xl font-extrabold text-slate-900 mb-1">Organizational Chart &amp; SOP</h1>' +
      '<p class="text-xs text-slate-500 mb-2">Master List hierarchy · equal box sizes</p>' + editBar +
      '<div class="overflow-x-auto pb-4">' + level(tree) + '</div>' +
      '<h3 class="font-bold text-sm mt-4 mb-2">Other team members</h3>' +
      '<div class="flex flex-wrap gap-2">' + others.map(box).join('') + custom.map(box).join('') + '</div>';
    var addBtn = document.getElementById('orgAddBtn');
    if (addBtn) {
      addBtn.onclick = function () {
        var name = (document.getElementById('orgAddName') && document.getElementById('orgAddName').value || '').trim();
        var title = (document.getElementById('orgAddTitle') && document.getElementById('orgAddTitle').value || '').trim() || 'Team member';
        if (!name) return;
        try {
          var c = JSON.parse(localStorage.getItem('mt_org_custom') || '[]');
          c.push({ name: name, title: title });
          localStorage.setItem('mt_org_custom', JSON.stringify(c));
        } catch (e) {}
        renderOrg();
      };
    }
  }


  function ensureEl(id, html) {
    var el = document.getElementById('tab-' + id + '-content');
    if (!el) {
      var host = document.querySelector('main');
      if (!host) return null;
      el = document.createElement('div');
      el.id = 'tab-' + id + '-content';
      el.className = 'tab-content space-y-6 hidden';
      host.appendChild(el);
    }
    if (html && (!(el.textContent || '').trim() || el.dataset.force)) {
      el.innerHTML = html;
      el.dataset.force = '';
    }
    return el;
  }

  function ensureAllTabs() {
    ensureEl('chat',
      '<h1 class="text-xl font-extrabold mb-3">MyKatalk</h1>' +
      '<div class="grid grid-cols-1 md:grid-cols-3 gap-3">' +
      '<div class="bg-white rounded-2xl border p-3 text-xs space-y-2">' +
      '<button type="button" class="w-full text-left px-3 py-2 rounded-xl bg-emerald-800 text-white font-bold"># HR Team</button>' +
      '<button type="button" class="w-full text-left px-3 py-2 rounded-xl border"># All Hands</button>' +
      '<button type="button" class="w-full text-left px-3 py-2 rounded-xl border"># Live Operations</button>' +
      '<button type="button" class="w-full text-left px-3 py-2 rounded-xl border"># Creatives</button></div>' +
      '<div class="md:col-span-2 bg-white rounded-2xl border flex flex-col min-h-[320px]">' +
      '<div class="flex-1 p-4 text-xs text-slate-500" id="chatLog">Welcome to MyKatalk. Select a channel.</div>' +
      '<div class="p-3 border-t flex gap-2"><button type="button" data-eg-btn class="px-2">😊</button>' +
      '<input id="msgInput" class="flex-1 border rounded-xl px-3 py-2 text-xs" placeholder="Type a message...">' +
      '<button type="button" id="msgSend" class="px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold">Send</button></div></div></div>');
    var send = document.getElementById('msgSend');
    if (send && !send.dataset.wired) {
      send.dataset.wired = '1';
      send.onclick = function () {
        var inp = document.getElementById('msgInput');
        var log = document.getElementById('chatLog');
        if (!inp || !inp.value.trim() || !log) return;
        log.innerHTML += '<div class="mt-2"><span class="bg-emerald-50 px-2 py-1 rounded-lg">' + esc(inp.value) + '</span></div>';
        inp.value = '';
      };
    }

    ensureEl('ai',
      '<h1 class="text-xl font-extrabold mb-1">Matt · Knowledge Base</h1>' +
      '<p class="text-xs text-slate-500 mb-3">FAQ & procedures for M-Thryve</p>' +
      '<div class="grid grid-cols-1 md:grid-cols-2 gap-4">' +
      '<div class="bg-white rounded-2xl border p-4 min-h-[240px] flex flex-col">' +
      '<div id="mattLog" class="flex-1 text-xs text-slate-600 mb-2">Hi — I\'m Matt. Ask about processes, SOP, attendance, or requests.</div>' +
      '<div class="flex gap-2"><input id="mattTabIn" class="flex-1 border rounded-xl px-3 py-2 text-xs" placeholder="Ask Matt...">' +
      '<button type="button" id="mattTabSend" class="px-3 py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold">Send</button></div></div>' +
      '<div class="bg-white rounded-2xl border p-4 text-xs space-y-2">' +
      '<div class="font-bold mb-2">FAQs</div>' +
      '<button type="button" class="w-full text-left border rounded-lg px-3 py-2 matt-faq" data-a="Use Attendance action: Log In at start of shift.">How do I clock in?</button>' +
      '<button type="button" class="w-full text-left border rounded-lg px-3 py-2 matt-faq" data-a="Open Request Hub → File New Request → PTO. Needs OIC/Management approval.">Paano mag-PTO?</button>' +
      '<button type="button" class="w-full text-left border rounded-lg px-3 py-2 matt-faq" data-a="V-Card shows your job description and V2 KPIs from your contract.">What is V-Card?</button>' +
      '<button type="button" class="w-full text-left border rounded-lg px-3 py-2 matt-faq" data-a="Request Hub → Schedule Change. OIC/Management (or Admin Intern for interns) approve.">Schedule change</button></div></div>');
    document.querySelectorAll('.matt-faq').forEach(function (b) {
      b.onclick = function () {
        var log = document.getElementById('mattLog');
        if (log) log.innerHTML += '<div class="mt-2 p-2 bg-slate-50 rounded-lg"><b>Q:</b> ' + esc(b.textContent) + '<br><b>Matt:</b> ' + esc(b.getAttribute('data-a')) + '</div>';
      };
    });
    var ms = document.getElementById('mattTabSend');
    if (ms && !ms.dataset.wired) {
      ms.dataset.wired = '1';
      ms.onclick = function () {
        var inp = document.getElementById('mattTabIn');
        var log = document.getElementById('mattLog');
        if (!inp || !inp.value.trim()) return;
        var q = inp.value.trim();
        var a = 'Salamat sa tanong. Check Request Hub for PTO/schedule, Documents for contracts, Org Chart for reporting lines, and V-Card for your KPIs. Kung urgent, message your OIC sa MyKatalk.';
        if (/clock|log in/i.test(q)) a = 'Gamitin ang Attendance action → Log In sa Home.';
        if (/pto|leave/i.test(q)) a = 'Request Hub → File New Request → PTO. Ilagay ang date at reason.';
        if (/kpi|v-?card/i.test(q)) a = 'Buksan ang V-Card o Profile para sa KPI weights mula sa contract mo.';
        log.innerHTML += '<div class="mt-2"><div class="font-semibold">You: ' + esc(q) + '</div><div class="bg-emerald-50 p-2 rounded-lg mt-1">Matt: ' + a + '</div></div>';
        inp.value = '';
      };
    }

    ensureEl('eprofile',
      '<h1 class="text-xl font-extrabold mb-3">Profile · Service Provider</h1>' +
      '<div class="rounded-2xl h-28 mb-4" style="background:linear-gradient(90deg,#065f46,#10b981)"></div>' +
      '<div class="bg-white rounded-2xl border p-5 grid md:grid-cols-2 gap-4 text-xs">' +
      '<div><div class="font-bold mb-2">Service Provider Details</div>' +
      '<p>Name: <span id="profName">—</span></p><p>Role: Service Provider / Contractor</p>' +
      '<p>Use V-Card for full JD & KPIs.</p></div>' +
      '<div><div class="font-bold mb-2">Posts</div>' +
      '<textarea id="shareUpdate" class="w-full border rounded-xl p-2" rows="2" placeholder="Share an update..."></textarea>' +
      '<button type="button" class="mt-2 px-3 py-1.5 rounded-lg bg-emerald-800 text-white font-bold">Post</button></div></div>');

    ensureEl('deptanalytics',
      '<h1 class="text-xl font-extrabold mb-3">Department Analytics</h1>' +
      '<div class="grid grid-cols-1 md:grid-cols-2 gap-4">' +
      ['HR Management','Creatives Media','E-commerce','Live Operations'].map(function (d) {
        return '<div class="bg-white rounded-2xl border p-4"><div class="font-bold text-sm">' + d + '</div>' +
          '<div class="grid grid-cols-3 gap-2 mt-3 text-center text-xs">' +
          '<div><div class="text-2xl font-black text-emerald-600">92%</div><div class="text-slate-500">Attendance</div></div>' +
          '<div><div class="text-2xl font-black text-amber-600">88%</div><div class="text-slate-500">KPI</div></div>' +
          '<div><div class="text-2xl font-black text-slate-800">12</div><div class="text-slate-500">Headcount</div></div></div></div>';
      }).join('') + '</div>');

    // Settings full panel if thin
    var set = document.getElementById('tab-settings-content');
    if (set && (set.textContent || '').length < 200) {
      set.innerHTML =
        '<h1 class="text-xl font-extrabold mb-1">Settings</h1>' +
        '<p class="text-xs text-slate-500 mb-4">Language, theme, font, account</p>' +
        '<div class="grid md:grid-cols-2 gap-4">' +
        '<div class="bg-white rounded-2xl border p-4"><div class="font-bold text-sm mb-2">Wika / Language</div>' +
        '<select id="setLang" class="w-full border rounded-xl px-3 py-2 text-xs"><option value="en">English</option><option value="fil">Tagalog</option><option value="tl">Taglish</option></select></div>' +
        '<div class="bg-white rounded-2xl border p-4"><div class="font-bold text-sm mb-2">Font</div>' +
        '<select id="setFont" class="w-full border rounded-xl px-3 py-2 text-xs">' +
        '<option>Inter</option><option>Roboto</option><option>Open Sans</option><option>Montserrat</option><option>Poppins</option><option>Lato</option></select></div>' +
        '<div class="bg-white rounded-2xl border p-4 md:col-span-2"><div class="font-bold text-sm mb-2">Theme Pack</div>' +
        '<select id="setPack" class="w-full border rounded-xl px-3 py-2 text-xs">' +
        Object.keys(PACKS).map(function (k) { return '<option value="' + k + '">' + k + '</option>'; }).join('') +
        '</select>' +
        '<button type="button" id="setPackApply" class="mt-2 w-full py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold">Apply Theme</button></div>' +
        '<div class="bg-white rounded-2xl border p-4 md:col-span-2"><div class="font-bold text-sm mb-2">Account</div>' +
        '<label class="block text-xs mb-2">Email<input class="w-full border rounded-xl px-3 py-2 mt-1" placeholder="name@company.com"></label>' +
        '<label class="block text-xs mb-2">Security PIN (4 digits)<input class="w-full border rounded-xl px-3 py-2 mt-1" maxlength="4" type="password"></label></div></div>';
    }
  }


  function onTab(id) {
    dedupeNav();
    ensureAllTabs();
    if (id === 'documents') {
      document.querySelectorAll('.tab-content').forEach(function (el) {
        if (el.id === 'tab-documents-content') el.classList.remove('hidden');
        else el.classList.add('hidden');
      });
      ensureDocuments();
    }
    if (id === 'hr') setTimeout(fillMasterlist, 200);
    if (id === 'settings') setTimeout(wireSettings, 100);
    if (id === 'orgchart') setTimeout(renderOrg, 100);
  }

  function boot() {
    dedupeNav();
    ensureAllTabs();
    forceFont(localStorage.getItem('mt_font') || 'Inter');
    var pack = localStorage.getItem('mt_theme_pack');
    if (pack) forcePack(pack);

    var prev = window.switchTab;
    if (!window.__mtFinalSwitch) {
      window.__mtFinalSwitch = true;
      window.switchTab = function (id) {
        try { if (typeof prev === 'function') prev(id); } catch (e) { console.error(e); }
        onTab(id);
      };
    }
    var rb = window.rebuildSidebar;
    if (typeof rb === 'function' && !window.__mtFinalRB) {
      window.__mtFinalRB = true;
      window.rebuildSidebar = function () {
        try { rb(); } catch (e) {}
        setTimeout(dedupeNav, 80);
      };
    }
    console.log('[ThryveOne] FINAL fixes loaded');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', function () { setTimeout(boot, 500); });
})();
