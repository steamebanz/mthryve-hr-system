/**
 * ThryveOne — MASTER FIX (runs last, overrides conflicting batches)
 * Addresses: notif z-index, attendance labels, emoji/GIF search,
 * Documents top-center, Request form cleanup, Settings theme+font,
 * movable floaters, Search, Playbook, Profile cover, Org chart hierarchy,
 * HR candidate profiles, Matt dictation.
 */
(function () {
  'use strict';
  if (window.__mtFixAll) return;
  window.__mtFixAll = true;

  const $ = (id) => document.getElementById(id);
  const LS = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const role = () => {
    try { if (typeof window.currentRole === 'function') return window.currentRole(); } catch (e) {}
    return LS.get('mt_demo_role', 'management');
  };
  const isMgr = () => /management|oic|admin|intern_admin/.test(role());
  const isMgmt = () => /management|admin/.test(role());

  /* ========== GLOBAL CSS ========== */
  function css() {
    let st = $('mt-fix-all-css');
    if (!st) { st = document.createElement('style'); st.id = 'mt-fix-all-css'; document.head.appendChild(st); }
    st.textContent = `
      /* Notif ABOVE attendance */
      #notifPanel {
        z-index: 200 !important;
        position: absolute !important;
        right: 0; top: 100%;
        max-height: min(70vh, 480px);
        overflow-y: auto;
        min-width: 320px;
      }
      body.mt-notif-open #lunchBreakSel,
      body.mt-notif-open #clockInBtn,
      body.mt-notif-open [id*="clock"],
      body.mt-notif-open button[onclick*="Clock"] {
        z-index: 1 !important;
        opacity: 0.4;
        pointer-events: none;
      }
      /* Documents TOP CENTER */
      #tab-documents-content {
        max-width: 920px !important;
        margin: 0 auto !important;
        padding-top: 0.25rem !important;
      }
      #tab-documents-content > *:first-child {
        margin-top: 0 !important;
      }
      /* Hide live preview + system theme card helpers */
      #mtLivePreview, .mt-live-preview, [data-live-preview] { display: none !important; }
      /* Org standard boxes */
      .mt-org-node {
        width: 148px !important;
        min-width: 148px !important;
        max-width: 148px !important;
        min-height: 92px;
        box-sizing: border-box;
      }
      /* Emoji panel above chat */
      .mt-eg-panel { z-index: 210 !important; }
      /* Font force */
      body.mt-font-on, body.mt-font-on * {
        font-family: var(--mt-font, Inter), system-ui, sans-serif !important;
      }
    `;
  }

  /* ========== 1. ATTENDANCE LABELS + NOTIF Z ========== */
  function fixAttendance() {
    const sel = $('lunchBreakSel');
    if (sel) {
      const v = sel.value;
      sel.innerHTML = `
        <option value="">Attendance action…</option>
        <option value="in">Log In</option>
        <option value="lunch_start">Break — Start</option>
        <option value="lunch_end">Break — End</option>
        <option value="out">Log Out</option>`;
      if (v) sel.value = v;
    }
    // Wire bell so body gets class
    document.querySelectorAll('button').forEach((b) => {
      if (b.dataset.notifWired) return;
      if (b.querySelector('.fa-bell') || /notif/i.test(b.getAttribute('onclick') || '')) {
        b.dataset.notifWired = '1';
        b.addEventListener('click', () => {
          setTimeout(() => {
            const p = $('notifPanel');
            const open = p && !p.classList.contains('hidden') && p.offsetParent !== null;
            document.body.classList.toggle('mt-notif-open', !!open);
          }, 50);
        }, true);
      }
    });
    document.addEventListener('click', () => {
      setTimeout(() => {
        const p = $('notifPanel');
        const open = p && !p.classList.contains('hidden') && getComputedStyle(p).display !== 'none';
        document.body.classList.toggle('mt-notif-open', !!open);
      }, 30);
    });
  }

  /* ========== 2. EMOJI + GIF SEARCH ========== */
  const EMOJIS = '😀😃😄😁😆😅😂🤣😊😇🙂😉😌😍🥰😘😗😙😚😋😛😜🤪😝🤑🤗🤭🤫🤔🤐🤨😐😑😶😏😒🙄😬😌😔😪🤤😴😷🤒🤕🤢🤮🤧🥵🥶🥴😵🤯🤠🥳😎🤓🧐😕😟🙁☹️😮😯😲😳🥺😦😧😨😰😥😢😭😱😖😣😞😓😩😫🥱😤😡😠🤬👍👎👏🙏💪❤️🧡💛💚💙💜🖤💔💯🔥✨⭐🎉✅❌⚠️💡📌📎🔗'.split('');
  const GIFS = [
    { q: 'thumbs up ok yes', u: 'https://media.giphy.com/media/3o7abKhOpu0NwenH3O/giphy.gif' },
    { q: 'celebrate party', u: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif' },
    { q: 'clap applause', u: 'https://media.giphy.com/media/3orieYRyiOYXbAu2kw/giphy.gif' },
    { q: 'happy smile', u: 'https://media.giphy.com/media/5GoVLqeAOo6PK/giphy.gif' },
    { q: 'lol laugh', u: 'https://media.giphy.com/media/10JhviFuU2dRk4/giphy.gif' },
    { q: 'work busy', u: 'https://media.giphy.com/media/13HgwGsXF0aiGY/giphy.gif' },
    { q: 'coffee break', u: 'https://media.giphy.com/media/3o6Zt481isNVuQI1l6/giphy.gif' },
    { q: 'thank you', u: 'https://media.giphy.com/media/3oz8xIsloV7QXwRsqk/giphy.gif' },
    { q: 'wow', u: 'https://media.giphy.com/media/3oEjI6SIIHBdRxXI40/giphy.gif' },
    { q: 'no nope', u: 'https://media.giphy.com/media/14SAx6S02iomOQ/giphy.gif' },
    { q: 'approve yes', u: 'https://media.giphy.com/media/111ebonMs90YLu/giphy.gif' },
    { q: 'team high five', u: 'https://media.giphy.com/media/26u4cqiYI30juCOGY/giphy.gif' }
  ];

  function openEmojiPicker(anchor, onPick) {
    document.querySelectorAll('.mt-eg-panel').forEach((x) => x.remove());
    const panel = document.createElement('div');
    panel.className = 'mt-eg-panel absolute bottom-12 left-0 w-[300px] max-h-52 rounded-xl border shadow-2xl flex flex-col overflow-hidden';
    panel.style.cssText = 'background:var(--card,#fff);border-color:var(--line,#e2e8f0);color:var(--ink,#0f172a)';
    panel.innerHTML = `
      <div class="p-2 border-b flex gap-1 items-center" style="border-color:var(--line)">
        <button type="button" data-m="e" class="px-2 py-1 text-[10px] font-bold rounded-lg text-white" style="background:var(--acc,#1a5f2a)">Emoji</button>
        <button type="button" data-m="g" class="px-2 py-1 text-[10px] font-bold rounded-lg border">GIF</button>
        <input data-q class="flex-1 text-xs border rounded-lg px-2 py-1" placeholder="Search…" style="border-color:var(--line)">
        <button type="button" data-close class="text-xs px-1">✕</button>
      </div>
      <div data-b class="p-2 overflow-y-auto flex-1 flex flex-wrap gap-1"></div>`;
    let mode = 'e';
    const body = panel.querySelector('[data-b]');
    const q = panel.querySelector('[data-q]');
    const paint = () => {
      const term = (q.value || '').toLowerCase();
      if (mode === 'e') {
        body.innerHTML = EMOJIS.map((e) => `<button type="button" class="text-lg p-0.5 hover:scale-125">${e}</button>`).join('');
        body.querySelectorAll('button').forEach((b) => { b.onclick = () => { onPick(b.textContent); }; });
      } else {
        const list = GIFS.filter((g) => !term || g.q.includes(term));
        body.innerHTML = list.map((g) =>
          `<button type="button" class="w-[72px] h-14 rounded-lg overflow-hidden border" data-u="${g.u}"><img src="${g.u}" class="w-full h-full object-cover"></button>`
        ).join('') || '<span class="text-[10px] text-slate-400">No results</span>';
        body.querySelectorAll('[data-u]').forEach((b) => {
          b.onclick = () => onPick('[GIF](' + b.getAttribute('data-u') + ')');
        });
      }
    };
    panel.querySelectorAll('[data-m]').forEach((btn) => {
      btn.onclick = () => {
        mode = btn.getAttribute('data-m');
        panel.querySelectorAll('[data-m]').forEach((x) => { x.style.background = ''; x.style.color = ''; });
        btn.style.background = 'var(--acc,#1a5f2a)';
        btn.style.color = '#fff';
        q.placeholder = mode === 'e' ? 'Search emoji…' : 'Search gif (happy, work…)';
        paint();
      };
    });
    q.oninput = paint;
    panel.querySelector('[data-close]').onclick = () => panel.remove();
    paint();
    const host = anchor.closest('.relative') || anchor.parentElement;
    if (host) {
      host.style.position = 'relative';
      host.appendChild(panel);
    } else {
      document.body.appendChild(panel);
    }
  }

  function wireEmojiEverywhere() {
    const attach = (root, inputSel) => {
      if (!root || root.dataset.egFix) return;
      root.dataset.egFix = '1';
      const row = root.querySelector('.flex.gap-2, .flex.items-center, [class*="border-t"]');
      if (!row) return;
      let btn = row.querySelector('[data-eg-btn]');
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-eg-btn', '1');
        btn.textContent = '😊';
        btn.className = 'px-2 text-lg shrink-0';
        row.insertBefore(btn, row.firstChild);
      }
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        openEmojiPicker(btn, (v) => {
          const inp = root.querySelector(inputSel) || root.querySelector('input, textarea');
          if (inp) { inp.value += v; inp.focus(); }
        });
      };
    };
    attach($('tab-chat-content'), '#msgInput');
    attach($('mtKatalkPopup'), '#mtKatIn, input, textarea');
    document.querySelectorAll('#mtMsgBubbles ~ * , [id*="Katalk"]').forEach(() => {});
  }

  /* ========== 3. DOCUMENTS TOP ========== */
  function fixDocuments() {
    const host = $('tab-documents-content');
    if (!host) return;
    host.classList.remove('hidden');
    // Force scroll main to top
    const main = document.querySelector('main') || document.querySelector('.overflow-y-auto');
    if (main) main.scrollTop = 0;
    window.scrollTo(0, 0);
    // Ensure first element is sticky nav
    const sticky = host.querySelector('#docMakerTopNav, .sticky');
    if (sticky) sticky.scrollIntoView({ block: 'start' });
  }

  /* ========== 4. REQUEST FORM — one reason + date ========== */
  function fixRequestModal() {
    const modal = $('requestModal') || document.querySelector('[class*="modal"]');
    if (!modal) return;
    const textareas = [...modal.querySelectorAll('textarea')];
    // Hide first reason if duplicate
    if (textareas.length >= 2) {
      const firstBlock = textareas[0].closest('div');
      if (firstBlock && /Reason/i.test(firstBlock.textContent || '')) {
        firstBlock.style.display = 'none';
      }
    }
  }

  /* ========== 5. SETTINGS — Theme Pack + Font only ========== */
  const PACK_STYLES = {
    'deep-forest': { acc: '#1a5f2a', page: '#f3f6f4', card: '#ffffff', ink: '#0f172a', bg: '#f3f6f4' },
    robot: { acc: '#0891b2', page: '#0f172a', card: '#1e293b', ink: '#e2e8f0', bg: '#0f172a', pattern: true },
    flower: { acc: '#db2777', page: '#fdf6f9', card: '#ffffff', ink: '#831843', bg: '#fdf6f9' },
    dolphin: { acc: '#0284c7', page: '#f0f9ff', card: '#ffffff', ink: '#0c4a6e', bg: '#f0f9ff' },
    dog: { acc: '#b45309', page: '#faf6f1', card: '#ffffff', ink: '#431407', bg: '#faf6f1' },
    elements: { acc: '#059669', page: '#f8fafc', card: '#ffffff', ink: '#0f172a', bg: '#f8fafc' },
    shapes: { acc: '#4f46e5', page: '#f1f5f9', card: '#ffffff', ink: '#1e1b4b', bg: '#f1f5f9' },
    cat: { acc: '#9333ea', page: '#faf5ff', card: '#ffffff', ink: '#3b0764', bg: '#faf5ff' },
    sweets: { acc: '#c026d3', page: '#faf5ff', card: '#ffffff', ink: '#701a75', bg: '#faf5ff' },
    cupcake: { acc: '#db2777', page: '#fff7ed', card: '#ffffff', ink: '#9f1239', bg: '#fff7ed' },
    burger: { acc: '#c2410c', page: '#fff7ed', card: '#ffffff', ink: '#7c2d12', bg: '#fff7ed' },
    fries: { acc: '#ca8a04', page: '#fef9c3', card: '#ffffff', ink: '#713f12', bg: '#fef9c3' },
    chocolate: { acc: '#78350f', page: '#1c1410', card: '#292018', ink: '#fef3c7', bg: '#1c1410' },
    stars: { acc: '#a78bfa', page: '#0b1026', card: '#151a32', ink: '#e0e7ff', bg: '#0b1026' },
    marvel: { acc: '#dc2626', page: '#0c0a09', card: '#1c1917', ink: '#fef2f2', bg: '#0c0a09' }
  };

  function applyPack(id) {
    const key = Object.keys(PACK_STYLES).find((k) => (id || '').toLowerCase().includes(k) || k.includes((id || '').toLowerCase())) || 'deep-forest';
    const p = PACK_STYLES[key];
    const root = document.documentElement;
    root.style.setProperty('--acc', p.acc);
    root.style.setProperty('--page', p.page);
    root.style.setProperty('--card', p.card);
    root.style.setProperty('--ink', p.ink);
    root.style.setProperty('--onacc', '#ffffff');
    root.setAttribute('data-pack', key);
    let st = $('mtPackForce');
    if (!st) { st = document.createElement('style'); st.id = 'mtPackForce'; document.head.appendChild(st); }
    st.textContent = `
      body, #appContainer, main { background: ${p.bg} !important; color: ${p.ink}; }
      .bg-white, .rounded-2xl.bg-white, [class*="card"] { background-color: ${p.card} !important; }
      button.bg-thryve-600, button.bg-thryve-500, .bg-emerald-800, [style*="background:var(--acc"] {
        background: ${p.acc} !important; color: #fff !important;
      }
    `;
    localStorage.setItem('mt_theme_pack', key);
    if (window.applyThemePack) try { window.applyThemePack(key, { persist: true }); } catch (e) {}
  }

  function applyFont(name) {
    const f = name || 'Inter';
    document.documentElement.style.setProperty('--mt-font', f);
    document.body.classList.add('mt-font-on');
    let link = $('mtFontG');
    if (!link) { link = document.createElement('link'); link.id = 'mtFontG'; link.rel = 'stylesheet'; document.head.appendChild(link); }
    link.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(f).replace(/%20/g, '+') + ':wght@400;600;700;800&display=swap';
    localStorage.setItem('mt_font', f);
  }

  function fixSettings() {
    const host = $('tab-settings-content');
    if (!host) return;
    // Hide System Theme card (not Theme Pack)
    host.querySelectorAll('.rounded-2xl, .rounded-xl, .border').forEach((card) => {
      const t = (card.textContent || '').slice(0, 120);
      if (/\bTheme\b/.test(t) && /System|Light|Dark/.test(t) && !/Theme Pack/i.test(t) && !/Color/i.test(t.slice(0, 40))) {
        const sel = card.querySelector('select');
        if (sel && [...sel.options].some((o) => /system|light|dark/i.test(o.value + o.text))) {
          card.style.display = 'none';
        }
      }
    });
    // Hide live preview
    host.querySelectorAll('*').forEach((el) => {
      if (/LIVE PREVIEW/i.test(el.textContent || '') && el.children.length < 6) {
        (el.closest('.rounded-2xl') || el).style.display = 'none';
      }
    });

    // Theme Pack select + Apply
    const packSel = [...host.querySelectorAll('select')].find((s) =>
      [...s.options].some((o) => /dolphin|robot|forest|flower|marvel|cupcake/i.test(o.text + o.value))
    );
    const applyBtn = [...host.querySelectorAll('button')].find((b) => /Apply Theme/i.test(b.textContent || ''));
    if (packSel) {
      packSel.onchange = () => {
        /* preview only on apply to avoid flicker, or live: */
      };
      if (applyBtn) {
        applyBtn.onclick = (e) => {
          e.preventDefault();
          applyPack(packSel.value);
          alert('Theme applied: ' + packSel.value);
        };
      }
      // Also apply on change for reliability
      packSel.addEventListener('change', () => applyPack(packSel.value));
    }
    // Font
    const fontSel = [...host.querySelectorAll('select')].find((s) =>
      [...s.options].some((o) => /inter|roboto|montserrat|poppins|opensans|lato/i.test((o.text + o.value).replace(/\s/g, '')))
    );
    if (fontSel) {
      fontSel.onchange = () => applyFont(fontSel.value);
      fontSel.addEventListener('change', () => applyFont(fontSel.value));
    }
  }

  /* ========== 6. MOVABLE FLOATERS + X ========== */
  function drag(el) {
    if (!el || el.dataset.dragOn) return;
    el.dataset.dragOn = '1';
    el.style.position = 'fixed';
    let on = false, ox = 0, oy = 0;
    el.addEventListener('mousedown', (e) => {
      if (e.target.closest('button, input, textarea, a, select')) return;
      on = true;
      const r = el.getBoundingClientRect();
      ox = e.clientX - r.left; oy = e.clientY - r.top;
    });
    window.addEventListener('mousemove', (e) => {
      if (!on) return;
      el.style.left = (e.clientX - ox) + 'px';
      el.style.top = (e.clientY - oy) + 'px';
      el.style.right = 'auto'; el.style.bottom = 'auto';
    });
    window.addEventListener('mouseup', () => { on = false; });
  }

  function fixFloaters() {
    ['mtMattFab', 'mtMattPanel', 'mtSuggestBox', 'mtMsgBubbles'].forEach((id) => {
      const el = $(id);
      if (!el) return;
      drag(el);
      if (!el.querySelector('[data-close-floater]')) {
        const x = document.createElement('button');
        x.type = 'button';
        x.setAttribute('data-close-floater', '1');
        x.textContent = '×';
        x.className = 'absolute -top-1 -right-1 w-5 h-5 rounded-full bg-slate-800 text-white text-xs z-10';
        x.onclick = (e) => { e.stopPropagation(); el.style.display = 'none'; };
        el.style.position = el.style.position || 'fixed';
        el.appendChild(x);
      }
    });
  }

  /* ========== 7. SEARCH ========== */
  function fixSearch() {
    const inputs = document.querySelectorAll('input[placeholder*="Search"], input[placeholder*="Maghanap"]');
    inputs.forEach((input) => {
      if (input.dataset.searchFix) return;
      input.dataset.searchFix = '1';
      input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const q = (input.value || '').trim().toLowerCase();
        if (!q) return;
        const people = (window.MT_ORG && window.MT_ORG.people) || [];
        const hit = people.find((p) => p.name.toLowerCase().includes(q) || (p.title || '').toLowerCase().includes(q) || (p.empNo || '').toLowerCase() === q);
        if (hit) {
          if (window.switchTab) window.switchTab('orgchart');
          setTimeout(() => alert('Found: ' + hit.name + '\n' + hit.title + '\n' + (hit.empNo || '')), 200);
          return;
        }
        const routes = [
          [/request|pto|leave|ot/i, 'requests'],
          [/document|contract/i, 'documents'],
          [/matt|faq|help|ai/i, 'ai'],
          [/schedule|calendar/i, 'schedule'],
          [/announce|hub/i, 'hub'],
          [/hr|recruit/i, 'hr'],
          [/setting/i, 'settings'],
          [/playbook|handbook/i, 'handbook'],
          [/profile|v-?card/i, 'eprofile']
        ];
        for (const [re, tab] of routes) {
          if (re.test(q) && window.switchTab) { window.switchTab(tab); return; }
        }
        alert('No match for “' + input.value + '”. Try a name or: requests, documents, matt, schedule, hr.');
      });
    });
  }

  /* ========== 8. PLAYBOOK ========== */
  function fixPlaybook() {
    document.querySelectorAll('aside .nav-item span, #currentBreadcrumb').forEach((el) => {
      if (el.childElementCount) return;
      if (/^Handbook$/i.test(el.textContent.trim())) el.textContent = 'Playbook';
    });
    const host = $('tab-handbook-content');
    if (!host) return;
    const editable = isMgmt();
    const content = LS.get('mt_playbook', {
      title: 'M-Thryve Playbook 2026',
      body: 'Company policies · SOP · Attendance · V2 KPI · Escalation\n\n1. Attendance & clock rules\n2. Live Ops coverage\n3. KPI evidence\n4. Request approvals\n5. Asset accountability'
    });
    host.innerHTML = `
      <h1 class="text-xl font-extrabold mb-1" style="color:var(--ink)">Playbook</h1>
      <p class="text-xs mb-3" style="color:var(--mute)">${editable ? 'Editable by Management' : 'View only'}</p>
      <div class="rounded-2xl border p-4" style="background:var(--card,#fff);border-color:var(--line,#e2e8f0)">
        ${editable
          ? `<input id="pbTitle" class="w-full font-bold text-sm border rounded-lg px-2 py-1.5 mb-2" value="${esc(content.title)}">
             <textarea id="pbBody" class="w-full text-xs border rounded-lg px-2 py-2 min-h-[220px]">${esc(content.body)}</textarea>
             <button type="button" id="pbSave" class="mt-2 px-4 py-2 rounded-xl text-xs font-bold text-white" style="background:var(--acc,#1a5f2a)">Save Playbook</button>`
          : `<h3 class="font-bold mb-2">${esc(content.title)}</h3><pre class="text-xs whitespace-pre-wrap" style="color:var(--mute)">${esc(content.body)}</pre>`}
      </div>`;
    $('pbSave')?.addEventListener('click', () => {
      LS.set('mt_playbook', { title: $('pbTitle').value, body: $('pbBody').value });
      alert('Playbook saved.');
    });
  }

  /* ========== 9. ORG CHART — exact hierarchy ========== */
  function renderOrg() {
    const host = $('tab-orgchart-content');
    if (!host) return;

    const tree = [{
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

    const others = [
      { name: 'Marie Flor Jarino', title: 'KOL Specialist Manager' },
      { name: 'Princess Keith Venus Manos Lagata', title: 'KOL Specialist Manager' },
      { name: 'Nicole Pluma Lucapa', title: 'Business Development Officer' },
      { name: 'Venus Tungol', title: 'Ecommerce Account Handler' }
    ];

    const interns = [
      'Samuel V. Andaya (IT)', 'Denric R. Bensani (IT)', 'Dwayne Kelly Dalisay (Creatives)',
      'Alissa Mae Estorpe (Marketing)', 'Kyrosh Cassandra Gutierrez (HR & Admin)',
      'Adyline Reinne D. Enriquez (Marketing)', 'Adrianne M. Magno (Marketing)',
      'Fiona Mae C. Laviana (Marketing)', 'Hanz Christopher Pambid (Creatives)',
      'Shaun Rumbaoa (IT)', 'Casandra Nicole B. Silagan (HR & Admin)'
    ];

    const removed = LS.get('mt_org_removed', []);
    const custom = LS.get('mt_org_custom', []);

    const box = (n) => {
      if (removed.includes(n.name)) return '';
      return `<div class="mt-org-node rounded-xl border p-2 text-center text-xs" style="background:var(--card,#fff);border-color:var(--line,#e2e8f0)">
        <div class="w-8 h-8 rounded-full mx-auto mb-1 flex items-center justify-center text-[10px] font-bold text-white" style="background:var(--acc,#1a5f2a)">${(n.name || '?').split(/\s+/).map((x) => x[0]).slice(0, 2).join('')}</div>
        <div class="font-bold leading-tight text-[11px]">${esc(n.name)}</div>
        <div class="text-[9px] leading-tight mt-0.5" style="color:#64748b">${esc(n.title)}</div>
        ${isMgr() ? `<button type="button" data-rm="${esc(n.name)}" class="text-[9px] text-rose-500 mt-1">Remove</button>` : ''}
      </div>`;
    };

    const level = (nodes) => {
      if (!nodes || !nodes.length) return '';
      return `<div class="flex flex-wrap justify-center gap-3 my-2">${nodes.map((n) => {
        if (removed.includes(n.name)) return '';
        return `<div class="flex flex-col items-center">
          ${box(n)}
          ${n.kids && n.kids.length ? `<div class="w-px h-4 bg-slate-300"></div>${level(n.kids)}` : ''}
        </div>`;
      }).join('')}</div>`;
    };

    host.innerHTML = `
      <h1 class="text-xl font-extrabold mb-1" style="color:var(--ink)">Organizational Chart & SOP</h1>
      <p class="text-xs mb-3" style="color:#64748b">Master List hierarchy · Standard size boxes · Management can add/remove</p>
      ${isMgr() ? `<div class="mb-3 flex flex-wrap gap-2 text-xs">
        <input id="orgAddName" class="border rounded-lg px-2 py-1" placeholder="Full name">
        <input id="orgAddTitle" class="border rounded-lg px-2 py-1" placeholder="Title">
        <button type="button" id="orgAddBtn" class="px-3 py-1 rounded-lg font-bold text-white" style="background:var(--acc,#1a5f2a)">Add</button>
      </div>` : ''}
      <div class="overflow-x-auto pb-4">${level(tree)}</div>
      <h3 class="font-bold text-sm mt-4 mb-2">Other team members</h3>
      <div class="flex flex-wrap gap-2">${others.map((n) => box(n)).join('')}${custom.map((n) => box(n)).join('')}</div>
      <h3 class="font-bold text-sm mt-6 mb-2">Interns</h3>
      <div class="flex flex-wrap gap-2">${interns.map((t) => {
        const [name, dept] = t.split(' (');
        return box({ name, title: (dept || 'Intern').replace(')', '') });
      }).join('')}</div>`;

    host.querySelectorAll('[data-rm]').forEach((b) => {
      b.onclick = () => {
        const r = LS.get('mt_org_removed', []);
        r.push(b.getAttribute('data-rm'));
        LS.set('mt_org_removed', r);
        renderOrg();
      };
    });
    $('orgAddBtn')?.addEventListener('click', () => {
      const name = $('orgAddName')?.value?.trim();
      if (!name) return;
      const c = LS.get('mt_org_custom', []);
      c.push({ name, title: $('orgAddTitle')?.value?.trim() || 'Team member' });
      LS.set('mt_org_custom', c);
      renderOrg();
    });
  }

  /* ========== 10. HR CANDIDATE PROFILE ========== */
  function fixHR() {
    const host = $('tab-hr-content');
    if (!host || host.dataset.hrFix) return;
    host.dataset.hrFix = '1';
    if (!host.querySelector('#hrCreateProfile')) {
      const bar = document.createElement('div');
      bar.className = 'mb-3 flex flex-wrap gap-2';
      bar.innerHTML = `
        <button type="button" id="hrCreateProfile" class="px-3 py-2 rounded-xl text-xs font-bold text-white" style="background:var(--acc,#1a5f2a)">+ Create Profile</button>
        <label class="px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer">📄 From Resume
          <input type="file" id="hrResumeFile" accept=".pdf,.doc,.docx,.txt" class="hidden">
        </label>`;
      host.insertBefore(bar, host.firstChild);
      $('hrCreateProfile').onclick = () => candModal({ name: '', position: '', notes: '' }, true);
      $('hrResumeFile').onchange = (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        candModal({ name: f.name.replace(/\.[^.]+$/, '').replace(/[_-]/g, ' '), position: '', notes: 'Resume: ' + f.name }, true);
      };
    }
  }

  function candModal(c, isNew) {
    let m = $('mtCandM');
    if (m) m.remove();
    m = document.createElement('div');
    m.id = 'mtCandM';
    m.className = 'fixed inset-0 z-[220] flex items-center justify-center p-4';
    m.style.background = 'rgba(0,0,0,.45)';
    m.innerHTML = `<div class="bg-white rounded-2xl p-5 w-full max-w-md shadow-2xl" onclick="event.stopPropagation()">
      <div class="flex justify-between mb-3"><b>${isNew ? 'Create profile' : esc(c.name)}</b><button type="button" id="cx">✕</button></div>
      <label class="block text-xs font-bold mb-2">Name<input id="cn" class="w-full border rounded-lg px-2 py-1.5 mt-0.5" value="${esc(c.name)}"></label>
      <label class="block text-xs font-bold mb-2">Position<input id="cp" class="w-full border rounded-lg px-2 py-1.5 mt-0.5" value="${esc(c.position || '')}"></label>
      <label class="block text-xs font-bold mb-2">Notes (Mgmt / OIC / Admin Intern)
        <textarea id="cnotes" class="w-full border rounded-lg px-2 py-1.5 mt-0.5" rows="4">${esc(c.notes || '')}</textarea>
      </label>
      <button type="button" id="cs" class="w-full py-2 rounded-xl font-bold text-white text-xs" style="background:var(--acc,#1a5f2a)">Save</button>
    </div>`;
    m.onclick = () => m.remove();
    document.body.appendChild(m);
    $('cx').onclick = () => m.remove();
    $('cs').onclick = () => {
      const name = $('cn').value.trim();
      if (!name) { alert('Enter a name.'); return; }
      const notes = LS.get('mt_cand_notes', {});
      notes[name] = $('cnotes').value;
      LS.set('mt_cand_notes', notes);
      m.remove();
      alert('Saved: ' + name);
    };
  }

  /* ========== 11. PROFILE SERVICE PROVIDER ========== */
  function fixProfile() {
    const host = $('tab-eprofile-content') || $('tab-profile-content');
    if (!host) return;
    host.querySelectorAll('*').forEach((el) => {
      if (el.childElementCount) return;
      const t = el.textContent || '';
      if (/Employee Details/i.test(t)) el.textContent = t.replace(/Employee Details/i, 'Service Provider Details');
      else if (/\bEmployee\b/i.test(t) && t.length < 40) el.textContent = t.replace(/\bEmployee\b/gi, 'Service Provider');
    });
  }

  /* ========== 12. MATT DICTATION ========== */
  function fixMatt() {
    const host = $('tab-ai-content');
    if (!host) return;
    if (host.querySelector('#mattDictBtn')) return;
    const row = $('mattTabIn')?.parentElement;
    if (!row) return;
    const b = document.createElement('button');
    b.id = 'mattDictBtn';
    b.type = 'button';
    b.className = 'px-2 rounded-lg border';
    b.textContent = '🎙️';
    b.title = 'Dictate';
    row.insertBefore(b, $('mattTabSend'));
    b.onclick = () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { alert('Dictation not supported here.'); return; }
      const r = new SR();
      r.lang = localStorage.getItem('mt_matt_lang') === 'fil' ? 'fil-PH' : 'en-US';
      r.onresult = (ev) => {
        const input = $('mattTabIn');
        if (input) input.value = (input.value + ' ' + ev.results[0][0].transcript).trim();
      };
      r.start();
    };
  }

  /* ========== ROUTER ========== */
  function onTab(id) {
    setTimeout(() => {
      fixAttendance();
      wireEmojiEverywhere();
      fixFloaters();
      fixSearch();
      fixRequestModal();
      if (id === 'documents') fixDocuments();
      if (id === 'settings') fixSettings();
      if (id === 'handbook') fixPlaybook();
      if (id === 'orgchart') renderOrg();
      if (id === 'hr') fixHR();
      if (id === 'eprofile' || id === 'profile') fixProfile();
      if (id === 'ai') fixMatt();
      if (id === 'chat') wireEmojiEverywhere();
      if (id === 'requests') fixRequestModal();
    }, 80);
  }

  function boot() {
    css();
    fixAttendance();
    wireEmojiEverywhere();
    fixFloaters();
    fixSearch();
    applyFont(localStorage.getItem('mt_font') || 'Inter');
    const pack = localStorage.getItem('mt_theme_pack');
    if (pack) applyPack(pack);

    const prev = window.switchTab;
    if (!window.__mtFixAllHook) {
      window.__mtFixAllHook = true;
      window.switchTab = function (id) {
        if (typeof prev === 'function') prev(id);
        onTab(id);
      };
    }
    // Nav label
    document.querySelectorAll('aside .nav-item span').forEach((el) => {
      if (el.textContent.trim() === 'Handbook') el.textContent = 'Playbook';
    });
    console.log('[ThryveOne] MASTER FIX loaded');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', () => setTimeout(boot, 600));
})();
