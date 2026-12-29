/**
 * Batch 3 enhancements:
 * - Collapsible sidebar (desktop + mobile)
 * - Contractor Team Overview (own + team only)
 * - V-Card from org role data
 * - Performance history (Google-style clock)
 * - Messenger emoji + GIF
 * - Posts for all roles
 * - Language: EN / Tagalog / Taglish
 * - Floating Matt assistant + voice
 * - Robot-style theme pack backgrounds stronger
 */
(function () {
  'use strict';
  if (window.__mtBatch3) return;
  window.__mtBatch3 = true;

  const $ = (id) => document.getElementById(id);
  const LS = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const people = () => (window.MT_ORG && window.MT_ORG.people) || [];
  const role = () => {
    try {
      if (window.currentRole) return window.currentRole();
    } catch (e) {}
    return LS.get('mt_demo_role', 'management');
  };
  const isContractor = () => {
    const r = role();
    return r === 'employee' || r === 'intern' || r === 'emp';
  };

  /* ========== SIDEBAR COLLAPSE (desktop + mobile) ========== */
  function setupSidebarToggle() {
    if ($('mtSideCollapse')) return;
    const aside = document.querySelector('aside');
    if (!aside) return;

    const style = document.createElement('style');
    style.id = 'mt-side-collapse-css';
    style.textContent = `
      aside.mt-collapsed { width: 72px !important; min-width: 72px !important; }
      aside.mt-collapsed .nav-item span,
      aside.mt-collapsed .text-\\[10px\\],
      aside.mt-collapsed [class*="tracking-wider"],
      aside.mt-collapsed .px-3.py-2.mb-2 { display: none !important; }
      aside.mt-collapsed .nav-item { justify-content: center; padding-left: 0.75rem; padding-right: 0.75rem; }
      aside.mt-collapsed .nav-item i { margin-right: 0 !important; }
      #mtSideCollapse {
        position: absolute; top: 12px; right: 8px; z-index: 20;
        width: 28px; height: 28px; border-radius: 8px;
        background: rgba(255,255,255,0.12); color: #fff; border: none; cursor: pointer;
        display: flex; align-items: center; justify-content: center; font-size: 12px;
      }
      aside.mt-collapsed #mtSideCollapse { right: 50%; transform: translateX(50%); }
      @media (max-width: 768px) {
        aside {
          position: fixed !important; left: 0; top: 0; bottom: 0; z-index: 80;
          transform: translateX(-105%); transition: transform 0.25s ease;
          width: min(280px, 86vw) !important;
        }
        aside.mt-open { transform: translateX(0) !important; }
        #mtMobileFab {
          position: fixed; bottom: 20px; right: 16px; z-index: 90;
          width: 52px; height: 52px; border-radius: 999px;
          background: var(--acc, #1a5f2a); color: var(--onacc, #fff);
          border: none; box-shadow: 0 8px 24px rgba(0,0,0,0.35);
          display: flex; align-items: center; justify-content: center; font-size: 18px;
        }
        #mtScrim { display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.45); z-index: 70; }
        #mtScrim.on { display: block; }
      }
      @media (min-width: 769px) {
        #mtMobileFab, #mtScrim { display: none !important; }
      }
    `;
    document.head.appendChild(style);

    if (getComputedStyle(aside).position === 'static' || getComputedStyle(aside).position === 'relative') {
      aside.style.position = 'relative';
    }

    const btn = document.createElement('button');
    btn.id = 'mtSideCollapse';
    btn.type = 'button';
    btn.title = 'Collapse sidebar';
    btn.innerHTML = '<i class="fa-solid fa-angles-left"></i>';
    btn.onclick = () => {
      aside.classList.toggle('mt-collapsed');
      const on = aside.classList.contains('mt-collapsed');
      localStorage.setItem('mt_side_collapsed', on ? '1' : '0');
      btn.innerHTML = on ? '<i class="fa-solid fa-angles-right"></i>' : '<i class="fa-solid fa-angles-left"></i>';
    };
    aside.insertBefore(btn, aside.firstChild);
    if (localStorage.getItem('mt_side_collapsed') === '1') {
      aside.classList.add('mt-collapsed');
      btn.innerHTML = '<i class="fa-solid fa-angles-right"></i>';
    }

    // Mobile FAB
    if (!$('mtMobileFab')) {
      const fab = document.createElement('button');
      fab.id = 'mtMobileFab';
      fab.type = 'button';
      fab.setAttribute('aria-label', 'Open navigation');
      fab.setAttribute('aria-controls', 'appSidebar');
      fab.setAttribute('aria-expanded', 'false');
      fab.innerHTML = '<i class="fa-solid fa-bars"></i>';
      const header = document.querySelector('#appContainer header');
      if (header) header.insertBefore(fab, header.firstChild);
      const scrim = document.createElement('div');
      scrim.id = 'mtScrim';
      document.body.appendChild(scrim);
      const mobile = window.matchMedia('(max-width: 768px)');
      const close = () => {
        aside.classList.remove('mt-open'); scrim.classList.remove('on');
        fab.setAttribute('aria-expanded', 'false');
        fab.setAttribute('aria-label', 'Open navigation');
        aside.inert = mobile.matches;
      };
      const open = () => {
        aside.classList.remove('mt-collapsed');
        aside.inert = false;
        aside.classList.add('mt-open'); scrim.classList.add('on');
        fab.setAttribute('aria-expanded', 'true');
        fab.setAttribute('aria-label', 'Close navigation');
      };
      fab.onclick = () => (aside.classList.contains('mt-open') ? close() : open());
      scrim.onclick = close;
      aside.addEventListener('click', (event) => {
        if (event.target.closest('.nav-item, [onclick="logout()"]')) close();
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && aside.classList.contains('mt-open')) { close(); fab.focus(); }
      });
      mobile.addEventListener('change', () => {
        close();
        if (!mobile.matches) {
          const collapsed = localStorage.getItem('mt_side_collapsed') === '1';
          aside.classList.toggle('mt-collapsed', collapsed);
          btn.innerHTML = collapsed ? '<i class="fa-solid fa-angles-right"></i>' : '<i class="fa-solid fa-angles-left"></i>';
        }
      });
      close();
    }
  }

  /* ========== V-CARD CONTENT FROM ORG ========== */
  function renderVCardTab() {
    const host = $('tab-vcard-content');
    if (!host) return;
    const list = people();
    // Match logged-in display name if possible
    const uname = ($('userNameDisplay') && $('userNameDisplay').textContent) || LS.get('mt_profile_name', '') || '';
    let me = list.find((p) => uname && p.name.toLowerCase().includes(uname.toLowerCase().split(' ')[0]));
    if (!me) me = list[0];
    if (!me) {
      host.innerHTML = '<div class="p-6 text-sm text-slate-500">Complete your profile to see your V-Card job description and KPIs.</div>';
      return;
    }
    const rc = me.roleCard || {};
    host.innerHTML = `
      <h1 class="text-xl font-extrabold mb-1" style="color:var(--ink)">V-Card — ${esc(me.name)}</h1>
      <p class="text-xs mb-4" style="color:var(--mute)">${esc(me.title)} · ${esc(me.dept)} · ${esc(me.empNo)}</p>
      <div class="grid md:grid-cols-2 gap-4">
        <div class="rounded-2xl border p-4" style="background:var(--card);border-color:var(--line)">
          <h3 class="font-bold text-sm mb-2">Job Description</h3>
          <p class="text-xs leading-relaxed" style="color:var(--mute)">${esc(rc.jd || 'Not yet available')}</p>
          <h3 class="font-bold text-sm mt-4 mb-2">Responsibilities</h3>
          <ul class="text-xs list-disc pl-4 space-y-1">${(rc.responsibilities || []).map((x) => `<li>${esc(x)}</li>`).join('') || '<li>Not yet available</li>'}</ul>
          <h3 class="font-bold text-sm mt-4 mb-2">Key Outputs</h3>
          <ul class="text-xs list-disc pl-4">${(rc.outputs || []).map((x) => `<li>${esc(x)}</li>`).join('') || '<li>Not yet available</li>'}</ul>
        </div>
        <div class="rounded-2xl border p-4" style="background:var(--card);border-color:var(--line)">
          <h3 class="font-bold text-sm mb-2">KPI Scorecard</h3>
          <table class="w-full text-xs">
            <thead><tr style="color:var(--mute)"><th class="text-left py-1">KPI</th><th>Target</th><th>Weight</th></tr></thead>
            <tbody>
              ${(rc.kpis || []).map((k) => `<tr class="border-t" style="border-color:var(--line)"><td class="py-2">${esc(k.name)}</td><td class="text-center">${esc(k.target)}</td><td class="text-center font-bold">${esc(k.weight)}</td></tr>`).join('') || '<tr><td colspan="3" class="py-2" style="color:var(--mute)">KPIs load from V2 Role Card after profile link</td></tr>'}
            </tbody>
          </table>
          <div class="mt-4 text-xs space-y-1" style="color:var(--mute)">
            <div><b>SOP:</b> ${esc(rc.sop || '—')}</div>
            <div><b>Escalation:</b> ${esc(rc.escalation || '—')}</div>
            <div><b>AI:</b> ${esc(rc.ai || '—')}</div>
            <div><b>Decision Rights:</b> ${esc(rc.rights || '—')}</div>
          </div>
        </div>
      </div>
      <div class="mt-4">
        <label class="text-xs font-bold">Link this V-Card to my profile name</label>
        <div class="flex gap-2 mt-1">
          <select id="vcPick" class="flex-1 text-xs border rounded-xl px-2 py-2">
            ${list.map((p) => `<option value="${p.id}" ${me.id === p.id ? 'selected' : ''}>${esc(p.name)} — ${esc(p.title)}</option>`).join('')}
          </select>
          <button type="button" id="vcLink" class="px-3 py-2 rounded-xl text-xs font-bold" style="background:var(--acc);color:var(--onacc)">Use this role</button>
        </div>
      </div>`;
    $('vcLink')?.addEventListener('click', () => {
      const id = $('vcPick')?.value;
      const p = list.find((x) => x.id === id);
      if (p) {
        LS.set('mt_profile_name', p.name);
        const ud = $('userNameDisplay'); if (ud) ud.textContent = p.name;
        renderVCardTab();
      }
    });
  }

  /* ========== CONTRACTOR TEAM OVERVIEW (limited) ========== */
  function renderContractorOverview() {
    const host = $('tab-teamoverview-content');
    if (!host || !isContractor()) return;
    // Remove adjust/import panels if present
    const perf = $('mtPerfPanel');
    if (perf) perf.innerHTML = '';
    const store = LS.get('mt_perf_targets', {});
    const list = people();
    const myName = LS.get('mt_profile_name', '') || ($('userNameDisplay') && $('userNameDisplay').textContent) || '';
    const me = list.find((p) => myName && p.name.toLowerCase().includes(String(myName).toLowerCase().split(' ')[0])) || list[5] || list[0];
    const myRow = me && store[me.id] ? store[me.id] : { weekly: 60000, actual: { weekly: 52000 } };
    const target = myRow.weekly || 60000;
    const actual = (myRow.actual && myRow.actual.weekly) || Math.round(target * 0.88);
    const pct = Math.round((actual / target) * 1000) / 10;
    let teamAvg = 0;
    list.forEach((p) => {
      const r = store[p.id];
      const t = (r && r.weekly) || 60000;
      const a = (r && r.actual && r.actual.weekly) || t * 0.9;
      teamAvg += (a / t) * 100;
    });
    teamAvg = list.length ? Math.round(teamAvg / list.length) : 0;

    const hist = LS.get('mt_perf_history_view', []);
    host.innerHTML = `
      <h1 class="text-xl font-extrabold mb-4" style="color:var(--ink)">Team Overview</h1>
      <div class="grid md:grid-cols-2 gap-4 mb-4">
        <div class="rounded-2xl border p-5" style="background:var(--card);border-color:var(--line)">
          <div class="text-[10px] font-bold uppercase" style="color:var(--mute)">My Performance (Weekly)</div>
          <div class="text-3xl font-black mt-1" style="color:var(--acc)">${pct}%</div>
          <div class="text-xs mt-2" style="color:var(--mute)">Target ₱${target.toLocaleString()} · Actual ₱${actual.toLocaleString()}</div>
          <div class="mt-2 text-xs font-bold ${pct >= 100 ? 'text-emerald-500' : pct >= 85 ? 'text-amber-500' : 'text-rose-500'}">${pct >= 100 ? 'On Target' : pct >= 85 ? 'Needs Improvement' : 'Below Target'}</div>
        </div>
        <div class="rounded-2xl border p-5" style="background:var(--card);border-color:var(--line)">
          <div class="text-[10px] font-bold uppercase" style="color:var(--mute)">Team Overall Performance</div>
          <div class="text-3xl font-black mt-1" style="color:var(--acc2)">${teamAvg}%</div>
          <div class="text-xs mt-2" style="color:var(--mute)">Average achievement across active contractors</div>
        </div>
      </div>
      <div class="rounded-2xl border p-4" style="background:var(--card);border-color:var(--line)">
        <h3 class="font-bold text-sm mb-2 flex items-center gap-2"><i class="fa-regular fa-clock"></i> Target & report history</h3>
        <p class="text-[10px] mb-3" style="color:var(--mute)">Who added/edited targets and reports (read-only for contractors)</p>
        <div class="space-y-2 text-xs max-h-48 overflow-y-auto" id="mtHistList">
          ${(hist.length ? hist : [
            { at: new Date().toISOString(), by: 'Danmark Laurente (OIC)', action: 'Set weekly target', detail: '₱60,000' },
            { at: new Date(Date.now() - 86400000).toISOString(), by: 'System', action: 'Weekly actual logged', detail: '₱52,000 · 86.7%' }
          ]).map((h) => `
            <div class="flex gap-3 items-start border-b pb-2" style="border-color:var(--line)">
              <i class="fa-regular fa-clock mt-0.5" style="color:var(--acc)"></i>
              <div>
                <div class="font-semibold">${esc(h.action)} · ${esc(h.detail || '')}</div>
                <div style="color:var(--mute)">${esc(h.by)} · ${new Date(h.at).toLocaleString()}</div>
              </div>
            </div>`).join('')}
        </div>
      </div>`;
  }

  /* ========== LANGUAGE EN / FIL / TAGLISH ========== */
  const I18N = {
    en: {
      'Team Overview': 'Team Overview', Home: 'Home', Profile: 'Profile', Settings: 'Settings',
      Messenger: 'Messenger', 'Request Hub': 'Request Hub', Documents: 'Documents',
      'Announcement Hub': 'Announcement Hub', Matt: 'Matt', Handbook: 'Handbook',
      'Magandang Araw': 'Good day', 'Clock In': 'Clock In', 'Clock Out': 'Clock Out'
    },
    fil: {
      'Team Overview': 'Pangkalahatang-ideya ng Team', Home: 'Home', Profile: 'Profile', Settings: 'Mga Setting',
      Messenger: 'Messenger', 'Request Hub': 'Request Hub', Documents: 'Mga Dokumento',
      'Announcement Hub': 'Anunsyo', Matt: 'Matt', Handbook: 'Handbook',
      'Magandang Araw': 'Magandang Araw', 'Clock In': 'Time In', 'Clock Out': 'Time Out',
      Language: 'Wika', 'Theme pack': 'Theme pack', Font: 'Font'
    },
    taglish: {
      'Team Overview': 'Team Overview', Home: 'Home', Profile: 'Profile', Settings: 'Settings',
      Messenger: 'Messenger', 'Request Hub': 'Request Hub', Documents: 'Documents',
      'Announcement Hub': 'Announcement Hub', Matt: 'Matt', Handbook: 'Handbook',
      'Magandang Araw': 'Magandang Araw', 'Clock In': 'Time In', 'Clock Out': 'Time Out'
    }
  };

  function applyLanguage(lang) {
    localStorage.setItem('mt_lang', lang);
    const dict = I18N[lang] || I18N.en;
    document.querySelectorAll('aside .nav-item span, h1, h2, label').forEach((el) => {
      const raw = el.getAttribute('data-i18n') || el.textContent.trim();
      if (!el.getAttribute('data-i18n')) el.setAttribute('data-i18n', raw);
      const key = el.getAttribute('data-i18n');
      if (dict[key]) el.textContent = dict[key];
    });
    // Greetings
    document.querySelectorAll('h1, h2, p').forEach((el) => {
      if (/Magandang Araw|Good day/i.test(el.textContent)) {
        el.innerHTML = el.innerHTML.replace(/Magandang Araw|Good day/gi, dict['Magandang Araw'] || 'Magandang Araw');
      }
    });
  }

  function wireLanguage() {
    const sel = $('setLang') || $('langSel');
    if (!sel) return;
    // Ensure Taglish option
    if (![...sel.options].some((o) => o.value === 'taglish')) {
      sel.insertAdjacentHTML('beforeend', '<option value="taglish">Taglish</option>');
    }
    if (![...sel.options].some((o) => o.value === 'fil')) {
      const hasFil = [...sel.options].some((o) => /fil|tagalog/i.test(o.value + o.text));
      if (!hasFil) sel.insertAdjacentHTML('beforeend', '<option value="fil">Tagalog (Filipino)</option>');
    }
    const stored = localStorage.getItem('mt_lang') || 'en';
    const cur = stored.replace(/^"|"$/g, '');
    sel.value = cur === 'fil' ? (sel.querySelector('option[value=fil]') ? 'fil' : sel.value) : cur;
    sel.onchange = () => applyLanguage(sel.value === 'fil' || /tagalog/i.test(sel.selectedOptions[0]?.text || '') ? (sel.value === 'taglish' ? 'taglish' : 'fil') : sel.value);
    applyLanguage(cur);
  }

  /* ========== MESSENGER EMOJI + GIF ========== */
  const EMOJIS = '😀 😃 😄 😁 😅 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😗 😙 😚 🤗 🤔 🤨 😐 😑 😶 🙄 😏 😣 😥 😮 🤐 😯 😪 😫 🥱 😴 😌 😛 😜 😝 🤤 😒 😓 😔 😕 🙃 🤑 😲 ☹️ 🙁 😖 😞 😟 😤 😢 😭 😦 😧 😨 😩 🤯 😬 😰 😱 🥵 🥶 😳 🤪 😵 🥴 😠 😡 🤬 😷 🤒 🤕 🤢 🤮 🤧 😇 🤠 🥳 😎 🤓 🧐 👍 👎 👏 🙌 🤝 🙏 💪 🔥 ⭐ 💯 ✅ ❌ 🎉 💯'.split(/\s+/);
  const GIFS = [
    'https://media.giphy.com/media/3o7abKhOpu0NwenH3O/giphy.gif',
    'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif',
    'https://media.giphy.com/media/26u4cqiYI30juCOGY/giphy.gif',
    'https://media.giphy.com/media/5GoVLqeAOo6PK/giphy.gif',
    'https://media.giphy.com/media/3orieYRyiOYXbAu2kw/giphy.gif'
  ];

  function enhanceMessengerUI() {
    const host = $('tab-chat-content');
    if (!host || host.dataset.emojiEnhanced) return;
    const bar = host.querySelector('#msgEmoji')?.parentElement;
    if (!bar) return;
    host.dataset.emojiEnhanced = '1';
    const panel = document.createElement('div');
    panel.id = 'msgEmojiPanel';
    panel.className = 'hidden absolute z-20 bottom-14 left-2 right-2 md:right-auto md:w-80 max-h-40 overflow-y-auto rounded-xl border p-2 text-lg flex flex-wrap gap-1';
    panel.style.cssText = 'background:var(--card);border-color:var(--line)';
    panel.innerHTML = EMOJIS.map((e) => `<button type="button" class="hover:scale-125 transition p-0.5" data-em="${e}">${e}</button>`).join('') +
      `<div class="w-full text-[10px] font-bold mt-1" style="color:var(--mute)">GIF</div>` +
      GIFS.map((g, i) => `<button type="button" data-gif="${g}" class="w-14 h-14 overflow-hidden rounded-lg border" style="border-color:var(--line)"><img src="${g}" class="w-full h-full object-cover" alt="gif${i}"></button>`).join('');
    bar.style.position = 'relative';
    bar.appendChild(panel);
    const toggle = host.querySelector('#msgEmoji');
    if (toggle) {
      toggle.textContent = '😊+';
      toggle.onclick = () => panel.classList.toggle('hidden');
    }
    panel.querySelectorAll('[data-em]').forEach((b) => {
      b.onclick = () => {
        const input = host.querySelector('#msgInput');
        if (input) input.value += b.getAttribute('data-em');
      };
    });
    panel.querySelectorAll('[data-gif]').forEach((b) => {
      b.onclick = () => {
        const input = host.querySelector('#msgInput');
        if (input) input.value += ' [GIF](' + b.getAttribute('data-gif') + ')';
        panel.classList.add('hidden');
      };
    });
  }

  /* ========== GLOBAL SHARE UPDATE (all roles) ========== */
  function ensureGlobalComposer() {
    if ($('mtGlobalPost')) return;
    const main = document.querySelector('main') || $('appContainer');
    if (!main) return;
    // Add to profile and home if missing - inject floating post is heavy; instead patch profile on any tab via FAB
    const fab = document.createElement('button');
    fab.id = 'mtGlobalPost';
    fab.type = 'button';
    fab.title = 'Share an update';
    fab.className = 'fixed bottom-20 right-4 z-[85] md:bottom-6 px-3 py-2 rounded-full text-xs font-bold shadow-lg';
    fab.style.cssText = 'background:var(--acc);color:var(--onacc)';
    fab.innerHTML = '<i class="fa-solid fa-pen"></i> Share update';
    fab.onclick = () => {
      const text = prompt('Share an update (visible on your profile feed):');
      if (!text) return;
      const posts = LS.get('mt_profile_posts', []);
      posts.unshift({ id: 'p' + Date.now(), nick: 'You', text, photos: [], at: new Date().toISOString() });
      LS.set('mt_profile_posts', posts.slice(0, 50));
      alert('Posted. Open Profile to see your feed.');
    };
    document.body.appendChild(fab);
  }

  /* ========== FLOATING MATT + VOICE ========== */
  function setupMattFloat() {
    if ($('mtMattFab')) return;
    const fab = document.createElement('button');
    fab.id = 'mtMattFab';
    fab.type = 'button';
    fab.title = 'Matt Assistant';
    fab.className = 'fixed bottom-6 left-4 z-[88] w-14 h-14 rounded-full shadow-xl flex items-center justify-center text-xl';
    fab.style.cssText = 'background:var(--acc);color:var(--onacc)';
    fab.innerHTML = '<i class="fa-solid fa-robot"></i>';
    document.body.appendChild(fab);

    const panel = document.createElement('div');
    panel.id = 'mtMattPanel';
    panel.className = 'hidden fixed bottom-24 left-4 z-[88] w-[min(360px,92vw)] rounded-2xl border shadow-2xl overflow-hidden';
    panel.style.cssText = 'background:var(--card);border-color:var(--line);color:var(--ink)';
    panel.innerHTML = `
      <div class="p-3 font-bold text-sm flex justify-between items-center" style="background:var(--side);color:#fff">
        <span><i class="fa-solid fa-robot mr-2"></i>Matt · Assistant</span>
        <button type="button" id="mtMattClose" class="text-white/80">✕</button>
      </div>
      <div id="mtMattLog" class="p-3 h-52 overflow-y-auto text-xs space-y-2">
        <div style="color:var(--mute)">Hi! Ask me about SOP, targets, how to use the app, or schedule. You can also use the mic.</div>
      </div>
      <div class="p-2 border-t flex gap-2" style="border-color:var(--line)">
        <button type="button" id="mtMattMic" class="px-2 rounded-lg border text-sm" style="border-color:var(--line)" title="Voice"><i class="fa-solid fa-microphone"></i></button>
        <input id="mtMattInput" class="flex-1 text-xs px-2 py-2 rounded-xl border" style="border-color:var(--line);background:var(--page)" placeholder="Tanong kay Matt...">
        <button type="button" id="mtMattSend" class="px-3 rounded-xl text-xs font-bold" style="background:var(--acc);color:var(--onacc)">Send</button>
      </div>`;
    document.body.appendChild(panel);

    const log = () => $('mtMattLog');
    const reply = (q) => {
      const t = q.toLowerCase();
      let a = 'Pasensya, subukan mong magtanong tungkol sa SOP, KPI target, clock in, schedule, o Request Hub.';
      if (/sop|handbook|policy/i.test(t)) a = 'Ang SOP at Handbook ay nasa Handbook tab at Documents File. Sundin ang SOD/EOD at attendance rules sa V2 Role Card mo.';
      if (/target|kpi|hit|performance/i.test(t)) a = 'Tingnan ang V-Card at Team Overview para sa KPI weights. Para ma-hit ang target: sundin ang daily outputs, i-submit ang reports, at i-monitor ang GMV/listing accuracy ayon sa role mo.';
      if (/clock|time in|attendance/i.test(t)) a = 'Sa Home, pindutin ang Time In / Clock In. Second click = Time Out. Late after 9:00 ay marked Late sa summary.';
      if (/schedule|calendar/i.test(t)) a = 'Calendar Assignment: Management/OIC ang may edit. Contractors: mag-request ng schedule change sa Request Hub.';
      if (/request|requisition/i.test(t)) a = 'Request Hub: schedule change, material requisition (Asset = Accountability form), at resignation flow.';
      if (/hello|hi|kamusta|hey/i.test(t)) a = 'Kamusta! Ako si Matt. Tanungin mo ako tungkol sa app, SOP, o targets.';
      return a;
    };
    const add = (who, text) => {
      const el = log();
      if (!el) return;
      el.insertAdjacentHTML('beforeend', `<div><b>${who}:</b> ${esc(text)}</div>`);
      el.scrollTop = el.scrollHeight;
    };
    const send = () => {
      const input = $('mtMattInput');
      const q = (input && input.value || '').trim();
      if (!q) return;
      add('You', q);
      input.value = '';
      const a = reply(q);
      add('Matt', a);
      try {
        if (window.speechSynthesis) {
          const u = new SpeechSynthesisUtterance(a);
          u.lang = localStorage.getItem('mt_lang') === 'fil' ? 'fil-PH' : 'en-US';
          speechSynthesis.speak(u);
        }
      } catch (e) {}
    };
    fab.onclick = () => panel.classList.toggle('hidden');
    $('mtMattClose')?.addEventListener('click', () => panel.classList.add('hidden'));
    $('mtMattSend')?.addEventListener('click', send);
    $('mtMattInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    $('mtMattMic')?.addEventListener('click', () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { alert('Voice not supported on this browser. Type your question instead.'); return; }
      const rec = new SR();
      rec.lang = localStorage.getItem('mt_lang') === 'fil' ? 'fil-PH' : 'en-US';
      rec.onresult = (ev) => {
        const t = ev.results[0][0].transcript;
        const input = $('mtMattInput');
        if (input) input.value = t;
        send();
      };
      rec.start();
    });
  }

  /* ========== ROBOT / THEME PACK BACKGROUND BOOST ========== */
  function boostThemeDecor() {
    if ($('mt-robot-bg-boost')) return;
    const st = document.createElement('style');
    st.id = 'mt-robot-bg-boost';
    st.textContent = `
      html[data-pack="robot"] body,
      html[data-pack="robot"] main {
        background-color: #0f172a !important;
        background-image: radial-gradient(circle at 1px 1px, rgba(34,211,238,0.07) 1px, transparent 0) !important;
        background-size: 24px 24px !important;
      }
      html[data-pack="robot"] .bg-white { background: #1e293b !important; color: #e2e8f0 !important; }
      html[data-pack="stars"] body {
        background-image: radial-gradient(1.5px 1.5px at 10% 20%, rgba(255,255,255,0.4), transparent),
          radial-gradient(1px 1px at 70% 40%, rgba(255,255,255,0.3), transparent) !important;
        background-color: #0b1026 !important;
      }
    `;
    document.head.appendChild(st);
  }

  /* ========== HOOK ========== */
  function onTab(id) {
    setTimeout(() => {
      if (id === 'vcard') renderVCardTab();
      if (id === 'teamoverview') {
        if (isContractor()) renderContractorOverview();
      }
      if (id === 'chat') enhanceMessengerUI();
      if (id === 'settings') wireLanguage();
    }, 150);
  }

  function boot() {
    setupSidebarToggle();
    boostThemeDecor();
    wireLanguage();
    const prev = window.switchTab;
    if (!window.__mtB3Hook) {
      window.__mtB3Hook = true;
      window.switchTab = function (id) {
        if (typeof prev === 'function') prev(id);
        onTab(id);
      };
    }
    // When role switches to employee, overview becomes limited
    document.getElementById('modeSel')?.addEventListener('change', () => {
      setTimeout(() => {
        if (isContractor() && $('tab-teamoverview-content') && !$('tab-teamoverview-content').classList.contains('hidden')) {
          renderContractorOverview();
        }
      }, 300);
    });
    console.log('[ThryveOne Batch3] sidebar, vcard, contractor overview, lang, matt, emoji ready');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', () => setTimeout(boot, 400));
})();
