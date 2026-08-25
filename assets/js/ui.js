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
  const DAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];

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
           toast, modal, confirm, insightBlock, priTag, MONTHS, DAYS };
})();
