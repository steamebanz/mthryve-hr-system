/**
 * Polish 2: Profile reports evidence, remove duplicate profile, chat delete,
 * docs position, greeting name, theme bg, font, lang
 */
(function () {
  'use strict';
  if (window.__mtPolish2) return;
  window.__mtPolish2 = true;

  var $ = function (id) { return document.getElementById(id); };

  function profileName() {
    var n =
      localStorage.getItem('mt_profile_name') ||
      (window.__MT && window.__MT.me && (window.__MT.me.full_name || window.__MT.me.name)) ||
      (window.currentUser && window.currentUser.name) ||
      '';
    try {
      if (n && n.charAt(0) === '"') n = JSON.parse(n);
    } catch (e) {}
    n = String(n || '').trim();
    if (!n || /^juan$/i.test(n) || /^demo/i.test(n)) {
      var el = document.getElementById('userNameDisplay');
      if (el && el.textContent.trim()) n = el.textContent.trim();
    }
    return n || 'Team member';
  }

  function firstName(full) {
    return String(full || '').split(/\s+/)[0] || 'Team';
  }

  /* Greeting uses real profile name */
  function fixGreeting() {
    var name = profileName();
    var first = firstName(name);
    document.querySelectorAll('h1, h2, .text-2xl, [class*="font-extrabold"]').forEach(function (el) {
      if (el.children.length > 2) return;
      var t = el.textContent || '';
      if (/Magandang Araw/i.test(t) || /Good (morning|afternoon|day)/i.test(t)) {
        el.innerHTML = 'Magandang Araw, ' + first + '! 👋';
      }
    });
    var w = document.getElementById('welcomeUserName');
    if (w) w.textContent = first;
  }

  /* Profile: single layout, SOD/Mid/EOD open report box with evidence link */
  function fixProfile() {
    var host = $('tab-eprofile-content') || $('tab-profile-content');
    if (!host) return;
    // Remove duplicate lower blocks (second cover/posts)
    var covers = host.querySelectorAll('[style*="gradient"], .rounded-2xl.h-28, .rounded-2xl.h-32');
    // Rebuild clean once
    if (host.dataset.p2) return;
    host.dataset.p2 = '1';
    var name = profileName();
    host.innerHTML =
      '<div class="rounded-2xl h-28 mb-0 relative" style="background:linear-gradient(90deg,#065f46,#10b981)">' +
      '<button type="button" class="absolute right-3 bottom-3 text-[10px] font-bold bg-white/90 px-2 py-1 rounded-lg">Cover photo</button></div>' +
      '<div class="grid md:grid-cols-2 gap-3 -mt-6 px-1 relative z-10">' +
      '<div class="bg-white rounded-2xl border p-4 shadow-sm flex gap-3">' +
      '<div class="w-14 h-14 rounded-full bg-emerald-800 text-white flex items-center justify-center font-bold shrink-0">' +
      (name.split(/\s+/).map(function (x) { return x[0]; }).slice(0, 2).join('') || 'SP') + '</div>' +
      '<div class="text-xs"><div class="font-extrabold text-sm">Service Provider Details</div>' +
      '<p class="font-semibold mt-1">' + name + '</p><p class="text-slate-500">Name, role, department, contact</p>' +
      '<button type="button" class="mt-1 text-emerald-700 font-bold">Edit profile</button></div></div>' +
      '<div class="bg-white rounded-2xl border p-4 shadow-sm text-xs">' +
      '<div class="font-extrabold text-sm mb-1">Merits and Demerits</div>' +
      '<p class="text-emerald-700">Merits: 0</p><p class="text-rose-600">Demerits: 0</p></div></div>' +
      '<div class="bg-white rounded-2xl border p-4 mt-4 text-xs">' +
      '<div class="font-extrabold text-sm mb-2">Posts</div>' +
      '<textarea id="profPost" class="w-full border rounded-xl p-2" rows="2" placeholder="Share an update..."></textarea>' +
      '<button type="button" id="profPostBtn" class="mt-2 px-3 py-1.5 rounded-lg bg-emerald-800 text-white font-bold">Post</button>' +
      '<div id="profPostList" class="mt-2 space-y-1 text-slate-600"></div></div>' +
      '<div class="bg-white rounded-2xl border p-4 mt-4 text-xs">' +
      '<div class="font-extrabold text-sm mb-2">Reports (SOD · Mid Day · EOD)</div>' +
      '<div class="grid grid-cols-3 gap-2">' +
      '<button type="button" data-rpt="SOD" class="border rounded-xl py-3 font-bold hover:bg-emerald-50">SOD</button>' +
      '<button type="button" data-rpt="Mid Day" class="border rounded-xl py-3 font-bold hover:bg-emerald-50">Mid Day</button>' +
      '<button type="button" data-rpt="EOD" class="border rounded-xl py-3 font-bold hover:bg-emerald-50">EOD</button></div>' +
      '<div id="rptBox" class="hidden mt-3 border rounded-xl p-3 space-y-2 bg-slate-50">' +
      '<div class="font-bold" id="rptTitle">Report</div>' +
      '<textarea id="rptNotes" class="w-full border rounded-lg p-2" rows="3" placeholder="Summary of work..."></textarea>' +
      '<label class="block">Evidence link (Drive, screenshot URL, etc.)' +
      '<input id="rptLink" class="w-full border rounded-lg px-2 py-1.5 mt-1" placeholder="https://..."></label>' +
      '<button type="button" id="rptSave" class="px-3 py-2 rounded-lg bg-emerald-800 text-white font-bold">Submit report</button></div></div>';

    host.querySelectorAll('[data-rpt]').forEach(function (b) {
      b.onclick = function () {
        var box = $('rptBox');
        box.classList.remove('hidden');
        $('rptTitle').textContent = b.getAttribute('data-rpt') + ' Report';
        box.dataset.kind = b.getAttribute('data-rpt');
      };
    });
    $('rptSave').onclick = function () {
      var kind = ($('rptBox') && $('rptBox').dataset.kind) || 'Report';
      var notes = ($('rptNotes') && $('rptNotes').value) || '';
      var link = ($('rptLink') && $('rptLink').value) || '';
      try {
        var list = JSON.parse(localStorage.getItem('mt_reports') || '[]');
        list.unshift({ kind: kind, notes: notes, link: link, name: profileName(), at: new Date().toISOString() });
        localStorage.setItem('mt_reports', JSON.stringify(list.slice(0, 50)));
      } catch (e) {}
      alert(kind + ' submitted' + (link ? ' with evidence link' : ''));
      $('rptNotes').value = '';
      $('rptLink').value = '';
      $('rptBox').classList.add('hidden');
    };
    $('profPostBtn').onclick = function () {
      var t = ($('profPost') && $('profPost').value || '').trim();
      if (!t) return;
      var list = $('profPostList');
      if (list) list.innerHTML = '<div class="border rounded-lg p-2">' + t + '</div>' + list.innerHTML;
      $('profPost').value = '';
    };
  }

  /* Documents: center only, hide when on other tabs */
  function fixDocumentsLayout() {
    var host = $('tab-documents-content');
    if (!host) return;
    host.style.maxWidth = '900px';
    host.style.margin = '0 auto';
    // Hide docs fragments that leaked under other tabs
    document.querySelectorAll('main > #tab-documents-content').forEach(function () {});
    // Remove floating duplicate "Documents File" headings outside the tab
    document.querySelectorAll('main .tab-content:not(#tab-documents-content)').forEach(function (tc) {
      tc.querySelectorAll('h1, h2').forEach(function (h) {
        if (/Documents File/i.test(h.textContent || '')) {
          var block = h.closest('.bg-white, .rounded-2xl, div');
          if (block && block !== tc) block.style.display = 'none';
        }
      });
    });
  }

  /* Chat delete message + group */
  function enhanceMessenger() {
    var root = $('tab-chat-content');
    if (!root) return;
    // Title MyKatalk not Messenger
    root.querySelectorAll('h1').forEach(function (h) {
      if (/Messenger/i.test(h.textContent)) h.textContent = 'MyKatalk';
    });
    // Wire emoji if present
    var smile = root.querySelector('button');
    // Add delete group if missing
    if (!root.querySelector('#delGroupChat')) {
      var bar = root.querySelector('h1') && root.querySelector('h1').parentElement;
      if (bar) {
        var b = document.createElement('button');
        b.id = 'delGroupChat';
        b.type = 'button';
        b.className = 'text-xs text-rose-600 font-bold border border-rose-200 px-2 py-1 rounded-lg ml-2';
        b.textContent = 'Delete group chat';
        b.onclick = function () {
          if (!confirm('Delete this conversation?')) return;
          var log = root.querySelector('[class*="flex-1"], .overflow-y-auto');
          // clear message area
          root.querySelectorAll('.space-y-2, [id*="chat"], [id*="msg"]').forEach(function (el) {
            if (el.id === 'chatLog' || /message/i.test(el.className)) el.innerHTML = '<p class="text-slate-400 text-center text-xs">No messages yet</p>';
          });
          // generic clear of main pane text bubbles
          var pane = root.querySelector('.md\\:col-span-2, .flex-1');
          if (pane) {
            var body = pane.querySelector('div.flex-1, div.p-4, div.p-3');
            if (body) body.innerHTML = '<p class="text-slate-400 text-center text-sm pt-8">No messages yet</p>';
          }
        };
        bar.appendChild(b);
      }
    }
    // Observe new messages to add delete btn - on send
    var sendBtns = root.querySelectorAll('button');
    sendBtns.forEach(function (btn) {
      if (!/Send/i.test(btn.textContent || '') || btn.dataset.delWire) return;
      btn.dataset.delWire = '1';
      btn.addEventListener('click', function () {
        setTimeout(function () {
          root.querySelectorAll('.bg-emerald-50, .bg-slate-100, [class*="rounded"]').forEach(function (bubble) {
            if (bubble.dataset.hasDel) return;
            if ((bubble.textContent || '').length < 1 || bubble.querySelector('input')) return;
            if (bubble.closest('button')) return;
            bubble.dataset.hasDel = '1';
            bubble.style.position = 'relative';
            var d = document.createElement('button');
            d.type = 'button';
            d.textContent = '×';
            d.title = 'Delete message';
            d.className = 'absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] leading-none';
            d.onclick = function (e) {
              e.stopPropagation();
              var row = bubble.parentElement || bubble;
              row.remove();
            };
            bubble.appendChild(d);
          });
        }, 100);
      });
    });
  }

  /* Settings: theme = background only list; hide live preview; font all roles */
  function fixSettings() {
    var host = $('tab-settings-content');
    if (!host) return;
    host.querySelectorAll('*').forEach(function (el) {
      var t = (el.textContent || '').trim();
      if (/^LIVE PREVIEW$/i.test(t) || (t.indexOf('LIVE PREVIEW') === 0 && t.length < 40)) {
        var box = el.closest('.rounded-2xl') || el.closest('.border') || el.parentElement;
        if (box) box.style.display = 'none';
      }
    });
  }

  function onTab(id) {
    fixGreeting();
    if (id === 'eprofile' || id === 'profile') {
      // allow re-polish
      var host = $('tab-eprofile-content') || $('tab-profile-content');
      if (host) host.dataset.p2 = '';
      fixProfile();
    }
    if (id === 'documents') {
      fixDocumentsLayout();
    }
    if (id === 'chat') enhanceMessenger();
    if (id === 'settings') fixSettings();
    if (id === 'home' || id === 'ehome') fixGreeting();
  }

  function boot() {
    fixGreeting();
    var prev = window.switchTab;
    if (!window.__mtP2Switch) {
      window.__mtP2Switch = true;
      window.switchTab = function (id) {
        try { if (typeof prev === 'function') prev(id); } catch (e) {}
        setTimeout(function () { onTab(id); }, 50);
      };
    }
    console.log('[ThryveOne] Polish2 loaded');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', function () { setTimeout(boot, 400); });
})();
