/* ============================================================
   EXERCISE — morning workouts, everyday activity, and a text box
   that turns "ran 30 min, 20 pushups" into calories burned.
   ============================================================ */
const ViewExercise = (function () {
  const { $, $$, esc } = UI;

  let kind = "morning";
  let preview = null;

  function render(user) {
    const t = Engine.targets(user);
    const kg = user.profile.weightKg;
    const today = user.exercise.logs.filter(l => l.date === Store.todayISO());
    const burned = today.reduce((a, l) => a + (l.kcal || 0), 0);
    const mins = today.reduce((a, l) => a + (l.minutes || 0), 0);
    const week = user.exercise.logs.filter(l => (l.date || "") >= Engine.weekAgo());
    const weekMins = week.reduce((a, l) => a + (l.minutes || 0), 0);
    const activeDays = new Set(week.map(l => l.date)).size;
    const cursor = user.exercise.cursor[kind] || 0;
    const list = Engine.suggestWorkouts(user, kind, cursor, 5);
    const b = Engine.bmi(user);

    return `
    <div class="stack">
      <div class="card">
        <p class="section-label">Today</p>
        <div class="stat-row">
          <div class="stat"><p class="stat-label">Burned</p><p class="stat-value">${UI.num(burned)} <small>/ ${t.burn} kcal</small></p>
            <div class="mini-bar"><span style="width:${Math.min(100, burned / t.burn * 100)}%;background:var(--accent)"></span></div></div>
          <div class="stat"><p class="stat-label">Minutes</p><p class="stat-value">${mins}</p></div>
          <div class="stat"><p class="stat-label">Active days</p><p class="stat-value">${activeDays} <small>/ 7</small></p></div>
          <div class="stat"><p class="stat-label">This week</p><p class="stat-value">${weekMins} <small>min</small></p></div>
        </div>
        ${b ? `<p class="card-sub" style="margin-top:12px">BMI ${b.value} — ${esc(b.band)}${kg ? ` at ${kg} kg` : ""}. Calories burned are calculated for your weight.</p>`
             : `<p class="card-sub" style="margin-top:12px">Add your height and weight in Personal and these numbers become yours instead of an average.</p>`}
      </div>

      <div class="card">
        <div class="card-head">
          <div><h3>What should I do?</h3><p class="card-sub">Matched to how active you said you are — the list keeps changing</p></div>
        </div>
        <div class="choices" id="kind-picker" style="margin-bottom:16px">
          <button class="choice ${kind === "morning" ? "is-on" : ""}" data-kind="morning">Morning workout</button>
          <button class="choice ${kind === "daily" ? "is-on" : ""}" data-kind="daily">Day-to-day activity</button>
        </div>
        ${list.map(w => `
          <div class="sugg">
            <div style="min-width:0">
              <div class="sugg-name">${esc(w.name)}</div>
              <div class="sugg-meta">${w.minutes} min${w.level && w.level !== "any" ? " · " + esc(w.level) : ""}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex:0 0 auto">
              <span class="kcal">≈${w.kcal} kcal</span>
              <button class="btn btn-sm" data-did="${esc(w.name)}" data-min="${w.minutes}" data-kcal="${w.kcal}">Log</button>
            </div>
          </div>`).join("")}
        <button class="btn btn-sm" id="btn-more-ex" style="margin-top:16px">${UI.icon("refresh", 15)} Show me different options</button>
      </div>

      <div class="card">
        <div class="card-head">
          <div><h3>Count what you actually did</h3>
            <p class="card-sub">Say it plainly — "ran 30 min, 20 pushups, cycling 1 hour"</p></div>
        </div>
        <label class="field">
          <textarea id="ex-input" placeholder="walked 45 min, 30 pushups, football 1 hour"></textarea>
        </label>
        <div class="row">
          <button class="btn btn-primary" id="btn-analyse-ex" style="flex:0 0 auto">Calculate</button>
          <button class="btn" id="btn-clear-ex" style="flex:0 0 auto">Clear</button>
        </div>
        <div id="ex-result"></div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>Today's log</h3><p class="card-sub">${today.length} entr${today.length === 1 ? "y" : "ies"}</p></div></div>
        ${today.length ? today.slice().reverse().map(l => `
          <div class="log-line">
            <div style="min-width:0"><div>${esc(l.title)}</div><div class="log-sub">${l.minutes} min</div></div>
            <div style="display:flex;align-items:center;gap:6px;flex:0 0 auto">
              <span class="kcal">${UI.num(l.kcal)} kcal</span>
              <button class="icon-btn del" data-dellog="${l.id}" title="Remove">${UI.icon("close", 15)}</button>
            </div>
          </div>`).join("") : `<p class="empty">Nothing logged today.</p>`}
      </div>

      <div class="card">
        <div class="card-head"><div><h3>What's wrong &amp; how to fix it</h3>
          <p class="card-sub">Frequency, volume and rest across the last 7 days</p></div></div>
        ${UI.insightBlock(Engine.insights.exercise(user))}
      </div>
    </div>`;
  }

  function resultHTML(res) {
    if (!res.items.length && !res.unknown.length) return "";
    return `<div class="divider"></div>
      ${res.items.length ? `
        ${res.items.map(i => `<div class="log-line">
          <div><div>${esc(i.name)}</div><div class="log-sub">${esc(i.detail)}</div></div>
          <span class="kcal">${i.kcal} kcal</span></div>`).join("")}
        <div class="log-line" style="border-bottom:0;font-weight:600">
          <div>Total<div class="log-sub" style="font-weight:400">${res.total.minutes} min</div></div>
          <span class="kcal" style="font-weight:600">${res.total.kcal} kcal burned</span></div>
        <div class="row" style="margin-top:12px">
          <button class="btn btn-primary btn-sm" id="btn-save-ex" style="flex:0 0 auto">Add to today's log</button>
        </div>` : ""}
      ${res.unknown.length ? `<p class="card-sub" style="margin-top:12px">
        Not recognised: ${res.unknown.map(esc).join(", ")}. Try the plain name of the activity — walking, running, gym, football, yoga.</p>` : ""}`;
  }

  function mount(user) {
    $$("[data-kind]").forEach(b => b.onclick = () => { kind = b.dataset.kind; App.refresh(); });

    $("#btn-more-ex").onclick = () => {
      Store.update(u => { u.exercise.cursor[kind] = (u.exercise.cursor[kind] || 0) + 5; });
      App.refresh();
    };

    $$("[data-did]").forEach(b => b.onclick = () => {
      Store.update(u => {
        u.exercise.logs.push({ id: Store.uid(), date: Store.todayISO(), title: b.dataset.did,
          minutes: Number(b.dataset.min), kcal: Number(b.dataset.kcal), at: new Date().toISOString() });
      });
      UI.toast("Logged");
      App.refresh();
    });

    $("#btn-analyse-ex").onclick = () => {
      const text = $("#ex-input").value.trim();
      if (!text) { UI.toast("Type what you did first"); return; }
      preview = Engine.parseExercise(text, Store.get().profile.weightKg);
      preview.text = text;
      $("#ex-result").innerHTML = resultHTML(preview);
      const save = $("#btn-save-ex");
      if (save) save.onclick = saveParsed;
    };

    $("#btn-clear-ex").onclick = () => {
      $("#ex-input").value = ""; $("#ex-result").innerHTML = ""; preview = null;
    };

    function saveParsed() {
      if (!preview || !preview.items.length) return;
      Store.update(u => {
        u.exercise.logs.push({
          id: Store.uid(), date: Store.todayISO(),
          title: preview.items.map(i => `${i.name} (${i.detail})`).join(", "),
          minutes: preview.total.minutes, kcal: preview.total.kcal, at: new Date().toISOString()
        });
      });
      preview = null;
      UI.toast("Added to today");
      App.refresh();
    }

    $$("[data-dellog]").forEach(b => b.onclick = () => {
      Store.update(u => { u.exercise.logs = u.exercise.logs.filter(l => l.id !== b.dataset.dellog); Store.forget(b.dataset.dellog); });
      App.refresh();
    });
  }

  return { render, mount };
})();
