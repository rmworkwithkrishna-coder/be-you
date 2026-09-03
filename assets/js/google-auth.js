/* ============================================================
   GOOGLE SIGN-IN
   Signing in with Google replaces the password, not the storage:
   the data still lives in this browser. What it buys you is not
   having to remember a password, and being recognised straight
   away on every later visit.
   ============================================================ */
const GoogleAuth = (function () {

  const SRC = "https://accounts.google.com/gsi/client";
  let loading = null;

  /* `const CONFIG` in a classic script is a lexical global, not a
     property of window — so it has to be reached by name. */
  const configured = () =>
    typeof CONFIG !== "undefined" && !!(CONFIG.googleClientId && CONFIG.googleClientId.trim());

  function loadScript() {
    if (loading) return loading;
    loading = new Promise((resolve) => {
      if (window.google && google.accounts && google.accounts.id) return resolve(true);
      const s = document.createElement("script");
      s.src = SRC;
      s.async = true;
      s.defer = true;
      s.onload = () => resolve(!!(window.google && google.accounts && google.accounts.id));
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
      setTimeout(() => resolve(!!(window.google && google.accounts && google.accounts.id)), 8000);
    });
    return loading;
  }

  /* The credential is a JWT. With no server there is nobody to verify
     the signature for us, so this is identity for convenience only —
     it is not a security boundary, and the data never leaves the
     browser regardless. */
  function readIdentity(jwt) {
    try {
      const body = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const json = decodeURIComponent(atob(body).split("").map(
        c => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2)).join(""));
      const claims = JSON.parse(json);
      if (!claims.email) return null;
      return {
        email: String(claims.email).toLowerCase(),
        name: claims.name || claims.given_name || "",
        picture: claims.picture || ""
      };
    } catch (e) {
      return null;
    }
  }

  /* Renders Google's own button into `mount`. onSignedIn gets the identity. */
  async function mountButton(mount, onSignedIn, onError) {
    if (!configured()) return false;
    const ready = await loadScript();
    if (!ready) {
      if (onError) onError("Google sign-in could not load. Check your connection, or use a username and password.");
      return false;
    }
    try {
      google.accounts.id.initialize({
        client_id: CONFIG.googleClientId.trim(),
        callback: (res) => {
          const who = res && res.credential ? readIdentity(res.credential) : null;
          if (!who) { if (onError) onError("Google did not return an account. Try again."); return; }
          onSignedIn(who);
        },
        auto_select: true,               // returning users are recognised without a click
        cancel_on_tap_outside: false
      });
      google.accounts.id.renderButton(mount, {
        theme: document.documentElement.getAttribute("data-theme") === "dark" ? "filled_black" : "outline",
        size: "large", shape: "pill", text: "continue_with", width: 280, logo_alignment: "center"
      });
      google.accounts.id.prompt();       // One Tap for people already signed in to Google
      return true;
    } catch (e) {
      if (onError) onError("Google sign-in is not configured correctly for this address.");
      return false;
    }
  }

  function signOut() {
    try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); }
    catch (e) { /* nothing to disable */ }
  }

  return { configured, mountButton, signOut, readIdentity };
})();
