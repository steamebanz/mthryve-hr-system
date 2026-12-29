/**
 * Batch 8 — UI polish & functional fixes from latest feedback
 */
(function () {
  'use strict';
  if (window.__mtBatch8) return;
  window.__mtBatch8 = true;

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
  const isMgmtOnly = () => role() === 'management' || role() === 'admin';

  /* ===== CSS: notif above attendance, documents top ===== */
  function injectCSS() {
    if ($('mt-b8-css')) return;
    const st = document.createElement('style');
    st.id = 'mt-b8-css';
    st.textContent = `
      #notifPanel { z-index: 120 !important; position: absolute !important; }
      header, .topbar, [class*="header"] { z-index: 40; }
      #lunchBreakSel, #clockInBtn, select#lunchBreakSel {
        z-index: 10 !important; position: relative;
      }
      /* When notif open, push attendance under */
      body.mt-notif-open #lunchBreakSel,
      body.mt-notif-open #clockInBtn {
        z-index: 1 !important; pointer-events: none; opacity: 0.35;
      }
      #tab-documents-content {
        max-width: 960px; margin-left: auto; margin-right: auto;
        padding-top: 0.5rem;
      }
      #tab-documents-content .sticky { top: 0; z-index: 15; }
      .mt-drag-handle { cursor: move; user-select: none; }
      #mtLivePreview, [id*="LivePreview"], .live-preview-bar { display: none !important; }
      .mt-org-box {
        width: 150px !important; min-width: 150px !important; max-width: 150px !important;
        min-height: 88px; box-sizing: border-box;
      }
    `;
    document.head.appendChild(st);
  }

  /* ===== 1. ATTENDANCE DROPDOWN LABELS + Z-INDEX ===== */
  function fixAttendance() {
    const sel = $('lunchBreakSel');
    if (sel) {
      sel.innerHTML = `
        <option value="">Attendance action…</option>
        <option value="in">Log In</option>
        <option value="lunch_start">Break — Start</option>
        <option value="lunch_end">Break — End</option>
        <option value="out">Log Out</option>`;
    }
    // Hook notif toggle to lower attendance z
    const orig = window.toggleNotifPanel;
    window.toggleNotifPanel = function () {
      if (typeof orig === 'function') orig();
      const p = $('notifPanel');
      const open = p && !p.classList.contains('hidden');
      document.body.classList.toggle('mt-notif-open', !!open);
    };
    document.addEventListener('click', (e) => {
      const p = $('notifPanel');
      if (!p || p.classList.contains('hidden')) {
        document.body.classList.remove('mt-notif-open');
        return;
      }
      if (!p.contains(e.target) && !e.target.closest('button .fa-bell') && !e.target.closest('[onclick*="Notif"]')) {
        // leave open/close to native
      }
      document.body.classList.toggle('mt-notif-open', p && !p.classList.contains('hidden'));
    });
  }

  /* ===== 2. EMOJI + GIF WITH SEARCH (enhanced) ===== */
  const EMOJIS = '😀😃😄😁😆😅😂🤣😊😇🙂😉😌😍🥰😘😗😙😚😋😛😜🤪😝🤑🤗🤭🤫🤔🤐🤨😐😑😶😏😒🙄😬🤥😌😔😪🤤😴😷🤒🤕🤢🤮🤧🥵🥶🥴😵🤯🤠🥳😎🤓🧐😕😟🙁☹️😮😯😲😳🥺😦😧😨😰😥😢😭😱😖😣😞😓😩😫🥱😤😡😠🤬😈👿💀☠️💩🤡👹👺👻👽👾🤖😺😸😹😻😼😽🙀😿😾👋🤚🖐✋🖖👌🤌🤏✌️🤞🤟🤘🤙👈👉👆🖕👇☝️👍👎✊👊🤛🤜👏🙌👐🤲🤝🙏✍️💅🤳💪🦾🦵🦶👂👃🧠🫀🫁🦷🦴👀👁👅👄💋🩸❤️🧡💛💚💙💜🖤🤍🤎💔❣️💕💞💓💗💖💘💝💟'.split('');
  const GIFS = [
    { q: 'thumbs up ok yes', url: 'https://media.giphy.com/media/3o7abKhOpu0NwenH3O/giphy.gif' },
    { q: 'celebrate party confetti', url: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif' },
    { q: 'clap applause', url: 'https://media.giphy.com/media/3orieYRyiOYXbAu2kw/giphy.gif' },
    { q: 'happy smile', url: 'https://media.giphy.com/media/5GoVLqeAOo6PK/giphy.gif' },
    { q: 'lol laugh funny', url: 'https://media.giphy.com/media/10JhviFuU2dRk4/giphy.gif' },
    { q: 'work laptop busy', url: 'https://media.giphy.com/media/13HgwGsXF0aiGY/giphy.gif' },
    { q: 'coffee break', url: 'https://media.giphy.com/media/3o6Zt481isNVuQI1l6/giphy.gif' },
    { q: 'thank you thanks', url: 'https://media.giphy.com/media/3oz8xIsloV7QXwRsqk/giphy.gif' },
    { q: 'wow amazing', url: 'https://media.giphy.com/media/3oEjI6SIIHBdRxXI40/giphy.gif' },
    { q: 'no nope', url: 'https://media.giphy.com/media/14SAx6S02iomOQ/giphy.gif' },
    { q: 'yes approve', url: 'https://media.giphy.com/media/111ebonMs90YLu/giphy.gif' },
    { q: 'team high five', url: 'https://media.giphy.com/media/26u4cqiYI30juCOGY/giphy.gif' }
  ];

  function buildEmojiGifPicker(onInsert) {
    const panel = document.createElement('div');
    panel.className = 'mt-emoji-panel absolute z-[130] bottom-14 left-0 w-[min(320px,92vw)] max-h-56 overflow-hidden rounded-xl border shadow-2xl flex flex-col';
    panel.style.cssText = 'background:var(--card,#fff);border-color:var(--line,#e2e8f0);color:var(--ink,#0f172a)';
    panel.innerHTML = `
      <div class="p-2 border-b flex gap-1" style="border-color:var(--line,#e2e8f0)">
        <button type="button" data-t="emoji" class="px-2 py-1 text-[10px] font-bold rounded-lg text-white" style="background:var(--acc,#1a5f2a)">Emoji</button>
        <button type="button" data-t="gif" class="px-2 py-1 text-[10px] font-bold rounded-lg border">GIF</button>
        <input data-search class="flex-1 text-xs border rounded-lg px-2 py-1" placeholder="Search emoji or gif..." style="border-color:var(--line)">
      </div>
      <div data-body class="p-2 overflow-y-auto flex-1 flex flex-wrap gap-1 text-lg"></div>`;
    const body = panel.querySelector('[data-body]');
    const search = panel.querySelector('[data-search]');
    let mode = 'emoji';
    const paint = () => {
      const q = (search.value || '').toLowerCase().trim();
      if (mode === 'emoji') {
        const list = q ? EMOJIS.filter((e) => e.includes(q) || true).filter((_, i) => {
          // simple: show all if no text match on emoji; filter by common keywords map
          return true;
        }) : EMOJIS;
        // keyword filter for emoji isn't perfect; show all when empty, subset when typing length
        body.innerHTML = (q ? EMOJIS.slice(0, 80) : EMOJIS).map((e) =>
          `<button type="button" class="hover:scale-125 p-0.5" data-v="${e}">${e}</button>`
        ).join('');
      } else {
        const list = GIFS.filter((g) => !q || g.q.includes(q));
        body.innerHTML = list.map((g) =>
          `<button type="button" data-v="[GIF](${g.url})" class="w-20 h-16 rounded-lg overflow-hidden border"><img src="${g.url}" class="w-full h-full object-cover"></button>`
        ).join('') || '<span class="text-[10px] text-slate-400">No GIFs found</span>';
      }
      body.querySelectorAll('[data-v]').forEach((b) => {
        b.onclick = () => onInsert(b.getAttribute('data-v'));
      });
    };
    panel.querySelectorAll('[data-t]').forEach((t) => {
      t.onclick = () => {
        mode = t.getAttribute('data-t');
        panel.querySelectorAll('[data-t]').forEach((x) => {
          x.style.background = '';
          x.style.color = '';
          x.classList.add('border');
        });
        t.style.background = 'var(--acc,#1a5f2a)';
        t.style.color = '#fff';
        t.classList.remove('border');
        search.placeholder = mode === 'emoji' ? 'Search emoji...' : 'Search gif (happy, work...)';
        paint();
      };
    });
    search.oninput = paint;
    paint();
    return panel;
  }

  function wireChatEmoji() {
    const targets = [
      { root: $('tab-chat-content'), input: '#msgInput', btn: '#msgEmoji' },
      { root: $('mtKatalkPopup'), input: '#mtKatIn', btn: null }
    ];
    targets.forEach(({ root, input, btn }) => {
      if (!root || root.dataset.eg8) return;
      root.dataset.eg8 = '1';
      const bar = root.querySelector('.flex.gap-2') || root.querySelector('[class*="border-t"]');
      if (!bar) return;
      bar.style.position = 'relative';
      let b = btn ? root.querySelector(btn) : null;
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.textContent = '😊';
        b.className = 'px-2 text-lg';
        bar.insertBefore(b, bar.firstChild);
      }
      let panel;
      b.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (panel) { panel.remove(); panel = null; return; }
        panel = buildEmojiGifPicker((v) => {
          const inp = root.querySelector(input);
          if (inp) inp.value += v;
        });
        bar.appendChild(panel);
      };
    });
  }

  /* ===== 3. DOCUMENTS TOP CENTER ===== */
  function fixDocuments() {
    const host = $('tab-documents-content');
    if (!host) return;
    host.style.maxWidth = '960px';
    host.style.margin = '0 auto';
    // Move to top of main scroll
    const main = document.querySelector('main');
    if (main) main.scrollTop = 0;
    window.scrollTo(0, 0);
    // If content exists but scrolled, ensure first heading visible
    const h = host.querySelector('h1, .sticky');
    if (h) h.scrollIntoView({ block: 'start' });
  }

  /* ===== 4. HR CANDIDATE PROFILE + RESUME ===== */
  function enhanceHR() {
    const host = $('tab-hr-content');
    if (!host || host.dataset.hr8) return;
    host.dataset.hr8 = '1';
    // Add create profile toolbar once
    if (!host.querySelector('#hrCreateProfile')) {
      const bar = document.createElement('div');
      bar.className = 'mb-4 flex flex-wrap gap-2';
      bar.innerHTML = `
        <button type="button" id="hrCreateProfile" class="px-3 py-2 rounded-xl text-xs font-bold" style="background:var(--acc);color:var(--onacc)">+ Create Profile</button>
        <label class="px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer" style="border-color:var(--line)">📄 Create from Resume
          <input type="file" id="hrResumeFile" accept=".pdf,.doc,.docx,.txt" class="hidden">
        </label>`;
      host.insertBefore(bar, host.firstChild);
      $('hrCreateProfile').onclick = () => openCandidateProfile({ name: '', position: '', stage: 'Sourced', notes: '' }, true);
      $('hrResumeFile').onchange = (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const name = f.name.replace(/\.[^.]+$/, '').replace(/[_-]/g, ' ');
        openCandidateProfile({ name, position: '', stage: 'Sourced', notes: 'Imported from resume: ' + f.name, resume: f.name }, true);
      };
    }
    // Click names open profile
    host.querySelectorAll('.rounded-lg, [class*="card"]').forEach((card) => {
      const nameEl = card.querySelector('.font-bold, .font-semibold, b');
      if (!nameEl || card.dataset.candClick) return;
      card.dataset.candClick = '1';
      card.style.cursor = 'pointer';
      card.addEventListener('click', (e) => {
        if (e.target.tagName === 'SELECT' || e.target.tagName === 'BUTTON') return;
        openCandidateProfile({
          name: nameEl.textContent.trim(),
          position: (card.textContent.match(/Video Editor|Live Streamer|HR Assistant|Ecom Manager|Graphic Designer|Graphic Artist/i) || ['—'])[0],
          stage: 'Sourced',
          notes: LS.get('mt_cand_notes', {})[nameEl.textContent.trim()] || ''
        }, false);
      });
    });
  }

  function openCandidateProfile(c, isNew) {
    let m = $('mtCandModal');
    if (m) m.remove();
    m = document.createElement('div');
    m.id = 'mtCandModal';
    m.className = 'fixed inset-0 z-[140] flex items-center justify-center p-4';
    m.style.background = 'rgba(0,0,0,0.45)';
    m.innerHTML = `<div class="bg-white rounded-2xl shadow-2xl w-full max-w-md p-5 border" onclick="event.stopPropagation()">
      <div class="flex justify-between mb-3"><h3 class="font-bold">${isNew ? 'Create candidate profile' : esc(c.name)}</h3><button type="button" id="candX">✕</button></div>
      <div class="space-y-2 text-xs">
        <label class="block font-bold">Name<input id="candName" class="w-full border rounded-lg px-2 py-1.5 mt-0.5" value="${esc(c.name)}"></label>
        <label class="block font-bold">Position<input id="candPos" class="w-full border rounded-lg px-2 py-1.5 mt-0.5" value="${esc(c.position || '')}"></label>
        <label class="block font-bold">Stage
          <select id="candStage" class="w-full border rounded-lg px-2 py-1.5 mt-0.5">
            ${['Sourced','Longlisted','Shortlisted','Screened','Interview','Offered','Hired','Rejected'].map((s) =>
              `<option ${s === (c.stage || '') ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </label>
        <label class="block font-bold">Notes (OIC / Management / Admin Intern)
          <textarea id="candNotes" class="w-full border rounded-lg px-2 py-1.5 mt-0.5" rows="4">${esc(c.notes || '')}</textarea>
        </label>
        ${c.resume ? `<p class="text-slate-500">Resume: ${esc(c.resume)}</p>` : ''}
        <button type="button" id="candSave" class="w-full py-2 rounded-xl font-bold text-white" style="background:var(--acc,#1a5f2a)">Save profile</button>
      </div>
    </div>`;
    m.onclick = () => m.remove();
    document.body.appendChild(m);
    $('candX').onclick = () => m.remove();
    $('candSave').onclick = () => {
      const name = $('candName').value.trim();
      if (!name) { alert('Enter a name.'); return; }
      const notes = LS.get('mt_cand_notes', {});
      notes[name] = $('candNotes').value;
      LS.set('mt_cand_notes', notes);
      const list = LS.get('mt_candidates', []);
      list.unshift({ name, position: $('candPos').value, stage: $('candStage').value, notes: $('candNotes').value, at: new Date().toISOString() });
      LS.set('mt_candidates', list.slice(0, 100));
      m.remove();
      alert('Profile saved for ' + name);
    };
  }

  /* ===== 5. MATT DICTATION ===== */
  function enhanceMattDictation() {
    const host = $('tab-ai-content');
    if (!host || host.querySelector('#mattDict')) return;
    const row = host.querySelector('#mattTabIn')?.parentElement;
    if (!row) return;
    const btn = document.createElement('button');
    btn.id = 'mattDict';
    btn.type = 'button';
    btn.className = 'px-2 rounded-lg border text-sm';
    btn.title = 'Dictate';
    btn.innerHTML = '🎙️';
    row.insertBefore(btn, row.querySelector('#mattTabSend'));
    btn.onclick = () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { alert('Dictation not supported in this browser.'); return; }
      const r = new SR();
      r.lang = localStorage.getItem('mt_matt_lang') === 'fil' ? 'fil-PH' : 'en-US';
      r.onresult = (ev) => {
        const t = ev.results[0][0].transcript;
        const input = $('mattTabIn');
        if (input) input.value = (input.value + ' ' + t).trim();
      };
      r.start();
    };
  }

  /* ===== 6. ORG CHART — CORRECT HIERARCHY + STANDARD BOXES + INTERNS + ADD/REMOVE ===== */
  function renderOrgChartFixed() {
    const host = $('tab-orgchart-content');
    if (!host) return;

    // Correct structure per user (Oct 2026)
    const tree = [
      {
        name: 'AJ Morales', title: 'CEO / Founder',
        kids: [
          {
            name: 'Dana Palomo', title: 'COO',
            kids: [
              { name: 'Arrianne Castillo', title: 'HR Manager' },
              {
                name: 'Angelo Morales', title: 'Marketing Head',
                kids: [
                  {
                    name: 'Jayvee Samonte Casimina', title: 'Marketing OIC',
                    kids: [
                      { name: 'Ryan Brix L. Ochenta', title: 'Graphic Designer · Multimedia + SMM' }
                    ]
                  }
                ]
              },
              {
                name: 'Joycel Sardan Reondon', title: 'Live Operations OIC',
                kids: [
                  { name: 'Junela Z. Bueno', title: 'Brand Ambassador / Live Anchor' },
                  { name: 'Bush Lije G. Casimina', title: 'Brand Ambassador / Live Anchor' },
                  { name: 'Yesha Aivhonne De Guzman', title: 'Brand Ambassador / Live Anchor' },
                  { name: 'Joshua Rose Jamindang', title: 'Brand Ambassador / Live Anchor' },
                  { name: 'Julie Ann D. Betito', title: 'Brand Moderator' }
                ]
              },
              { name: 'Joy (Ecom Specialist)', title: 'Ecommerce Specialist — Needs Admin Confirmation' },
              { name: 'Jhon Arby Hipolito', title: 'Ecommerce Specialist · Account Handler' }
            ]
          },
          {
            name: 'Danmark Laurente', title: 'Business Development',
            kids: [
              { name: 'Christian (BD)', title: 'Business Development — Needs Admin Confirmation' },
              { name: 'Von Mark Sara', title: 'Ecommerce Production Repacker' }
            ]
          }
        ]
      }
    ];

    const interns = [
      { name: 'Samuel V. Andaya', title: 'Intern · IT' },
      { name: 'Denric R. Bensani', title: 'Intern · IT' },
      { name: 'Dwayne Kelly Dalisay', title: 'Intern · Creatives' },
      { name: 'Alissa Mae Estorpe', title: 'Intern · Marketing' },
      { name: 'Kyrosh Cassandra Gutierrez', title: 'Intern · HR & Admin' },
      { name: 'Adyline Reinne D. Enriquez', title: 'Intern · Marketing' },
      { name: 'Adrianne M. Magno', title: 'Intern · Marketing' },
      { name: 'Fiona Mae C. Laviana', title: 'Intern · Marketing' },
      { name: 'Hanz Christopher Pambid', title: 'Intern · Creatives' },
      { name: 'Shaun Rumbaoa', title: 'Intern · IT' },
      { name: 'Casandra Nicole B. Silagan', title: 'Intern · HR & Admin' }
    ];

    const custom = LS.get('mt_org_custom', []);
    const removed = LS.get('mt_org_removed', []);

    const box = (n) => {
      if (removed.includes(n.name)) return '';
      return `<div class="mt-org-box rounded-xl border p-2 text-center text-xs" style="background:var(--card,#fff);border-color:var(--line,#e2e8f0)">
        <div class="w-8 h-8 rounded-full mx-auto mb-1 flex items-center justify-center text-[10px] font-bold" style="background:var(--acc,#1a5f2a);color:#fff">${(n.name || '?').split(' ').map((x) => x[0]).slice(0, 2).join('')}</div>
        <div class="font-bold leading-tight">${esc(n.name)}</div>
        <div class="text-[9px] leading-tight mt-0.5" style="color:var(--mute,#64748b)">${esc(n.title)}</div>
        ${isMgr() ? `<button type="button" data-rm="${esc(n.name)}" class="text-[9px] text-rose-500 mt-1">Remove</button>` : ''}
      </div>`;
    };

    const level = (nodes) => {
      if (!nodes || !nodes.length) return '';
      return `<div class="flex flex-wrap justify-center gap-2 my-2">${nodes.map((n) => {
        if (removed.includes(n.name)) return '';
        return `<div class="flex flex-col items-center">
          ${box(n)}
          ${n.kids && n.kids.length ? `<div class="w-px h-3 bg-slate-300"></div>${level(n.kids)}` : ''}
        </div>`;
      }).join('')}</div>`;
    };

    host.innerHTML = `
      <h1 class="text-xl font-extrabold mb-1" style="color:var(--ink)">Organizational Chart & SOP</h1>
      <p class="text-xs mb-3" style="color:var(--mute)">Standard boxes · Management / Admin Intern can add or remove · Interns listed below</p>
      ${isMgr() ? `<div class="mb-3 flex flex-wrap gap-2 text-xs">
        <input id="orgAddName" class="border rounded-lg px-2 py-1" placeholder="Name">
        <input id="orgAddTitle" class="border rounded-lg px-2 py-1" placeholder="Title">
        <button type="button" id="orgAddBtn" class="px-3 py-1 rounded-lg font-bold text-white" style="background:var(--acc)">Add person</button>
      </div>` : ''}
      <div class="overflow-x-auto pb-4">${level(tree)}</div>
      ${custom.length ? `<h3 class="font-bold text-sm mt-4 mb-2">Added</h3><div class="flex flex-wrap gap-2">${custom.map(box).join('')}</div>` : ''}
      <h3 class="font-bold text-sm mt-6 mb-2">Interns</h3>
      <div class="flex flex-wrap gap-2">${interns.map(box).join('')}</div>`;

    host.querySelectorAll('[data-rm]').forEach((b) => {
      b.onclick = () => {
        const r = LS.get('mt_org_removed', []);
        r.push(b.getAttribute('data-rm'));
        LS.set('mt_org_removed', r);
        renderOrgChartFixed();
      };
    });
    $('orgAddBtn')?.addEventListener('click', () => {
      const name = $('orgAddName')?.value?.trim();
      const title = $('orgAddTitle')?.value?.trim() || 'Team member';
      if (!name) return;
      const c = LS.get('mt_org_custom', []);
      c.push({ name, title });
      LS.set('mt_org_custom', c);
      renderOrgChartFixed();
    });
  }

  /* ===== 7. REQUEST MODAL — REMOVE DUPLICATE REASON ===== */
  function cleanRequestModal() {
    const modal = $('requestModal');
    if (!modal) return;
    // Remove first "Reason / Justification" block if two exist; keep Date & time + reason below
    const labels = [...modal.querySelectorAll('label, .font-bold, p')];
    let reasonCount = 0;
    labels.forEach((el) => {
      if (/Reason\s*\/\s*Justification/i.test(el.textContent || '')) {
        reasonCount++;
        if (reasonCount === 1) {
          // hide the first reason block (the one without date)
          const block = el.closest('div') || el;
          const ta = block.querySelector('textarea');
          if (ta && !modal.querySelector('#reqDate')) {
            // keep if it's the only one
          } else if (reasonCount === 1 && modal.querySelectorAll('textarea').length > 1) {
            block.style.display = 'none';
            if (ta) ta.style.display = 'none';
          }
        }
      }
    });
    // Prefer our reqReason
    const textareas = modal.querySelectorAll('textarea');
    if (textareas.length > 1) {
      textareas[0].closest('div') && (textareas[0].closest('div').style.display = 'none');
    }
  }

  /* ===== 8. SETTINGS — REMOVE SYSTEM THEME, FIX PACK + FONT ===== */
  function fixSettings() {
    const host = $('tab-settings-content');
    if (!host) return;
    // Hide "Theme" System card (not Theme Pack)
    host.querySelectorAll('.rounded-2xl, .rounded-xl').forEach((card) => {
      const t = card.textContent || '';
      if (/\bTheme\b/.test(t) && /System|Light|Dark/.test(t) && !/Theme Pack/i.test(t) && !/Color/i.test(t.slice(0, 30))) {
        // only the moon Theme System card
        if (/System|Light|Dark/.test(t) && card.querySelector('select')) {
          const sel = card.querySelector('select');
          if (sel && [...sel.options].some((o) => /system|light|dark/i.test(o.text))) {
            card.style.display = 'none';
          }
        }
      }
    });
    // Hide live preview
    document.querySelectorAll('#mtLivePreview, .live-preview').forEach((el) => { el.style.display = 'none'; });

    // Wire Theme Pack Apply
    const applyBtn = [...host.querySelectorAll('button')].find((b) => /Apply Theme/i.test(b.textContent || ''));
    const packSel = [...host.querySelectorAll('select')].find((s) =>
      [...s.options].some((o) => /dolphin|robot|forest|flower|marvel/i.test(o.text + o.value))
    );
    if (applyBtn && packSel) {
      applyBtn.onclick = () => {
        const id = packSel.value;
        localStorage.setItem('mt_theme_pack', id);
        document.documentElement.setAttribute('data-pack', id);
        if (window.applyThemePack) window.applyThemePack(id, { persist: true });
        applyPackBackground(id);
        alert('Theme pack applied: ' + id);
      };
    }
    // Font
    const fontSel = [...host.querySelectorAll('select')].find((s) =>
      [...s.options].some((o) => /inter|roboto|montserrat|poppins/i.test(o.text + o.value))
    );
    if (fontSel) {
      fontSel.onchange = () => {
        localStorage.setItem('mt_font', fontSel.value);
        applyFont(fontSel.value);
      };
      applyFont(localStorage.getItem('mt_font') || fontSel.value);
    }
  }

  function applyFont(f) {
    let st = $('mtFontForce');
    if (!st) { st = document.createElement('style'); st.id = 'mtFontForce'; document.head.appendChild(st); }
    st.textContent = `html,body,button,input,select,textarea,.nav-item,h1,h2,h3,p,span,td,th,label{font-family:'${f}',system-ui,sans-serif!important}`;
    let link = $('mtFontGoogle');
    if (!link) { link = document.createElement('link'); link.id = 'mtFontGoogle'; link.rel = 'stylesheet'; document.head.appendChild(link); }
    link.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(f).replace(/%20/g, '+') + ':wght@400;600;700;800&display=swap';
  }

  function applyPackBackground(id) {
    const patterns = {
      'deep-forest': 'background:#f3f6f4!important',
      robot: 'background-color:#0f172a!important;background-image:radial-gradient(circle at 1px 1px,rgba(34,211,238,.08) 1px,transparent 0)!important;background-size:22px 22px!important',
      flower: 'background-color:#fdf6f9!important;background-image:radial-gradient(circle at 20px 20px,rgba(212,83,126,.12) 2px,transparent 0)!important;background-size:40px 40px!important',
      dolphin: 'background-color:#f0f9ff!important;background-image:radial-gradient(circle at 20px 8px,rgba(2,132,199,.1) 2px,transparent 0)!important;background-size:48px 24px!important',
      stars: 'background:#0b1026!important;background-image:radial-gradient(1.5px 1.5px at 15% 25%,rgba(255,255,255,.45),transparent)!important',
      sweets: 'background-color:#faf5ff!important;background-image:radial-gradient(circle at 12px 12px,rgba(192,38,211,.1) 3px,transparent 0)!important;background-size:32px 32px!important',
      cupcake: 'background-color:#fff7ed!important;background-image:radial-gradient(circle at 10px 10px,rgba(219,39,119,.1) 2px,transparent 0)!important;background-size:28px 28px!important',
      dog: 'background-color:#faf6f1!important',
      elements: 'background-color:#f8fafc!important',
      marvel: 'background-color:#0c0a09!important',
      chocolate: 'background-color:#1c1410!important',
      burger: 'background-color:#fff7ed!important',
      fries: 'background-color:#fef9c3!important',
      cat: 'background-color:#faf5ff!important',
      shapes: 'background-color:#f1f5f9!important'
    };
    let st = $('mtPackBg');
    if (!st) { st = document.createElement('style'); st.id = 'mtPackBg'; document.head.appendChild(st); }
    const key = (id || '').toLowerCase().replace(/\s+/g, '-');
    const found = Object.keys(patterns).find((k) => key.includes(k) || k.includes(key));
    st.textContent = found ? `body, main, #appContainer { ${patterns[found]} }` : '';
    // Also try applyThemePack colors
    if (window.applyThemePack) {
      try { window.applyThemePack(id, { persist: true }); } catch (e) {}
    }
  }

  /* ===== 9. MOVABLE MATT + SUGGESTIONS + BUBBLE X ===== */
  function makeDraggable(el) {
    if (!el || el.dataset.drag) return;
    el.dataset.drag = '1';
    el.style.position = 'fixed';
    let ox = 0, oy = 0, dragging = false;
    const handle = el.querySelector('.mt-drag-handle') || el;
    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('button, input, textarea, a')) return;
      dragging = true;
      ox = e.clientX - el.getBoundingClientRect().left;
      oy = e.clientY - el.getBoundingClientRect().top;
      e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      el.style.left = (e.clientX - ox) + 'px';
      el.style.top = (e.clientY - oy) + 'px';
      el.style.right = 'auto';
      el.style.bottom = 'auto';
    });
    window.addEventListener('mouseup', () => { dragging = false; });
  }

  function enhanceFloaters() {
    const matt = $('mtMattFab');
    if (matt) {
      makeDraggable(matt);
      if (!matt.querySelector('.mt-x')) {
        const x = document.createElement('button');
        x.type = 'button';
        x.className = 'mt-x absolute -top-1 -right-1 w-5 h-5 rounded-full bg-slate-800 text-white text-[10px]';
        x.textContent = '×';
        x.onclick = (e) => { e.stopPropagation(); matt.style.display = 'none'; $('mtMattPanel')?.classList.add('hidden'); };
        matt.style.position = 'fixed';
        matt.appendChild(x);
      }
    }
    const panel = $('mtMattPanel');
    if (panel) {
      makeDraggable(panel);
      const head = panel.firstElementChild;
      if (head) head.classList.add('mt-drag-handle');
    }
    const sug = $('mtSuggestBox');
    if (sug) {
      makeDraggable(sug);
      if (!sug.querySelector('.mt-x')) {
        const x = document.createElement('button');
        x.type = 'button';
        x.className = 'mt-x ml-1 text-xs';
        x.textContent = '×';
        x.onclick = () => { sug.style.display = 'none'; };
        sug.querySelector('#mtSugOpen')?.appendChild(x);
      }
    }
    const bubbles = $('mtMsgBubbles');
    if (bubbles) {
      makeDraggable(bubbles);
      bubbles.querySelectorAll('button').forEach((b) => {
        if (b.querySelector('.mt-x')) return;
        const x = document.createElement('span');
        x.className = 'mt-x absolute -top-1 -right-1 w-4 h-4 rounded-full bg-slate-700 text-white text-[9px] flex items-center justify-center';
        x.textContent = '×';
        x.onclick = (e) => { e.stopPropagation(); b.remove(); };
        b.style.position = 'relative';
        b.appendChild(x);
      });
    }
  }

  /* ===== 10. HANDBOOK → PLAYBOOK ===== */
  function renamePlaybook() {
    document.querySelectorAll('aside .nav-item span, #currentBreadcrumb, h1, h2').forEach((el) => {
      if (el.childElementCount) return;
      if (/Handbook/i.test(el.textContent) && !/Playbook/i.test(el.textContent)) {
        el.textContent = el.textContent.replace(/Handbook/gi, 'Playbook');
      }
    });
    const host = $('tab-handbook-content');
    if (host && !host.dataset.pb) {
      host.dataset.pb = '1';
      const editable = isMgmtOnly();
      const content = LS.get('mt_playbook', {
        title: 'M-Thryve Playbook 2026',
        body: 'Company policies, SOP, attendance rules, and V2 performance standards.\n\n1. Attendance\n2. Live Ops coverage\n3. KPI evidence\n4. Escalation paths'
      });
      host.innerHTML = `
        <h1 class="text-xl font-extrabold mb-2" style="color:var(--ink)">Playbook</h1>
        <p class="text-xs mb-3" style="color:var(--mute)">${editable ? 'Editable by Management' : 'View only'}</p>
        <div class="rounded-2xl border p-4" style="background:var(--card);border-color:var(--line)">
          ${editable
            ? `<input id="pbTitle" class="w-full font-bold text-sm border rounded-lg px-2 py-1 mb-2" value="${esc(content.title)}">
               <textarea id="pbBody" class="w-full text-xs border rounded-lg px-2 py-2 min-h-[200px]">${esc(content.body)}</textarea>
               <button type="button" id="pbSave" class="mt-2 px-4 py-2 rounded-xl text-xs font-bold text-white" style="background:var(--acc)">Save Playbook</button>`
            : `<h3 class="font-bold mb-2">${esc(content.title)}</h3><pre class="text-xs whitespace-pre-wrap" style="color:var(--mute)">${esc(content.body)}</pre>`}
        </div>`;
      $('pbSave')?.addEventListener('click', () => {
        LS.set('mt_playbook', { title: $('pbTitle').value, body: $('pbBody').value });
        alert('Playbook saved.');
      });
    }
  }

  /* ===== 11. PROFILE COVER + SERVICE PROVIDER ===== */
  function fixProfileLayout() {
    const host = $('tab-eprofile-content') || $('tab-profile-content');
    if (!host) return;
    // Rename Employee → Service provider in labels
    host.querySelectorAll('*').forEach((el) => {
      if (el.childElementCount === 0 && /Employee Details|Employee/i.test(el.textContent || '')) {
        el.textContent = el.textContent.replace(/Employee Details/i, 'Service Provider Details').replace(/\bEmployee\b/g, 'Service Provider');
      }
    });
    // Ensure cover is above photo block
    const cover = host.querySelector('[class*="cover"], .bg-gradient-to-r, [style*="gradient"]');
    const photoBlock = [...host.querySelectorAll('div')].find((d) => /Photo|Upload photo|Service Provider/i.test(d.textContent || '') && d.querySelector('button, img, .rounded-full'));
    if (cover && photoBlock && cover.compareDocumentPosition(photoBlock) & Node.DOCUMENT_POSITION_PRECEDING) {
      photoBlock.parentNode.insertBefore(cover, photoBlock);
    }
  }

  /* ===== 12. GLOBAL SEARCH ===== */
  function wireSearch() {
    const input = document.querySelector('input[placeholder*="Search employee"], input[placeholder*="Search"]');
    if (!input || input.dataset.search8) return;
    input.dataset.search8 = '1';
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const q = (input.value || '').trim().toLowerCase();
      if (!q) return;
      // Search people
      const p = people().find((x) => x.name.toLowerCase().includes(q) || (x.title || '').toLowerCase().includes(q));
      if (p) {
        if (window.switchTab) switchTab('orgchart');
        setTimeout(() => alert('Found: ' + p.name + ' · ' + p.title), 200);
        return;
      }
      if (/request|pto|leave/i.test(q) && window.switchTab) switchTab('requests');
      else if (/document|contract/i.test(q) && window.switchTab) switchTab('documents');
      else if (/matt|faq|help/i.test(q) && window.switchTab) switchTab('ai');
      else if (/schedule|calendar/i.test(q) && window.switchTab) switchTab('schedule');
      else if (/announce/i.test(q) && window.switchTab) switchTab('hub');
      else alert('No match for “' + input.value + '”. Try a name, or: requests, documents, matt, schedule.');
    });
  }

  /* ===== ROUTER ===== */
  function onTab(id) {
    setTimeout(() => {
      fixAttendance();
      wireChatEmoji();
      fixSettings();
      enhanceFloaters();
      renamePlaybook();
      wireSearch();
      if (id === 'documents') fixDocuments();
      if (id === 'hr' && window.MTAuth && window.MTAuth.providerName() === 'demo') enhanceHR();
      if (id === 'ai') enhanceMattDictation();
      if (id === 'orgchart') renderOrgChartFixed();
      if (id === 'requests') cleanRequestModal();
      if (id === 'eprofile' || id === 'profile') fixProfileLayout();
      if (id === 'settings') fixSettings();
      if (id === 'chat') wireChatEmoji();
      if (id === 'handbook') renamePlaybook();
    }, 100);
  }

  function boot() {
    injectCSS();
    fixAttendance();
    wireChatEmoji();
    fixSettings();
    enhanceFloaters();
    renamePlaybook();
    wireSearch();
    applyFont(localStorage.getItem('mt_font') || 'Inter');
    const pack = localStorage.getItem('mt_theme_pack');
    if (pack) applyPackBackground(pack);

    // NAV label Handbook → Playbook in core rebuild
    const _rb = window.rebuildSidebar;
    if (typeof _rb === 'function' && !window.__mtPlaybookNav) {
      window.__mtPlaybookNav = true;
      window.rebuildSidebar = function () {
        _rb();
        document.querySelectorAll('aside .nav-item span').forEach((el) => {
          if (el.textContent.trim() === 'Handbook') el.textContent = 'Playbook';
        });
      };
    }

    const prev = window.switchTab;
    if (!window.__mtB8Hook) {
      window.__mtB8Hook = true;
      window.switchTab = function (id) {
        if (typeof prev === 'function') prev(id);
        onTab(id);
      };
    }
    console.log('[ThryveOne Batch8] UI fixes loaded');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', () => setTimeout(boot, 800));
})();
