(function () {
  "use strict";

  var roleMap = Object.freeze({
    management: "Management",
    hr_admin: "HR Admin",
    hr_intern: "HR Intern",
    oic: "OIC",
    independent_contractor: "Independent Contractor",
    contractor: "Independent Contractor",
    intern: "General Intern"
  });

  function normalizeRole(role) {
    return role === "contractor" ? "independent_contractor" : String(role || "").toLowerCase();
  }

  function getProfile() {
    var auth = window.MTAuth;
    var session = auth && auth.getSession ? auth.getSession() : null;
    var user = session && session.user ? session.user : (auth && auth.getUser ? auth.getUser() : null);
    if (!user || user.status !== "active") return null;
    if (!roleMap[normalizeRole(user.role)]) return null;
    return user;
  }

  function setError(message) {
    var node = document.getElementById("auth-error");
    if (node) node.textContent = message || "";
  }

  function showGate(show) {
    var gate = document.getElementById("auth-gate");
    if (gate) gate.classList.toggle("auth-hidden", !show);
  }

  function enterAuthenticated(profile) {
    showGate(false);
    if (typeof window.MTFrontendActivate === "function") {
      window.MTFrontendActivate({
        role: normalizeRole(profile.role),
        status: profile.status,
        fullName: profile.fullName || profile.full_name || "",
        email: profile.email || "",
        contact: profile.contact || "",
        department: profile.department || "",
        position: profile.position || ""
      });
    }
  }

  function leaveAuthenticated() {
    showGate(true);
    if (typeof window.MTFrontendDeactivate === "function") window.MTFrontendDeactivate();
  }

  window.MTNewFrontendAuth = Object.freeze({
    roleLabels: roleMap,
    normalizeRole: normalizeRole,
    getAuthenticatedProfile: getProfile,
    canUseProductionDemo: function () { return false; }
  });

  document.addEventListener("DOMContentLoaded", function () {
    var form = document.getElementById("auth-form");
    var submit = document.getElementById("auth-submit");
    var logout = document.getElementById("logout-button");

    if (form) form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!window.MTAuth) {
        setError("Sign-in is unavailable because authentication did not initialize.");
        return;
      }
      submit.disabled = true;
      submit.textContent = "Signing in...";
      setError("");
      var result = await window.MTAuth.signIn({
        email: document.getElementById("auth-email").value,
        password: document.getElementById("auth-password").value
      });
      submit.disabled = false;
      submit.textContent = "Sign in";
      document.getElementById("auth-password").value = "";
      if (!result || !result.ok) {
        setError(result && result.error ? result.error : "Sign-in failed. Please try again.");
        return;
      }
      var profile = getProfile();
      if (profile) enterAuthenticated(profile);
      else setError("Your account profile could not be activated.");
    });

    if (logout) logout.addEventListener("click", async function () {
      logout.disabled = true;
      try {
        await window.MTAuth.signOut();
      } catch (error) {
        setError("Sign-out could not be completed. Please try again.");
        return;
      } finally {
        logout.disabled = false;
      }
      leaveAuthenticated();
    });

    if (window.MTAuth && typeof window.MTAuth.onAuthStateChange === "function") {
      window.MTAuth.onAuthStateChange(function (state) {
        if (!state || !state.initialized) return;
        var profile = getProfile();
        if (profile) enterAuthenticated(profile);
        else leaveAuthenticated();
      });
    }

    if (window.MTAuth && typeof window.MTAuth.initialize === "function") {
      window.MTAuth.initialize().then(function (result) {
        if (!result || !result.ok) {
          if (result && result.error) setError(result.error);
          leaveAuthenticated();
          return;
        }
        var profile = getProfile();
        if (profile) enterAuthenticated(profile);
        else leaveAuthenticated();
      }).catch(function () {
        setError("Sign-in is unavailable right now. Please try again.");
        leaveAuthenticated();
      });
    } else {
      setError("Sign-in is unavailable because authentication did not initialize.");
      leaveAuthenticated();
    }
  });
})();
