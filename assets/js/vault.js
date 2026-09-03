/* ============================================================
   VAULT — durable storage
   localStorage alone is fragile: private windows refuse it, and
   Safari clears it after a week of not visiting. So everything is
   mirrored into IndexedDB, which survives more, and the browser is
   asked to mark the data persistent. Either store can rebuild the
   other, and a write that genuinely fails is reported rather than
   swallowed.
   ============================================================ */
const Vault = (function () {

  const DB = "beyou", STORE = "kv", VERSION = 1;
  let db = null;
  let mirrored = false;          // is IndexedDB actually working?
  let localOK = null;            // is localStorage actually working?

  /* ---------- localStorage ---------- */
  function probeLocal() {
    if (localOK !== null) return localOK;
    try {
      const k = "beyou.probe";
      localStorage.setItem(k, "1");
      const back = localStorage.getItem(k);
      localStorage.removeItem(k);
      localOK = back === "1";
    } catch (e) {
      localOK = false;
    }
    return localOK;
  }

  const lsGet = (k) => {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  };
  const lsSet = (k, v) => {
    try { localStorage.setItem(k, v); return true; } catch (e) { return false; }
  };
  const lsDel = (k) => { try { localStorage.removeItem(k); } catch (e) { /* blocked */ } };
  const lsKeys = () => {
    try { return Object.keys(localStorage).filter(k => k.indexOf("beyou.") === 0); }
    catch (e) { return []; }
  };

  /* ---------- IndexedDB ---------- */
  function openDB() {
    return new Promise((resolve) => {
      if (!window.indexedDB) return resolve(null);
      let req;
      try { req = indexedDB.open(DB, VERSION); } catch (e) { return resolve(null); }
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
      /* a browser that hangs on open must not hang the app */
      setTimeout(() => resolve(req.readyState === "done" ? req.result : null), 3000);
    });
  }

  function idb(mode, fn) {
    return new Promise((resolve) => {
      if (!db) return resolve(null);
      let tx;
      try { tx = db.transaction(STORE, mode); } catch (e) { return resolve(null); }
      const store = tx.objectStore(STORE);
      let out = null;
      try { out = fn(store); } catch (e) { return resolve(null); }
      tx.oncomplete = () => resolve(out && out.result !== undefined ? out.result : true);
      tx.onerror = tx.onabort = () => resolve(null);
    });
  }

  const idbGet = (k) => idb("readonly", (s) => s.get(k));
  const idbSet = (k, v) => idb("readwrite", (s) => s.put(v, k));
  const idbDel = (k) => idb("readwrite", (s) => s.delete(k));
  const idbAll = () => idb("readonly", (s) => s.getAllKeys());

  /* ---------- ask the browser not to throw the data away ---------- */
  async function requestPersistence() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        if (await navigator.storage.persisted()) return true;
        return await navigator.storage.persist();
      }
    } catch (e) { /* not supported */ }
    return false;
  }

  /* ============================================================
     Public surface. Reads are synchronous off localStorage with an
     in-memory fallback; writes go to both stores.
     ============================================================ */
  const memory = {};            // last resort, and the source of truth when nothing else works

  const api = {
    /* Called once before the app renders. Restores from IndexedDB if
       localStorage has been cleared underneath us. */
    async boot() {
      probeLocal();
      db = await openDB();
      mirrored = !!db;

      if (mirrored) {
        const keys = (await idbAll()) || [];
        for (const k of keys) {
          if (String(k).indexOf("beyou.") !== 0) continue;
          const value = await idbGet(k);
          if (value == null) continue;
          memory[k] = value;
          /* localStorage lost it (cleared, evicted, or a fresh private
             window on a device that kept the database) — put it back */
          if (lsGet(k) === null) lsSet(k, value);
        }
      }

      /* seed memory from whatever localStorage already holds */
      lsKeys().forEach(k => { const v = lsGet(k); if (v !== null) memory[k] = v; });

      /* and make sure IndexedDB has a copy of it */
      if (mirrored) {
        for (const k of Object.keys(memory)) {
          if ((await idbGet(k)) == null) await idbSet(k, memory[k]);
        }
      }

      requestPersistence();      // fire and forget
      return api.health();
    },

    get(key) {
      const v = lsGet(key);
      if (v !== null) return v;
      return memory[key] !== undefined ? memory[key] : null;
    },

    /* Returns false only when the value could not be stored anywhere
       durable — the caller is expected to tell the user. */
    set(key, value) {
      memory[key] = value;
      const inLocal = lsSet(key, value);
      if (mirrored) idbSet(key, value);
      return inLocal || mirrored;
    },

    remove(key) {
      delete memory[key];
      lsDel(key);
      if (mirrored) idbDel(key);
    },

    health() {
      return {
        localStorage: probeLocal(),
        indexedDB: mirrored,
        durable: probeLocal() || mirrored
      };
    },

    requestPersistence
  };

  return api;
})();
