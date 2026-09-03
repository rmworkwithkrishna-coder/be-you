/* ============================================================
   BARCODE — read a packet's barcode, get its nutrition
   Camera scanning where the browser supports it, typing where
   it does not. Products come from Open Food Facts and are cached
   locally, so a pack you have scanned before works offline.
   This is the only part of the app that goes to the network.
   ============================================================ */
const Barcode = (function () {

  const API = "https://world.openfoodfacts.org/api/v2/product/";
  const FIELDS = "code,product_name,product_name_en,generic_name,brands,quantity,serving_size,serving_quantity,nutriments";
  const CACHE_KEY = "beyou.barcodes";
  const TIMEOUT = 12000;

  /* ---------- local cache of everything looked up before ---------- */
  function cacheRead() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}"); } catch (e) { return {}; }
  }
  function cacheWrite(map) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(map)); } catch (e) { /* full or blocked */ }
  }
  function cacheGet(code) { return cacheRead()[code] || null; }
  function cachePut(product) {
    const map = cacheRead();
    map[product.code] = product;
    /* keep the most recent 200 so storage cannot grow without bound */
    const keys = Object.keys(map);
    if (keys.length > 200) delete map[keys[0]];
    cacheWrite(map);
  }

  /* ---------- barcode validation ---------- */
  const clean = (raw) => String(raw || "").replace(/[^0-9]/g, "");

  /* EAN-8/13 and UPC-A carry a check digit; verifying it catches typos
     before we spend a network round trip on them. */
  function checksumOK(code) {
    if (!/^\d{8}$|^\d{12}$|^\d{13}$/.test(code)) return true;   // other lengths: no check to do
    const digits = code.split("").map(Number);
    const check = digits.pop();
    digits.reverse();
    const sum = digits.reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
    return ((10 - (sum % 10)) % 10) === check;
  }

  function validate(raw) {
    const code = clean(raw);
    if (code.length < 8) return { ok: false, error: "A barcode has at least 8 digits. Check the number and try again." };
    if (code.length > 14) return { ok: false, error: "That is too long for a barcode." };
    if (!checksumOK(code)) return { ok: false, error: "That barcode's check digit does not add up — one of the digits is probably wrong." };
    return { ok: true, code };
  }

  /* ---------- reading the nutrition out of a product record ---------- */
  const num = (v) => {
    const n = typeof v === "string" ? parseFloat(v) : v;
    return typeof n === "number" && isFinite(n) && n >= 0 ? n : null;
  };

  function kcalPer100(n) {
    const direct = num(n["energy-kcal_100g"]);
    if (direct != null) return direct;
    const kj = num(n["energy-kj_100g"]) != null ? num(n["energy-kj_100g"]) : num(n["energy_100g"]);
    return kj != null ? Math.round(kj / 4.184) : null;   // energy_100g is kJ
  }

  function shape(p) {
    const n = p.nutriments || {};
    const name = (p.product_name || p.product_name_en || p.generic_name || "").trim();
    const brand = String(p.brands || "").split(",")[0].trim();
    return {
      code: String(p.code || ""),
      name: name || brand || "Unnamed product",
      brand,
      quantity: (p.quantity || "").trim(),
      servingG: num(p.serving_quantity),
      servingLabel: (p.serving_size || "").trim(),
      kcal100: kcalPer100(n),
      p100: num(n.proteins_100g),
      c100: num(n.carbohydrates_100g),
      f100: num(n.fat_100g),
      fetchedAt: new Date().toISOString()
    };
  }

  /* ---------- the lookup ---------- */
  async function lookup(raw) {
    const v = validate(raw);
    if (!v.ok) return { ok: false, error: v.error };
    const code = v.code;

    const cached = cacheGet(code);
    if (cached) return { ok: true, product: cached, cached: true };

    if (typeof fetch !== "function") {
      return { ok: false, error: "This browser cannot look products up. Type what you ate in the box below instead." };
    }

    const control = new AbortController();
    const timer = setTimeout(() => control.abort(), TIMEOUT);
    let res;
    try {
      res = await fetch(`${API}${encodeURIComponent(code)}.json?fields=${FIELDS}`,
        { signal: control.signal, headers: { Accept: "application/json" } });
    } catch (e) {
      clearTimeout(timer);
      return { ok: false, error: navigator.onLine === false
        ? "You are offline. Packs you have scanned before still work; this one needs a connection."
        : "Could not reach the food database. Check your connection and try again." };
    }
    clearTimeout(timer);

    if (res.status === 404) return { ok: false, error: notFound(code) };
    if (!res.ok) return { ok: false, error: "The food database is not responding right now. Try again in a minute." };

    let data;
    try { data = await res.json(); } catch (e) { return { ok: false, error: "The food database sent something unreadable." }; }

    if (!data || data.status === 0 || !data.product) return { ok: false, error: notFound(code) };

    const product = shape(data.product);
    if (product.kcal100 == null) {
      return { ok: false, product,
        error: `Found "${product.name}", but nobody has recorded its calories yet. Enter it by hand in the box below.` };
    }
    cachePut(product);
    return { ok: true, product };
  }

  const notFound = (code) =>
    `No product found for ${code}. It may not be in the database yet — type what you ate in the box below instead.`;

  /* ---------- camera scanning ---------- */
  const canScan = () => !!(window.BarcodeDetector && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"];

  /* Opens a camera sheet and resolves with the first barcode seen,
     or null if the viewer closes it. */
  function scan() {
    return new Promise(async (resolve) => {
      const back = document.createElement("div");
      back.className = "modal-back";
      back.innerHTML = `<div class="modal scan-modal">
        <h3>Point at the barcode</h3>
        <div class="scan-frame"><video id="scan-video" playsinline muted></video><div class="scan-line"></div></div>
        <p class="card-sub" id="scan-msg">Starting the camera…</p>
        <div class="modal-actions"><button class="btn" id="scan-cancel">Cancel</button></div>
      </div>`;
      document.getElementById("modal-root").appendChild(back);

      const video = back.querySelector("#scan-video");
      const msg = back.querySelector("#scan-msg");
      let stream = null, stop = false;

      const finish = (code) => {
        if (stop) return;
        stop = true;
        if (stream) stream.getTracks().forEach(t => t.stop());
        back.remove();
        resolve(code);
      };
      back.querySelector("#scan-cancel").onclick = () => finish(null);
      back.addEventListener("mousedown", (e) => { if (e.target === back) finish(null); });

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } }, audio: false
        });
      } catch (e) {
        msg.textContent = e && e.name === "NotAllowedError"
          ? "Camera permission was refused. Type the number instead."
          : "No camera available here. Type the number instead.";
        return;   // leave the sheet open so the message can be read
      }

      video.srcObject = stream;
      try { await video.play(); } catch (e) { /* autoplay guard */ }
      msg.textContent = "Hold the pack steady, barcode inside the frame.";

      const detector = new window.BarcodeDetector({ formats: FORMATS });
      const tick = async () => {
        if (stop) return;
        try {
          const found = await detector.detect(video);
          if (found && found.length) {
            const code = clean(found[0].rawValue);
            if (code.length >= 8) { finish(code); return; }
          }
        } catch (e) { /* a frame failed to decode; keep going */ }
        setTimeout(tick, 250);
      };
      tick();
    });
  }

  return { lookup, validate, canScan, scan, cacheGet, cachePut, shape, checksumOK, clean };
})();
