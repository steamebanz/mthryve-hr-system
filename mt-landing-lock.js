
(function () {
  function lockLanding() {
    var auth = document.getElementById('authContainer');
    if (!auth) return;
    auth.style.setProperty('background-color', '#0a2814', 'important');
    auth.style.setProperty('color', '#f8fafc', 'important');
    // Remove any theme-pack classes from auth
    auth.querySelectorAll('[style]').forEach(function (el) {
      // don't strip intentional inline, but force key buttons
    });
    var st = document.getElementById('mtLandingForce');
    if (!st) {
      st = document.createElement('style');
      st.id = 'mtLandingForce';
      document.head.appendChild(st);
    }
    st.textContent = [
      '#authContainer{background-color:#0a2814!important;color:#f8fafc!important;}',
      '#authContainer .text-thryve-500,#authContainer .text-amber-400{color:#c9a227!important;}',
      '#authContainer button.bg-gradient-to-r{background:linear-gradient(90deg,#1a5f2a,#c9a227)!important;color:#0a2814!important;}',
      '/* theme styles never target auth */'
    ].join('');
  }
  function boot() {
    lockLanding();
    setInterval(lockLanding, 1500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
