/**
 * M-Thryve authentication + authorization layer (frontend).
 *
 * Supabase Auth is the production provider. Demo authentication is available only when explicitly
 * selected through MT_CONFIG.authMode === 'demo'. Page policies are a UI convenience; RLS remains
 * the authority for database access.
 */
(function () {
  'use strict';
  if (window.MTAuth) return;

  var SESSION_KEY = 'mt_session_v1';
  var SESSION_HOURS = 8;
  var MAX_FAILURES = 5;
  var LOCK_SECONDS = 30;

  var ROLE_LABELS = {
    management: 'Management',
    hr_admin: 'HR Admin',
    hr_intern: 'HR Intern',
    oic: 'OIC',
    independent_contractor: 'Independent Contractor',
    intern: 'Intern'
  };

  /* Page policy: which roles may open which page ids. Database access remains governed by RLS. */
  var SHARED = ['management', 'hr_admin', 'hr_intern', 'oic', 'independent_contractor', 'intern'];
  var PAGE_POLICY = {
    dashboard: ['independent_contractor', 'intern'],
    eprofile: SHARED,
    assignedpersonnel: ['oic'],
    requests: SHARED,
    history: SHARED,
    schedule: ['management', 'hr_admin', 'hr_intern', 'oic', 'independent_contractor'],
    hub: SHARED,
    documents: ['management', 'hr_admin', 'independent_contractor', 'intern'],
    hr: ['management', 'hr_admin', 'hr_intern'],
    teamoverview: ['management'],
    ojt: ['management', 'hr_admin', 'hr_intern', 'intern'],
    manpowerats: ['management', 'hr_admin', 'hr_intern'],
    reports: ['management', 'hr_admin', 'hr_intern'],
    timetracking: ['management','hr_admin','hr_intern','independent_contractor','intern'],
    finance: ['management', 'hr_admin', 'hr_intern'],
    cocreports: ['management', 'hr_admin', 'hr_intern'],
    coereports: ['management', 'hr_admin', 'hr_intern'],
    manpowerreports: ['management', 'hr_admin', 'hr_intern']
  };

  /* ---------- Demo provider (temporary) ---------- */
  var DEMO_ACCOUNTS = [
    { id: 'demo-management-1', username: 'admin', password: 'admin', role: 'management',
      fullName: 'Demo Management Account', email: '', contact: '', department: '', position: 'Management' },
    { id: 'demo-hr-admin-1', username: 'hradmin', password: 'hradmin', role: 'hr_admin',
      fullName: 'Demo HR Admin Account', email: '', contact: '', department: 'HR and Admin', position: 'HR Admin' },
    { id: 'demo-hr-intern-1', username: 'hrintern', password: 'hrintern', role: 'hr_intern',
      fullName: 'Demo HR Intern Account', email: '', contact: '', department: 'HR and Admin', position: 'HR Intern' },
    { id: 'demo-oic-1', username: 'oic', password: 'oic', role: 'oic',
      fullName: 'Demo OIC Account', email: '', contact: '', department: 'Operations', position: 'OIC' },
    { id: 'demo-contractor-1', username: 'contractor', password: 'contractor', role: 'independent_contractor',
      fullName: 'Demo Contractor Account', email: '', contact: '', department: '', position: 'Independent Contractor' },
    { id: 'demo-intern-1', username: 'intern', password: 'intern', role: 'intern',
      fullName: 'Demo Intern Account', email: '', contact: '', department: '', position: 'Intern' }
  ];

  function publicUser(account) {
    return {
      id: account.id,
      username: account.username,
      role: account.role,
      fullName: account.fullName,
      email: account.email || '',
      contact: account.contact || '',
      department: account.department || '',
      position: account.position || '',
      personId: account.personId || '',
      contracts: account.contracts || [],
      projects: account.projects || [],
      merits: account.merits || [],
      demerits: account.demerits || []
    };
  }

  function findAccount(id) {
    for (var i = 0; i < DEMO_ACCOUNTS.length; i++) {
      if (DEMO_ACCOUNTS[i].id === id) return DEMO_ACCOUNTS[i];
    }
    return null;
  }

  var failures = 0;
  var lockedUntil = 0;

  var DemoAuthProvider = {
    name: 'demo',
    signIn: function (credentials) {
      return new Promise(function (resolve) {
        // Artificial latency so the UI loading state behaves like a real network call.
        setTimeout(function () {
          var now = Date.now();
          if (now < lockedUntil) {
            resolve({ ok: false, code: 'locked', error: 'Too many failed attempts. Try again in ' +
              Math.ceil((lockedUntil - now) / 1000) + ' seconds.' });
            return;
          }
          var username = String(credentials.username || '').trim().toLowerCase();
          var password = String(credentials.password || '');
          var account = null;
          DEMO_ACCOUNTS.forEach(function (candidate) {
            if (candidate.username === username && candidate.password === password) account = candidate;
          });
          if (!account) {
            failures += 1;
            if (failures >= MAX_FAILURES) {
              failures = 0;
              lockedUntil = Date.now() + LOCK_SECONDS * 1000;
            }
            resolve({ ok: false, code: 'invalid', error: 'Invalid username or password.' });
            return;
          }
          failures = 0;
          resolve({ ok: true, user: publicUser(account) });
        }, 700);
      });
    },
    restore: function (userId) {
      var account = findAccount(userId);
      return account ? publicUser(account) : null;
    },
    signOut: function () { return Promise.resolve(); }
  };

  function unavailableProvider(message) {
    var reason = message || 'Secure sign-in is unavailable. Contact the system administrator.';
    return {
      name: 'unavailable',
      initialize: function () { return Promise.resolve({ ok: false, code: 'configuration', error: reason }); },
      signIn: function () { return Promise.resolve({ ok: false, code: 'configuration', error: reason }); },
      restore: function () { return null; },
      signOut: function () { return Promise.resolve(); },
      resetPassword: function () { return Promise.resolve({ ok: false, code: 'configuration', error: reason }); }
    };
  }

  function friendlyAuthError(error) {
    var code = String(error && error.code || '').toLowerCase();
    var message = String(error && error.message || '').toLowerCase();
    if (code === 'email_not_confirmed' || message.indexOf('email not confirmed') >= 0) {
      return { code: 'email_not_confirmed', error: 'Confirm your email address before signing in.' };
    }
    if (code === 'invalid_credentials' || message.indexOf('invalid login credentials') >= 0) {
      return { code: 'invalid_credentials', error: 'Invalid email or password.' };
    }
    if (/network|fetch|timeout|failed to connect/.test(message)) {
      return { code: 'network', error: 'Unable to reach the sign-in service. Check your connection and try again.' };
    }
    return { code: 'auth_error', error: 'Sign-in failed. Please try again or contact Management.' };
  }

  function createSupabaseProvider(client, options) {
    var activeSession = null;
    var activeUser = null;
    var stateListener = null;
    var sequence = 0;
    var pendingUserId = null;
    var pendingSession = null;
    var profileRequest = null;
    var profileRequestUserId = null;
    var authSubscription = null;
    var authEventSequence = 0;
    var config = options || {};

    function publish(result) {
      if (stateListener) stateListener(result);
      return result;
    }

    function denied(code, error) {
      activeSession = null;
      activeUser = null;
      return publish({ ok: false, code: code, error: error });
    }

    function denyAccountStatus(status) {
      var messages = {
        pending: 'Your account is pending Management approval.',
        suspended: 'Access to your account is suspended. Contact Management.',
        inactive: 'This account is inactive. Contact Management.'
      };
      var result = denied(status, messages[status]);
      try {
        return Promise.resolve(client.auth.signOut({ scope: 'local' })).then(function (signOutResult) {
          if (signOutResult && signOutResult.error) {
            console.error('[MT] Unable to clear the rejected authentication session.', signOutResult.error);
          }
          return result;
        }, function (error) {
          console.error('[MT] Unable to clear the rejected authentication session.', error);
          return result;
        });
      } catch (error) {
        console.error('[MT] Unable to clear the rejected authentication session.', error);
        return Promise.resolve(result);
      }
    }

    function publicProfile(profile, authUser) {
      var department = profile.departments && profile.departments.name || '';
      var fullName = profile.full_name || profile.fullName || authUser.email || '';
      return {
        id: profile.id,
        username: authUser.email || profile.email || '',
        email: authUser.email || profile.email || '',
        role: profile.role,
        status: profile.status,
        fullName: fullName,
        full_name: fullName,
        contact: profile.contact || profile.contact_no || '',
        departmentId: profile.department_id || '',
        department: department,
        dept: department,
        position: profile.position || '',
        personId: profile.person_id || '',
        created_at: profile.created_at || ''
      };
    }

    function loadSession(session) {
      if (!session || !session.user) {
        sequence++;
        pendingUserId = null;
        pendingSession = null;
        profileRequest = null;
        profileRequestUserId = null;
        activeSession = null;
        activeUser = null;
        return Promise.resolve(publish({ ok: true, session: null }));
      }
      if (pendingUserId !== session.user.id) {
        sequence++;
        pendingUserId = session.user.id;
        profileRequest = null;
        profileRequestUserId = null;
      }
      pendingSession = session;
      if (profileRequest && profileRequestUserId === session.user.id) return profileRequest;
      var current = sequence;
      profileRequestUserId = session.user.id;
      profileRequest = (async function () {
        var response;
        try {
          response = await client.from('profiles')
            .select('id,email,full_name,role,status,department_id,position,created_at,departments(name)')
            .eq('id', session.user.id)
            .maybeSingle();
        } catch (error) {
          if (current !== sequence) return { ok: false, code: 'session_changed', error: 'Your session changed. Please sign in again.' };
          return denied('profile_unavailable', 'We could not verify your account. Try again or contact Management.');
        }
        if (current !== sequence) return { ok: false, code: 'session_changed', error: 'Your session changed. Please sign in again.' };
        if (response.error) {
          return denied('profile_unavailable', 'We could not verify your account. Try again or contact Management.');
        }
        if (!response.data) {
          return denied('profile_missing', 'Your account has no linked personnel profile. Contact Management for assistance.');
        }
        if (response.data.status !== 'active') {
          var status = response.data.status;
          if (status === 'pending' || status === 'suspended' || status === 'inactive') {
            return await denyAccountStatus(status);
          }
          return denied('invalid_status', 'Your account status could not be verified. Contact Management.');
        }
        if (!Object.prototype.hasOwnProperty.call(ROLE_LABELS, response.data.role)) {
          return denied('invalid_role', 'Your account role could not be verified. Contact Management.');
        }

        var resolvedSession = pendingSession || session;
        activeSession = resolvedSession;
        activeUser = publicProfile(response.data, resolvedSession.user);
        return publish({
          ok: true,
          user: activeUser,
          expiresAt: resolvedSession.expires_at ? resolvedSession.expires_at * 1000 : 0
        });
      })();
      var request = profileRequest;
      request.then(function () {
        if (profileRequest === request) {
          profileRequest = null;
          profileRequestUserId = null;
        }
      }, function () {
        if (profileRequest === request) {
          profileRequest = null;
          profileRequestUserId = null;
        }
      });
      return request;
    }

    return {
      name: 'supabase',
      initialize: async function () {
        var result;
        try {
          result = await client.auth.getSession();
        } catch (error) {
          return denied('network', 'Unable to restore your session. Check your connection and try again.');
        }
        if (result.error) {
          return denied('session_unavailable', 'Your session could not be restored. Please sign in again.');
        }
        return loadSession(result.data.session);
      },
      signIn: async function (credentials) {
        var email = String(credentials.email || credentials.username || '').trim();
        var password = String(credentials.password || '');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return { ok: false, code: 'invalid_email', error: 'Enter a valid email address.' };
        }
        try {
          var result = await client.auth.signInWithPassword({ email: email, password: password });
          if (result.error) {
            var failure = friendlyAuthError(result.error);
            return { ok: false, code: failure.code, error: failure.error };
          }
          return loadSession(result.data.session);
        } catch (error) {
          var networkFailure = friendlyAuthError(error);
          return { ok: false, code: networkFailure.code, error: networkFailure.error };
        }
      },
      restore: function (userId) {
        return activeUser && activeUser.id === userId ? activeUser : null;
      },
      signOut: async function () {
        var result = await client.auth.signOut();
        if (result.error) throw new Error('Sign-out failed. Please try again.');
        authEventSequence++;
        await loadSession(null);
      },
      resetPassword: async function (email) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim())) {
          return { ok: false, code: 'invalid_email', error: 'Enter a valid email address first.' };
        }
        if (!config.redirectTo) {
          return { ok: false, code: 'redirect_not_configured', error: 'Password recovery is not configured for this deployment. Contact the administrator.' };
        }
        try {
          var result = await client.auth.resetPasswordForEmail(String(email).trim(), { redirectTo: config.redirectTo });
          if (result.error) {
            return { ok: false, code: 'reset_failed', error: 'Password recovery could not be started. Try again or contact Management.' };
          }
          return { ok: true, message: 'If the account is eligible, a password reset email will be sent.' };
        } catch (error) {
          return { ok: false, code: 'network', error: 'Unable to reach the password recovery service. Try again later.' };
        }
      },
      changePassword: async function (password) {
        var value = String(password || '');
        if (value.length < 8) {
          return { ok: false, code: 'weak_password', error: 'Password must contain at least 8 characters.' };
        }
        try {
          var result = await client.auth.updateUser({ password: value });
          if (result.error) {
            return { ok: false, code: 'password_update_failed', error: 'Password could not be changed. Sign in again and retry.' };
          }
          return { ok: true, message: 'Password changed successfully.' };
        } catch (error) {
          return { ok: false, code: 'network', error: 'Password could not be changed because the authentication service is unavailable.' };
        }
      },
      updateEmail: async function (email) {
        var value = String(email || '').trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
          return { ok: false, code: 'invalid_email', error: 'Enter a valid email address.' };
        }
        try {
          var result = await client.auth.updateUser({ email: value });
          if (result.error) {
            return { ok: false, code: 'email_update_failed', error: 'Email address could not be changed. Please try again.' };
          }
          return { ok: true, message: 'Email address updated. Confirm the change if verification is required.' };
        } catch (error) {
          return { ok: false, code: 'network', error: 'Email address could not be changed because the authentication service is unavailable.' };
        }
      },
      subscribe: function (callback) {
        stateListener = callback;
        var registration = client.auth.onAuthStateChange(function (event, session) {
          var currentEvent = ++authEventSequence;
          window.setTimeout(async function () {
            try {
              // Supabase may broadcast events across tabs; use only this tab's stored session.
              var result = await client.auth.getSession();
              if (currentEvent !== authEventSequence) return;
              if (result.error) {
                denied('session_unavailable', 'Your session could not be restored. Please sign in again.');
                return;
              }
              var ownSession = result.data.session;
              if (session && (!ownSession || session.access_token !== ownSession.access_token)) return;
              if (!session && ownSession) return;
              await loadSession(ownSession);
            } catch (error) {
              if (currentEvent !== authEventSequence) return;
              console.error('[MT] Unable to reconcile the authentication session.', error);
              denied('profile_unavailable', 'We could not verify your account. Try again or contact Management.');
            }
          }, 0);
        });
        authSubscription = registration && registration.data ? registration.data.subscription : null;
        return function () {
          authEventSequence++;
          sequence++;
          if (authSubscription) authSubscription.unsubscribe();
          authSubscription = null;
          stateListener = null;
        };
      }
    };
  }

  var runtimeConfig = window.MT_CONFIG || {};
  var provider = runtimeConfig.authMode === 'demo' ? DemoAuthProvider : unavailableProvider();
  var sessionState = null;
  var initialized = false;
  var lastError = null;
  var listeners = [];
  var unsubscribeProvider = null;

  function notifyState(result) {
    var previousUser = sessionState && sessionState.user ? sessionState.user : null;
    initialized = true;
    lastError = result && result.ok === false ? result.error : null;
    sessionState = result && result.ok && result.user ? {
      user: result.user,
      provider: provider.name,
      expiresAt: result.expiresAt || 0
    } : null;
    if (previousUser && !sessionState) {
      logAuthActivity('auth.session_expired', 'failed', {
        userId: previousUser.id,
        description: 'Authenticated session ended.',
        metadata: { reason: 'session_ended' }
      });
    }
    var state = { user: sessionState ? sessionState.user : null, initialized: initialized, error: lastError };
    listeners.slice().forEach(function (listener) {
      try { listener(state); } catch (error) { console.error('[MT] auth state listener failed'); }
    });
  }

  function readDemoSession() {
    try {
      var raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var stored = JSON.parse(raw);
      if (!stored || !stored.userId || !stored.expiresAt || Date.now() > stored.expiresAt) return null;
      var user = provider.restore(stored.userId);
      if (!user) return null;
      return { user: user, provider: provider.name, expiresAt: stored.expiresAt };
    } catch (error) { return null; }
  }

  function logAuthActivity(action, result, details) {
    try {
      if (window.MTDataService && typeof window.MTDataService.logActivity === 'function') {
        var promise = window.MTDataService.logActivity({
          action: action,
          module: 'Authentication',
          entityType: 'account',
          entityId: details && details.userId ? details.userId : null,
          description: details && details.description ? details.description : 'Authentication activity.',
          result: result,
          metadata: details && details.metadata ? details.metadata : {}
        });
        if (promise && typeof promise.catch === 'function') promise.catch(function () {});
      }
    } catch (error) {
      if (window.console && typeof window.console.error === 'function') {
        window.console.error('[MT] Authentication activity could not be recorded.');
      }
    }
  }

  var MTAuth = {
    roles: ROLE_LABELS,
    roleLabel: function (role) { return ROLE_LABELS[role] || 'Unknown role'; },
    providerName: function () { return provider.name; },
    useProvider: function (next) {
      if (!next || typeof next.signIn !== 'function' || typeof next.restore !== 'function' || typeof next.signOut !== 'function') {
        throw new Error('Auth provider must implement signIn, restore and signOut.');
      }
      if (unsubscribeProvider) unsubscribeProvider();
      provider = next;
      sessionState = null;
      initialized = false;
      lastError = null;
      unsubscribeProvider = typeof next.subscribe === 'function' ? next.subscribe(notifyState) : null;
    },
    createSupabaseProvider: createSupabaseProvider,
    createUnavailableProvider: unavailableProvider,
    initialize: function () {
      if (typeof provider.initialize === 'function') {
        return Promise.resolve(provider.initialize()).then(function (result) {
          notifyState(result);
          return result;
        });
      }
      var session = readDemoSession();
      var result = session ? { ok: true, user: session.user, expiresAt: session.expiresAt } : { ok: true, session: null };
      notifyState(result);
      return Promise.resolve(result);
    },
    signIn: function (credentials) {
      return provider.signIn(credentials).then(function (result) {
        if (result && result.ok) {
          if (provider.name === 'demo') {
            sessionStorage.setItem(SESSION_KEY, JSON.stringify({
              userId: result.user.id,
              expiresAt: Date.now() + SESSION_HOURS * 3600 * 1000
            }));
          }
          logAuthActivity('auth.login.success', 'success', {
            userId: result.user && result.user.id,
            description: 'User signed in.',
            metadata: { provider: provider.name }
          });
        } else {
          logAuthActivity('auth.login.failed', 'failed', {
            description: 'Authentication failed.',
            metadata: { code: String(result && result.code || 'auth_failed').slice(0, 80) }
          });
        }
        notifyState(result || { ok: false, error: 'Sign-in failed. Please try again.' });
        return result;
      });
    },
    signOut: function () {
      var previous = sessionState && sessionState.user ? sessionState.user : null;
      return Promise.resolve(provider.signOut()).then(function () {
        try { sessionStorage.removeItem(SESSION_KEY); } catch (error) { /* storage may be unavailable */ }
        if (previous) logAuthActivity('auth.logout', 'success', {
          userId: previous.id,
          description: 'User signed out.',
          metadata: {}
        });
        notifyState({ ok: true, session: null });
      });
    },
    resetPassword: function (email) {
      if (typeof provider.resetPassword !== 'function') {
        return Promise.resolve({ ok: false, code: 'unsupported', error: 'Password recovery is unavailable in this sign-in mode.' });
      }
      return provider.resetPassword(email);
    },
    changePassword: function (password) {
      if (typeof provider.changePassword !== 'function') {
        return Promise.resolve({ ok: false, code: 'unsupported', error: 'Password changes are unavailable in this sign-in mode.' });
      }
      return provider.changePassword(password);
    },
    updateEmail: function (email) {
      if (typeof provider.updateEmail !== 'function') {
        return Promise.resolve({ ok: false, code: 'unsupported', error: 'Email changes are unavailable in this sign-in mode.' });
      }
      return provider.updateEmail(email);
    },
    onAuthStateChange: function (listener) {
      if (typeof listener !== 'function') return function () {};
      listeners.push(listener);
      listener({ user: sessionState ? sessionState.user : null, initialized: initialized, error: lastError });
      return function () {
        listeners = listeners.filter(function (candidate) { return candidate !== listener; });
      };
    },
    getSession: function () {
      if (provider.name === 'demo') {
        var session = readDemoSession();
        if (!session) {
          try { sessionStorage.removeItem(SESSION_KEY); } catch (error) { /* storage may be unavailable */ }
        }
        return session;
      }
      return sessionState;
    },
    getUser: function () {
      var session = this.getSession();
      return session ? session.user : null;
    },
    canAccess: function (role, pageId) {
      var allowed = PAGE_POLICY[pageId];
      return !!allowed && allowed.indexOf(role) !== -1;
    },
    isManagement: function () {
      var user = this.getUser();
      return !!user && user.role === 'management';
    },
    pages: function () { return Object.keys(PAGE_POLICY); }
  };

  window.MTAuth = Object.freeze(MTAuth);
})();
