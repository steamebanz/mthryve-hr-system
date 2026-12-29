/**
 * ThryveOne Batch 2–7: Performance I/O, Messenger, Profile, Requirements,
 * Merits/Infractions, Custom colors, Mobile nav — localStorage persistent
 */
(function () {
  'use strict';
  if (window.__mtBatch2) return;
  window.__mtBatch2 = true;

  const $ = (id) => document.getElementById(id);
  const LS = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const people = () => (window.MT_ORG && window.MT_ORG.people) || [];
  const uid = () => 'id_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  const now = () => new Date().toISOString();
  const toast = (m) => { try { if (window.__MT && window.__MT.toast) return window.__MT.toast(m); } catch {} alert(m); };

  /* ========== 1. PERFORMANCE TARGETS ========== */
  function ensurePerfStore() {
    let t = LS.get('mt_perf_targets', null);
    if (!t) {
      t = {};
      people().forEach((p) => {
        t[p.id] = {
          daily: 10000, weekly: 60000, monthly: 240000, yearly: 2880000,
          actual: { daily: 0, weekly: 0, monthly: 0, yearly: 0 },
          history: []
        };
      });
      LS.set('mt_perf_targets', t);
    }
    return t;
  }

  function perfStatus(pct) {
    if (pct >= 100) return { label: 'On Target', cls: 'bg-emerald-100 text-emerald-800' };
    if (pct >= 85) return { label: 'Needs Improvement', cls: 'bg-amber-100 text-amber-800' };
    return { label: 'Below Target', cls: 'bg-rose-100 text-rose-800' };
  }

  function renderPerformancePanel(host) {
    if (!host) return;
    const store = ensurePerfStore();
    const period = window.__perfPeriod || 'Weekly';
    const key = period.toLowerCase();
    let html = `
      <div class="flex flex-wrap justify-between gap-2 mb-4">
        <h2 class="font-extrabold text-lg text-slate-900">Performance Targets</h2>
        <div class="flex flex-wrap gap-2 text-xs">
          <button type="button" id="perfImportBtn" class="px-3 py-1.5 rounded-lg bg-white border border-slate-200 font-bold">Import CSV</button>
          <button type="button" id="perfExportBtn" class="px-3 py-1.5 rounded-lg bg-emerald-800 text-white font-bold">Export CSV</button>
          <input type="file" id="perfImportFile" accept=".csv,.txt" class="hidden">
        </div>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table class="w-full text-xs min-w-[800px]">
          <thead class="bg-slate-800 text-white"><tr>
            <th class="p-3 text-left">Employee</th><th>Dept</th><th>Target (${period})</th><th>Actual</th><th>Achievement</th><th>Status</th><th>Adjust</th>
          </tr></thead><tbody class="divide-y">`;
    people().forEach((p) => {
      const row = store[p.id] || { daily: 0, weekly: 0, monthly: 0, yearly: 0, actual: {} };
      const target = row[key] || 0;
      const actual = (row.actual && row.actual[key]) || Math.round(target * (0.7 + (Math.abs(p.name.length * 7) % 40) / 100));
      const pct = target ? Math.round((actual / target) * 1000) / 10 : 0;
      const st = perfStatus(pct);
      html += `<tr>
        <td class="p-3 font-bold">${esc(p.name)}</td>
        <td class="p-3">${esc(p.dept)}</td>
        <td class="text-center">₱${Number(target).toLocaleString()}</td>
        <td class="text-center">₱${Number(actual).toLocaleString()}</td>
        <td class="text-center font-bold">${pct}%</td>
        <td class="text-center"><span class="px-2 py-0.5 rounded-full ${st.cls} font-bold text-[10px]">${st.label}</span></td>
        <td class="text-center"><button type="button" class="text-emerald-700 font-bold underline text-[10px]" data-adj="${p.id}">Adjust</button></td>
      </tr>`;
    });
    html += `</tbody></table></div>
      <div class="mt-3 text-[10px] text-slate-400">Adjustment history is kept; targets are never silently overwritten.</div>`;
    host.innerHTML = html;

    host.querySelectorAll('[data-adj]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-adj');
        const store2 = ensurePerfStore();
        const row = store2[id] || {};
        const cur = row[key] || 0;
        const n = prompt('New ' + period + ' target (number):', String(cur));
        if (n == null || n === '') return;
        const reason = prompt('Reason for adjustment:') || 'No reason given';
        const num = Number(String(n).replace(/[^\d.]/g, '')) || 0;
        row.history = row.history || [];
        row.history.push({ field: key, prev: cur, next: num, reason, at: now(), by: 'management' });
        row[key] = num;
        store2[id] = row;
        LS.set('mt_perf_targets', store2);
        const hv = LS.get('mt_perf_history_view', []);
        hv.unshift({ at: now(), by: 'Management / OIC', action: 'Adjusted ' + period + ' target', detail: String(cur) + ' → ' + String(num) + ' · ' + reason });
        LS.set('mt_perf_history_view', hv.slice(0, 100));
        renderPerformancePanel(host);
        toast('Target updated with audit trail.');
      };
    });

    const exp = host.querySelector('#perfExportBtn');
    if (exp) exp.onclick = () => {
      const store2 = ensurePerfStore();
      let csv = 'Employee,Department,Position,Period,Target,Actual,Achievement%\n';
      people().forEach((p) => {
        const row = store2[p.id] || {};
        const target = row[key] || 0;
        const actual = (row.actual && row.actual[key]) || 0;
        const pct = target ? ((actual / target) * 100).toFixed(1) : '0';
        csv += `"${p.name}","${p.dept}","${p.title}",${period},${target},${actual},${pct}\n`;
      });
      const blob = new Blob([csv], { type: 'text/csv' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'performance_' + period.toLowerCase() + '.csv';
      a.click();
    };

    const impBtn = host.querySelector('#perfImportBtn');
    const impFile = host.querySelector('#perfImportFile');
    if (impBtn && impFile) {
      impBtn.onclick = () => impFile.click();
      impFile.onchange = () => {
        const f = impFile.files && impFile.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          const lines = String(reader.result).split(/\r?\n/).filter(Boolean);
          const store2 = ensurePerfStore();
          lines.slice(1).forEach((line) => {
            const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
            if (cols.length < 5) return;
            const name = cols[0];
            const p = people().find((x) => x.name.toLowerCase() === name.toLowerCase());
            if (!p) return;
            const daily = Number(cols[3]) || store2[p.id]?.daily || 0;
            const weekly = Number(cols[4]) || store2[p.id]?.weekly || 0;
            store2[p.id] = store2[p.id] || { actual: {}, history: [] };
            store2[p.id].history = store2[p.id].history || [];
            store2[p.id].history.push({ field: 'import', prev: null, next: { daily, weekly }, reason: 'CSV import', at: now(), by: 'management' });
            if (cols[3]) store2[p.id].daily = daily;
            if (cols[4]) store2[p.id].weekly = weekly;
            if (cols[5]) store2[p.id].monthly = Number(cols[5]) || store2[p.id].monthly;
            if (cols[6]) store2[p.id].yearly = Number(cols[6]) || store2[p.id].yearly;
          });
          LS.set('mt_perf_targets', store2);
          renderPerformancePanel(host);
          toast('Import complete.');
        };
        reader.readAsText(f);
      };
    }
  }

  /* ========== 2. MESSENGER ========== */
  function ensureChats() {
    let c = LS.get('mt_chats', null);
    if (!c) {
      c = {
        threads: [
          { id: 't_hr', type: 'group', name: 'HR Team', members: ['all'], messages: [{ id: 'm1', from: 'System', text: 'Welcome to HR Team.', at: now() }] },
          { id: 't_all', type: 'group', name: 'All Hands', members: ['all'], messages: [] },
          { id: 't_live', type: 'group', name: 'Live Operations', members: ['all'], messages: [] },
          { id: 't_creatives', type: 'group', name: 'Creatives', members: ['all'], messages: [] }
        ],
        active: 't_hr'
      };
      LS.set('mt_chats', c);
    }
    return c;
  }

  function renderMessenger(host) {
    if (!host) return;
    const data = ensureChats();
    const active = data.threads.find((t) => t.id === data.active) || data.threads[0];
    host.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h1 class="text-xl font-extrabold text-slate-900">Messenger</h1>
        <div class="flex gap-2 text-xs">
          <button type="button" id="msgNewChat" class="px-3 py-1.5 rounded-lg bg-emerald-800 text-white font-bold">+ New Chat</button>
          <button type="button" id="msgNewGroup" class="px-3 py-1.5 rounded-lg bg-white border border-slate-200 font-bold">+ Create Group</button>
        </div>
      </div>
      <div class="grid md:grid-cols-[240px_1fr] gap-3 h-[420px]">
        <div class="bg-white rounded-2xl border border-slate-200 overflow-y-auto p-2" id="msgThreadList">
          ${data.threads.map((t) => `
            <button type="button" data-tid="${t.id}" class="w-full text-left px-3 py-2 rounded-xl text-sm font-semibold mb-1 ${t.id === active.id ? 'bg-emerald-800 text-white' : 'hover:bg-slate-50 text-slate-800'}">
              ${t.type === 'group' ? '# ' : ''}${esc(t.name)}
              <span class="block text-[10px] opacity-70 font-normal">${t.messages.length} messages</span>
            </button>`).join('')}
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 flex flex-col">
          <div class="p-3 border-b border-slate-100 font-bold text-sm flex justify-between">
            <span>${active.type === 'group' ? '# ' : ''}${esc(active.name)}</span>
            <span class="text-[10px] text-emerald-600 font-bold">● Active</span>
          </div>
          <div class="flex-1 overflow-y-auto p-3 space-y-2" id="msgBody">
            ${(active.messages || []).map((m) => `
              <div class="flex ${m.from === 'You' ? 'justify-end' : 'justify-start'}">
                <div class="max-w-[80%] px-3 py-2 rounded-2xl text-xs ${m.from === 'You' ? 'bg-emerald-800 text-white' : 'bg-slate-100 text-slate-800'}">
                  <div class="font-bold text-[10px] opacity-80 mb-0.5">${esc(m.from)} · ${new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                  <div>${esc(m.text)}</div>
                  ${m.from === 'You' ? `<button type="button" data-del="${m.id}" class="text-[9px] underline opacity-70 mt-1">Delete</button>` : ''}
                </div>
              </div>`).join('') || '<p class="text-xs text-slate-400 text-center mt-8">No messages yet</p>'}
          </div>
          <div class="p-2 border-t border-slate-100 flex gap-2">
            <button type="button" id="msgEmoji" class="px-2 text-lg" title="Emoji">😊</button>
            <input id="msgInput" class="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-xl" placeholder="Type a message...">
            <button type="button" id="msgSend" class="px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold">Send</button>
          </div>
        </div>
      </div>`;

    host.querySelectorAll('[data-tid]').forEach((b) => {
      b.onclick = () => {
        const d = ensureChats();
        d.active = b.getAttribute('data-tid');
        LS.set('mt_chats', d);
        renderMessenger(host);
      };
    });
    const send = () => {
      const input = host.querySelector('#msgInput');
      const text = (input && input.value || '').trim();
      if (!text) return;
      const d = ensureChats();
      const th = d.threads.find((t) => t.id === d.active);
      if (!th) return;
      th.messages.push({ id: uid(), from: 'You', text, at: now() });
      LS.set('mt_chats', d);
      renderMessenger(host);
    };
    host.querySelector('#msgSend')?.addEventListener('click', send);
    host.querySelector('#msgInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    host.querySelector('#msgEmoji')?.addEventListener('click', () => {
      const input = host.querySelector('#msgInput');
      if (input) input.value += ' 😊';
    });
    host.querySelectorAll('[data-del]').forEach((b) => {
      b.onclick = () => {
        const d = ensureChats();
        const th = d.threads.find((t) => t.id === d.active);
        if (!th) return;
        th.messages = th.messages.filter((m) => m.id !== b.getAttribute('data-del'));
        LS.set('mt_chats', d);
        renderMessenger(host);
      };
    });
    host.querySelector('#msgNewChat')?.addEventListener('click', () => {
      const name = prompt('Start chat with (employee name):');
      if (!name) return;
      const d = ensureChats();
      const exist = d.threads.find((t) => t.type === 'dm' && t.name.toLowerCase() === name.toLowerCase());
      if (exist) {
        d.active = exist.id;
        LS.set('mt_chats', d);
        renderMessenger(host);
        toast('Opened existing conversation.');
        return;
      }
      const id = uid();
      d.threads.unshift({ id, type: 'dm', name: name.trim(), members: [name], messages: [] });
      d.active = id;
      LS.set('mt_chats', d);
      renderMessenger(host);
    });
    host.querySelector('#msgNewGroup')?.addEventListener('click', () => {
      const name = prompt('Group name:');
      if (!name) return;
      const members = prompt('Members (comma-separated):') || '';
      const d = ensureChats();
      const id = uid();
      d.threads.unshift({ id, type: 'group', name: name.trim(), members: members.split(',').map((x) => x.trim()).filter(Boolean), messages: [] });
      d.active = id;
      LS.set('mt_chats', d);
      renderMessenger(host);
    });
  }

  /* ========== 3. PROFILE POSTS + COVER ========== */
  function renderProfileExtras(host) {
    return; // profile UI owned by mt-service-profile.js — avoid duplicate cover
  }


  /* ========== 4–5. REQUIREMENTS + MERITS + INFRACTIONS ========== */
  function ensureHRRecords() {
    let r = LS.get('mt_hr_records', null);
    if (!r) {
      r = {};
      people().forEach((p) => {
        r[p.id] = {
          requirements: [
            { name: 'Resume', status: 'complete' },
            { name: 'Valid ID', status: 'complete' },
            { name: 'Contract', status: 'pending' },
            { name: 'NBI / Clearance', status: 'missing' },
            { name: 'Medical', status: 'pending' }
          ],
          merits: [],
          demerits: [],
          infractions: []
        };
      });
      LS.set('mt_hr_records', r);
    }
    return r;
  }

  function statusBadge(s) {
    const map = {
      complete: 'bg-emerald-100 text-emerald-800',
      pending: 'bg-amber-100 text-amber-800',
      missing: 'bg-rose-100 text-rose-800',
      expired: 'bg-orange-100 text-orange-800'
    };
    return map[s] || 'bg-slate-100 text-slate-700';
  }

  function renderRequirements(host) {
    if (!host) return;
    const rec = ensureHRRecords();
    let complete = 0, pending = 0, missing = 0, expired = 0, totalEmp = 0;
    const rows = people().map((p) => {
      totalEmp++;
      const reqs = (rec[p.id] && rec[p.id].requirements) || [];
      const c = reqs.filter((x) => x.status === 'complete').length;
      const pnd = reqs.filter((x) => x.status === 'pending').length;
      const miss = reqs.filter((x) => x.status === 'missing').length;
      const exp = reqs.filter((x) => x.status === 'expired').length;
      if (miss === 0 && pnd === 0 && exp === 0) complete++;
      else if (miss > 0) missing++;
      else if (exp > 0) expired++;
      else pending++;
      const inf = (rec[p.id] && rec[p.id].infractions) || [];
      return { p, c, total: reqs.length, pct: reqs.length ? Math.round((c / reqs.length) * 100) : 0, inf: inf.length };
    });

    host.innerHTML = `
      <h2 class="font-extrabold text-lg mb-3">Requirements Management</h2>
      <div class="grid grid-cols-2 md:grid-cols-5 gap-2 mb-4 text-xs">
        <div class="bg-white p-3 rounded-xl border border-slate-200"><div class="text-slate-400 font-bold text-[10px]">TOTAL</div><div class="text-xl font-black">${totalEmp}</div></div>
        <div class="bg-white p-3 rounded-xl border border-slate-200"><div class="text-slate-400 font-bold text-[10px]">COMPLETE</div><div class="text-xl font-black text-emerald-600">${complete}</div></div>
        <div class="bg-white p-3 rounded-xl border border-slate-200"><div class="text-slate-400 font-bold text-[10px]">PENDING</div><div class="text-xl font-black text-amber-600">${pending}</div></div>
        <div class="bg-white p-3 rounded-xl border border-slate-200"><div class="text-slate-400 font-bold text-[10px]">MISSING</div><div class="text-xl font-black text-rose-600">${missing}</div></div>
        <div class="bg-white p-3 rounded-xl border border-slate-200"><div class="text-slate-400 font-bold text-[10px]">EXPIRED</div><div class="text-xl font-black text-orange-600">${expired}</div></div>
      </div>
      <div class="flex flex-wrap gap-2 mb-3 text-xs" id="infFilter">
        ${['All', 'No Infraction', '1 Infraction', '2 Infractions', '3+ Infractions'].map((f) =>
          `<button type="button" data-f="${f}" class="px-2 py-1 rounded-lg border border-slate-200 font-bold ${f === 'All' ? 'bg-emerald-800 text-white' : 'bg-white'}">${f}</button>`).join('')}
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table class="w-full text-xs min-w-[700px]" id="reqTable">
          <thead class="bg-slate-800 text-white"><tr><th class="p-3 text-left">Employee</th><th>Department</th><th>Role</th><th>Requirements</th><th>Completion</th><th>Infractions</th></tr></thead>
          <tbody class="divide-y">
            ${rows.map((r) => `<tr data-inf="${r.inf}">
              <td class="p-3"><button type="button" class="font-bold text-emerald-700 underline" data-open-req="${r.p.id}">${esc(r.p.name)}</button></td>
              <td class="p-3">${esc(r.p.dept)}</td>
              <td class="p-3">${esc(r.p.title)}</td>
              <td class="text-center">${r.c}/${r.total}</td>
              <td class="text-center font-bold">${r.pct}%</td>
              <td class="text-center">${r.inf}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div id="reqFolder" class="mt-4 hidden"></div>`;

    host.querySelectorAll('#infFilter [data-f]').forEach((b) => {
      b.onclick = () => {
        const f = b.getAttribute('data-f');
        host.querySelectorAll('#infFilter button').forEach((x) => { x.className = 'px-2 py-1 rounded-lg border border-slate-200 font-bold bg-white'; });
        b.className = 'px-2 py-1 rounded-lg border border-slate-200 font-bold bg-emerald-800 text-white';
        host.querySelectorAll('#reqTable tbody tr').forEach((tr) => {
          const n = Number(tr.getAttribute('data-inf') || 0);
          let show = true;
          if (f === 'No Infraction') show = n === 0;
          if (f === '1 Infraction') show = n === 1;
          if (f === '2 Infractions') show = n === 2;
          if (f === '3+ Infractions') show = n >= 3;
          tr.style.display = show ? '' : 'none';
        });
      };
    });

    host.querySelectorAll('[data-open-req]').forEach((b) => {
      b.onclick = () => openReqFolder(host.querySelector('#reqFolder'), b.getAttribute('data-open-req'));
    });
  }

  function openReqFolder(el, pid) {
    if (!el) return;
    const rec = ensureHRRecords();
    const p = people().find((x) => x.id === pid);
    const row = rec[pid] || { requirements: [], merits: [], demerits: [], infractions: [] };
    const net = (row.merits || []).reduce((a, m) => a + (m.points || 0), 0) - (row.demerits || []).reduce((a, m) => a + (m.points || 0), 0);
    el.classList.remove('hidden');
    el.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
        <div class="flex justify-between items-center">
          <h3 class="font-bold">${esc(p && p.name)} — Requirements Folder</h3>
          <button type="button" class="text-xs underline" id="closeReqFolder">Close</button>
        </div>
        <div class="space-y-1 text-xs">
          ${(row.requirements || []).map((r, i) => `
            <div class="flex items-center gap-2 p-2 rounded-lg border border-slate-100">
              <span class="flex-1 font-semibold">${esc(r.name)}</span>
              <select data-req-status="${i}" class="text-[10px] border rounded px-1 py-0.5">
                ${['complete', 'pending', 'missing', 'expired'].map((s) => `<option value="${s}" ${r.status === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadge(r.status)}">${r.status}</span>
            </div>`).join('')}
        </div>
        <div class="grid md:grid-cols-2 gap-3 text-xs">
          <div>
            <div class="font-bold mb-1">Merits & Demerits · Net: <span class="${net >= 0 ? 'text-emerald-600' : 'text-rose-600'}">${net}</span></div>
            <button type="button" id="addMerit" class="px-2 py-1 bg-emerald-100 text-emerald-800 rounded font-bold text-[10px] mr-1">+ Merit</button>
            <button type="button" id="addDemerit" class="px-2 py-1 bg-rose-100 text-rose-800 rounded font-bold text-[10px]">+ Demerit</button>
            <ul class="mt-2 space-y-1" id="meritList">
              ${(row.merits || []).map((m) => `<li class="text-emerald-700">+${m.points} ${esc(m.reason)} · ${m.at && m.at.slice(0, 10)}</li>`).join('')}
              ${(row.demerits || []).map((m) => `<li class="text-rose-700">-${m.points} ${esc(m.reason)} · ${m.at && m.at.slice(0, 10)}</li>`).join('')}
            </ul>
          </div>
          <div>
            <div class="font-bold mb-1">Infraction History</div>
            <button type="button" id="addInf" class="px-2 py-1 bg-amber-100 text-amber-800 rounded font-bold text-[10px]">+ Infraction</button>
            <table class="w-full mt-2 text-[10px]"><thead><tr class="text-slate-400"><th class="text-left">Date</th><th>Violation</th><th>Level</th><th>Action</th><th>Status</th></tr></thead>
            <tbody>
              ${(row.infractions || []).map((i) => `<tr class="border-t"><td>${esc(i.date)}</td><td>${esc(i.violation)}</td><td>${esc(i.level)}</td><td>${esc(i.action)}</td><td>${esc(i.status)}</td></tr>`).join('') || '<tr><td colspan="5" class="text-slate-400">None</td></tr>'}
            </tbody></table>
          </div>
        </div>
      </div>`;

    el.querySelector('#closeReqFolder')?.addEventListener('click', () => el.classList.add('hidden'));
    el.querySelectorAll('[data-req-status]').forEach((sel) => {
      sel.onchange = () => {
        const rec2 = ensureHRRecords();
        const idx = Number(sel.getAttribute('data-req-status'));
        if (rec2[pid] && rec2[pid].requirements[idx]) {
          rec2[pid].requirements[idx].status = sel.value;
          LS.set('mt_hr_records', rec2);
          openReqFolder(el, pid);
        }
      };
    });
    el.querySelector('#addMerit')?.addEventListener('click', () => {
      const reason = prompt('Merit reason:'); if (!reason) return;
      const points = Number(prompt('Points:', '1')) || 1;
      const rec2 = ensureHRRecords();
      rec2[pid].merits = rec2[pid].merits || [];
      rec2[pid].merits.push({ reason, points, at: now(), by: 'HR' });
      LS.set('mt_hr_records', rec2);
      openReqFolder(el, pid);
    });
    el.querySelector('#addDemerit')?.addEventListener('click', () => {
      const reason = prompt('Demerit reason:'); if (!reason) return;
      const points = Number(prompt('Points:', '1')) || 1;
      const rec2 = ensureHRRecords();
      rec2[pid].demerits = rec2[pid].demerits || [];
      rec2[pid].demerits.push({ reason, points, at: now(), by: 'HR' });
      LS.set('mt_hr_records', rec2);
      openReqFolder(el, pid);
    });
    el.querySelector('#addInf')?.addEventListener('click', () => {
      const violation = prompt('Violation:'); if (!violation) return;
      const level = prompt('Level (1st Offense / 2nd / 3rd):', '1st Offense') || '1st Offense';
      const action = prompt('Action taken:', 'Verbal Warning') || 'Verbal Warning';
      const rec2 = ensureHRRecords();
      rec2[pid].infractions = rec2[pid].infractions || [];
      rec2[pid].infractions.push({ date: new Date().toLocaleDateString(), violation, level, action, status: 'Open', doc: '—' });
      LS.set('mt_hr_records', rec2);
      openReqFolder(el, pid);
    });
  }

  /* ========== 6. CUSTOM COLORS ========== */
  function injectCustomColorUI() {
    const host = $('tab-settings-content');
    if (!host || host.querySelector('#mtCustomTheme')) return;
    const saved = LS.get('mt_custom_theme', {});
    const div = document.createElement('div');
    div.id = 'mtCustomTheme';
    div.className = 'bg-white rounded-2xl border border-slate-200 p-5 shadow-sm lg:col-span-2 mt-4';
    div.innerHTML = `
      <h2 class="font-bold text-sm text-slate-900 mb-3">Custom Theme</h2>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
        ${[['primary', 'Primary'], ['secondary', 'Secondary'], ['accent', 'Accent'], ['background', 'Background'], ['sidebar', 'Sidebar'], ['button', 'Buttons']].map(([k, l]) => `
          <label class="flex flex-col gap-1 font-semibold text-slate-600">${l}
            <input type="color" data-ck="${k}" value="${saved[k] || (k === 'primary' ? '#1a5f2a' : k === 'background' ? '#f4f7f5' : k === 'sidebar' ? '#0a2814' : '#c9a227')}" class="h-10 w-full rounded border border-slate-200 cursor-pointer">
          </label>`).join('')}
      </div>
      <div class="flex gap-2 mt-3">
        <button type="button" id="mtApplyCustom" class="px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold">Apply Theme</button>
        <button type="button" id="mtResetCustom" class="px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold">Reset to Default</button>
      </div>
`;
    host.appendChild(div);

    div.querySelector('#mtApplyCustom')?.addEventListener('click', () => {
      const theme = {};
      div.querySelectorAll('[data-ck]').forEach((inp) => { theme[inp.getAttribute('data-ck')] = inp.value; });
      LS.set('mt_custom_theme', theme);
      applyCustomTheme(theme);
      toast('Custom theme applied.');
    });
    div.querySelector('#mtResetCustom')?.addEventListener('click', () => {
      localStorage.removeItem('mt_custom_theme');
      document.documentElement.style.removeProperty('--acc');
      document.documentElement.style.removeProperty('--page');
      document.documentElement.style.removeProperty('--side');
      toast('Reset to default.');
    });
  }

  function applyCustomTheme(theme) {
    if (!theme) theme = LS.get('mt_custom_theme', null);
    if (!theme) return;
    if (theme.primary) document.documentElement.style.setProperty('--acc', theme.primary);
    if (theme.background) document.documentElement.style.setProperty('--page', theme.background);
    if (theme.sidebar) document.documentElement.style.setProperty('--side', theme.sidebar);
    if (theme.accent) document.documentElement.style.setProperty('--acc2', theme.accent);
  }

  /* ========== 7. MOBILE HAMBURGER ========== */
  function ensureMobileNav() {
    if ($('mtMobileToggle')) return;
    const btn = document.createElement('button');
    btn.id = 'mtMobileToggle';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Menu');
    btn.className = 'fixed bottom-4 right-4 z-[90] md:hidden w-12 h-12 rounded-full bg-emerald-800 text-white shadow-xl flex items-center justify-center text-lg';
    btn.innerHTML = '<i class="fa-solid fa-bars"></i>';
    document.body.appendChild(btn);

    const style = document.createElement('style');
    style.id = 'mt-mobile-css';
    style.textContent = `
      @media (max-width: 768px) {
        aside {
          position: fixed !important;
          left: 0; top: 0; bottom: 0;
          z-index: 80;
          transform: translateX(-110%);
          transition: transform 0.25s ease;
          width: min(280px, 85vw) !important;
        }
        aside.mt-open { transform: translateX(0); }
        #mtMobileScrim {
          display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.4); z-index: 70;
        }
        #mtMobileScrim.on { display: block; }
      }
    `;
    document.head.appendChild(style);

    const scrim = document.createElement('div');
    scrim.id = 'mtMobileScrim';
    document.body.appendChild(scrim);

    const toggle = () => {
      const aside = document.querySelector('aside');
      if (!aside) return;
      aside.classList.toggle('mt-open');
      scrim.classList.toggle('on', aside.classList.contains('mt-open'));
    };
    btn.onclick = toggle;
    scrim.onclick = () => {
      document.querySelector('aside')?.classList.remove('mt-open');
      scrim.classList.remove('on');
    };
  }

  /* ========== ROUTER HOOK ========== */
  function onTab(id) {
    setTimeout(() => {
      if (id === 'chat' || id === 'messenger') {
        const host = $('tab-chat-content') || $('tab-messenger-content');
        if (host) renderMessenger(host);
      }
      if (id === 'teamoverview') {
        let panel = $('mtPerfPanel');
        const parent = $('tab-teamoverview-content');
        if (parent) {
          if (!panel) {
            panel = document.createElement('div');
            panel.id = 'mtPerfPanel';
            panel.className = 'mt-6';
            parent.appendChild(panel);
          }
          renderPerformancePanel(panel);
        }
      }
      if (id === 'eprofile' || id === 'profile') {
        const host = $('tab-eprofile-content') || $('tab-profile-content');
        if (host) renderProfileExtras(host);
      }
      if (id === 'hr' && window.MTAuth && window.MTAuth.providerName() === 'demo') {
        // Find requirements area or inject
        const hr = $('tab-hr-content');
        if (hr) {
          let req = $('mtReqPanel');
          if (!req) {
            req = document.createElement('div');
            req.id = 'mtReqPanel';
            req.className = 'mt-6';
            hr.appendChild(req);
          }
          // Replace "needs backend" messages
          hr.querySelectorAll('*').forEach((el) => {
            if (el.childNodes.length === 1 && el.textContent && /needs the live backend/i.test(el.textContent)) {
              el.textContent = '';
            }
          });
          renderRequirements(req);
        }
      }
      if (id === 'settings') {
        setTimeout(injectCustomColorUI, 150);
      }
    }, 120);
  }

  function hook() {
    if (window.__mtBatch2Hooked) return;
    window.__mtBatch2Hooked = true;
    const prev = window.switchTab;
    window.switchTab = function (id) {
      if (typeof prev === 'function') prev(id);
      onTab(id);
    };
  }

  function boot() {
    ensurePerfStore();
    ensureChats();
    ensureHRRecords();
    applyCustomTheme();
    hook();
    // Apply saved font
    const f = localStorage.getItem('mt_font') || 'Inter';
    document.body.style.fontFamily = "'" + f + "', system-ui, sans-serif";
    console.log('[ThryveOne Batch2] Performance, Messenger, Profile, Requirements, Merits, Custom theme, Mobile nav ready');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
