/* ============================================================
   GOALS — week / month / year targets with live countdowns
   ============================================================ */
const ViewGoals = (function () {
  const { $, $$, esc } = UI;

  function render(user) {
    const open = user.goals.filter(g => !g.done).sort((a, b) => new Date(a.due) - new Date(b.due));
    const done = user.goals.filter(g => g.done);
    const groups = [
      ["week", "This week"], ["month", "This month"], ["year", "This year"]
    ];

    return `
    <div class="stack">
      <div class="card">
        <div class="card-head">
          <div><h3>Your goals</h3><p class="card-sub">${open.length} running · ${done.length} finished</p></div>
          <button class="btn btn-primary btn-sm" id="btn-add-goal">${UI.icon("plus", 15)} New goal</button>
        </div>
        ${open.length ? "" : `<p class="empty">No goals yet.<br>Add one for the week, one for the month and one for the year.</p>`}
        ${groups.map(([scope, label]) => {
          const list = open.filter(g => g.scope === scope);
          if (!list.length) return "";
          return `<div style="margin-top:8px">
            <p class="section-label">${label}</p>
            ${list.map(goalRow).join("")}
          </div>`;
        }).join("")}
      </div>

      ${done.length ? `<div class="card">
        <div class="card-head"><div><h3>Finished</h3><p class="card-sub">Proof it works</p></div></div>
        ${done.slice().reverse().slice(0, 10).map(g => `
          <div class="task is-done">
            <button class="tick is-done" data-undo="${g.id}" title="Reopen">${UI.icon("check", 13)}</button>
            <div class="task-main"><div class="task-title">${esc(g.title)}</div>
            <div class="task-meta"><span class="tag">${esc(g.scope)}</span><span class="tag">done ${UI.prettyDate(g.doneAt || g.due)}</span></div></div>
            <div class="task-actions"><button class="icon-btn del" data-del="${g.id}" title="Delete">${UI.icon("trash", 16)}</button></div>
          </div>`).join("")}
      </div>` : ""}

      <div class="card">
        <div class="card-head"><div><h3>What's wrong &amp; how to fix it</h3>
          <p class="card-sub">Deadlines, progress and how much you are carrying</p></div></div>
        ${UI.insightBlock(Engine.insights.goals(user))}
      </div>
    </div>`;
  }

  function goalRow(g) {
    const c = UI.countdown(g.due);
    const pct = g.progress || 0;
    return `<div class="goal">
      <div class="goal-top">
        <div style="min-width:0;flex:1">
          <div class="task-title">${esc(g.title)}</div>
          <div class="task-meta">
            <span class="tag">by ${UI.prettyDate(g.due)}</span>
            ${g.note ? `<span class="tag">${esc(g.note)}</span>` : ""}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:4px;flex:0 0 auto">
          <span class="countdown ${c.over ? "is-over" : c.urgent ? "is-urgent" : ""}" data-cd="${esc(g.due)}">${c.text}</span>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:12px;margin-top:10px">
        <input type="range" min="0" max="100" step="5" value="${pct}" data-prog="${g.id}" style="flex:1;accent-color:var(--accent)">
        <span class="kcal mono" style="width:42px;text-align:right">${pct}%</span>
        <button class="icon-btn" data-edit="${g.id}" title="Edit">${UI.icon("pencil", 16)}</button>
        <button class="icon-btn" data-done="${g.id}" title="Mark done">${UI.icon("check", 16)}</button>
        <button class="icon-btn del" data-del="${g.id}" title="Delete">${UI.icon("trash", 16)}</button>
      </div>
    </div>`;
  }

  function defaultDue(scope) {
    const d = new Date();
    if (scope === "week") d.setDate(d.getDate() + 7);
    else if (scope === "month") d.setMonth(d.getMonth() + 1);
    else d.setFullYear(d.getFullYear() + 1);
    return Store.todayISO(d);
  }

  async function goalDialog(existing) {
    const isNew = !existing;
    const vals = await UI.modal(isNew ? "New goal" : "Edit goal", [
      { key: "title", label: "What is the goal?", value: existing ? existing.title : "", required: true,
        placeholder: "e.g. Run 5 km without stopping" },
      { key: "scope", label: "Time frame", type: "chips", value: existing ? existing.scope : "month",
        options: [{ value: "week", label: "This week" }, { value: "month", label: "This month" }, { value: "year", label: "This year" }] },
      { key: "due", label: "Deadline", type: "date", value: existing ? existing.due : defaultDue("month"), required: true,
        help: "A countdown to this date shows on your home page." },
      { key: "note", label: "How will you know it is done? (optional)", value: existing ? existing.note : "",
        placeholder: "e.g. Timed run logged in the exercise tab" }
    ], {
      okText: isNew ? "Add goal" : "Save",
      validate: (v) => (new Date(v.due) < new Date(Store.todayISO()) ? "Pick a deadline that is today or later." : null)
    });
    if (!vals) return;

    Store.update(u => {
      if (isNew) {
        u.goals.push({ id: Store.uid(), title: vals.title, scope: vals.scope || "month", due: vals.due,
          note: vals.note, progress: 0, done: false, doneAt: null, createdAt: new Date().toISOString() });
      } else {
        const g = u.goals.find(x => x.id === existing.id);
        if (g) { g.title = vals.title; g.scope = vals.scope || g.scope; g.due = vals.due; g.note = vals.note; }
      }
    });
    UI.toast(isNew ? "Goal added" : "Goal updated");
    App.refresh();
  }

  function mount() {
    $("#btn-add-goal").onclick = () => goalDialog(null);

    $$("[data-prog]").forEach(sl => {
      sl.oninput = (e) => { e.target.nextElementSibling.textContent = e.target.value + "%"; };
      sl.onchange = (e) => {
        Store.update(u => {
          const g = u.goals.find(x => x.id === sl.dataset.prog);
          if (g) g.progress = Number(e.target.value);
        });
      };
    });

    $$("[data-done]").forEach(b => b.onclick = () => {
      Store.update(u => {
        const g = u.goals.find(x => x.id === b.dataset.done);
        if (g) { g.done = true; g.doneAt = new Date().toISOString(); g.progress = 100; }
      });
      UI.toast("Goal completed");
      App.refresh();
    });

    $$("[data-undo]").forEach(b => b.onclick = () => {
      Store.update(u => {
        const g = u.goals.find(x => x.id === b.dataset.undo);
        if (g) { g.done = false; g.doneAt = null; }
      });
      App.refresh();
    });

    $$("[data-edit]").forEach(b => b.onclick = () => {
      const g = Store.get().goals.find(x => x.id === b.dataset.edit);
      if (g) goalDialog(g);
    });

    $$("[data-del]").forEach(b => b.onclick = async () => {
      const g = Store.get().goals.find(x => x.id === b.dataset.del);
      if (!g) return;
      if (!await UI.confirm("Delete this goal?", `"${g.title}" and its countdown will be removed.`, "Delete")) return;
      Store.update(u => { u.goals = u.goals.filter(x => x.id !== b.dataset.del); Store.forget(b.dataset.del); });
      UI.toast("Deleted");
      App.refresh();
    });
  }

  return { render, mount, tick: ViewHome.tick };
})();
