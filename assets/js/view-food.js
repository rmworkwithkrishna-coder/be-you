/* ============================================================
   FOOD — meal suggestions that never repeat themselves,
   and a text box that turns "2 roti and a bowl of dal" into calories.
   ============================================================ */
const ViewFood = (function () {
  const { $, $$, esc } = UI;

  let meal = pickMealForNow();
  let preview = null;
  let scanned = null;      // the product the barcode box is showing

  function pickMealForNow() {
    const h = new Date().getHours();
    if (h < 11) return "breakfast";
    if (h < 16) return "lunch";
    if (h < 19) return "snack";
    return "dinner";
  }

  function render(user) {
    const t = Engine.targets(user);
    const today = user.food.logs.filter(l => l.date === Store.todayISO());
    const kcal = today.reduce((a, l) => a + (l.kcal || 0), 0);
    const prot = today.reduce((a, l) => a + (l.p || 0), 0);
    const carb = today.reduce((a, l) => a + (l.c || 0), 0);
    const fat = today.reduce((a, l) => a + (l.f || 0), 0);
    const cursor = user.food.cursor[meal] || 0;
    const suggestions = Engine.suggestMeals(user, meal, cursor, 5);
    const goalWord = { lose: "losing weight", gain: "building muscle", maintain: "staying where you are" }[t.goal];

    return `
    <div class="stack">
      <div class="card">
        <p class="section-label">Today</p>
        <div class="stat-row">
          <div class="stat"><p class="stat-label">Calories</p><p class="stat-value">${UI.num(kcal)} <small>/ ${UI.num(t.kcal)}</small></p>
            <div class="mini-bar"><span style="width:${Math.min(100, kcal / t.kcal * 100)}%;background:${kcal > t.kcal * 1.1 ? "var(--danger)" : "var(--accent)"}"></span></div></div>
          <div class="stat"><p class="stat-label">Protein</p><p class="stat-value">${UI.num(prot)} <small>/ ${t.protein} g</small></p>
            <div class="mini-bar"><span style="width:${Math.min(100, prot / t.protein * 100)}%;background:var(--save)"></span></div></div>
          <div class="stat"><p class="stat-label">Carbs</p><p class="stat-value">${UI.num(carb)} <small>g</small></p></div>
          <div class="stat"><p class="stat-label">Fat</p><p class="stat-value">${UI.num(fat)} <small>g</small></p></div>
        </div>
        <p class="card-sub" style="margin-top:12px">Targets are set for your body and for ${esc(goalWord)}. Change them in Personal.</p>
      </div>

      <div class="card">
        <div class="card-head">
          <div><h3>What should I eat?</h3><p class="card-sub">Pick a meal — the list is filtered for you and never runs out</p></div>
        </div>
        <div class="choices" id="meal-picker" style="margin-bottom:16px">
          ${["breakfast", "lunch", "dinner", "snack"].map(m =>
            `<button class="choice ${m === meal ? "is-on" : ""}" data-meal="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join("")}
        </div>
        ${suggestions.map(s => `
          <div class="sugg">
            <div style="min-width:0">
              <div class="sugg-name">${esc(s.name)}</div>
              <div class="sugg-meta">with ${esc(s.with)}${s.tags && s.tags.includes("high-protein") ? " · high protein" : ""}${s.tags && s.tags.includes("light") ? " · light" : ""}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex:0 0 auto">
              <span class="kcal">${s.kcal} kcal</span>
              <button class="btn btn-sm" data-eat="${esc(s.name)}" data-kcal="${s.kcal}">Log</button>
            </div>
          </div>`).join("")}
        <button class="btn btn-sm" id="btn-more-food" style="margin-top:16px">${UI.icon("refresh", 15)} Show me different options</button>
      </div>

      <div class="card">
        <div class="card-head">
          <div><h3>Scan a pack</h3>
            <p class="card-sub">Point the camera at a barcode, or type the number under it</p></div>
        </div>
        <input type="text" id="bc-input" inputmode="numeric" placeholder="8901396602088" style="margin-bottom:10px">
        <div class="row">
          ${Barcode.canScan() ? `<button class="btn btn-primary" id="btn-scan" style="flex:1 1 auto">${UI.icon("camera", 16)} Scan</button>` : ""}
          <button class="btn" id="btn-bc-lookup" style="flex:1 1 auto">Look up</button>
        </div>
        ${Barcode.canScan() ? "" : `<p class="log-sub" style="margin-top:8px">This browser cannot use the camera for barcodes — typing the number works the same.</p>`}
        <div id="bc-result"></div>
      </div>

      <div class="card">
        <div class="card-head">
          <div><h3>Count what you actually ate</h3>
            <p class="card-sub">Type it the way you would say it — "2 roti, 1 bowl dal, 200g rice, 1 banana"</p></div>
        </div>
        <label class="field">
          <textarea id="food-input" placeholder="2 roti, a bowl of dal, 1 glass milk, 2 boiled eggs"></textarea>
        </label>
        <div class="row" style="flex:0 0 auto">
          <button class="btn btn-primary" id="btn-analyse-food" style="flex:0 0 auto">Calculate</button>
          <button class="btn" id="btn-clear-food" style="flex:0 0 auto">Clear</button>
        </div>
        <div id="food-result"></div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>Today's log</h3><p class="card-sub">${today.length} entr${today.length === 1 ? "y" : "ies"}</p></div></div>
        ${today.length ? today.slice().reverse().map(l => `
          <div class="log-line">
            <div style="min-width:0">
              <div>${esc(l.title || l.text)}</div>
              <div class="log-sub">${esc(l.meal)} · P ${UI.num(l.p)}g · C ${UI.num(l.c)}g · F ${UI.num(l.f)}g</div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex:0 0 auto">
              <span class="kcal">${UI.num(l.kcal)} kcal</span>
              <button class="icon-btn del" data-dellog="${l.id}" title="Remove">${UI.icon("close", 15)}</button>
            </div>
          </div>`).join("") : `<p class="empty">Nothing logged today.</p>`}
      </div>

      <div class="card">
        <div class="card-head"><div><h3>What's wrong &amp; how to fix it</h3>
          <p class="card-sub">Calories, protein and the pattern of the last week</p></div></div>
        ${UI.insightBlock(Engine.insights.food(user))}
      </div>
    </div>`;
  }

  /* what a looked-up pack looks like, with the amount eaten */
  function productHTML(pr, note) {
    const per = (v) => v == null ? "—" : UI.num(v, 1);
    const amount = pr.servingG || 100;
    return `
      <div class="divider"></div>
      <div class="log-line" style="border-bottom:0">
        <div style="min-width:0">
          <div class="sugg-name">${esc(pr.name)}</div>
          <div class="log-sub">${[esc(pr.brand), esc(pr.quantity)].filter(Boolean).join(" · ")}</div>
        </div>
        <span class="kcal">${per(pr.kcal100)} kcal<span class="log-sub"> /100g</span></span>
      </div>
      <p class="log-sub" style="margin-top:2px">Per 100 g — P ${per(pr.p100)}g · C ${per(pr.c100)}g · F ${per(pr.f100)}g</p>
      ${note ? `<p class="log-sub" style="margin-top:6px">${esc(note)}</p>` : ""}
      <div class="row" style="margin-top:14px;align-items:flex-end">
        <label class="field" style="margin-bottom:0;flex:0 1 150px">
          <span>How much did you eat?</span>
          <input type="number" id="bc-grams" min="1" max="5000" step="1" value="${amount}">
        </label>
        <span class="log-sub" style="flex:0 0 auto;padding-bottom:12px">grams${
          pr.servingLabel ? ` · one serving is ${esc(pr.servingLabel)}` : ""}</span>
        <button class="btn btn-primary" id="btn-bc-log" style="flex:0 0 auto;margin-bottom:0">Log it</button>
      </div>
      <p class="card-sub" style="margin-top:10px" id="bc-total"></p>`;
  }

  const forGrams = (pr, grams) => ({
    kcal: Math.round((pr.kcal100 || 0) * grams / 100),
    p: Math.round((pr.p100 || 0) * grams / 10) / 10,
    c: Math.round((pr.c100 || 0) * grams / 10) / 10,
    f: Math.round((pr.f100 || 0) * grams / 10) / 10
  });

  function resultHTML(res) {
    if (!res.items.length && !res.unknown.length) return "";
    return `
      <div class="divider"></div>
      ${res.items.length ? `
        ${res.items.map(i => `<div class="log-line">
          <div><div>${esc(i.qtyLabel)}</div><div class="log-sub">P ${i.p}g · C ${i.c}g · F ${i.f}g</div></div>
          <span class="kcal">${i.kcal} kcal</span></div>`).join("")}
        <div class="log-line" style="border-bottom:0;font-weight:600;margin-top:4px">
          <div>Total<div class="log-sub" style="font-weight:400">P ${res.total.p}g · C ${res.total.c}g · F ${res.total.f}g</div></div>
          <span class="kcal" style="font-weight:600">${res.total.kcal} kcal</span></div>
        <div class="row" style="margin-top:12px">
          <button class="btn btn-primary btn-sm" id="btn-save-food" style="flex:0 0 auto">Add to today's log</button>
        </div>` : ""}
      ${res.unknown.length ? `<p class="card-sub" style="margin-top:12px">
        Not recognised: ${res.unknown.map(esc).join(", ")}. Try a simpler name (for example "chicken" instead of a dish name), or add it as its own line with a quantity.</p>` : ""}`;
  }

  function mount(user) {
    $$("[data-meal]").forEach(b => b.onclick = () => { meal = b.dataset.meal; App.refresh(); });

    $("#btn-more-food").onclick = () => {
      Store.update(u => { u.food.cursor[meal] = (u.food.cursor[meal] || 0) + 5; });
      App.refresh();
    };

    $$("[data-eat]").forEach(b => b.onclick = () => {
      const kcal = Number(b.dataset.kcal);
      Store.update(u => {
        u.food.logs.push({
          id: Store.uid(), date: Store.todayISO(), meal, title: b.dataset.eat, text: b.dataset.eat,
          kcal, p: Math.round(kcal * 0.2 / 4), c: Math.round(kcal * 0.5 / 4), f: Math.round(kcal * 0.3 / 9),
          junk: 0, at: new Date().toISOString()
        });
      });
      UI.toast("Logged");
      App.refresh();
    });

    /* ---------- barcode ---------- */
    const bcResult = $("#bc-result");

    function paintProduct(pr, note) {
      scanned = pr;
      bcResult.innerHTML = productHTML(pr, note);
      const grams = $("#bc-grams");
      const total = $("#bc-total");
      const retotal = () => {
        const t = forGrams(pr, Math.max(0, Number(grams.value) || 0));
        total.textContent = `That is ${UI.num(t.kcal)} kcal · P ${t.p}g · C ${t.c}g · F ${t.f}g`;
      };
      grams.oninput = retotal;
      retotal();
      $("#btn-bc-log").onclick = () => {
        const g = Math.max(1, Number(grams.value) || 0);
        const t = forGrams(pr, g);
        Store.update(u => {
          u.food.logs.push({
            id: Store.uid(), date: Store.todayISO(), meal,
            title: `${pr.name} (${g}g)`, text: pr.code,
            kcal: t.kcal, p: t.p, c: t.c, f: t.f, junk: 0,
            barcode: pr.code, at: new Date().toISOString()
          });
        });
        scanned = null;
        UI.toast("Logged");
        App.refresh();
      };
    }

    async function runLookup(code) {
      bcResult.innerHTML = `<p class="card-sub" style="margin-top:14px">Looking it up…</p>`;
      const res = await Barcode.lookup(code);
      if (res.ok) {
        paintProduct(res.product, res.cached ? "From a pack you scanned before." : "");
      } else if (res.product) {
        bcResult.innerHTML = `<div class="divider"></div><p class="card-sub">${esc(res.error)}</p>`;
      } else {
        bcResult.innerHTML = `<div class="divider"></div><p class="card-sub">${esc(res.error)}</p>`;
      }
    }

    const bcInput = $("#bc-input");
    $("#btn-bc-lookup").onclick = () => {
      const code = bcInput.value.trim();
      if (!code) { UI.toast("Type the number under the barcode"); return; }
      runLookup(code);
    };
    bcInput.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); $("#btn-bc-lookup").click(); } };

    const scanBtn = $("#btn-scan");
    if (scanBtn) scanBtn.onclick = async () => {
      const code = await Barcode.scan();
      if (!code) return;
      bcInput.value = code;
      runLookup(code);
    };

    $("#btn-analyse-food").onclick = () => {
      const text = $("#food-input").value.trim();
      if (!text) { UI.toast("Type what you ate first"); return; }
      preview = Engine.parseFood(text);
      preview.text = text;
      $("#food-result").innerHTML = resultHTML(preview);
      const save = $("#btn-save-food");
      if (save) save.onclick = saveParsed;
    };

    $("#btn-clear-food").onclick = () => {
      $("#food-input").value = "";
      $("#food-result").innerHTML = "";
      preview = null;
    };

    function saveParsed() {
      if (!preview || !preview.items.length) return;
      const junk = preview.items.filter(i => i.kind === "junk").length;
      Store.update(u => {
        u.food.logs.push({
          id: Store.uid(), date: Store.todayISO(), meal,
          title: preview.items.map(i => i.qtyLabel).join(", "), text: preview.text,
          kcal: preview.total.kcal, p: preview.total.p, c: preview.total.c, f: preview.total.f,
          junk, at: new Date().toISOString()
        });
      });
      preview = null;
      UI.toast("Added to today");
      App.refresh();
    }

    $$("[data-dellog]").forEach(b => b.onclick = () => {
      Store.update(u => { u.food.logs = u.food.logs.filter(l => l.id !== b.dataset.dellog); Store.forget(b.dataset.dellog); });
      App.refresh();
    });
  }

  return { render, mount };
})();
