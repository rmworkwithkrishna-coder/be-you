/* ============================================================
   SYNC — the same account on every device
   Talks to Supabase over plain REST (no SDK, nothing to load).
   Your data is stored as one JSON document against your account,
   protected by row-level security so only you can read it.
   Dormant until a project URL and key are set in config.js.
   ============================================================ */
const Sync = (function () {

  const K = "beyou.sync";
  const TABLE = "be_you_docs";
  let state = null;         // { email, uid, token, refresh, expires, lastSync }
  let timer = null;
  let inFlight = null;
  const listeners = [];

  const cfg = () => (typeof CONFIG !== "undefined" ? CONFIG : {});
  const configured = () => !!(cfg().supabaseUrl && cfg().supabaseAnonKey);
  const base = () => String(cfg().supabaseUrl || "").replace(/\/+$/, "");

  function load() {
    if (state) return state;
    try { state = JSON.parse(Vault.get(K) || "null"); } catch (e) { state = null; }
    return state;
  }
  function save(next) {
    state = next;
    if (next) Vault.set(K, JSON.stringify(next));
    else Vault.remove(K);
    emit();
  }
  const onChange = (fn) => listeners.push(fn);
  const emit = () => listeners.forEach(fn => fn(status()));

  function status() {
    const s = load();
    return {
      configured: configured(),
      connected: !!(s && s.token),
      email: s ? s.email : "",
      lastSync: s ? s.lastSync : null,
      error: s ? s.error : null
    };
  }

  /* ---------- HTTP ---------- */
  async function call(path, opts) {
    opts = opts || {};
    const headers = Object.assign({
      "apikey": cfg().supabaseAnonKey,
      "Content-Type": "application/json"
    }, opts.headers || {});
    if (opts.auth !== false) {
      const s = load();
      if (s && s.token) headers["Authorization"] = "Bearer " + s.token;
    }
    const control = new AbortController();
    const t = setTimeout(() => control.abort(), 15000);
    let res;
    try {
      res = await fetch(base() + path, {
        method: opts.method || "GET",
        headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        signal: control.signal
      });
    } catch (e) {
      clearTimeout(t);
      throw new Error(navigator.onLine === false
        ? "You are offline. Your changes are saved here and will go up next time."
        : "Could not reach the sync server. Check the project URL in config.js.");
    }
    clearTimeout(t);
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
    if (!res.ok) {
      const msg = (data && (data.error_description || data.msg || data.message || data.error)) || `Request failed (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /* ---------- account ---------- */
  function keep(auth, email) {
    save({
      email: email || (auth.user && auth.user.email) || "",
      uid: auth.user ? auth.user.id : (load() || {}).uid,
      token: auth.access_token,
      refresh: auth.refresh_token,
      expires: Date.now() + (auth.expires_in || 3600) * 1000,
      lastSync: (load() || {}).lastSync || null,
      error: null
    });
  }

  async function signUp(email, password) {
    if (!configured()) throw new Error("Sync is not set up yet — add your project URL and key to config.js.");
    if (!email || !password) throw new Error("Enter an email and a password.");
    if (password.length < 6) throw new Error("The sync password needs at least 6 characters.");
    const out = await call("/auth/v1/signup", { method: "POST", auth: false, body: { email, password } });
    /* projects with email confirmation on return no session — say so plainly */
    if (!out || !out.access_token) {
      throw new Error("Account made, but this project asks for email confirmation. Confirm the email, then use Connect.");
    }
    keep(out, email);
    return status();
  }

  async function signIn(email, password) {
    if (!configured()) throw new Error("Sync is not set up yet — add your project URL and key to config.js.");
    const out = await call("/auth/v1/token?grant_type=password",
      { method: "POST", auth: false, body: { email, password } });
    if (!out || !out.access_token) throw new Error("That email and password did not work.");
    keep(out, email);
    return status();
  }

  async function refreshToken() {
    const s = load();
    if (!s || !s.refresh) throw new Error("Sign in to sync again.");
    const out = await call("/auth/v1/token?grant_type=refresh_token",
      { method: "POST", auth: false, body: { refresh_token: s.refresh } });
    if (!out || !out.access_token) throw new Error("Sign in to sync again.");
    keep(out, s.email);
  }

  function disconnect() {
    save(null);
  }

  /* ---------- merging two devices ----------
     Both sides are kept: entries are unioned by id, and anything either
     device deleted stays deleted. When the same entry exists on both,
     the device that saved more recently wins. */
  const LISTS = [["tasks"], ["goals"], ["food", "logs"], ["exercise", "logs"], ["finance", "expenses"]];

  const at = (doc, path) => path.reduce((o, k) => (o && o[k]) || null, doc);
  const setAt = (doc, path, val) => {
    let o = doc;
    for (let i = 0; i < path.length - 1; i++) { o[path[i]] = o[path[i]] || {}; o = o[path[i]]; }
    o[path[path.length - 1]] = val;
  };

  function merge(local, remote) {
    if (!remote) return local;
    if (!local) return remote;
    const localNewer = (local.updatedAt || 0) >= (remote.updatedAt || 0);
    const win = JSON.parse(JSON.stringify(localNewer ? local : remote));
    const lose = localNewer ? remote : local;

    const tombs = Object.assign({}, (lose.meta || {}).deleted, (win.meta || {}).deleted);
    win.meta = win.meta || {};
    win.meta.deleted = tombs;

    LISTS.forEach(path => {
      const a = at(win, path) || [];
      const b = at(lose, path) || [];
      const byId = new Map();
      b.forEach(x => { if (x && x.id) byId.set(x.id, x); });
      a.forEach(x => { if (x && x.id) byId.set(x.id, x); });   // the winner overwrites
      setAt(win, path, Array.from(byId.values()).filter(x => !tombs[x.id]));
    });

    /* moods are one per date rather than per id */
    const moods = new Map();
    ((lose.personal || {}).moods || []).forEach(m => moods.set(m.date, m));
    ((win.personal || {}).moods || []).forEach(m => moods.set(m.date, m));
    win.personal = win.personal || {};
    win.personal.moods = Array.from(moods.values()).sort((x, y) => String(x.date).localeCompare(String(y.date)));

    return win;
  }

  /* ---------- the round trip ---------- */
  async function pull() {
    const s = load();
    const rows = await call(`/rest/v1/${TABLE}?id=eq.${encodeURIComponent(s.uid)}&select=doc,updated_at`);
    return rows && rows.length ? rows[0].doc : null;
  }

  async function push(doc) {
    const s = load();
    await call(`/rest/v1/${TABLE}`, {
      method: "POST",
      headers: { "Prefer": "resolution=merge-duplicates,return=minimal" },
      body: [{ id: s.uid, doc, updated_at: new Date().toISOString() }]
    });
  }

  /* Pull, merge with what is here, save both ways. Safe to call often —
     overlapping calls share one round trip. */
  function run(opts) {
    if (inFlight) return inFlight;
    inFlight = (async () => {
      const s = load();
      if (!configured() || !s || !s.token) return { skipped: true };
      const local = Store.get();
      if (!local) return { skipped: true };

      try {
        if (s.expires && Date.now() > s.expires - 60000) await refreshToken();

        let remote = null;
        try {
          remote = await pull();
        } catch (e) {
          if (e.status === 401) { await refreshToken(); remote = await pull(); }
          else throw e;
        }

        const merged = merge(local, remote);
        merged.updatedAt = Date.now();
        await push(merged);
        Store.replace(merged);

        const next = load();
        next.lastSync = new Date().toISOString();
        next.error = null;
        save(next);
        return { ok: true, merged };
      } catch (e) {
        const next = load();
        if (next) { next.error = e.message; save(next); }
        if (opts && opts.loud) throw e;
        return { ok: false, error: e.message };
      }
    })().finally(() => { inFlight = null; });
    return inFlight;
  }

  /* a quiet push a few seconds after the last change */
  function schedule() {
    if (!status().connected) return;
    clearTimeout(timer);
    timer = setTimeout(() => run(), 4000);
  }

  return { configured, status, onChange, signUp, signIn, disconnect, run, schedule, merge };
})();
