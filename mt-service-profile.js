
/**
 * Service Provider profile — full vs limited view by role
 * Full: self, Management, OIC, Admin Intern
 * Limited: coworkers (employee/intern viewing others)
 */
(function () {
  'use strict';
  if (window.__mtSvcProfile) return;
  window.__mtSvcProfile = true;

  function isDemoMode() {
    return !!(window.MTAuth && window.MTAuth.providerName() === 'demo');
  }

  function role() {
    if (!isDemoMode()) {
      var user = window.MTAuth && window.MTAuth.getUser();
      return user ? user.role : '';
    }
    try {
      if (typeof window.currentRole === 'function') return window.currentRole();
      return JSON.parse(localStorage.getItem('mt_demo_role') || '"management"');
    } catch (e) {
      return String(localStorage.getItem('mt_demo_role') || 'management').replace(/"/g, '');
    }
  }

  function canSeeFull() {
    var r = role();
    return r === 'management' || r === 'admin' || r === 'oic' || r === 'intern_admin' ||
      r === 'employee' || r === 'intern'; // own profile always full when viewing own
  }

  function loadProfile() {
    if (!isDemoMode()) return {};
    try {
      return JSON.parse(localStorage.getItem('mt_sp_profile') || '{}');
    } catch (e) {
      return {};
    }
  }

  function saveProfile(data) {
    if (!isDemoMode()) return false;
    localStorage.setItem('mt_sp_profile', JSON.stringify(data));
    if (data.nickname) {
      localStorage.setItem('mt_nickname', data.nickname);
    }
    if (data.name) {
      localStorage.setItem('mt_profile_name', data.name);
    }
  }

  function applyNicknameHome() {
    var nick = '';
    var name = '';
    if (isDemoMode()) {
      nick = localStorage.getItem('mt_nickname') || '';
      name = localStorage.getItem('mt_profile_name') || '';
    } else {
      var user = window.MTAuth && window.MTAuth.getUser();
      if (!user) return;
      name = user.fullName || user.full_name || '';
    }
    var display = nick || (name && name.split(/\s+/)[0]) || 'Team';
    try {
      if (display.charAt(0) === '"') display = JSON.parse(display);
    } catch (e) {}
    var w = document.getElementById('welcomeUserName');
    if (w) w.textContent = display;
    document.querySelectorAll('h1, h2').forEach(function (el) {
      if (/Magandang Araw/i.test(el.textContent || '')) {
        el.innerHTML = 'Magandang Araw, ' + display + '! 👋';
      }
    });
  }

  function field(label, id, value, type, fullOnly) {
    type = type || 'text';
    var v = value == null ? '' : value;
    if (type === 'textarea') {
      return '<label class="block text-xs font-semibold text-slate-600 mb-2">' + label +
        '<textarea id="' + id + '" class="w-full mt-1 border border-slate-200 rounded-xl px-3 py-2 text-xs" rows="2">' + v + '</textarea></label>';
    }
    return '<label class="block text-xs font-semibold text-slate-600 mb-2">' + label +
      '<input id="' + id + '" type="' + type + '" value="' + String(v).replace(/"/g, '&quot;') +
      '" class="w-full mt-1 border border-slate-200 rounded-xl px-3 py-2 text-xs"></label>';
  }

  function reqRow(label, key, data) {
    var on = data['req_' + key] ? 'checked' : '';
    return '<label class="flex items-center gap-2 text-xs py-1">' +
      '<input type="checkbox" id="req_' + key + '" ' + on + ' class="rounded border-slate-300">' +
      '<span>' + label + '</span></label>';
  }

  function renderProfile(full) {
    if (!isDemoMode()) return;
    var host = document.getElementById('tab-eprofile-content') || document.getElementById('tab-profile-content');
    if (!host) return;
    var d = loadProfile();
    // seed name from account
    if (!d.name) {
      d.name = localStorage.getItem('mt_profile_name') ||
        (document.getElementById('userNameDisplay') && document.getElementById('userNameDisplay').textContent) || '';
      try { if (d.name.charAt(0) === '"') d.name = JSON.parse(d.name); } catch (e) {}
    }
    if (!d.reportingTo && !d.department) {
      // auto defaults when account exists
      d.reportingTo = d.reportingTo || '— (auto on hire)';
      d.startDate = d.startDate || '';
      d.department = d.department || '';
    }
    var initials = String(d.name || 'SP').split(/\s+/).map(function (x) { return x[0]; }).slice(0, 2).join('') || 'SP';

    var personalFull =
      '<div class="grid md:grid-cols-2 gap-3">' +
      field('Name', 'sp_name', d.name) +
      field('Nickname (shown on Home)', 'sp_nickname', d.nickname || '') +
      field('Department', 'sp_department', d.department || '') +
      field('Start date', 'sp_startDate', d.startDate || '', 'date') +
      field('Reporting to', 'sp_reportingTo', d.reportingTo || '') +
      field('Address', 'sp_address', d.address || '', 'textarea') +
      field('Birthday', 'sp_birthday', d.birthday || '', 'date') +
      field('Email', 'sp_email', d.email || '', 'email') +
      field('Contact number', 'sp_contact', d.contact || '', 'tel') +
      '</div>';

    var personalLimited =
      '<div class="grid md:grid-cols-2 gap-3">' +
      '<div class="text-xs"><span class="text-slate-500">Name</span><p class="font-bold">' + (d.name || '—') + '</p></div>' +
      '<div class="text-xs"><span class="text-slate-500">Nickname</span><p class="font-bold">' + (d.nickname || '—') + '</p></div>' +
      '<div class="text-xs"><span class="text-slate-500">Department</span><p class="font-bold">' + (d.department || '—') + '</p></div>' +
      '<div class="text-xs"><span class="text-slate-500">Start date</span><p class="font-bold">' + (d.startDate || '—') + '</p></div>' +
      '<div class="text-xs"><span class="text-slate-500">Reporting to</span><p class="font-bold">' + (d.reportingTo || '—') + '</p></div>' +
      '<div class="text-xs"><span class="text-slate-500">Birthday</span><p class="font-bold">' + (d.birthday || '—') + '</p></div>' +
      '</div>';

    var requirements =
      '<div class="bg-white rounded-2xl border p-4 mt-4 text-xs">' +
      '<h3 class="font-bold text-sm mb-2">Requirements Submitted</h3>' +
      reqRow('Resume', 'resume', d) +
      reqRow('ID', 'id', d) +
      reqRow('Gotyme Account number', 'gotyme', d) +
      (d.gotyme_no || full ? field('Gotyme account no.', 'sp_gotyme_no', d.gotyme_no || '') : '') +
      reqRow('Fit to work certificate', 'fitwork', d) +
      reqRow('Brgy Certificate', 'brgy', d) +
      '</div>';

    var emergency =
      '<div class="bg-white rounded-2xl border p-4 mt-4 text-xs">' +
      '<h3 class="font-bold text-sm mb-2">Contact person</h3>' +
      '<div class="grid md:grid-cols-2 gap-3">' +
      field('Name', 'sp_cp_name', d.cp_name || '') +
      field('Contact number', 'sp_cp_contact', d.cp_contact || '', 'tel') +
      field('Relationship', 'sp_cp_rel', d.cp_rel || '') +
      field('Address', 'sp_cp_address', d.cp_address || '', 'textarea') +
      '</div></div>';

    var coverData = localStorage.getItem('mt_cover_photo') || '';
    var coverZoom = parseFloat(localStorage.getItem('mt_cover_zoom') || '1') || 1;
    var coverStyle = coverData
      ? 'background-image:url(' + coverData + ');background-size:' + (coverZoom * 100) + '%;background-position:center;background-repeat:no-repeat;'
      : 'background:linear-gradient(90deg,#064e3b,#059669,#34d399);';
    host.innerHTML =
      '<div id="spCover" class="rounded-2xl h-44 md:h-56 mb-0 relative overflow-hidden" style="' + coverStyle + '">' +
      '<div class="absolute right-2 bottom-2 flex flex-wrap gap-1 z-10">' +
      '<label class="cursor-pointer text-[10px] font-bold bg-white/95 px-2.5 py-1.5 rounded-lg shadow hover:bg-white">Upload<input id="spCoverFile" type="file" accept="image/*" class="hidden"></label>' +
      '<button type="button" id="spCoverZoomOut" class="text-[10px] font-bold bg-white/95 px-2 py-1.5 rounded-lg shadow" title="Zoom out">−</button>' +
      '<button type="button" id="spCoverZoomIn" class="text-[10px] font-bold bg-white/95 px-2 py-1.5 rounded-lg shadow" title="Zoom in">+</button>' +
      '<button type="button" id="spCoverReset" class="text-[10px] font-bold bg-white/95 px-2 py-1.5 rounded-lg shadow">Reset</button>' +
      '</div></div>' +
      '<div class="flex flex-wrap items-end gap-4 -mt-10 px-3 relative z-10 mb-4">' +
      '<div id="spAvatar" class="w-20 h-20 rounded-full bg-emerald-800 text-white flex items-center justify-center font-bold text-xl border-4 border-white shadow overflow-hidden relative cursor-pointer" title="Change photo">' +(localStorage.getItem('mt_avatar_photo') ? '<img src="'+localStorage.getItem('mt_avatar_photo')+'" class="w-full h-full object-cover">' : initials) +'<input id="spAvatarFile" type="file" accept="image/*" class="hidden"></div>' +
      '<div class="pb-1"><h1 class="text-lg font-extrabold text-slate-900">' + (d.name || 'Service Provider') + '</h1>' +
      '<p class="text-xs text-slate-500">' + (d.nickname ? '"' + d.nickname + '"' : 'Personal Information') + '</p></div></div>' +
      '<div class="bg-white rounded-2xl border p-4 text-xs">' +
      '<div class="flex items-center justify-between mb-3">' +
      '<h2 class="font-bold text-sm">Personal Information</h2>' +
      (full ? '<span class="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-bold">Full access</span>' :
        '<span class="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold">Limited view</span>') +
      '</div>' +
      (full ? personalFull : personalLimited) +
      (full ? '<button type="button" id="spSave" class="mt-3 px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold">Save profile</button>' : '') +
      '</div>' +
      (full ? requirements + emergency : '') +
      '<div class="bg-white rounded-2xl border p-4 mt-4 text-xs">' +
      '<div class="font-extrabold text-sm mb-2">Contracts</div>' +
      '<p class="text-slate-500">No contract documents are available in this profile.</p></div>' +
      '<div class="bg-white rounded-2xl border p-4 mt-4 text-xs">' +
      '<div class="font-extrabold text-sm mb-2">Assigned Projects</div>' +
      '<p class="text-slate-500">No project assignments are available in this profile.</p></div>' +
      '<div class="bg-white rounded-2xl border p-4 mt-4 text-xs">' +
      '<div class="font-extrabold text-sm mb-2">Merits and Demerits</div>' +
      '<p class="text-slate-500">No merit or demerit records are available in this profile.</p></div>' +
      '<div class="bg-white rounded-2xl border p-4 mt-4 text-xs">' +
      '<div class="font-extrabold text-sm mb-2">Posts</div>' +
      '<textarea class="w-full border rounded-xl p-2" rows="2" placeholder="Share an update..."></textarea>' +
      '<button type="button" class="mt-2 px-3 py-1.5 rounded-lg bg-emerald-800 text-white font-bold">Post</button></div>' +
      '<div class="bg-white rounded-2xl border p-4 mt-4 text-xs">' +
      '<div class="font-extrabold text-sm mb-2">Reports (SOD · Mid Day · EOD)</div>' +
      '<div class="grid grid-cols-3 gap-2">' +
      '<button type="button" class="border rounded-xl py-3 font-bold">SOD</button>' +
      '<button type="button" class="border rounded-xl py-3 font-bold">Mid Day</button>' +
      '<button type="button" class="border rounded-xl py-3 font-bold">EOD</button></div></div>';

    if (full) {
      var save = document.getElementById('spSave');
      if (save) {
        save.onclick = function () {
          var next = {
            name: val('sp_name'),
            nickname: val('sp_nickname'),
            department: val('sp_department'),
            startDate: val('sp_startDate'),
            reportingTo: val('sp_reportingTo'),
            address: val('sp_address'),
            birthday: val('sp_birthday'),
            email: val('sp_email'),
            contact: val('sp_contact'),
            gotyme_no: val('sp_gotyme_no'),
            req_resume: chk('req_resume'),
            req_id: chk('req_id'),
            req_gotyme: chk('req_gotyme'),
            req_fitwork: chk('req_fitwork'),
            req_brgy: chk('req_brgy'),
            cp_name: val('sp_cp_name'),
            cp_contact: val('sp_cp_contact'),
            cp_rel: val('sp_cp_rel'),
            cp_address: val('sp_cp_address')
          };
          saveProfile(next);
          applyNicknameHome();
          alert('Profile saved. Nickname will show on Home: ' + (next.nickname || next.name));
        };
      }

    // Cover photo upload + zoom
    (function wireCover() {
      var cover = document.getElementById('spCover');
      var file = document.getElementById('spCoverFile');
      var z = parseFloat(localStorage.getItem('mt_cover_zoom') || '1') || 1;
      function applyZoom() {
        if (!cover) return;
        var src = localStorage.getItem('mt_cover_photo');
        if (!src) return;
        cover.style.backgroundImage = 'url(' + src + ')';
        cover.style.backgroundSize = (z * 100) + '%';
        cover.style.backgroundPosition = 'center';
        cover.style.backgroundRepeat = 'no-repeat';
        localStorage.setItem('mt_cover_zoom', String(z));
      }
      if (file) {
        file.onchange = function () {
          var f = file.files && file.files[0];
          if (!f) return;
          if (f.size > 2.5 * 1024 * 1024) {
            alert('Please use an image under 2.5MB.');
            return;
          }
          var reader = new FileReader();
          reader.onload = function () {
            try {
              localStorage.setItem('mt_cover_photo', reader.result);
              z = 1;
              localStorage.setItem('mt_cover_zoom', '1');
              applyZoom();
            } catch (e) {
              alert('Could not save image (storage full). Try a smaller photo.');
            }
          };
          reader.readAsDataURL(f);
        };
      }
      var zin = document.getElementById('spCoverZoomIn');
      var zout = document.getElementById('spCoverZoomOut');
      var rst = document.getElementById('spCoverReset');
      if (zin) zin.onclick = function () { z = Math.min(2.5, z + 0.1); applyZoom(); };
      if (zout) zout.onclick = function () { z = Math.max(0.5, z - 0.1); applyZoom(); };
      if (rst) rst.onclick = function () {
        localStorage.removeItem('mt_cover_photo');
        localStorage.setItem('mt_cover_zoom', '1');
        z = 1;
        if (cover) {
          cover.style.backgroundImage = '';
          cover.style.background = 'linear-gradient(90deg,#064e3b,#059669,#34d399)';
        }
      };
    })();

    (function wireAvatar() {
      var av = document.getElementById('spAvatar');
      var af = document.getElementById('spAvatarFile');
      if (av && af) {
        av.onclick = function () { af.click(); };
        af.onchange = function () {
          var f = af.files && af.files[0];
          if (!f) return;
          var reader = new FileReader();
          reader.onload = function () {
            try {
              localStorage.setItem('mt_avatar_photo', reader.result);
              av.innerHTML = '<img src="'+reader.result+'" class="w-full h-full object-cover"><input id="spAvatarFile" type="file" accept="image/*" class="hidden">';
              af = document.getElementById('spAvatarFile');
              av.onclick = function () { af.click(); };
            } catch (e) { alert('Image too large for storage.'); }
          };
          reader.readAsDataURL(f);
        };
      }
    })();


    }
  }

  function val(id) {
    var el = document.getElementById(id);
    return el ? el.value.trim() : '';
  }
  function chk(id) {
    var el = document.getElementById(id);
    return !!(el && el.checked);
  }

  function onTab(id) {
    if (id === 'eprofile' || id === 'profile') {
      // The authenticated per-user Profile (mt-access-control.js) owns this page when loaded.
      if (!window.MTProfile) renderProfile(true);
      applyNicknameHome();
    }
    if (id === 'home' || id === 'ehome') applyNicknameHome();
  }

  // Limited public card when opening another person's V-Card-like view
  window.mtViewLimitedProfile = function (data) {
    if (!data && !isDemoMode()) {
      alert('Profile data is unavailable.');
      return;
    }
    var d = data || loadProfile();
    alert(
      'Limited profile view\n\n' +
      'Name: ' + (d.name || '—') + '\n' +
      'Nickname: ' + (d.nickname || '—') + '\n' +
      'Department: ' + (d.department || '—') + '\n' +
      'Start date: ' + (d.startDate || '—') + '\n' +
      'Reporting to: ' + (d.reportingTo || '—') + '\n' +
      'Birthday: ' + (d.birthday || '—')
    );
  };

  function boot() {
    applyNicknameHome();
    var prev = window.switchTab;
    if (!window.__mtSvcProfSwitch) {
      window.__mtSvcProfSwitch = true;
      window.switchTab = function (id) {
        try { if (typeof prev === 'function') prev(id); } catch (e) {}
        setTimeout(function () { onTab(id); }, 40);
      };
    }
    console.log('[ThryveOne] Service Provider profile loaded');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', function () { setTimeout(boot, 400); });
})();