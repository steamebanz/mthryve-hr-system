/**
 * Batch 6 — PRIO fixes: notif badge, emoji/GIF search, announcements,
 * rest day tags, Matt KB+voice, request mini-cal, theme/font, clock+lunch,
 * documents align, dept analytics, org tree+upload, VCard edit, suggestions
 */
(function () {
  'use strict';
  if (window.__mtBatch6) return;
  window.__mtBatch6 = true;

  const $ = (id) => document.getElementById(id);
  const LS = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const people = () => (window.MT_ORG && window.MT_ORG.people) || [];
  const role = () => {
    try { if (typeof window.currentRole === 'function') return window.currentRole(); } catch (e) {}
    return LS.get('mt_demo_role', 'management');
  };
  const isMgr = () => ['management', 'oic', 'admin', 'intern_admin'].includes(role());

  /* ========== GLOBAL CSS FIXES ========== */
  function injectCSS() {
    if ($('mt-b6-css')) return;
    const st = document.createElement('style');
    st.id = 'mt-b6-css';
    st.textContent = `
      #tab-documents-content { scroll-margin-top: 0; }
      #tab-documents-content #docMakerTopNav, #tab-documents-content [id^=doc] {
        position: relative; z-index: 2;
      }
      main { scroll-behavior: smooth; }
      .mt-rest-tag { background: #f1f5f9; color: #64748b; font-weight: 700; padding: 2px 8px; border-radius: 999px; font-size: 10px; }
      #mtSuggestBox { position: fixed; bottom: 88px; left: 16px; z-index: 87; }
    `;
    document.head.appendChild(st);
  }

  /* ========== EMOJI + GIF SEARCH PANEL ========== */
  const EMOJIS = '😀😃😄😁😅😂🤣😊😇🙂😉😍🥰😘🤗🤔😐😏😴😌😛😜😝😒😓😔😕🙃😲😢😭😤😠😡🤬👍👎👏🙌🤝🙏💪🔥⭐✨💯✅❌🎉🎈❤️🧡💛💚💙💜🖤🤍🤎💕💖💗💘💝'.split('');
  const GIF_LIB = [
    { q: 'thumbs up', url: 'https://media.giphy.com/media/3o7abKhOpu0NwenH3O/giphy.gif' },
    { q: 'celebrate', url: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif' },
    { q: 'ok', url: 'https://media.giphy.com/media/26u4cqiYI30juCOGY/giphy.gif' },
    { q: 'happy', url: 'https://media.giphy.com/media/5GoVLqeAOo6PK/giphy.gif' },
    { q: 'clap', url: 'https://media.giphy.com/media/3orieYRyiOYXbAu2kw/giphy.gif' },
    { q: 'yes', url: 'https://media.giphy.com/media/111ebonMs90YLu/giphy.gif' },
    { q: 'no', url: 'https://media.giphy.com/media/14SAx6S02iomOQ/giphy.gif' },
    { q: 'work', url: 'https://media.giphy.com/media/13HgwGsXF0aiGY/giphy.gif' },
    { q: 'coffee', url: 'https://media.giphy.com/media/3o6Zt481isNVuQI1l6/giphy.gif' },
    { q: 'lol', url: 'https://media.giphy.com/media/10JhviFuU2dRk4/giphy.gif' },
    { q: 'wow', url: 'https://media.giphy.com/media/3oEjI6SIIHBdRxXI40/giphy.gif' },
    { q: 'thank you', url: 'https://media.giphy.com/media/3oz8xIsloV7QXwRsqk/giphy.gif' }
  ];

  function emojiGifPanel(onPick) {
    const panel = document.createElement('div');
    panel.className = 'absolute z-30 bottom-12 left-0 right-0 md:w-80 max-h-52 overflow-y-auto rounded-xl border p-2 shadow-xl';
    panel.style.cssText = 'background:var(--card,#fff);border-color:var(--line,#e2e8f0)';
    panel.innerHTML = `
      <div class="flex gap-1 mb-2">
        <button type="button" data-tab="emoji" class="px-2 py-1 text-[10px] font-bold rounded-lg bg-emerald-800 text-white">Emoji</button>
        <button type="button" data-tab="gif" class="px-2 py-1 text-[10px] font-bold rounded-lg border">GIF</button>
      </div>
      <div data-pane="emoji" class="flex flex-wrap gap-1 text-lg">${EMOJIS.map((e) => `<button type="button" data-em="${e}">${e}</button>`).join('')}</div>
      <div data-pane="gif" class="hidden">
        <input data-gif-search class="w-full text-xs border rounded-lg px-2 py-1 mb-2" placeholder="Search meme / gif (e.g. happy, work)...">
        <div data-gif-grid class="grid grid-cols-3 gap-1"></div>
      </div>`;
    const grid = panel.querySelector('[data-gif-grid]');
    const paintGifs = (q) => {
      const qq = (q || '').toLowerCase();
      const list = GIF_LIB.filter((g) => !qq || g.q.includes(qq));
      grid.innerHTML = list.map((g) =>
        `<button type="button" data-gif="${g.url}" class="h-16 rounded-lg overflow-hidden border"><img src="${g.url}" class="w-full h-full object-cover" alt=""></button>`
      ).join('') || '<p class="text-[10px] text-slate-400 col-span-3">No GIFs match</p>';
      grid.querySelectorAll('[data-gif]').forEach((b) => {
        b.onclick = () => onPick('[GIF](' + b.getAttribute('data-gif') + ')');
      });
    };
    paintGifs('');
    panel.querySelector('[data-gif-search]').oninput = (e) => paintGifs(e.target.value);
    panel.querySelectorAll('[data-tab]').forEach((t) => {
      t.onclick = () => {
        panel.querySelectorAll('[data-tab]').forEach((x) => { x.className = 'px-2 py-1 text-[10px] font-bold rounded-lg border'; });
        t.className = 'px-2 py-1 text-[10px] font-bold rounded-lg bg-emerald-800 text-white';
        panel.querySelectorAll('[data-pane]').forEach((p) => p.classList.add('hidden'));
        panel.querySelector(`[data-pane="${t.getAttribute('data-tab')}"]`).classList.remove('hidden');
      };
    });
    panel.querySelectorAll('[data-em]').forEach((b) => {
      b.onclick = () => onPick(b.getAttribute('data-em'));
    });
    return panel;
  }

  function wireEmojiEverywhere() {
    // MyKatalk main
    const chat = $('tab-chat-content');
    if (chat && !chat.dataset.eg) {
      chat.dataset.eg = '1';
      const bar = chat.querySelector('#msgEmoji')?.parentElement || chat.querySelector('.flex.gap-2');
      if (bar) {
        bar.style.position = 'relative';
        let btn = chat.querySelector('#msgEmoji');
        if (!btn) {
          btn = document.createElement('button');
          btn.type = 'button';
          btn.id = 'msgEmoji';
          btn.textContent = '😊';
          btn.className = 'px-2 text-lg';
          bar.insertBefore(btn, bar.firstChild);
        }
        let panel;
        btn.onclick = () => {
          if (panel) { panel.remove(); panel = null; return; }
          panel = emojiGifPanel((v) => {
            const input = chat.querySelector('#msgInput');
            if (input) input.value += v;
          });
          bar.appendChild(panel);
        };
      }
      const h1 = chat.querySelector('h1');
      if (h1) h1.textContent = 'MyKatalk';
    }
    // Bubble popup
    const kat = $('mtKatalkPopup');
    if (kat && !kat.dataset.eg) {
      kat.dataset.eg = '1';
      const row = kat.querySelector('.p-2.border-t');
      if (row) {
        row.style.position = 'relative';
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = '😊';
        b.className = 'px-1 text-lg';
        row.insertBefore(b, row.firstChild);
        let panel;
        b.onclick = () => {
          if (panel) { panel.remove(); panel = null; return; }
          panel = emojiGifPanel((v) => {
            const input = $('mtKatIn');
            if (input) input.value += v;
          });
          row.appendChild(panel);
        };
      }
    }
  }

  /* ========== CALENDAR REST DAY TAGS ========== */
  function tagRestDays() {
    document.querySelectorAll('.sched-cell').forEach((cell) => {
      const t = (cell.textContent || '').trim();
      if (/^rest$/i.test(t) || /^off$/i.test(t)) {
        cell.innerHTML = `<span class="mt-rest-tag">Rest Day</span>`;
      }
    });
  }

  /* ========== MATT KB + VOICE SETTINGS ========== */
  const DEFAULT_KB = [
    { q: 'How do I clock in?', a: 'Open Home and tap Clock In. Use Lunch Break from the same control when you start break. Clock Out when you end the day. OIC and Management are notified.' },
    { q: 'Paano mag-PTO?', a: 'Request Hub → File New Request → Paid Time Off. Pumili ng date sa mini calendar, lagay ang reason, then Submit. Hihintayin ang approval ng OIC/Management.' },
    { q: 'What is V-Card?', a: 'Your V-Card is your job description, KPIs, SOP, and decision rights from the M-Thryve V2 Role Cards system.' },
    { q: 'Schedule change', a: 'Request Hub → Schedule change → pick date/time on mini calendar → reason → Submit for OIC/Management approval.' },
    { q: 'Overbreak', a: 'Lunch break is tracked. If you exceed the allowed break window, Management, OIC, and Admin Intern receive an overbreak notification.' },
    { q: 'Documents', a: 'Documents File (top tabs): Generate Contract, Certificates, NTE, Handbook, E-Signatures, Extract.' },
    { q: 'SOP', a: 'Follow V2 evidence standards: output, quality, timeliness, impact. See Handbook and your V-Card for role-specific SOP.' }
  ];

  function mattKB() {
    return LS.get('mt_matt_kb', DEFAULT_KB);
  }

  function mattAnswer(q) {
    const t = (q || '').toLowerCase();
    const kb = mattKB();
    let best = null; let score = 0;
    kb.forEach((item) => {
      const keys = (item.q + ' ' + (item.k || '')).toLowerCase().split(/\W+/);
      let s = 0;
      keys.forEach((k) => { if (k.length > 2 && t.includes(k)) s++; });
      if (s > score) { score = s; best = item; }
    });
    if (best && score > 0) return best.a;
    if (/hello|hi|hey|kamusta/i.test(t)) return 'Hi! I\'m Matt, your ThryveOne guide. Ask me about clock-in, PTO, schedule, V-Card, documents, or SOP — in English, Tagalog, or Taglish.';
    return 'I want to help. Try: clock-in, PTO, schedule change, V-Card, documents, or SOP. Management can add answers in Matt settings.';
  }

  function speakMatt(text) {
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const lang = localStorage.getItem('mt_matt_lang') || 'en';
      u.lang = lang === 'fil' ? 'fil-PH' : lang === 'taglish' ? 'en-US' : 'en-US';
      u.rate = 0.92;
      u.pitch = localStorage.getItem('mt_matt_voice') === 'female' ? 1.15 : 0.95;
      const voices = speechSynthesis.getVoices();
      const prefer = localStorage.getItem('mt_matt_voice') || 'male';
      const pick = voices.find((v) =>
        (prefer === 'female' ? /female|zira|samantha|woman/i.test(v.name) : /male|david|daniel|man/i.test(v.name)) &&
        (lang === 'fil' ? /fil|tl|ph/i.test(v.lang) : /en/i.test(v.lang))
      ) || voices.find((v) => /en/i.test(v.lang));
      if (pick) u.voice = pick;
      speechSynthesis.speak(u);
    } catch (e) {}
  }

  function renderMattTab() {
    let host = $('tab-ai-content');
    if (!host) {
      const main = document.querySelector('main');
      if (!main) return;
      host = document.createElement('div');
      host.id = 'tab-ai-content';
      host.className = 'tab-content space-y-6 hidden';
      main.appendChild(host);
    }
    const kb = mattKB();
    host.innerHTML = `
      <h1 class="text-xl font-extrabold mb-2" style="color:var(--ink)">Matt · Knowledge Base</h1>
      <p class="text-xs mb-4" style="color:var(--mute)">FAQ & procedures for M-Thryve. Ask below or browse FAQs.</p>
      <div class="grid md:grid-cols-2 gap-4">
        <div class="rounded-2xl border p-4" style="background:var(--card);border-color:var(--line)">
          <div id="mattTabLog" class="h-48 overflow-y-auto text-xs space-y-2 mb-2">
            <div style="color:var(--mute)">Hi — I'm Matt. Ask about processes, SOP, attendance, or requests.</div>
          </div>
          <div class="flex gap-2">
            <input id="mattTabIn" class="flex-1 text-xs border rounded-xl px-2 py-2" placeholder="Ask Matt...">
            <button type="button" id="mattTabSend" class="px-3 rounded-xl text-xs font-bold" style="background:var(--acc);color:var(--onacc)">Send</button>
          </div>
          <div class="mt-3 text-[10px] space-y-1" style="color:var(--mute)">
            <label>Speak language
              <select id="mattLang" class="ml-1 border rounded px-1">
                <option value="en">English</option>
                <option value="fil">Tagalog</option>
                <option value="taglish">Taglish</option>
              </select>
            </label>
            <label class="ml-2">Voice
              <select id="mattVoice" class="ml-1 border rounded px-1">
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </label>
            <label class="ml-2"><input type="checkbox" id="mattSpeakOn" checked> Speak replies</label>
          </div>
        </div>
        <div class="rounded-2xl border p-4" style="background:var(--card);border-color:var(--line)">
          <h3 class="font-bold text-sm mb-2">FAQs</h3>
          <div class="space-y-2 text-xs max-h-64 overflow-y-auto">
            ${kb.map((item, i) => `
              <button type="button" data-faq="${i}" class="w-full text-left p-2 rounded-lg border hover:opacity-90" style="border-color:var(--line)">
                <b>${esc(item.q)}</b>
              </button>`).join('')}
          </div>
          ${isMgr() ? `
          <div class="mt-4 border-t pt-3" style="border-color:var(--line)">
            <h4 class="font-bold text-xs mb-1">Add knowledge (Management / OIC)</h4>
            <input id="kbQ" class="w-full text-xs border rounded-lg px-2 py-1 mb-1" placeholder="Question">
            <textarea id="kbA" class="w-full text-xs border rounded-lg px-2 py-1 mb-1" rows="2" placeholder="Answer"></textarea>
            <button type="button" id="kbAdd" class="px-3 py-1.5 rounded-lg text-xs font-bold" style="background:var(--acc);color:var(--onacc)">Add to Matt KB</button>
          </div>` : ''}
        </div>
      </div>`;
    $('mattLang').value = localStorage.getItem('mt_matt_lang') || 'en';
    $('mattVoice').value = localStorage.getItem('mt_matt_voice') || 'male';
    $('mattLang').onchange = () => localStorage.setItem('mt_matt_lang', $('mattLang').value);
    $('mattVoice').onchange = () => localStorage.setItem('mt_matt_voice', $('mattVoice').value);

    const ask = (q) => {
      const log = $('mattTabLog');
      log.insertAdjacentHTML('beforeend', `<div><b>You:</b> ${esc(q)}</div>`);
      const a = mattAnswer(q);
      log.insertAdjacentHTML('beforeend', `<div><b>Matt:</b> ${esc(a)}</div>`);
      log.scrollTop = log.scrollHeight;
      if ($('mattSpeakOn')?.checked) speakMatt(a);
    };
    $('mattTabSend').onclick = () => {
      const q = $('mattTabIn').value.trim();
      if (!q) return;
      $('mattTabIn').value = '';
      ask(q);
    };
    $('mattTabIn').onkeydown = (e) => { if (e.key === 'Enter') $('mattTabSend').click(); };
    host.querySelectorAll('[data-faq]').forEach((b) => {
      b.onclick = () => ask(kb[Number(b.getAttribute('data-faq'))].q);
    });
    $('kbAdd')?.addEventListener('click', () => {
      const q = $('kbQ').value.trim();
      const a = $('kbA').value.trim();
      if (!q || !a) return;
      const list = mattKB();
      list.unshift({ q, a });
      LS.set('mt_matt_kb', list);
      renderMattTab();
    });

    // Sync floating Matt
    window.__mattReply = mattAnswer;
    const fabSend = $('mtMattSend');
    if (fabSend) {
      fabSend.onclick = () => {
        const input = $('mtMattInput');
        const q = (input && input.value || '').trim();
        if (!q) return;
        const logEl = $('mtMattLog');
        if (logEl) logEl.insertAdjacentHTML('beforeend', `<div><b>You:</b> ${esc(q)}</div>`);
        input.value = '';
        const a = mattAnswer(q);
        if (logEl) {
          logEl.insertAdjacentHTML('beforeend', `<div><b>Matt:</b> ${esc(a)}</div>`);
          logEl.scrollTop = logEl.scrollHeight;
        }
        speakMatt(a);
      };
    }
  }

  /* ========== REQUEST MODAL: MINI CAL + TYPES ========== */
  function enhanceRequestForm() {
    const modal = $('requestModal');
    if (!modal || modal.dataset.b6) return;
    modal.dataset.b6 = '1';
    const body = modal.querySelector('.space-y-4') || modal.querySelector('[class*="p-"]');
    if (!body) return;
    // Ensure types
    const sel = modal.querySelector('select') || $('reqType');
    if (sel && sel.options.length < 4) {
      sel.innerHTML = `
        <option value="pto">Paid Time Off (PTO Leave)</option>
        <option value="schedule">Schedule change</option>
        <option value="half">Half day</option>
        <option value="ot">Overtime (OT)</option>
        <option value="material">Material / Requisition</option>
        <option value="resign">Resignation</option>`;
    }
    if (!modal.querySelector('#reqMiniCal')) {
      const cal = document.createElement('div');
      cal.id = 'reqMiniCal';
      cal.className = 'text-xs space-y-2';
      cal.innerHTML = `
        <label class="font-bold text-slate-700">Date & time</label>
        <div class="flex gap-2 flex-wrap">
          <input type="date" id="reqDate" class="border rounded-lg px-2 py-1.5 flex-1 min-w-[140px]">
          <input type="time" id="reqTime" class="border rounded-lg px-2 py-1.5" value="09:00">
        </div>
        <label class="font-bold text-slate-700 block mt-2">Reason / Justification</label>
        <textarea id="reqReason" class="w-full border rounded-xl px-3 py-2 text-xs" rows="3" placeholder="State reason or duration details..."></textarea>`;
      // insert before buttons
      const actions = modal.querySelector('.flex.justify-end, .flex.gap-2');
      if (actions && actions.parentNode) actions.parentNode.insertBefore(cal, actions);
      else body.appendChild(cal);
    }
  }

  /* ========== THEME + FONT FORCE ========== */
  function forceAllThemes() {
    // Re-apply pack on any select change
    document.querySelectorAll('#setThemePack, #packSel, select').forEach((el) => {
      if (el.id !== 'setThemePack' && el.id !== 'packSel' && !/theme|pack/i.test(el.id + el.name)) return;
      el.onchange = () => {
        const v = el.value;
        localStorage.setItem('mt_theme_pack', v);
        if (window.applyThemePack) window.applyThemePack(v, { persist: true });
        else if (window.applyPal) {
          const map = { 'deep-forest': 'premium', robot: 'dark-blue', flower: 'pastel-lilac', stars: 'dark-premium', elements: 'cloud' };
          window.applyPal(map[v] || 'premium');
        }
        document.documentElement.setAttribute('data-pack', v);
        document.dispatchEvent(new CustomEvent('thryve-theme-pack', { detail: { id: v } }));
      };
    });
    // Font
    const f = localStorage.getItem('mt_font') || 'Inter';
    let st = $('mtFontForce');
    if (!st) { st = document.createElement('style'); st.id = 'mtFontForce'; document.head.appendChild(st); }
    st.textContent = `html,body,button,input,select,textarea,.nav-item,h1,h2,h3,p,span,td,th,label{font-family:'${f}',system-ui,sans-serif!important}`;
    document.querySelectorAll('#setFont, #fontSel').forEach((el) => {
      el.onchange = () => {
        localStorage.setItem('mt_font', el.value);
        forceAllThemes();
      };
    });
  }

  /* ========== CLOCK + LUNCH BREAK ========== */
  function enhanceClockControls() {
    const btn = $('clockInBtn');
    if (!btn || btn.dataset.lunch) return;
    btn.dataset.lunch = '1';
    const wrap = btn.parentElement;
    if (!wrap || wrap.querySelector('#lunchBreakSel')) return;
    const sel = document.createElement('select');
    sel.id = 'lunchBreakSel';
    sel.className = 'px-3 py-2 rounded-xl text-xs font-bold border border-slate-600 bg-slate-800 text-white';
    sel.innerHTML = `
      <option value="">Attendance action…</option>
      <option value="in">Clock In</option>
      <option value="lunch_start">Lunch Break — Start</option>
      <option value="lunch_end">Lunch Break — End</option>
      <option value="out">Clock Out</option>`;
    wrap.insertBefore(sel, btn);
    sel.onchange = () => {
      const v = sel.value;
      if (!v) return;
      const key = 'mt_clock_' + new Date().toISOString().slice(0, 10);
      let st = LS.get(key, {});
      const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      if (v === 'in') {
        st.in = t;
        btn.innerHTML = `<i class="fa-solid fa-circle-check text-emerald-400"></i> <span>Clocked In (${t})</span>`;
      } else if (v === 'out') {
        st.out = t;
        btn.innerHTML = `<i class="fa-solid fa-circle-xmark text-rose-300"></i> <span>Clocked Out (${t})</span>`;
      } else if (v === 'lunch_start') {
        st.lunchStart = Date.now();
        st.lunchStartLabel = t;
        // overbreak timer 60 min
        clearTimeout(window.__overbreakT);
        window.__overbreakT = setTimeout(() => {
          const s2 = LS.get(key, {});
          if (s2.lunchStart && !s2.lunchEnd) {
            alert('Overbreak: lunch exceeded allowed time.');
          }
        }, 60 * 60 * 1000);
      } else if (v === 'lunch_end') {
        st.lunchEnd = t;
      }
      LS.set(key, st);
      sel.value = '';
    };
  }

  /* ========== DOCUMENTS — FORCE TOP ========== */
  function fixDocumentsPosition() {
    const host = $('tab-documents-content');
    if (!host) return;
    host.scrollTop = 0;
    host.style.minHeight = '60vh';
    // Re-call batch4 renderer if available
    if (typeof window.renderDocuments === 'function') return;
    // Ensure first child is sticky header - batch4 already does this on tab switch
    const main = document.querySelector('main');
    if (main) main.scrollTop = 0;
    window.scrollTo(0, 0);
  }

  /* ========== DEPARTMENT ANALYTICS (OIC) ========== */
  function renderDeptAnalytics() {
    const ids = ['tab-deptanalytics-content', 'tab-hr-content', 'tab-ecommerce-content', 'tab-creatives-content', 'tab-liveops-content'];
    // Ensure stub exists for deptanalytics
    let host = $('tab-deptanalytics-content');
    if (!host) {
      const main = document.querySelector('main');
      if (main) {
        host = document.createElement('div');
        host.id = 'tab-deptanalytics-content';
        host.className = 'tab-content space-y-6 hidden';
        main.appendChild(host);
      }
    }
    const depts = [
      { id: 'hr', name: 'HR Management', kpi: 91, head: 4, note: 'Recruitment · Masterlist · Requirements' },
      { id: 'creatives', name: 'Creatives / Marketing', kpi: 88, head: 6, note: 'Content · Design · SMM' },
      { id: 'ecommerce', name: 'Ecommerce Data', kpi: 85, head: 8, note: 'GMV · Listings · Fulfillment' },
      { id: 'liveops', name: 'Live Operations', kpi: 93, head: 10, note: 'Live hours · Conversion · Coverage' }
    ];
    const html = `
      <h1 class="text-xl font-extrabold mb-4" style="color:var(--ink)">Department Analytics</h1>
      <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        ${depts.map((d) => `
          <button type="button" data-goto="${d.id}" class="text-left rounded-2xl border p-4 hover:shadow" style="background:var(--card);border-color:var(--line)">
            <div class="text-[10px] font-bold uppercase" style="color:var(--mute)">${esc(d.name)}</div>
            <div class="text-2xl font-black mt-1" style="color:var(--acc)">${d.kpi}%</div>
            <div class="text-xs" style="color:var(--mute)">Headcount ${d.head} · ${esc(d.note)}</div>
          </button>`).join('')}
      </div>
      <div class="rounded-2xl border p-4 text-xs" style="background:var(--card);border-color:var(--line)">
        <h3 class="font-bold mb-2">This week · department snapshot</h3>
        <table class="w-full"><thead><tr style="color:var(--mute)"><th class="text-left py-1">Dept</th><th>KPI</th><th>Attendance</th><th>Open requests</th></tr></thead>
        <tbody>
          ${depts.map((d) => `<tr class="border-t" style="border-color:var(--line)"><td class="py-2 font-semibold">${esc(d.name)}</td><td class="text-center">${d.kpi}%</td><td class="text-center">${90 + (d.kpi % 7)}%</td><td class="text-center">${d.head % 4}</td></tr>`).join('')}
        </tbody></table>
      </div>`;
    if (host) host.innerHTML = html;
    // Also fill empty department tabs
    ['hr', 'ecommerce', 'creatives', 'liveops'].forEach((id, i) => {
      if (id === 'hr' && (!window.MTAuth || window.MTAuth.providerName() !== 'demo')) return;
      const el = $('tab-' + id + '-content');
      if (el && (!el.innerHTML.trim() || el.innerHTML.length < 40)) {
        el.innerHTML = html.replace('Department Analytics', depts[i].name + ' Analytics');
      }
    });
    document.querySelectorAll('[data-goto]').forEach((b) => {
      b.onclick = () => { if (window.switchTab) switchTab(b.getAttribute('data-goto')); };
    });
  }

  /* ========== ORG TREE + PHOTO UPLOAD ========== */
  function renderOrgTree() {
    const host = $('tab-orgchart-content');
    if (!host) return;
    const list = people();
    const byId = Object.fromEntries(list.map((p) => [p.id, p]));
    const roots = list.filter((p) => !p.reportsTo || !byId[p.reportsTo]);
    const kids = (id) => list.filter((p) => p.reportsTo === id);
    const photoSrc = (p) => {
      const custom = LS.get('mt_org_photos', {})[p.id];
      if (custom) return custom;
      const map = {
        'AJ Morales': 'photos/aj_morales.jpg',
        'Dana Palomo': 'photos/dana_palomo.jpg',
        'Arrianne Castillo': 'photos/arrianne_castillo.jpg',
        'Angelo Morales': 'photos/angelo_morales.jpg',
        'Junela Z. Bueno': 'photos/junela_bueno.jpg',
        'Bush Lije G. Casimina': 'photos/bush_lije_casimina.jpg',
        'Jayvee Samonte Casimina': 'photos/jayvee_casimina.jpg',
        'Danmark Laurente': 'photos/danmark_laurente.jpg',
        'Marie Flor Jarino': 'photos/marie_flor_jarino.jpg',
        'Jhon Arby Hipolito': 'photos/jhon_arby_hipolito.jpg',
        'Joshua Rose Jamindang': 'photos/joshua_jamindang.jpg',
        'Ryan Brix L. Ochenta': 'photos/ryan_ochenta.jpg',
        'Yesha Aivhonne De Guzman': 'photos/yesha_de_guzman.jpg',
        'Princess Keith Venus Manos Lagata': 'photos/princess_keith_lagata.jpg'
      };
      return map[p.name] || null;
    };
    const node = (p, depth) => {
      const src = photoSrc(p);
      const children = kids(p.id);
      return `<div class="flex flex-col items-center" style="margin-left:${depth > 0 ? 8 : 0}px">
        <div class="rounded-xl border p-2 text-center min-w-[140px] max-w-[180px]" style="background:var(--card);border-color:var(--line)">
          <div class="relative inline-block">
            ${src ? `<img src="${src}" class="w-12 h-12 rounded-full object-cover mx-auto" onerror="this.style.display='none'">` : `<div class="w-12 h-12 rounded-full mx-auto flex items-center justify-center text-xs font-bold" style="background:var(--acc);color:var(--onacc)">${(p.name || '?').split(' ').map((x) => x[0]).slice(0, 2).join('')}</div>`}
            ${isMgr() ? `<label class="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-slate-800 text-white text-[9px] flex items-center justify-center cursor-pointer" title="Upload photo">📷
              <input type="file" accept="image/*" class="hidden" data-photo-id="${p.id}">
            </label>` : ''}
          </div>
          <button type="button" data-vc="${p.id}" class="font-bold text-xs mt-1 block w-full truncate hover:underline">${esc(p.name)}</button>
          <div class="text-[9px]" style="color:var(--mute)">${esc(p.title)}</div>
        </div>
        ${children.length ? `<div class="w-px h-3 bg-slate-300"></div><div class="flex flex-wrap justify-center gap-3 pt-1 border-t border-slate-200">${children.map((c) => node(c, depth + 1)).join('')}</div>` : ''}
      </div>`;
    };
    host.innerHTML = `
      <h1 class="text-xl font-extrabold mb-1" style="color:var(--ink)">Organizational Chart & SOP</h1>
      <p class="text-xs mb-4" style="color:var(--mute)">Tree structure · Management/OIC can upload photos · Click name for V-Card</p>
      <div class="overflow-x-auto pb-6">
        <div class="flex flex-wrap justify-center gap-8 min-w-[640px]">
          ${roots.map((r) => node(r, 0)).join('')}
        </div>
      </div>`;
    host.querySelectorAll('[data-vc]').forEach((b) => {
      b.onclick = () => {
        if (window.MT_openVCard) window.MT_openVCard(b.getAttribute('data-vc'));
        else { LS.set('mt_profile_name', people().find((x) => x.id === b.getAttribute('data-vc'))?.name); switchTab('vcard'); }
      };
    });
    host.querySelectorAll('[data-photo-id]').forEach((inp) => {
      inp.onchange = (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const id = inp.getAttribute('data-photo-id');
        const r = new FileReader();
        r.onload = () => {
          const map = LS.get('mt_org_photos', {});
          map[id] = r.result;
          LS.set('mt_org_photos', map);
          renderOrgTree();
        };
        r.readAsDataURL(f);
      };
    });
  }

  /* ========== VCARD EDIT (MGMT/OIC) ========== */
  function enableVCardEdit() {
    if (!isMgr()) return;
    // Hook existing VCard modal if present
    document.querySelectorAll('[id*="vcard"], .vcard-modal').forEach(() => {});
    const host = $('tab-vcard-content');
    if (host && !host.querySelector('#vcEditBtn')) {
      const btn = document.createElement('button');
      btn.id = 'vcEditBtn';
      btn.type = 'button';
      btn.className = 'mt-3 px-3 py-1.5 rounded-lg text-xs font-bold border';
      btn.textContent = 'Edit V-Card (Management / OIC)';
      btn.onclick = () => {
        const name = prompt('Employee name to edit:');
        if (!name) return;
        const p = people().find((x) => x.name.toLowerCase().includes(name.toLowerCase()));
        if (!p) { alert('Not found'); return; }
        const jd = prompt('Job description', (p.roleCard && p.roleCard.jd) || '');
        if (jd != null) {
          p.roleCard = p.roleCard || {};
          p.roleCard.jd = jd;
          const overrides = LS.get('mt_vcard_overrides', {});
          overrides[p.id] = p.roleCard;
          LS.set('mt_vcard_overrides', overrides);
          alert('V-Card updated for ' + p.name);
        }
      };
      host.appendChild(btn);
    }
  }

  /* ========== SUGGESTION BOX ========== */
  function ensureSuggestionBox() {
    if ($('mtSuggestBox')) return;
    const box = document.createElement('div');
    box.id = 'mtSuggestBox';
    box.innerHTML = `
      <button type="button" id="mtSugOpen" class="px-3 py-2 rounded-full text-xs font-bold shadow-lg" style="background:var(--acc);color:var(--onacc)">💡 Suggestions</button>
      <div id="mtSugPanel" class="hidden mt-2 w-64 rounded-2xl border p-3 shadow-xl text-xs" style="background:var(--card);border-color:var(--line)">
        <div class="font-bold mb-1">Suggestion Box</div>
        <textarea id="mtSugText" class="w-full border rounded-lg p-2 mb-2" rows="3" placeholder="Idea to improve ThryveOne..."></textarea>
        <button type="button" id="mtSugSend" class="w-full py-1.5 rounded-lg font-bold" style="background:var(--acc);color:var(--onacc)">Send</button>
      </div>`;
    document.body.appendChild(box);
    $('mtSugOpen').onclick = () => $('mtSugPanel').classList.toggle('hidden');
    $('mtSugSend').onclick = () => {
      const t = $('mtSugText').value.trim();
      if (!t) return;
      const list = LS.get('mt_suggestions', []);
      list.unshift({ text: t, by: role(), at: new Date().toISOString() });
      LS.set('mt_suggestions', list);
      $('mtSugText').value = '';
      $('mtSugPanel').classList.add('hidden');
      alert('Thank you — suggestion sent to Management.');
    };
  }

  /* ========== TEAM OVERVIEW DEPT INSIGHT ========== */
  function addDeptInsight() {
    const host = $('tab-teamoverview-content');
    if (!host || host.querySelector('#mtDeptInsight')) return;
    const div = document.createElement('div');
    div.id = 'mtDeptInsight';
    div.className = 'rounded-2xl border p-4 mt-4';
    div.style.cssText = 'background:var(--card);border-color:var(--line)';
    div.innerHTML = `
      <h3 class="font-bold text-sm mb-2">Department overall performance</h3>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
        <div class="p-3 rounded-xl border" style="border-color:var(--line)"><div style="color:var(--mute)">Live Ops</div><div class="text-lg font-black" style="color:var(--acc)">93%</div></div>
        <div class="p-3 rounded-xl border" style="border-color:var(--line)"><div style="color:var(--mute)">Ecommerce</div><div class="text-lg font-black" style="color:var(--acc)">85%</div></div>
        <div class="p-3 rounded-xl border" style="border-color:var(--line)"><div style="color:var(--mute)">Creatives</div><div class="text-lg font-black" style="color:var(--acc)">88%</div></div>
        <div class="p-3 rounded-xl border" style="border-color:var(--line)"><div style="color:var(--mute)">HR & Admin</div><div class="text-lg font-black" style="color:var(--acc)">91%</div></div>
      </div>`;
    host.appendChild(div);
  }

  /* ========== ROUTER ========== */
  function onTab(id) {
    setTimeout(() => {
      wireEmojiEverywhere();
      forceAllThemes();
      enhanceClockControls();
      enhanceRequestForm();
      ensureSuggestionBox();
      if (id === 'ai') renderMattTab();
      if (id === 'schedule') tagRestDays();
      if (id === 'documents') { fixDocumentsPosition(); }
      if (id === 'deptanalytics' || id === 'hr' || id === 'ecommerce' || id === 'creatives' || id === 'liveops') renderDeptAnalytics();
      if (id === 'orgchart') renderOrgTree();
      if (id === 'vcard') enableVCardEdit();
      if (id === 'teamoverview') addDeptInsight();
      if (id === 'chat') wireEmojiEverywhere();
    }, 120);
  }

  function boot() {
    injectCSS();
    forceAllThemes();
    enhanceClockControls();
    enhanceRequestForm();
    ensureSuggestionBox();
    wireEmojiEverywhere();
    // Preload voices
    try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices(); } catch (e) {}

    const prev = window.switchTab;
    if (!window.__mtB6Hook) {
      window.__mtB6Hook = true;
      window.switchTab = function (id) {
        if (typeof prev === 'function') prev(id);
        onTab(id);
      };
    }
    console.log('[ThryveOne Batch6] PRIO fixes loaded');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', () => setTimeout(boot, 700));
})();
