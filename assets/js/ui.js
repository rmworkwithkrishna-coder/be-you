/* ============================================================
   UI — DOM helpers, modal, toast, formatting
   ============================================================ */
const UI = (function () {

  const $  = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /* escape anything that comes from the user before it touches innerHTML */
  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };

  /* ---------- formatting ---------- */
  const money = (n, cur) => (cur || "₹") + Math.round(Number(n) || 0).toLocaleString("en-IN");
  const num = (n, d) => (Math.round((Number(n) || 0) * Math.pow(10, d || 0)) / Math.pow(10, d || 0)).toLocaleString("en-IN");

  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const MONTHS_LONG = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const DAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  const weekdayLong = (iso) => DAYS[new Date(String(iso).slice(0, 10) + "T00:00:00").getDay()];

  function prettyDate(iso) {
    if (!iso) return "";
    const d = new Date(iso.length <= 10 ? iso + "T00:00:00" : iso);
    if (isNaN(d)) return iso;
    return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? " " + d.getFullYear() : ""}`;
  }
  function longToday() {
    const d = new Date();
    return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  }
  /* whole calendar days from today: 0 = today, -1 = yesterday */
  function daysBetween(iso) {
    const target = new Date(String(iso).slice(0, 10) + "T00:00:00");
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.round((target - today) / 86400000);
  }
  /* "3d 04h 12m" style countdown */
  function countdown(iso) {
    const target = new Date(iso.length <= 10 ? iso + "T23:59:59" : iso);
    let ms = target - new Date();
    const over = ms < 0;
    ms = Math.abs(ms);
    const d = Math.floor(ms / 86400000);
    const h = Math.floor(ms / 3600000) % 24;
    const m = Math.floor(ms / 60000) % 60;
    const s = Math.floor(ms / 1000) % 60;
    let text;
    if (d > 0) text = `${d}d ${String(h).padStart(2,"0")}h ${String(m).padStart(2,"0")}m`;
    else text = `${String(h).padStart(2,"0")}h ${String(m).padStart(2,"0")}m ${String(s).padStart(2,"0")}s`;
    return { text: over ? text + " over" : text + " left", over, urgent: !over && d < 3, days: d };
  }
  const timeLabel = (t) => {
    if (!t) return "";
    const [h, m] = t.split(":").map(Number);
    const ap = h >= 12 ? "pm" : "am";
    const hh = h % 12 === 0 ? 12 : h % 12;
    return `${hh}:${String(m).padStart(2, "0")} ${ap}`;
  };


  /* ---------- icons ----------
     Inline SVG, stroked in currentColor, so they inherit text colour
     and stay crisp in both themes. */
  const PATHS = {
    home:      '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9.5 20v-6h5v6"/>',
    planner:   '<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M8 3v3M16 3v3M3 9.5h18"/><path d="m8.5 14.5 2.2 2.2 4.3-4.4"/>',
    goals:     '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
    food:      '<path d="M6 3v8a2.5 2.5 0 0 0 5 0V3"/><path d="M8.5 11v10"/><path d="M17.5 3c-1.7 1.3-2.5 3.3-2.5 5.5 0 1.9.8 3 2.5 3.2V21"/>',
    exercise:  '<path d="M4 12h2.5"/><path d="M17.5 12H20"/><rect x="6.5" y="8" width="3" height="8" rx="1"/><rect x="14.5" y="8" width="3" height="8" rx="1"/><path d="M9.5 12h5"/>',
    finance:   '<rect x="2.8" y="6" width="18.4" height="13" rx="3"/><path d="M2.8 10.5h18.4"/><path d="M16.5 15h2"/>',
    personal:  '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c1.2-3.9 4-5.8 7.5-5.8s6.3 1.9 7.5 5.8"/>',
    plus:      '<path d="M12 5.5v13M5.5 12h13"/>',
    check:     '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    pencil:    '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="M14.5 6.5 17.5 9.5"/>',
    close:     '<path d="M6 6l12 12M18 6 6 18"/>',
    refresh:   '<path d="M20 11a8 8 0 1 0-.8 4.5"/><path d="M20 5v6h-6"/>',
    chevronLeft:  '<path d="m14.5 5-7 7 7 7"/>',
    chevronRight: '<path d="m9.5 5 7 7-7 7"/>',
    lock:      '<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    camera:    '<path d="M4 8.5h3l1.5-2.5h7L17 8.5h3a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18v-8A1.5 1.5 0 0 1 4 8.5Z"/><circle cx="12" cy="13.5" r="3.5"/>',
    theme:     '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor" stroke="none"/>',
    logout:    '<path d="M14.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6.5a2 2 0 0 0 2-2v-2.5"/><path d="M9.5 12H21"/><path d="m17.5 8.5 3.5 3.5-3.5 3.5"/>',
    download:  '<path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M4.5 19.5h15"/>',
    trash:     '<path d="M4.5 7h15"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7"/><path d="M6.5 7 7.5 20h9L17.5 7"/>',
    flame:     '<path d="M12 3s5 4 5 8.5a5 5 0 0 1-10 0C7 9 9 7 9 7s0 2.5 1.5 2.5S12 6 12 3Z"/>',
    quote:     '<path d="M9 7c-2.5 1-4 3.2-4 6.2V17h5v-5H7c0-2 .8-3.3 2-4Z" fill="currentColor" stroke="none"/><path d="M18 7c-2.5 1-4 3.2-4 6.2V17h5v-5h-3c0-2 .8-3.3 2-4Z" fill="currentColor" stroke="none"/>',
    sparkle:   '<path d="M12 4.5 13.6 9l4.4 1.6-4.4 1.6L12 16.7l-1.6-4.5L6 10.6 10.4 9 12 4.5Z"/>',
    calendar:  '<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M8 3v3M16 3v3M3 9.5h18"/>'
  };

  function icon(name, size) {
    const d = PATHS[name];
    if (!d) return "";
    return `<svg class="ico" viewBox="0 0 24 24" width="${size || 18}" height="${size || 18}" fill="none"
      stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"
      aria-hidden="true" focusable="false">${d}</svg>`;
  }

  /* ---------- toast ---------- */
  function toast(msg) {
    const root = $("#toast-root");
    const t = el("div", "toast", esc(msg));
    root.appendChild(t);
    setTimeout(() => { t.style.opacity = "0"; t.style.transition = "opacity .25s"; }, 2000);
    setTimeout(() => t.remove(), 2350);
  }

  /* ---------- modal ----------
     fields: [{key,label,type,value,options,required,min,max,placeholder,help}]
     returns a Promise resolving to the values object, or null if cancelled.
  --------------------------------------------------------------- */
  function modal(title, fields, opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const back = el("div", "modal-back");
      const box = el("div", "modal");
      let html = `<h3>${esc(title)}</h3>`;
      if (opts.intro) html += `<p class="card-sub" style="margin-bottom:16px">${esc(opts.intro)}</p>`;
      html += `<form id="modal-form">`;
      fields.forEach(f => {
        const id = "mf-" + f.key;
        html += `<label class="field" data-fieldwrap="${esc(f.key)}"><span>${esc(f.label)}</span>`;
        if (f.type === "select") {
          html += `<select id="${id}">` + f.options.map(o =>
            `<option value="${esc(o.value)}" ${String(o.value) === String(f.value) ? "selected" : ""}>${esc(o.label)}</option>`).join("") + `</select>`;
        } else if (f.type === "textarea") {
          html += `<textarea id="${id}" placeholder="${esc(f.placeholder || "")}">${esc(f.value || "")}</textarea>`;
        } else if (f.type === "weekdays") {
          const on = Array.isArray(f.value) ? f.value : [];
          html += `<div class="choices days" id="${id}" data-days="${esc(f.key)}">` +
            ["S","M","T","W","T","F","S"].map((d, i) =>
              `<button type="button" class="choice day ${on.indexOf(i) !== -1 ? "is-on" : ""}" data-dow="${i}"
                 aria-label="${DAYS[i]}">${d}</button>`).join("") + `</div>`;
          html += `<div class="row" style="margin-top:8px">
            <button type="button" class="btn btn-sm" data-preset="daily" style="flex:0 0 auto">Every day</button>
            <button type="button" class="btn btn-sm" data-preset="weekdays" style="flex:0 0 auto">Weekdays</button>
            <button type="button" class="btn btn-sm" data-preset="none" style="flex:0 0 auto">No repeat</button>
          </div>`;
        } else if (f.type === "chips") {
          html += `<div class="choices" id="${id}" data-chips="${esc(f.key)}">` + f.options.map(o =>
            `<button type="button" class="choice ${String(o.value) === String(f.value) ? "is-on" : ""}" data-val="${esc(o.value)}">${esc(o.label)}</button>`).join("") + `</div>`;
        } else {
          html += `<input id="${id}" type="${f.type || "text"}" value="${esc(f.value == null ? "" : f.value)}"
                   placeholder="${esc(f.placeholder || "")}" ${f.min != null ? `min="${f.min}"` : ""} ${f.max != null ? `max="${f.max}"` : ""}
                   ${f.step ? `step="${f.step}"` : ""} ${f.required ? "required" : ""}>`;
        }
        if (f.help) html += `<small class="sub">${esc(f.help)}</small>`;
        html += `</label>`;
      });
      html += `<p class="form-msg" id="modal-msg"></p>
        <div class="modal-actions">
          <button type="button" class="btn" id="modal-cancel">${esc(opts.cancelText || "Cancel")}</button>
          <button type="submit" class="btn btn-primary">${esc(opts.okText || "Save")}</button>
        </div></form>`;
      box.innerHTML = html;
      back.appendChild(box);
      $("#modal-root").appendChild(back);

      const chipState = {};
      fields.filter(f => f.type === "chips").forEach(f => { chipState[f.key] = f.value; });

      const dayState = {};
      fields.filter(f => f.type === "weekdays").forEach(f => {
        dayState[f.key] = Array.isArray(f.value) ? f.value.slice() : [];
      });
      $$("[data-days]", box).forEach(group => {
        const key = group.dataset.days;
        const paint = () => $$(".day", group).forEach(d =>
          d.classList.toggle("is-on", dayState[key].indexOf(Number(d.dataset.dow)) !== -1));
        group.addEventListener("click", (e) => {
          const btn = e.target.closest(".day");
          if (!btn) return;
          const dow = Number(btn.dataset.dow);
          const at = dayState[key].indexOf(dow);
          if (at === -1) dayState[key].push(dow); else dayState[key].splice(at, 1);
          paint();
        });
        const presets = group.nextElementSibling;
        if (presets) presets.addEventListener("click", (e) => {
          const btn = e.target.closest("[data-preset]");
          if (!btn) return;
          dayState[key] = btn.dataset.preset === "daily" ? [0, 1, 2, 3, 4, 5, 6]
                        : btn.dataset.preset === "weekdays" ? [1, 2, 3, 4, 5] : [];
          paint();
        });
      });
      $$("[data-chips]", box).forEach(group => {
        group.addEventListener("click", (e) => {
          const btn = e.target.closest(".choice");
          if (!btn) return;
          $$(".choice", group).forEach(c => c.classList.remove("is-on"));
          btn.classList.add("is-on");
          chipState[group.dataset.chips] = btn.dataset.val;
        });
      });

      const close = (val) => { back.remove(); resolve(val); };
      $("#modal-cancel", box).onclick = () => close(null);
      back.addEventListener("mousedown", (e) => { if (e.target === back) close(null); });
      document.addEventListener("keydown", function onEsc(e) {
        if (e.key === "Escape") { document.removeEventListener("keydown", onEsc); close(null); }
      });

      $("#modal-form", box).onsubmit = (e) => {
        e.preventDefault();
        const out = {};
        for (const f of fields) {
          if (f.type === "chips") { out[f.key] = chipState[f.key] || ""; }
          else if (f.type === "weekdays") { out[f.key] = (dayState[f.key] || []).slice().sort(); }
          else {
            const node = $("#mf-" + f.key, box);
            out[f.key] = f.type === "number" ? (node.value === "" ? null : Number(node.value)) : node.value.trim();
          }
          if (f.required && (out[f.key] === "" || out[f.key] == null)) {
            $("#modal-msg", box).textContent = `${f.label} is needed.`;
            return;
          }
        }
        if (opts.validate) {
          const err = opts.validate(out);
          if (err) { $("#modal-msg", box).textContent = err; return; }
        }
        close(out);
      };

      /* focus straight away — a delayed focus can steal the first
         characters someone types into the dialog */
      const first = $("input,select,textarea", box);
      if (first) first.focus();
    });
  }

  function confirm(title, message, okText) {
    return new Promise((resolve) => {
      const back = el("div", "modal-back");
      back.innerHTML = `<div class="modal">
        <h3>${esc(title)}</h3>
        <p class="card-sub" style="line-height:1.6">${esc(message)}</p>
        <div class="modal-actions">
          <button class="btn" data-no>Cancel</button>
          <button class="btn btn-danger" data-yes>${esc(okText || "Yes, do it")}</button>
        </div></div>`;
      $("#modal-root").appendChild(back);
      const close = (v) => { back.remove(); resolve(v); };
      $("[data-no]", back).onclick = () => close(false);
      $("[data-yes]", back).onclick = () => close(true);
      back.addEventListener("mousedown", (e) => { if (e.target === back) close(false); });
    });
  }

  /* ---------- reusable blocks ---------- */
  function insightBlock(items) {
    if (!items || !items.length) {
      return `<div class="insights"><div class="insight-item">
        <h4><span class="dot dot-good"></span>Nothing to fix right now</h4>
        <p>Add a little more data here and this panel will tell you what is off and how to correct it.</p>
      </div></div>`;
    }
    return `<div class="insights">` + items.map(i => `
      <div class="insight-item">
        <h4><span class="dot dot-${i.level}"></span>${esc(i.problem)}</h4>
        <p><strong>Fix:</strong> ${esc(i.fix)}</p>
      </div>`).join("") + `</div>`;
  }

  const priTag = (p) => `<span class="tag tag-${esc(p)}">${esc(p)}</span>`;

  return { $, $$, esc, el, money, num, prettyDate, longToday, daysBetween, countdown, timeLabel,
           toast, modal, confirm, insightBlock, priTag, icon, weekdayLong,
           MONTHS, MONTHS_LONG, DAYS };
})();
