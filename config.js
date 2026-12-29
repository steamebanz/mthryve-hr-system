(function () {
  'use strict';
  // Static HTML does not expose build environment variables automatically. Hosting must inject
  // window.MT_RUNTIME_CONFIG before this file, or define the publishable key as a browser global.
  var runtime = window.MT_RUNTIME_CONFIG || window.MT_CONFIG || {};
  var publishableKey = runtime.publishableKey || runtime.anonKey ||
    window.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';

  window.MT_CONFIG = {
    url: runtime.url || 'https://lpywnczfxqlmlgimgyjt.supabase.co',
    anonKey: publishableKey,
    authMode: runtime.authMode === 'demo' ? 'demo' : 'production',
    redirectTo: runtime.redirectTo || '',
    enableLegacyCloudModules: false
  };
})();
