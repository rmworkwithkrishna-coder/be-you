/* ============================================================
   HOME — progress bar, quote, goal countdowns, today at a glance
   ============================================================ */
const ViewHome = (function () {
  const { $, $$, esc, money } = UI;

  function render(user) {
    const p = Engine.progress(user);
    const q = Engine.randomQuote(user.meta.quoteIdx);
    const t = Engine.targets(user);
    const b = Engine.budget(user);
    const name = esc((user.profile.name || user.username).split(" ")[0]);
    const hour = new Date().getHours();
    const greet = hour < 5 ? "Still up" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

    const todayLogs = user.food.logs.filter(l => l.date === Store.todayISO());
    const kcalIn = todayLogs.reduce((a, l) => a + (l.kcal || 0), 0);
    const kcalOut = user.exercise.logs.filter(l => l.date === Store.todayISO()).reduce((a, l) => a + (l.kcal || 0), 0);
    const streak = Engine.doneStreak(user);

    const openGoals = user.goals.filter(g => !g.done)
      .sort((a, b2) => new Date(a.due) - new Date(b2.due)).slice(0, 4);

    const next = Engine.tasksForToday(user)
      .filter(t2 => !t2.done)
      .sort((a, c) => String(a.time || "99:99").localeCompare(String(c.time || "99:99")))
      .slice(0, 5);

    return `
    <div class="stack">
      <div class="grid grid-2">
        <div class="card">
          <p class="section-label">Today's progress</p>
          <div style="display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <p class="pct">${p.pct}<small>%</small></p>
            <p class="card-sub mono">${p.done} of ${p.total} tasks done</p>
          </div>
          <div class="bigbar" style="margin-top:14px"><span style="width:${p.pct}%"></span></div>
          <p class="card-sub" style="margin-top:12px">
            ${p.total === 0 ? "No tasks yet — open the Planner to build your day."
              : p.pct === 100 ? "Everything on today's list is done. Well done."
              : `${greet}, ${name}. ${p.total - p.done} left${streak > 1 ? ` · ${streak}-day streak` : ""}.`}
          </p>
        </div>

        <div class="card quote-card" id="quote-card">
          <p class="quote-text">“<span id="quote-text">${esc(q.text)}</span>”</p>
          <p class="quote-by">— <span id="quote-by">${esc(q.by)}</span></p>
          <button class="btn btn-sm" id="btn-quote" style="margin-top:16px">${UI.icon("refresh", 15)} New quote</button>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div><h3>Next up</h3><p class="card-sub">The nearest things on today's plan</p></div>
          <button class="btn btn-sm" data-go="planner">Open planner</button>
        </div>
        ${next.length ? `<div>${next.map(taskRow).join("")}</div>`
          : `<p class="empty">Nothing pending. ${p.total ? "Today is clear." : "Build your day in the Planner tab."}</p>`}
      </div>

      <div class="card">
        <div class="card-head">
          <div><h3>Deadlines running</h3><p class="card-sub">What has to be done, and by when</p></div>
          <button class="btn btn-sm" data-go="goals">Open goals</button>
        </div>
        ${openGoals.length ? openGoals.map(goalRow).join("")
          : `<p class="empty">No goals with a deadline yet.<br>Add one in the Goals tab — the countdown will show up here.</p>`}
      </div>

      <div class="card">
        <p class="section-label">Today at a glance</p>
        <div class="stat-row">
          <div class="stat"><p class="stat-label">Eaten</p><p class="stat-value">${UI.num(kcalIn)} <small>/ ${UI.num(t.kcal)} kcal</small></p></div>
          <div class="stat"><p class="stat-label">Burned</p><p class="stat-value">${UI.num(kcalOut)} <small>kcal</small></p></div>
          <div class="stat"><p class="stat-label">Net</p><p class="stat-value">${UI.num(kcalIn - kcalOut)} <small>kcal</small></p></div>
          <div class="stat"><p class="stat-label">${b.split ? "Left this month" : "Income"}</p>
            <p class="stat-value">${b.income ? money(b.split ? b.left : b.income, b.cur) : "—"}</p></div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>What's wrong &amp; how to fix it</h3>
          <p class="card-sub">Pulled from every tab — the three that matter most right now</p></div></div>
        ${UI.insightBlock(Engine.insights.home(user))}
      </div>
    </div>`;
  }

  function taskRow(t) {
    const late = t.deadline && UI.daysBetween(t.deadline) < 0;
    return `<div class="task" data-task="${t.id}">
      <button class="tick" data-tick="${t.id}" aria-label="Mark done">${UI.icon("check", 13)}</button>
      <div class="task-main">
        <div class="task-title">${esc(t.title)}</div>
        <div class="task-meta">
          ${t.time ? `<span class="tag">${UI.timeLabel(t.time)}</span>` : ""}
          ${UI.priTag(t.priority)}
          ${late ? `<span class="tag tag-late">overdue</span>` : ""}
        </div>
      </div></div>`;
  }

  function goalRow(g) {
    const c = UI.countdown(g.due);
    return `<div class="goal">
      <div class="goal-top">
        <div style="min-width:0">
          <div class="task-title">${esc(g.title)}</div>
          <div class="task-meta"><span class="tag">${esc(g.scope)}</span>
            <span class="tag">by ${UI.prettyDate(g.due)}</span></div>
        </div>
        <span class="countdown ${c.over ? "is-over" : c.urgent ? "is-urgent" : ""}" data-cd="${esc(g.due)}">${c.text}</span>
      </div>
      <div class="mini-bar"><span style="width:${g.progress || 0}%;background:var(--accent)"></span></div>
    </div>`;
  }

  function mount(user) {
    $("#btn-quote").onclick = () => {
      Store.update(u => { u.meta.quoteIdx = (u.meta.quoteIdx + 1 + Math.floor(Math.random() * 5)) % DATA.QUOTES.length; });
      const q = Engine.randomQuote(Store.get().meta.quoteIdx);
      $("#quote-text").textContent = q.text;
      $("#quote-by").textContent = q.by;
    };
    $$("[data-go]").forEach(b => b.onclick = () => App.go(b.dataset.go));
    $$("[data-tick]").forEach(b => b.onclick = () => {
      Store.update(u => {
        const t = u.tasks.find(x => x.id === b.dataset.tick);
        if (t) { t.done = true; t.doneAt = new Date().toISOString(); }
      });
      UI.toast("Ticked off");
      App.refresh();
    });
  }

  /* live countdowns */
  function tick() {
    $$("[data-cd]").forEach(node => {
      const c = UI.countdown(node.dataset.cd);
      node.textContent = c.text;
      node.classList.toggle("is-over", c.over);
      node.classList.toggle("is-urgent", !c.over && c.urgent);
    });
  }

  return { render, mount, tick, taskRow, goalRow };
})();
