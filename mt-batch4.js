/**
 * Batch 4: Documents top+functional, fonts, reminders,
 * org chart photos, message bubbly heads + tones
 */
(function () {
  'use strict';
  if (window.__mtBatch4) return;
  window.__mtBatch4 = true;

  const $ = (id) => document.getElementById(id);
  const LS = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const people = () => (window.MT_ORG && window.MT_ORG.people) || [];

  /* Photo path helper */
  function photoFor(name) {
    if (!name) return null;
    const slug = name.toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .trim()
      .replace(/\s+/g, '_');
    // known files
    const map = {
      'aj_morales': 'photos/aj_morales.jpg',
      'dana_palomo': 'photos/dana_palomo.jpg',
      'arrianne_castillo': 'photos/arrianne_castillo.jpg',
      'angelo_morales': 'photos/angelo_morales.jpg',
      'junela_bueno': 'photos/junela_bueno.jpg',
      'junela_z_bueno': 'photos/junela_bueno.jpg',
      'bush_lije_casimina': 'photos/bush_lije_casimina.jpg',
      'bush_lije_g_casimina': 'photos/bush_lije_casimina.jpg',
      'jayvee_casimina': 'photos/jayvee_casimina.jpg',
      'jayvee_samonte_casimina': 'photos/jayvee_casimina.jpg',
      'danmark_laurente': 'photos/danmark_laurente.jpg',
      'jhon_arby_hipolito': 'photos/jhon_arby_hipolito.jpg',
      'joshua_jamindang': 'photos/joshua_jamindang.jpg',
      'joshua_rose_jamindang': 'photos/joshua_jamindang.jpg',
      'marie_flor_jarino': 'photos/marie_flor_jarino.jpg',
      'ana_reyes': 'photos/ana_reyes.jpg',
      'jun_santos': 'photos/jun_santos.jpg',
      'mia_lim': 'photos/mia_lim.jpg',
      'carla_go': 'photos/carla_go.jpg',
      'mark_rivera': 'photos/mark_rivera.jpg'
    };
    if (map[slug]) return map[slug];
    // fuzzy: first+last
    const parts = slug.split('_');
    if (parts.length >= 2) {
      const key = parts[0] + '_' + parts[parts.length - 1];
      if (map[key]) return map[key];
    }
    return null;
  }

  /* ========== 1. DOCUMENTS — TOP + FUNCTIONAL ========== */
  function renderDocuments() {
    const host = $('mt-legacy-documents');
    if (!host) return;
    host.innerHTML = `
      <div class="sticky top-0 z-20 -mt-2 pt-2 pb-3 mb-4" style="background:var(--page)">
        <h1 class="text-xl font-extrabold mb-2" style="color:var(--ink)">Documents File</h1>
        <div class="flex flex-wrap gap-2 text-xs font-bold" id="docTopTabs">
          ${[
            ['contract', 'Generate Contract'],
            ['certificates', 'Certificates'],
            ['nte', 'Infractions / NTE'],
            ['handbook', 'Handbook'],
            ['esign', 'Pending E-Signatures'],
            ['extract', 'Extract / Download']
          ].map(([id, lab], i) =>
            `<button type="button" data-doc-tab="${id}" class="px-3 py-2 rounded-xl border ${i === 0 ? '' : ''}" style="background:${i === 0 ? 'var(--acc)' : 'var(--card)'};color:${i === 0 ? 'var(--onacc)' : 'var(--ink)'};border-color:var(--line)">${lab}</button>`
          ).join('')}
        </div>
      </div>
      <div id="docPanel" class="rounded-2xl border p-5" style="background:var(--card);border-color:var(--line)"></div>
      <div class="mt-4 rounded-2xl border p-4" style="background:var(--card);border-color:var(--line)">
        <h3 class="font-bold text-sm mb-2">Download Ready Templates</h3>
        <div class="flex flex-wrap gap-2 text-xs">
          <a class="px-3 py-2 rounded-lg border font-bold" style="border-color:var(--line)" href="03_COC_Internship_Template.docx" download>COC Internship Template</a>
          <a class="px-3 py-2 rounded-lg border font-bold" style="border-color:var(--line)" href="01_Requisition_Form.docx" download>Requisition Form</a>
          <a class="px-3 py-2 rounded-lg border font-bold" style="border-color:var(--line)" href="02_Accountability_Form.docx" download>Accountability Form</a>
        </div>
      </div>`;

    const panel = () => host.querySelector('#docPanel');
    const setActive = (id) => {
      host.querySelectorAll('[data-doc-tab]').forEach((b) => {
        const on = b.getAttribute('data-doc-tab') === id;
        b.style.background = on ? 'var(--acc)' : 'var(--card)';
        b.style.color = on ? 'var(--onacc)' : 'var(--ink)';
      });
      const el = panel();
      if (!el) return;
      if (id === 'contract') {
        el.innerHTML = `
          <h3 class="font-bold mb-3">Generate Contract</h3>
          <div class="grid md:grid-cols-2 gap-3 text-xs">
            <label>Employee / Contractor name<input id="dcName" class="w-full mt-1 px-2 py-2 rounded-lg border" style="border-color:var(--line)"></label>
            <label>Position
              <select id="dcPos" class="w-full mt-1 px-2 py-2 rounded-lg border" style="border-color:var(--line)">
                <option>Live Anchor</option><option>Ecommerce Specialist</option><option>KOL Affiliate Manager</option>
                <option>Video Editor</option><option>Graphic Artist</option><option>Multimedia Artist</option>
              </select>
            </label>
            <label>Start date<input type="date" id="dcStart" class="w-full mt-1 px-2 py-2 rounded-lg border" style="border-color:var(--line)"></label>
            <label>Rate / notes<input id="dcNotes" class="w-full mt-1 px-2 py-2 rounded-lg border" style="border-color:var(--line)"></label>
          </div>
          <button type="button" id="dcGen" class="mt-4 px-4 py-2 rounded-xl text-xs font-bold" style="background:var(--acc);color:var(--onacc)">Generate &amp; queue for e-sign</button>
          <div id="dcOut" class="mt-3 text-xs" style="color:var(--mute)"></div>`;
        $('dcGen').onclick = () => {
          const name = $('dcName').value || 'Contractor';
          const pos = $('dcPos').value;
          const queue = LS.get('mt_esign_queue', []);
          queue.unshift({ id: 'c' + Date.now(), type: 'Contract', name, pos, at: new Date().toISOString(), status: 'Pending signature' });
          LS.set('mt_esign_queue', queue);
          $('dcOut').innerHTML = `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><b>Contract draft created</b> for ${esc(name)} · ${esc(pos)}. Sent to Pending E-Signatures.</div>`;
        };
      } else if (id === 'certificates') {
        el.innerHTML = `
          <h3 class="font-bold mb-3">Certificates</h3>
          <div class="grid md:grid-cols-2 gap-3 text-xs">
            <label>Recipient<input id="cfName" class="w-full mt-1 px-2 py-2 rounded-lg border" style="border-color:var(--line)"></label>
            <label>Type<select id="cfType" class="w-full mt-1 px-2 py-2 rounded-lg border" style="border-color:var(--line)">
              <option>Internship Completion</option><option>Training Completion</option><option>Certificate of Employment</option>
            </select></label>
          </div>
          <button type="button" id="cfGen" class="mt-4 px-4 py-2 rounded-xl text-xs font-bold" style="background:var(--acc);color:var(--onacc)">Issue certificate</button>
          <div id="cfOut" class="mt-3 text-xs"></div>`;
        $('cfGen').onclick = () => {
          const name = $('cfName').value || 'Recipient';
          const type = $('cfType').value;
          $('cfOut').innerHTML = `<div class="p-3 rounded-xl border" style="border-color:var(--line)">Certificate: <b>${esc(type)}</b> for <b>${esc(name)}</b> · ${new Date().toLocaleDateString()}</div>`;
        };
      } else if (id === 'nte') {
        el.innerHTML = `
          <h3 class="font-bold mb-3">Infractions / NTE</h3>
          <div class="grid md:grid-cols-2 gap-3 text-xs">
            <label>Employee<input id="ntName" class="w-full mt-1 px-2 py-2 rounded-lg border" style="border-color:var(--line)"></label>
            <label>Violation<input id="ntViol" class="w-full mt-1 px-2 py-2 rounded-lg border" style="border-color:var(--line)" placeholder="e.g. Tardiness"></label>
            <label>Level<select id="ntLevel" class="w-full mt-1 px-2 py-2 rounded-lg border" style="border-color:var(--line)">
              <option>1st Offense — Verbal</option><option>2nd Offense — Written</option><option>3rd Offense — Final</option>
            </select></label>
            <label>Details<textarea id="ntDet" rows="2" class="w-full mt-1 px-2 py-2 rounded-lg border" style="border-color:var(--line)"></textarea></label>
          </div>
          <button type="button" id="ntGen" class="mt-4 px-4 py-2 rounded-xl text-xs font-bold" style="background:var(--acc);color:var(--onacc)">Create NTE</button>
          <div id="ntOut" class="mt-3 text-xs"></div>`;
        $('ntGen').onclick = () => {
          const name = $('ntName').value || 'Employee';
          const viol = $('ntViol').value || 'Policy';
          const level = $('ntLevel').value;
          const queue = LS.get('mt_esign_queue', []);
          queue.unshift({ id: 'n' + Date.now(), type: 'NTE', name, pos: viol + ' · ' + level, at: new Date().toISOString(), status: 'Pending signature' });
          LS.set('mt_esign_queue', queue);
          $('ntOut').innerHTML = `<div class="p-3 rounded-xl border" style="border-color:var(--line)">NTE created for <b>${esc(name)}</b> · ${esc(level)}. Queued for signature.</div>`;
        };
      } else if (id === 'handbook') {
        el.innerHTML = `
          <h3 class="font-bold mb-3">Handbook</h3>
          <p class="text-xs mb-3" style="color:var(--mute)">2026 M-Thryve Handbook — acknowledge to confirm receipt.</p>
          <button type="button" id="hbAck" class="px-4 py-2 rounded-xl text-xs font-bold" style="background:var(--acc);color:var(--onacc)">Acknowledge Handbook</button>
          <div id="hbOut" class="mt-3 text-xs"></div>`;
        $('hbAck').onclick = () => {
          LS.set('mt_handbook_ack', { at: new Date().toISOString() });
          $('hbOut').textContent = 'Acknowledged · ' + new Date().toLocaleString();
        };
      } else if (id === 'esign') {
        const queue = LS.get('mt_esign_queue', []);
        el.innerHTML = `
          <h3 class="font-bold mb-3">Pending E-Signatures</h3>
          <div class="space-y-2 text-xs">
            ${queue.length ? queue.map((q) => `
              <div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border" style="border-color:var(--line)">
                <div><b>${esc(q.type)}</b> · ${esc(q.name)} · ${esc(q.pos || '')}<div style="color:var(--mute)">${new Date(q.at).toLocaleString()} · ${esc(q.status)}</div></div>
                <button type="button" data-sign="${q.id}" class="px-3 py-1.5 rounded-lg font-bold" style="background:var(--acc);color:var(--onacc)">Sign</button>
              </div>`).join('') : '<p style="color:var(--mute)">No pending documents.</p>'}
          </div>`;
        el.querySelectorAll('[data-sign]').forEach((b) => {
          b.onclick = () => {
            const q = LS.get('mt_esign_queue', []).filter((x) => x.id !== b.getAttribute('data-sign'));
            LS.set('mt_esign_queue', q);
            setActive('esign');
          };
        });
      } else if (id === 'extract') {
        el.innerHTML = `
          <h3 class="font-bold mb-3">Extract / Download</h3>
          <input id="exQ" class="w-full text-xs px-3 py-2 rounded-xl border mb-3" style="border-color:var(--line)" placeholder="Search contracts & forms...">
          <div id="exList" class="text-xs space-y-2"></div>`;
        const render = () => {
          const q = ($('exQ').value || '').toLowerCase();
          const items = [
            ...LS.get('mt_esign_queue', []).map((x) => ({ t: x.type + ' ' + x.name, d: x })),
            { t: 'COC Internship Template', href: '03_COC_Internship_Template.docx' },
            { t: 'Requisition Form', href: '01_Requisition_Form.docx' },
            { t: 'Accountability Form', href: '02_Accountability_Form.docx' }
          ].filter((x) => !q || x.t.toLowerCase().includes(q));
          $('exList').innerHTML = items.map((x) =>
            x.href
              ? `<a class="block p-2 rounded-lg border font-bold" style="border-color:var(--line)" href="${x.href}" download>${esc(x.t)}</a>`
              : `<div class="p-2 rounded-lg border" style="border-color:var(--line)">${esc(x.t)}</div>`
          ).join('') || '<p style="color:var(--mute)">No matches</p>';
        };
        $('exQ').oninput = render;
        render();
      }
    };
    host.querySelectorAll('[data-doc-tab]').forEach((b) => {
      b.onclick = () => setActive(b.getAttribute('data-doc-tab'));
    });
    setActive('contract');
  }

  function playTone() {
    if (localStorage.getItem('mt_mute_notif') === '1') return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      const tone = localStorage.getItem('mt_notif_tone') || 'chime';
      o.frequency.value = tone === 'ping' ? 880 : tone === 'soft' ? 440 : 660;
      g.gain.value = 0.05;
      o.start();
      setTimeout(() => { o.stop(); ctx.close(); }, tone === 'soft' ? 200 : 120);
    } catch (e) {}
  }

  /* ========== 3. FONTS — FORCE APPLY ========== */
  function applyFont(name) {
    const f = name || localStorage.getItem('mt_font') || 'Inter';
    localStorage.setItem('mt_font', f);
    const linkId = 'mt-font-link';
    let link = document.getElementById(linkId);
    if (!link) {
      link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    const q = f.replace(/ /g, '+');
    link.href = `https://fonts.googleapis.com/css2?family=${q}:wght@400;500;600;700;800&display=swap`;
    document.documentElement.style.setProperty('--font-main', `'${f}', system-ui, sans-serif`);
    document.body.style.fontFamily = `'${f}', system-ui, sans-serif`;
    document.querySelectorAll('body, button, input, select, textarea, .nav-item').forEach((el) => {
      el.style.fontFamily = `'${f}', system-ui, sans-serif`;
    });
  }

  function wireFont() {
    applyFont(localStorage.getItem('mt_font') || 'Inter');
    const bind = () => {
      ['setFont', 'fontSel'].forEach((id) => {
        const el = $(id);
        if (!el || el.dataset.fontWired) return;
        el.dataset.fontWired = '1';
        el.value = localStorage.getItem('mt_font') || 'Inter';
        el.onchange = () => applyFont(el.value);
      });
    };
    bind();
    setTimeout(bind, 500);
    setTimeout(bind, 1500);
  }

  /* ========== 4. REMINDERS FUNCTIONAL ========== */
  function wireReminders() {
    document.querySelectorAll('#tab-home-content .rounded-2xl, #tab-home-content [class*="card"]').forEach((card) => {
      if (card.dataset.remWired) return;
      const text = card.textContent || '';
      if (!/Payroll|Townhall|Anniversary|Reminder|Alert/i.test(text)) return;
      card.dataset.remWired = '1';
      card.style.cursor = 'pointer';
      card.addEventListener('click', () => {
        let title = 'Reminder';
        let detail = text.slice(0, 280);
        if (/Payroll/i.test(text)) {
          title = 'Payroll Cut-Off';
          detail = 'Submit OT & Leave approvals before deadline. Pending approvals appear in Request Hub.';
        } else if (/Townhall/i.test(text)) {
          title = 'Townhall Meeting';
          detail = 'Q3 HRIS feature rollout and Intern performance evaluation. Check Announcement Hub for link/agenda.';
        } else if (/Anniversary/i.test(text)) {
          title = 'Work Anniversary';
          detail = 'Greet team members celebrating work anniversaries today. See Masterlist for start dates.';
        }
        const modal = document.createElement('div');
        modal.className = 'fixed inset-0 z-[100] flex items-center justify-center p-4';
        modal.style.background = 'rgba(0,0,0,0.45)';
        modal.innerHTML = `<div class="max-w-md w-full rounded-2xl p-5 border shadow-xl" style="background:var(--card);border-color:var(--line);color:var(--ink)">
          <h3 class="font-bold text-sm mb-2">${esc(title)}</h3>
          <p class="text-xs mb-4" style="color:var(--mute)">${esc(detail)}</p>
          <button type="button" class="px-4 py-2 rounded-xl text-xs font-bold" style="background:var(--acc);color:var(--onacc)">Close</button>
        </div>`;
        modal.querySelector('button').onclick = () => modal.remove();
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
        document.body.appendChild(modal);
      });
    });
  }

  /* ========== 5. ORG CHART PHOTOS ========== */
  function applyOrgPhotos() {
    const host = $('tab-orgchart-content');
    if (!host) return;
    // Re-render richer org if enhance exists, else inject photos into cards
    people().forEach((p) => {
      const src = photoFor(p.name) || p.photo;
      if (!src) return;
      host.querySelectorAll('*').forEach((el) => {
        if (el.childNodes.length && el.textContent && el.textContent.includes(p.name) && !el.querySelector('img[data-org-photo]')) {
          // find card-ish parent
          let card = el.closest('.rounded-2xl, .rounded-xl, [class*="card"]') || el;
          if (card.querySelector('img[data-org-photo]')) return;
          const img = document.createElement('img');
          img.src = src;
          img.alt = p.name;
          img.dataset.orgPhoto = '1';
          img.className = 'w-12 h-12 rounded-full object-cover border-2 mb-1';
          img.style.borderColor = 'var(--acc)';
          img.onerror = () => { img.style.display = 'none'; };
          card.insertBefore(img, card.firstChild);
        }
      });
    });
    // VCard popup photos
    document.querySelectorAll('[data-vc], [data-vc-name]').forEach((btn) => {
      // leave to enhance
    });
  }

  function enhanceOrgChart() {
    const host = $('tab-orgchart-content');
    if (!host) return;
    const list = people();
    if (!list.length) return;
    host.innerHTML = `
      <h1 class="text-xl font-extrabold mb-4" style="color:var(--ink)">Organizational Chart & SOP</h1>
      <p class="text-xs mb-4" style="color:var(--mute)">Click a person for V-Card. Photos from Master List.</p>
      <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        ${list.map((p) => {
          const src = photoFor(p.name);
          return `<button type="button" data-vc="${p.id}" class="text-left rounded-2xl border p-3 hover:shadow-md transition" style="background:var(--card);border-color:var(--line);color:var(--ink)">
            <div class="flex gap-3 items-center">
              ${src ? `<img src="${src}" alt="" class="w-14 h-14 rounded-full object-cover" onerror="this.style.display='none'">` : `<div class="w-14 h-14 rounded-full flex items-center justify-center font-bold text-sm" style="background:var(--acc);color:var(--onacc)">${(p.name || '?').split(' ').map(x => x[0]).slice(0, 2).join('')}</div>`}
              <div>
                <div class="font-bold text-sm">${esc(p.name)}</div>
                <div class="text-[11px]" style="color:var(--mute)">${esc(p.title)}</div>
                <div class="text-[10px]" style="color:var(--mute)">${esc(p.dept)} · ${esc(p.empNo || '')}</div>
              </div>
            </div>
          </button>`;
        }).join('')}
      </div>`;
    host.querySelectorAll('[data-vc]').forEach((b) => {
      b.onclick = () => {
        if (window.MT_openVCard) window.MT_openVCard(b.getAttribute('data-vc'));
        else if (window.switchTab) {
          LS.set('mt_profile_name', people().find((x) => x.id === b.getAttribute('data-vc'))?.name || '');
          switchTab('vcard');
        }
      };
    });
  }

  /* ========== 6. MESSAGE BUBBLY HEADS ========== */
  function setupMsgBubbles() {
    if ($('mtMsgBubbles')) return;
    const wrap = document.createElement('div');
    wrap.id = 'mtMsgBubbles';
    wrap.className = 'fixed bottom-24 right-3 z-[86] flex flex-col gap-2 items-end';
    const threads = [
      { id: 'hr', name: 'HR', color: '#1a5f2a' },
      { id: 'live', name: 'Live', color: '#0284c7' }
    ];
    threads.forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = t.name + ' chat';
      b.className = 'w-12 h-12 rounded-full shadow-lg text-white text-[10px] font-bold relative';
      b.style.background = t.color;
      b.textContent = t.name.slice(0, 2).toUpperCase();
      const dot = document.createElement('span');
      dot.className = 'absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-rose-500 border-2 border-white';
      b.appendChild(dot);
      b.onclick = () => {
        if (window.switchTab) switchTab('chat');
        const muted = localStorage.getItem('mt_bubble_mute_' + t.id) === '1';
        if (!muted) playTone();
      };
      b.oncontextmenu = (e) => {
        e.preventDefault();
        const k = 'mt_bubble_mute_' + t.id;
        const on = localStorage.getItem(k) !== '1';
        localStorage.setItem(k, on ? '1' : '0');
        alert(on ? t.name + ' muted' : t.name + ' unmuted');
      };
      wrap.appendChild(b);
    });
    document.body.appendChild(wrap);
  }

  /* ========== HOOK ========== */
  function onTab(id) {
    setTimeout(() => {
      if (id === 'documents') renderDocuments();
      if (id === 'orgchart') enhanceOrgChart();
      if (id === 'home' || id === 'ehome') wireReminders();
      if (id === 'settings') wireFont();
    }, 120);
  }

  function boot() {
    wireFont();
    const prev = window.switchTab;
    if (!window.__mtB4Hook) {
      window.__mtB4Hook = true;
      window.switchTab = function (id) {
        if (typeof prev === 'function') prev(id);
        onTab(id);
      };
    }
    console.log('[ThryveOne Batch4] documents, notifs, fonts, reminders, org photos, bubbles');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', () => setTimeout(boot, 500));
})();
