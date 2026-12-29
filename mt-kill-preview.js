
(function () {
  function kill() {
    var el = document.getElementById('mtThemePreview');
    if (el) el.remove();
    document.querySelectorAll('#tab-settings-content div, #tab-settings-content section').forEach(function (d) {
      var tx = (d.textContent || '').replace(/\s+/g, ' ').trim();
      if (!tx) return;
      if (/LIVE PREVIEW/i.test(tx) && /Primary Button/i.test(tx) && tx.length < 200) {
        d.remove();
        return;
      }
      if (/^LIVE PREVIEW$/i.test(tx)) {
        (d.closest('.rounded-xl') || d.closest('.rounded-2xl') || d.parentElement || d).remove();
      }
    });
  }
  function ensureLang() {
    if (!localStorage.getItem('mt_lang')) localStorage.setItem('mt_lang', 'en');
  }
  function boot() {
    ensureLang();
    kill();
    var prev = window.switchTab;
    if (!window.__killPrev2) {
      window.__killPrev2 = true;
      window.switchTab = function (id) {
        try { if (typeof prev === 'function') prev(id); } catch (e) {}
        if (id === 'settings') {
          setTimeout(kill, 20);
          setTimeout(kill, 200);
          setTimeout(kill, 600);
        }
      };
    }
    var obs = new MutationObserver(function () { kill(); });
    if (document.body) obs.observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
