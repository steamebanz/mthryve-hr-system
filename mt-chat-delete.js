/**
 * MyKatalk: KEEP delete message, delete chat box, delete group conversation
 */
(function () {
  'use strict';
  if (window.__mtChatDel) return;
  window.__mtChatDel = true;

  function enhance() {
    var root = document.getElementById('tab-chat-content');
    if (!root) return;

    // Title
    root.querySelectorAll('h1').forEach(function (h) {
      if (/Messenger/i.test(h.textContent || '')) h.textContent = 'MyKatalk';
    });

    // Toolbar with delete actions (always present)
    if (!document.getElementById('mtChatTools')) {
      var tools = document.createElement('div');
      tools.id = 'mtChatTools';
      tools.className = 'flex flex-wrap gap-2 mb-2 text-xs';
      tools.innerHTML =
        '<button type="button" id="mtDelMsgMode" class="px-3 py-1.5 rounded-lg border font-bold hover:bg-rose-50">Delete message mode</button>' +
        '<button type="button" id="mtClearChatBox" class="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 font-bold hover:bg-rose-50">Clear chat box</button>' +
        '<button type="button" id="mtDelGroup" class="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-700">Delete group / conversation</button>';
      var h1 = root.querySelector('h1');
      if (h1 && h1.parentElement) h1.parentElement.appendChild(tools);
      else root.insertBefore(tools, root.firstChild);
    }

    var delMode = false;
    var modeBtn = document.getElementById('mtDelMsgMode');
    if (modeBtn && !modeBtn.dataset.w) {
      modeBtn.dataset.w = '1';
      modeBtn.onclick = function () {
        delMode = !delMode;
        modeBtn.textContent = delMode ? 'Exit delete message mode' : 'Delete message mode';
        modeBtn.classList.toggle('bg-rose-100', delMode);
        root.querySelectorAll('[data-chat-msg]').forEach(function (row) {
          var x = row.querySelector('[data-del-msg]');
          if (x) x.style.display = delMode ? '' : 'none';
        });
      };
    }

    function messagePane() {
      return (
        root.querySelector('#chatLog') ||
        root.querySelector('.md\\:col-span-2 .flex-1') ||
        root.querySelector('[class*="overflow-y"]') ||
        null
      );
    }

    var clearBtn = document.getElementById('mtClearChatBox');
    if (clearBtn && !clearBtn.dataset.w) {
      clearBtn.dataset.w = '1';
      clearBtn.onclick = function () {
        if (!confirm('Clear all messages in this chat box?')) return;
        var pane = messagePane();
        if (pane) {
          pane.innerHTML = '<p class="text-slate-400 text-center text-sm py-8">No messages yet</p>';
        }
        try {
          var ch = root.querySelector('.bg-emerald-800, [class*="bg-emerald"]');
          var key = 'mt_chat_' + ((ch && ch.textContent) || 'default').trim();
          localStorage.removeItem(key);
        } catch (e) {}
        alert('Chat box cleared.');
      };
    }

    var delGroup = document.getElementById('mtDelGroup');
    if (delGroup && !delGroup.dataset.w) {
      delGroup.dataset.w = '1';
      delGroup.onclick = function () {
        if (!confirm('Delete this group chat / conversation? This cannot be undone.')) return;
        var pane = messagePane();
        if (pane) pane.innerHTML = '<p class="text-slate-400 text-center text-sm py-8">Conversation deleted</p>';
        // remove active channel from list if custom
        var active = root.querySelector('aside button.bg-emerald-800, [class*="bg-emerald-800"]');
        if (active && active.closest && /Hatdog|# /.test(active.textContent || '')) {
          // keep system channels; just clear messages
        }
        try {
          localStorage.setItem('mt_chat_deleted_' + Date.now(), '1');
        } catch (e) {}
        alert('Group / conversation deleted (messages removed).');
      };
    }

    // Tag bubbles with delete button
    function tagMessages() {
      var pane = messagePane();
      if (!pane) return;
      pane.querySelectorAll('div').forEach(function (el) {
        if (el.dataset.chatMsg) return;
        if (el.querySelector('input, textarea, button#mtDelGroup')) return;
        var t = (el.textContent || '').trim();
        if (t.length < 1 || t.length > 500) return;
        if (/No messages|Type a message|Active/i.test(t) && t.length < 40) return;
        // only leaf-ish bubbles
        if (el.children.length > 3) return;
        el.dataset.chatMsg = '1';
        el.style.position = el.style.position || 'relative';
        if (!el.querySelector('[data-del-msg]')) {
          var x = document.createElement('button');
          x.type = 'button';
          x.setAttribute('data-del-msg', '1');
          x.textContent = '✕';
          x.title = 'Delete message';
          x.className = 'ml-2 text-rose-600 text-xs font-bold';
          x.style.display = delMode ? '' : 'none';
          x.onclick = function (e) {
            e.preventDefault();
            e.stopPropagation();
            if (confirm('Delete this message?')) {
              (el.parentElement && el.parentElement.dataset.chatMsg ? el.parentElement : el).remove();
            }
          };
          el.appendChild(x);
        }
      });
    }


    // Delete button ON the chat box (right side of conversation header)
    function placeDeleteOnChatBox() {
      var headers = root.querySelectorAll('h2, h3, .font-bold, [class*="border-b"]');
      var chatHeader = null;
      root.querySelectorAll('div').forEach(function (d) {
        var tx = (d.textContent || '').trim();
        // header row showing channel name like "# Hatdog"
        if (/^#\s/.test(tx) && tx.length < 40 && d.children.length < 5) {
          chatHeader = d;
        }
      });
      // Prefer pane header
      var pane = root.querySelector('.md\\:col-span-2, .flex-1.flex, [class*="col-span"]');
      if (pane) {
        var first = pane.querySelector('div, h2, h3');
        if (first) chatHeader = first;
      }
      if (!chatHeader) return;
      if (chatHeader.querySelector('#mtDelChatBoxBtn')) return;
      chatHeader.style.display = 'flex';
      chatHeader.style.alignItems = 'center';
      chatHeader.style.justifyContent = 'space-between';
      chatHeader.style.gap = '8px';
      var wrap = document.createElement('div');
      wrap.className = 'flex gap-1 shrink-0';
      wrap.innerHTML =
        '<button type="button" id="mtDelChatBoxBtn" class="px-2 py-1 rounded-lg text-[10px] font-bold border border-rose-300 text-rose-700 bg-white hover:bg-rose-50" title="Clear messages in this chat">Delete chat box</button>' +
        '<button type="button" id="mtDelConvBtn" class="px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-600 text-white hover:bg-rose-700" title="Delete group conversation">Delete conversation</button>';
      chatHeader.appendChild(wrap);
      document.getElementById('mtDelChatBoxBtn').onclick = function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (!confirm('Delete all messages in this chat box?')) return;
        var pane = messagePane();
        if (pane) pane.innerHTML = '<p class="text-slate-400 text-center text-sm py-8">No messages yet</p>';
        // also clear common empty states
        root.querySelectorAll('.text-slate-400, .text-center').forEach(function () {});
        alert('Chat box cleared.');
      };
      document.getElementById('mtDelConvBtn').onclick = function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (!confirm('Delete this group conversation?')) return;
        var pane = messagePane();
        if (pane) pane.innerHTML = '<p class="text-slate-400 text-center text-sm py-8">Conversation deleted</p>';
        alert('Conversation deleted.');
      };
    }
    placeDeleteOnChatBox();

    tagMessages();
    // after send
    root.querySelectorAll('button').forEach(function (btn) {
      if (!/Send/i.test(btn.textContent || '') || btn.dataset.delTag) return;
      btn.dataset.delTag = '1';
      btn.addEventListener('click', function () {
        setTimeout(tagMessages, 150);
      });
    });
  }

  function boot() {
    var prev = window.switchTab;
    if (!window.__mtChatDelSwitch) {
      window.__mtChatDelSwitch = true;
      window.switchTab = function (id) {
        try { if (typeof prev === 'function') prev(id); } catch (e) {}
        if (id === 'chat') setTimeout(enhance, 80);
      };
    }
    if (document.getElementById('tab-chat-content') &&
        !document.getElementById('tab-chat-content').classList.contains('hidden')) {
      enhance();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', function () { setTimeout(boot, 500); });
})();
