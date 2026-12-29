/**
 * Batch 5 — fix double notif, calendar route, MyKatalk popup,
 * Matt CS, org hierarchy+photos, schedule mini-cal, font, theme BG upload
 */
(function () {
  'use strict';
  if (window.__mtBatch5) return;
  window.__mtBatch5 = true;

  const $ = (id) => document.getElementById(id);
  const LS = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const people = () => (window.MT_ORG && window.MT_ORG.people) || [];

  /* ===== PHOTO MAP (accurate names → files) ===== */
  const PHOTO = {
    'AJ Morales': 'photos/aj_morales.jpg',
    'Dana Palomo': 'photos/dana_palomo.jpg',
    'Arrianne Castillo': 'photos/arrianne_castillo.jpg',
    'Angelo Morales': 'photos/angelo_morales.jpg',
    'Junela Z. Bueno': 'photos/junela_bueno.jpg',
    'Junela Bueno': 'photos/junela_bueno.jpg',
    'Bush Lije G. Casimina': 'photos/bush_lije_casimina.jpg',
    'Bush Lije Casimina': 'photos/bush_lije_casimina.jpg',
    'Jayvee Samonte Casimina': 'photos/jayvee_casimina.jpg',
    'Jayvee Casimina': 'photos/jayvee_casimina.jpg',
    'Yesha Aivhonne De Guzman': 'photos/yesha_de_guzman.jpg',
    'Jhon Arby Hipolito': 'photos/jhon_arby_hipolito.jpg',
    'Joshua Rose Jamindang': 'photos/joshua_jamindang.jpg',
    'Marie Flor Jarino': 'photos/marie_flor_jarino.jpg',
    'Danmark Laurente': 'photos/danmark_laurente.jpg',
    'Princess Keith Venus Manos Lagata': 'photos/princess_keith_lagata.jpg',
    'Ryan Brix L. Ochenta': 'photos/ryan_ochenta.jpg',
    'Ryan Ochenta': 'photos/ryan_ochenta.jpg',
    'Ana Reyes': 'photos/ana_reyes.jpg',
    'Jun Santos': 'photos/jun_santos.jpg',
    'Mia Lim': 'photos/mia_lim.jpg',
    'Carla Go': 'photos/carla_go.jpg',
    'Mark Rivera': 'photos/mark_rivera.jpg',
    'Samantha Nicole': 'photos/samantha_nicole.jpg'
  };
  function photo(name) {
    if (!name) return null;
    if (PHOTO[name]) return PHOTO[name];
    const k = Object.keys(PHOTO).find((n) => name.includes(n.split(' ')[0]) && name.includes(n.split(' ').slice(-1)[0]));
    return k ? PHOTO[k] : null;
  }

  /* ===== 4. STOP POST OPENING NOTIF ===== */
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t && (t.id === 'mtPostBtn' || t.id === 'mtGlobalPost' || (t.closest && t.closest('#mtPostBtn')))) {
      e.stopPropagation();
    }
  }, true);

  /* ===== 5. MYKATALK + BUBBLE CHAT POPUP ===== */
  function renameMessenger() {
    document.querySelectorAll('aside .nav-item span, #currentBreadcrumb').forEach((el) => {
      if (/Messenger/i.test(el.textContent)) el.textContent = el.textContent.replace(/Messenger/gi, 'MyKatalk');
    });
    // NAV label in core is rebuild - patch after rebuild
  }

  function openKatalkPopup(threadName) {
    let box = $('mtKatalkPopup');
    if (box) box.remove();
    box = document.createElement('div');
    box.id = 'mtKatalkPopup';
    box.className = 'fixed bottom-20 right-4 z-[100] w-[min(340px,94vw)] h-[420px] rounded-2xl shadow-2xl border flex flex-col overflow-hidden';
    box.style.cssText = 'background:var(--card);border-color:var(--line);color:var(--ink)';
    const msgs = LS.get('mt_katalk_' + (threadName || 'hr'), [
      { from: threadName || 'HR', text: 'Hi! Message us here.', at: new Date().toISOString() }
    ]);
    box.innerHTML = `
      <div class="p-3 font-bold text-sm flex justify-between items-center" style="background:var(--acc);color:var(--onacc)">
        <span>MyKatalk · ${esc(threadName || 'HR Team')}</span>
        <button type="button" id="mtKatX">✕</button>
      </div>
      <div id="mtKatBody" class="flex-1 overflow-y-auto p-3 space-y-2 text-xs"></div>
      <div class="p-2 border-t flex gap-2" style="border-color:var(--line)">
        <input id="mtKatIn" class="flex-1 text-xs px-2 py-2 rounded-xl border" style="border-color:var(--line)" placeholder="Message...">
        <button type="button" id="mtKatSend" class="px-3 rounded-xl text-xs font-bold" style="background:var(--acc);color:var(--onacc)">Send</button>
      </div>`;
    document.body.appendChild(box);
    const body = $('mtKatBody');
    const paint = () => {
      body.innerHTML = msgs.map((m) => `
        <div class="flex ${m.from === 'You' ? 'justify-end' : 'justify-start'}">
          <div class="max-w-[85%] px-3 py-2 rounded-2xl ${m.from === 'You' ? '' : ''}" style="background:${m.from === 'You' ? 'var(--acc)' : 'var(--page)'};color:${m.from === 'You' ? 'var(--onacc)' : 'var(--ink)'}">
            <div class="text-[10px] opacity-70">${esc(m.from)}</div>${esc(m.text)}
          </div>
        </div>`).join('');
      body.scrollTop = body.scrollHeight;
    };
    paint();
    $('mtKatX').onclick = () => box.remove();
    const send = () => {
      const v = ($('mtKatIn').value || '').trim();
      if (!v) return;
      msgs.push({ from: 'You', text: v, at: new Date().toISOString() });
      LS.set('mt_katalk_' + (threadName || 'hr'), msgs);
      $('mtKatIn').value = '';
      paint();
    };
    $('mtKatSend').onclick = send;
    $('mtKatIn').onkeydown = (e) => { if (e.key === 'Enter') send(); };
  }

  function rewireBubbles() {
    const wrap = $('mtMsgBubbles');
    if (!wrap) return;
    wrap.querySelectorAll('button').forEach((b) => {
      const name = (b.title || b.textContent || 'Chat').replace(/ chat/i, '');
      b.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        openKatalkPopup(name);
      };
    });
  }

  /* ===== 6. MATT — CUSTOMER SERVICE TONE ===== */
  function enhanceMatt() {
    const panel = $('mtMattPanel');
    if (!panel) return;
    const log = $('mtMattLog');
    if (log && !log.dataset.cs) {
      log.dataset.cs = '1';
      log.innerHTML = `<div style="color:var(--mute)">Hi, I'm <b>Matt</b> — your ThryveOne assistant. I can help with clock-in, requests, SOP, targets, and navigating the app. What's going on?</div>`;
    }
    window.__mattReply = function (q) {
      const t = (q || '').toLowerCase();
      if (/hello|hi|hey|kamusta|good day/i.test(t)) {
        return "Hello! I'm Matt. I'm here to help — take your time. What do you need today: attendance, schedule, requests, or targets?";
      }
      if (/clock|time in|time out|attendance/i.test(t)) {
        return "To clock in: open Home and tap Time In / Clock In. Tap again later to clock out. Your OIC and Management get a notification so your attendance is recorded. If something looks wrong, message HR on MyKatalk.";
      }
      if (/schedule|shift|pto|leave|half day/i.test(t)) {
        return "For schedule changes, PTO, or half-day: go to Request Hub, pick the type, then use the mini calendar to choose the date and time. OIC/Management approve it. You're not alone — submit early when you can.";
      }
      if (/target|kpi|hit|performance|sales/i.test(t)) {
        return "Your targets live on V-Card and Team Overview (your numbers + team average). Focus on today's outputs first. If a target feels unrealistic, ask your OIC — they can adjust with a documented reason. I can also point you to the Handbook KPI section.";
      }
      if (/sop|handbook|policy|rule/i.test(t)) {
        return "SOP and Handbook are under Handbook / Documents. Open the section for your role, then acknowledge if required. If a rule is unclear, ask your OIC or HR — better to clarify than guess.";
      }
      if (/resign|quit|turnover/i.test(t)) {
        return "Resignation goes through Request Hub. OIC acknowledges, schedules a coaching talk, then Management decides. You'll get a turnover checklist for your role. I'm sorry if things are hard — HR can walk you through each step.";
      }
      if (/document|contract|nte|sign/i.test(t)) {
        return "Documents File is at the top of that tab: Generate Contract, Certificates, NTE, Handbook, E-Signatures. Pending items appear under Pending E-Signatures — open and Sign when ready.";
      }
      if (/mykatalk|messenger|chat|message/i.test(t)) {
        return "MyKatalk is your chat. Use the floating bubbles for a quick chat window, or open MyKatalk from the sidebar for full threads and groups.";
      }
      if (/thank|salamat/i.test(t)) {
        return "You're welcome. I'm here anytime — clock-in, requests, or just to talk through a step. You've got this.";
      }
      return "I want to help with that. Try asking about: clock-in, schedule/PTO, KPI targets, SOP/Handbook, documents, or MyKatalk. Or tell me which screen you're on and what you expected to happen.";
    };
    // Hook send if exists
    const sendBtn = $('mtMattSend');
    if (sendBtn && !sendBtn.dataset.cs) {
      sendBtn.dataset.cs = '1';
      sendBtn.onclick = () => {
        const input = $('mtMattInput');
        const q = (input && input.value || '').trim();
        if (!q) return;
        const logEl = $('mtMattLog');
        logEl.insertAdjacentHTML('beforeend', `<div><b>You:</b> ${esc(q)}</div>`);
        input.value = '';
        const a = window.__mattReply(q);
        logEl.insertAdjacentHTML('beforeend', `<div><b>Matt:</b> ${esc(a)}</div>`);
        logEl.scrollTop = logEl.scrollHeight;
        try {
          if (window.speechSynthesis) {
            const u = new SpeechSynthesisUtterance(a);
            u.rate = 1;
            speechSynthesis.speak(u);
          }
        } catch (e) {}
      };
    }
  }

  /* ===== 7. ORG CHART HIERARCHY ===== */
  function renderOrgHierarchy() {
    const host = $('tab-orgchart-content');
    if (!host) return;
    const list = people();
    // Group by rough level from title
    const level = (p) => {
      const t = (p.title || '') + ' ' + (p.dept || '');
      if (/CEO|Founder/i.test(t)) return 0;
      if (/COO|Finance Manager/i.test(t) && /Dana|Palomo/i.test(p.name || '')) return 1;
      if (/HR.*Manager|Performance Manager/i.test(t)) return 1;
      if (/\bOIC\b|Director|Head\b/i.test(t)) return 2;
      if (/Manager|Specialist Manager/i.test(t)) return 3;
      return 4;
    };
    const sorted = [...list].sort((a, b) => level(a) - level(b) || (a.name || '').localeCompare(b.name || ''));
    const depts = {};
    sorted.forEach((p) => {
      const d = p.dept || 'General';
      if (!depts[d]) depts[d] = [];
      depts[d].push(p);
    });

    const card = (p) => {
      const src = photo(p.name);
      return `<button type="button" data-vc="${p.id}" class="text-left rounded-xl border p-2.5 hover:shadow transition w-full max-w-[220px]" style="background:var(--card);border-color:var(--line)">
        <div class="flex gap-2 items-center">
          ${src
            ? `<img src="${src}" class="w-11 h-11 rounded-full object-cover" alt="" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'w-11 h-11 rounded-full flex items-center justify-center text-[10px] font-bold',style:'background:var(--acc);color:var(--onacc)',textContent:'${(p.name || '?').split(' ').map(x => x[0]).slice(0, 2).join('')}'}))">`
            : `<div class="w-11 h-11 rounded-full flex items-center justify-center text-[10px] font-bold" style="background:var(--acc);color:var(--onacc)">${(p.name || '?').split(' ').map((x) => x[0]).slice(0, 2).join('')}</div>`}
          <div class="min-w-0">
            <div class="font-bold text-xs truncate">${esc(p.name)}</div>
            <div class="text-[10px] truncate" style="color:var(--mute)">${esc(p.title)}</div>
            <div class="text-[9px]" style="color:var(--mute)">${esc(p.empNo || '')}</div>
          </div>
        </div>
      </button>`;
    };

    const top = sorted.filter((p) => level(p) <= 1);
    host.innerHTML = `
      <h1 class="text-xl font-extrabold mb-1" style="color:var(--ink)">Organizational Chart & SOP</h1>
      <p class="text-xs mb-4" style="color:var(--mute)">CEO → Leadership → OIC / Managers → Contractors · Click for V-Card</p>
      <div class="flex flex-wrap justify-center gap-3 mb-6">${top.map(card).join('')}</div>
      <div class="space-y-6">
        ${Object.keys(depts).map((d) => `
          <div>
            <h3 class="text-xs font-bold uppercase tracking-wide mb-2 px-1" style="color:var(--acc)">${esc(d)}</h3>
            <div class="flex flex-wrap gap-2">${depts[d].map(card).join('')}</div>
          </div>`).join('')}
      </div>`;
    host.querySelectorAll('[data-vc]').forEach((b) => {
      b.onclick = () => {
        const p = people().find((x) => x.id === b.getAttribute('data-vc'));
        if (p) LS.set('mt_profile_name', p.name);
        if (window.MT_openVCard) window.MT_openVCard(b.getAttribute('data-vc'));
        else if (window.switchTab) switchTab('vcard');
      };
    });
  }

  /* ===== 8. SCHEDULE / PTO MINI CALENDAR ===== */
  function injectRequestMiniCal() {
    const host = $('tab-requests-content') || document.querySelector('#requestModal, .request-modal');
    // Also enhance any schedule request form
    document.querySelectorAll('select, form').forEach((el) => {
      /* pass */
    });
    if ($('mtMiniCalBox')) return;
    const box = document.createElement('div');
    box.id = 'mtMiniCalBox';
    box.className = 'hidden fixed inset-0 z-[105] flex items-center justify-center p-4';
    box.style.background = 'rgba(0,0,0,0.4)';
    const today = new Date();
    let y = today.getFullYear(), m = today.getMonth();
    const paint = () => {
      const first = new Date(y, m, 1);
      const days = new Date(y, m + 1, 0).getDate();
      const start = first.getDay();
      let cells = '';
      for (let i = 0; i < start; i++) cells += '<div></div>';
      for (let d = 1; d <= days; d++) {
        cells += `<button type="button" data-d="${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}" class="h-9 rounded-lg text-xs font-bold hover:bg-emerald-100">${d}</button>`;
      }
      box.innerHTML = `<div class="bg-white rounded-2xl p-4 w-[min(320px,94vw)] shadow-xl border" onclick="event.stopPropagation()">
        <div class="flex justify-between items-center mb-2 text-sm font-bold">
          <button type="button" id="mcPrev">‹</button>
          <span>${first.toLocaleString('default', { month: 'long' })} ${y}</span>
          <button type="button" id="mcNext">›</button>
        </div>
        <div class="grid grid-cols-7 gap-1 text-[10px] text-center text-slate-400 mb-1">${['S','M','T','W','T','F','S'].map((x) => `<div>${x}</div>`).join('')}</div>
        <div class="grid grid-cols-7 gap-1 text-center">${cells}</div>
        <div class="mt-3 text-xs space-y-2">
          <label class="block">Time <input type="time" id="mcTime" class="w-full border rounded-lg px-2 py-1" value="09:00"></label>
          <label class="block">Type
            <select id="mcType" class="w-full border rounded-lg px-2 py-1">
              <option>Schedule change</option>
              <option>PTO Leave</option>
              <option>Half day (AM)</option>
              <option>Half day (PM)</option>
            </select>
          </label>
          <button type="button" id="mcApply" class="w-full py-2 rounded-xl bg-emerald-800 text-white font-bold text-xs">Use selected date</button>
        </div>
      </div>`;
      box.onclick = () => box.classList.add('hidden');
      $('mcPrev').onclick = (e) => { e.stopPropagation(); m--; if (m < 0) { m = 11; y--; } paint(); };
      $('mcNext').onclick = (e) => { e.stopPropagation(); m++; if (m > 11) { m = 0; y++; } paint(); };
      let picked = null;
      box.querySelectorAll('[data-d]').forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          box.querySelectorAll('[data-d]').forEach((x) => x.classList.remove('bg-emerald-800', 'text-white'));
          b.classList.add('bg-emerald-800', 'text-white');
          picked = b.getAttribute('data-d');
        };
      });
      $('mcApply').onclick = (e) => {
        e.stopPropagation();
        if (!picked) { alert('Pick a date'); return; }
        const time = $('mcTime').value;
        const type = $('mcType').value;
        LS.set('mt_pending_sched_req', { date: picked, time, type });
        box.classList.add('hidden');
        alert('Request prepared: ' + type + ' on ' + picked + ' at ' + time + '. Submit from Request Hub if needed.');
      };
    };
    document.body.appendChild(box);
    paint();
    window.openScheduleMiniCal = () => { box.classList.remove('hidden'); };
  }

  function addMiniCalButton() {
    const host = $('tab-requests-content');
    if (!host || host.querySelector('#mtOpenMiniCal')) return;
    const btn = document.createElement('button');
    btn.id = 'mtOpenMiniCal';
    btn.type = 'button';
    btn.className = 'mt-3 px-4 py-2 rounded-xl text-xs font-bold';
    btn.style.cssText = 'background:var(--acc);color:var(--onacc)';
    btn.textContent = 'Pick date — Schedule / PTO / Half-day';
    btn.onclick = () => window.openScheduleMiniCal && window.openScheduleMiniCal();
    host.insertBefore(btn, host.firstChild);
  }

  /* ===== 9. FONT FORCE ===== */
  function forceFont() {
    const f = localStorage.getItem('mt_font') || 'Inter';
    let st = $('mtFontForce');
    if (!st) {
      st = document.createElement('style');
      st.id = 'mtFontForce';
      document.head.appendChild(st);
    }
    st.textContent = `
      html, body, button, input, select, textarea, .nav-item, h1, h2, h3, p, span, td, th, label {
        font-family: '${f}', system-ui, -apple-system, sans-serif !important;
      }
    `;
    let link = $('mtFontGoogle');
    if (!link) {
      link = document.createElement('link');
      link.id = 'mtFontGoogle';
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    link.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(f).replace(/%20/g, '+') + ':wght@400;500;600;700;800&display=swap';
  }

  function wireFontSelects() {
    forceFont();
    document.querySelectorAll('#setFont, #fontSel, select').forEach((el) => {
      if (el.id !== 'setFont' && el.id !== 'fontSel' && !/font/i.test(el.id || '')) return;
      el.value = localStorage.getItem('mt_font') || el.value;
      el.onchange = () => {
        localStorage.setItem('mt_font', el.value);
        forceFont();
      };
    });
  }

  /* ===== 10. THEME BACKGROUND + UPLOAD ===== */
  function applyThemeBackground() {
    const pack = localStorage.getItem('mt_theme_pack') || 'deep-forest';
    const custom = localStorage.getItem('mt_custom_bg');
    let st = $('mtThemeBg');
    if (!st) {
      st = document.createElement('style');
      st.id = 'mtThemeBg';
      document.head.appendChild(st);
    }
    if (custom) {
      st.textContent = `body, main, #appContainer { background-image: url(${custom}) !important; background-size: cover !important; background-attachment: fixed !important; }
        body::before { content:''; position:fixed; inset:0; background:rgba(255,255,255,0.82); pointer-events:none; z-index:0; }
        #appContainer, main { position:relative; z-index:1; }`;
      return;
    }
    const patterns = {
      flower: `body, main { background-color:#fdf6f9 !important; background-image: radial-gradient(circle at 20px 20px, rgba(212,83,126,0.12) 2px, transparent 0) !important; background-size: 40px 40px !important; }`,
      robot: `body, main { background-color:#0f172a !important; background-image: radial-gradient(circle at 1px 1px, rgba(34,211,238,0.08) 1px, transparent 0) !important; background-size: 22px 22px !important; }`,
      sweets: `body, main { background-color:#faf5ff !important; background-image: radial-gradient(circle at 12px 12px, rgba(192,38,211,0.1) 3px, transparent 0) !important; background-size: 32px 32px !important; }`,
      stars: `body, main { background:#0b1026 !important; background-image: radial-gradient(1.5px 1.5px at 15% 25%, rgba(255,255,255,.45), transparent), radial-gradient(1px 1px at 75% 45%, rgba(255,255,255,.3), transparent) !important; }`,
      cupcake: `body, main { background-color:#fff7ed !important; background-image: radial-gradient(circle at 10px 10px, rgba(219,39,119,0.1) 2px, transparent 0) !important; background-size: 28px 28px !important; }`,
      dog: `body, main { background-color:#faf6f1 !important; background-image: radial-gradient(circle at 8px 8px, rgba(180,83,9,0.08) 2px, transparent 0) !important; background-size: 36px 36px !important; }`,
      dolphin: `body, main { background-color:#f0f9ff !important; background-image: radial-gradient(circle at 20px 8px, rgba(2,132,199,0.1) 2px, transparent 0) !important; background-size: 48px 24px !important; }`
    };
    st.textContent = patterns[pack] || '';
  }

  function injectBgUpload() {
    const host = $('tab-settings-content');
    if (!host || host.querySelector('#mtBgUpload')) return;
    const div = document.createElement('div');
    div.className = 'bg-white rounded-2xl border border-slate-200 p-4 mt-3 shadow-sm';
    div.innerHTML = `
      <h3 class="font-bold text-sm mb-2">Background image</h3>
      <p class="text-[10px] text-slate-500 mb-2">Upload a picture as app background (optional).</p>
      <input type="file" id="mtBgUpload" accept="image/*" class="text-xs">
      <button type="button" id="mtBgClear" class="ml-2 text-xs underline text-slate-500">Clear</button>`;
    host.appendChild(div);
    $('mtBgUpload').onchange = (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        localStorage.setItem('mt_custom_bg', r.result);
        applyThemeBackground();
      };
      r.readAsDataURL(f);
    };
    $('mtBgClear').onclick = () => {
      localStorage.removeItem('mt_custom_bg');
      applyThemeBackground();
    };
  }

  /* ===== HOOKS ===== */
  function onTab(id) {
    setTimeout(() => {
      renameMessenger();
      if (id === 'orgchart') renderOrgHierarchy();
      if (id === 'requests') { injectRequestMiniCal(); addMiniCalButton(); }
      if (id === 'chat') {
        const h = $('tab-chat-content');
        if (h) {
          const t = h.querySelector('h1');
          if (t) t.textContent = 'MyKatalk';
        }
      }
      if (id === 'settings') { wireFontSelects(); injectBgUpload(); }
      if (id === 'ai') enhanceMatt();
      rewireBubbles();
      enhanceMatt();
    }, 100);
  }

  function boot() {
    forceFont();
    applyThemeBackground();
    injectRequestMiniCal();
    rewireBubbles();
    enhanceMatt();
    renameMessenger();

    // Rename Messenger in NAV map if rebuild runs
    const _rb = window.rebuildSidebar;
    if (typeof _rb === 'function' && !window.__mtKatalkNav) {
      window.__mtKatalkNav = true;
      window.rebuildSidebar = function () {
        _rb();
        renameMessenger();
        document.querySelectorAll('aside .nav-item span').forEach((el) => {
          if (el.textContent.trim() === 'Messenger') el.textContent = 'MyKatalk';
        });
      };
    }

    const prev = window.switchTab;
    if (!window.__mtB5Hook) {
      window.__mtB5Hook = true;
      window.switchTab = function (id) {
        if (typeof prev === 'function') prev(id);
        onTab(id);
      };
    }

    document.addEventListener('thryve-theme-pack', () => applyThemeBackground());
    // When pack applied via select
    const _ap = window.applyThemePack;
    if (typeof _ap === 'function') {
      window.applyThemePack = function (id, opts) {
        _ap(id, opts);
        applyThemeBackground();
      };
    }

    console.log('[ThryveOne Batch5] single notif, calendar, MyKatalk, Matt CS, org map, font, BG');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', () => setTimeout(boot, 600));
})();
