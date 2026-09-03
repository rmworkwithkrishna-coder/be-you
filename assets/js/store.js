/* ============================================================
   STORE — accounts, password hashing, per-user persistence
   Data never leaves the browser: everything sits in localStorage.
   ============================================================ */
const Store = (function () {

  const K_ACCOUNTS = "beyou.accounts";
  const K_SESSION  = "beyou.session";
  const K_USER     = u => "beyou.user." + u.toLowerCase();
  /* a Google account lives under its email, prefixed so it cannot collide
     with a username someone chose */
  const storageKey = (doc) => (doc.provider === "google" ? "google:" + doc.email : doc.username).toLowerCase();
  const K_THEME    = "beyou.theme";

  /* ---------- tiny helpers ---------- */
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const todayISO = (d) => {
    const x = d ? new Date(d) : new Date();
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  };
  /* All persistence goes through Vault, which mirrors localStorage and
     IndexedDB so losing one does not lose the account. */
  const read = (k, fb) => {
    try { const v = Vault.get(k); return v ? JSON.parse(v) : fb; } catch (e) { return fb; }
  };
  const write = (k, v) => Vault.set(k, JSON.stringify(v));
  const drop = (k) => Vault.remove(k);

  /* ============================================================
     Pure-JS SHA-256 → HMAC → PBKDF2.
     Used when window.crypto.subtle is unavailable (e.g. a browser
     that treats file:// as an insecure origin). Same algorithm,
     fewer iterations so it stays responsive.
     ============================================================ */
  const KC = new Uint32Array([
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ]);
  const rotr = (x, n) => ((x >>> n) | (x << (32 - n))) >>> 0;

  function sha256(data) {
    let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const l = data.length;
    const buf = new Uint8Array((l + 9 + 63) & ~63);
    buf.set(data); buf[l] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(buf.length - 8, Math.floor(l / 536870912));
    dv.setUint32(buf.length - 4, (l << 3) >>> 0);
    const w = new Uint32Array(64);
    for (let i = 0; i < buf.length; i += 64) {
      for (let t = 0; t < 16; t++) w[t] = dv.getUint32(i + t * 4);
      for (let t = 16; t < 64; t++) {
        const a1 = w[t-15], a2 = w[t-2];
        const s0 = (rotr(a1,7) ^ rotr(a1,18) ^ (a1 >>> 3)) >>> 0;
        const s1 = (rotr(a2,17) ^ rotr(a2,19) ^ (a2 >>> 10)) >>> 0;
        w[t] = (w[t-16] + s0 + w[t-7] + s1) >>> 0;
      }
      let [a,b,c,d,e,f,g,h] = H;
      for (let t = 0; t < 64; t++) {
        const S1 = (rotr(e,6) ^ rotr(e,11) ^ rotr(e,25)) >>> 0;
        const ch = ((e & f) ^ (~e & g)) >>> 0;
        const t1 = (h + S1 + ch + KC[t] + w[t]) >>> 0;
        const S0 = (rotr(a,2) ^ rotr(a,13) ^ rotr(a,22)) >>> 0;
        const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H = [(H[0]+a)>>>0,(H[1]+b)>>>0,(H[2]+c)>>>0,(H[3]+d)>>>0,(H[4]+e)>>>0,(H[5]+f)>>>0,(H[6]+g)>>>0,(H[7]+h)>>>0];
    }
    const out = new Uint8Array(32), odv = new DataView(out.buffer);
    H.forEach((v, i) => odv.setUint32(i * 4, v));
    return out;
  }

  function hmac(key, msg) {
    if (key.length > 64) key = sha256(key);
    const pad = new Uint8Array(64); pad.set(key);
    const ipad = new Uint8Array(64), opad = new Uint8Array(64);
    for (let i = 0; i < 64; i++) { ipad[i] = pad[i] ^ 0x36; opad[i] = pad[i] ^ 0x5c; }
    const inner = new Uint8Array(64 + msg.length); inner.set(ipad); inner.set(msg, 64);
    const h1 = sha256(inner);
    const outer = new Uint8Array(96); outer.set(opad); outer.set(h1, 64);
    return sha256(outer);
  }

  function pbkdf2JS(pass, salt, iters) {
    const enc = new TextEncoder();
    const pw = enc.encode(pass);
    const block = new Uint8Array(salt.length + 4);
    block.set(salt); block[salt.length + 3] = 1;
    let u = hmac(pw, block);
    const acc = u.slice();
    for (let i = 1; i < iters; i++) {
      u = hmac(pw, u);
      for (let j = 0; j < 32; j++) acc[j] ^= u[j];
    }
    return acc;
  }

  const toHex = (bytes) => Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("");
  const fromHex = (hex) => new Uint8Array((hex.match(/../g) || []).map(h => parseInt(h, 16)));

  function randomSalt() {
    const s = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(s);
    else for (let i = 0; i < 16; i++) s[i] = Math.floor(Math.random() * 256);
    return s;
  }

  const hasSubtle = () => !!(window.crypto && window.crypto.subtle && window.crypto.subtle.importKey);

  async function derive(password, saltBytes, algo, iters) {
    if (algo === "subtle") {
      const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
      const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: saltBytes, iterations: iters, hash: "SHA-256" }, key, 256);
      return new Uint8Array(bits);
    }
    return pbkdf2JS(password, saltBytes, iters);
  }

  /* constant-time-ish compare */
  function same(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  /* ---------- default user document ---------- */
  function blankUser(username) {
    return {
      username,
      provider: "password",
      email: "",
      createdAt: new Date().toISOString(),
      onboarded: false,
      profile: {
        name: "", age: null, gender: "", occupation: "",
        schedule: { start: "", end: "", hours: null, days: [] },
        freeTime: [], happy: [], vision: "", tracks: [],
        weightKg: null, heightCm: null, diet: "veg", level: "easy", currency: "₹"
      },
      tasks: [],
      goals: [],
      food: { logs: [], cursor: {} },
      exercise: { logs: [], cursor: {} },
      finance: { income: 0, model: "", custom: { need: 50, want: 30, save: 20 }, locked: false, expenses: [] },
      personal: { moods: [], journal: [] },
      updatedAt: Date.now(),
      meta: { lastPlanDate: "", quoteIdx: Math.floor(Math.random() * 80), planVersion: 1, deleted: {} }
    };
  }

  /* fill in anything a older/partial document is missing */
  function hydrate(doc, username) {
    const base = blankUser(username);
    const merge = (a, b) => {
      Object.keys(b).forEach(k => {
        if (a[k] === undefined || a[k] === null) a[k] = b[k];
        else if (!Array.isArray(b[k]) && typeof b[k] === "object" && typeof a[k] === "object") merge(a[k], b[k]);
      });
      return a;
    };
    return merge(doc || {}, base);
  }

  /* ---------- live state ---------- */
  let current = null;   // hydrated user document
  const listeners = [];

  const api = {
    uid, todayISO,

    onChange(fn) { listeners.push(fn); },
    emit() { listeners.forEach(fn => fn(current)); },

    /* ----- startup ----- */
    async boot() { return Vault.boot(); },
    health: () => Vault.health(),

    /* ----- accounts ----- */
    accounts: () => read(K_ACCOUNTS, {}),
    userExists: (u) => !!read(K_ACCOUNTS, {})[String(u || "").toLowerCase()],

    async signup(username, password) {
      const u = String(username).trim();
      const key = u.toLowerCase();
      if (u.length < 3) throw new Error("Username needs at least 3 characters.");
      if (!/^[a-zA-Z0-9_. -]+$/.test(u)) throw new Error("Use letters, numbers, spaces, dot, dash or underscore only.");
      if (password.length < 6) throw new Error("Password needs at least 6 characters.");
      const accounts = read(K_ACCOUNTS, {});
      if (accounts[key]) throw new Error("That username is already taken on this device.");

      const algo = hasSubtle() ? "subtle" : "js";
      const iters = algo === "subtle" ? 150000 : 20000;
      const salt = randomSalt();
      const hash = toHex(await derive(password, salt, algo, iters));

      accounts[key] = { username: u, salt: toHex(salt), hash, algo, iters, provider: "password", createdAt: new Date().toISOString() };

      current = blankUser(u);
      const saved = write(K_ACCOUNTS, accounts) && write(K_USER(key), current) && write(K_SESSION, key);
      if (!saved) {
        current = null;
        throw new Error("This browser is not letting the app save anything, so the account would vanish. Turn off private browsing, or allow site data for this page, and try again.");
      }
      api.emit();
      return current;
    },

    async login(username, password) {
      const key = String(username).trim().toLowerCase();
      const accounts = read(K_ACCOUNTS, {});
      const acc = accounts[key];
      if (!acc) throw new Error("No account with that username on this device.");
      const hash = toHex(await derive(password, fromHex(acc.salt), acc.algo || "js", acc.iters || 20000));
      if (!same(hash, acc.hash)) throw new Error("Wrong password. Try again.");
      current = hydrate(read(K_USER(key), null), acc.username);
      write(K_SESSION, key);
      api.emit();
      return current;
    },

    /* Google accounts are keyed by email and carry no password. */
    loginWithGoogle(identity) {
      const key = "google:" + String(identity.email).toLowerCase();
      const accounts = read(K_ACCOUNTS, {});
      let acc = accounts[key];
      const isNew = !acc;
      if (isNew) {
        acc = { username: identity.email, provider: "google", email: identity.email,
                name: identity.name || "", picture: identity.picture || "",
                createdAt: new Date().toISOString() };
      } else {
        acc.name = identity.name || acc.name;
        acc.picture = identity.picture || acc.picture;
      }
      accounts[key] = acc;

      current = isNew ? blankUser(identity.email) : hydrate(read(K_USER(key), null), identity.email);
      current.provider = "google";
      current.email = identity.email;
      if (identity.name && !current.profile.name) current.profile.name = identity.name.split(" ")[0];

      const ok = write(K_ACCOUNTS, accounts) && write(K_USER(key), current) && write(K_SESSION, key);
      if (!ok) {
        current = null;
        throw new Error("This browser is not letting the app save anything, so signing in would not stick. Turn off private browsing, or allow site data for this page.");
      }
      api.emit();
      return { user: current, isNew };
    },

    resume() {
      const key = read(K_SESSION, null);
      if (!key) return null;
      const acc = read(K_ACCOUNTS, {})[key];
      if (!acc) return null;
      current = hydrate(read(K_USER(key), null), acc.username);
      return current;
    },

    logout() {
      current = null;
      drop(K_SESSION);
    },

    async changePassword(oldPass, newPass) {
      if (!current) throw new Error("Not logged in.");
      if (current.provider === "google") throw new Error("You sign in with Google, so there is no password here to change.");
      const key = current.username.toLowerCase();
      const accounts = read(K_ACCOUNTS, {});
      const acc = accounts[key];
      const oldHash = toHex(await derive(oldPass, fromHex(acc.salt), acc.algo || "js", acc.iters || 20000));
      if (!same(oldHash, acc.hash)) throw new Error("Current password is not right.");
      if (newPass.length < 6) throw new Error("New password needs at least 6 characters.");
      const algo = hasSubtle() ? "subtle" : "js";
      const iters = algo === "subtle" ? 150000 : 20000;
      const salt = randomSalt();
      acc.salt = toHex(salt);
      acc.hash = toHex(await derive(newPass, salt, algo, iters));
      acc.algo = algo; acc.iters = iters;
      accounts[key] = acc;
      write(K_ACCOUNTS, accounts);
    },

    /* ----- user document ----- */
    get: () => current,
    save() {
      if (!current) return true;
      current.updatedAt = Date.now();
      const ok = write(K_USER(storageKey(current)), current);
      if (typeof Sync !== "undefined") Sync.schedule();
      api.emit();
      if (!ok && !api._warned) {
        api._warned = true;
        if (typeof UI !== "undefined" && UI.toast) UI.toast("This browser is blocking saves — your changes will not survive a refresh.");
      }
      return ok;
    },
    /* mutate + persist in one step */
    update(fn) {
      if (!current) return;
      fn(current);
      api.save();
    },

    /* Record that something was deleted, so a sync from another device
       does not bring it back. */
    forget(id) {
      if (!current || !id) return;
      current.meta.deleted = current.meta.deleted || {};
      current.meta.deleted[id] = Date.now();
      /* keep the tombstone list from growing without bound */
      const ids = Object.keys(current.meta.deleted);
      if (ids.length > 800) delete current.meta.deleted[ids[0]];
    },

    /* Swap in a merged document that came back from sync. */
    replace(doc) {
      if (!current || !doc) return;
      current = doc;
      write(K_USER(storageKey(current)), current);
      api.emit();
    },

    deleteAccount() {
      if (!current) return;
      const key = storageKey(current);
      const accounts = read(K_ACCOUNTS, {});
      delete accounts[key];
      write(K_ACCOUNTS, accounts);
      drop(K_USER(key));
      drop(K_SESSION);
      current = null;
    },

    exportJSON() {
      return JSON.stringify(current, null, 2);
    },

    /* ----- theme ----- */
    theme: {
      /* an explicit choice wins; otherwise take whatever the host has
         already stamped on <html>, and fall back to the OS setting */
      get() {
        const saved = read(K_THEME, null);
        if (saved) return saved;
        const stamped = document.documentElement.getAttribute("data-theme");
        if (stamped === "dark" || stamped === "light") return stamped;
        return (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
      },
      set(v) { write(K_THEME, v); document.documentElement.setAttribute("data-theme", v); },
      toggle() { const next = api.theme.get() === "dark" ? "light" : "dark"; api.theme.set(next); return next; }
    }
  };

  return api;
})();
