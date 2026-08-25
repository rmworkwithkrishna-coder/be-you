/* ============================================================
   PLANNER — the generated day plus anything you add yourself
   Every task is editable, tickable and deletable.
   ============================================================ */
const ViewPlanner = (function () {
  const { $, $$, esc } = UI;

  function render(user) {
    const p = Engine.progress(user);
    const list = Engine.tasksForToday(user);
    const open = list.filter(t => !t.done).sort(byTime);
    const done = list.filter(t => t.done).sort(byTime);
    const tracks = (user.profile.tracks || []).map(Engine.trackById).filter(Boolean);
    const busy = Engine.busyBlock(user.profile);

    return `
    <div class="stack">
      <div class="card">
        <div class="card-head">
          <div>
            <h3>${UI.longToday()}</h3>
            <p class="card-sub">${p.done}/${p.total} done${tracks.length ? " · built around " + tracks.map(t => esc(t.label.toLowerCase())).join(", ") : ""}</p>
          </div>
          <div class="row" style="flex:0 0 auto">
            <button class="btn btn-primary btn-sm" id="btn-add-task">+ New task</button>
            <button class="btn btn-sm" id="btn-regen" title="Rebuild the generated part of today">↻ Rebuild day</button>
          </div>
        </div>
        <div class="bigbar"><span style="width:${p.pct}%"></span></div>
        ${busy ? `<p class="card-sub" style="margin-top:10px">Blocked out: ${esc(busy.title)}, ${UI.timeLabel(Engine.toHHMM(busy.start))} – ${UI.timeLabel(Engine.toHHMM(busy.end))}</p>` : ""}
      </div>

      <div class="card">
        <div class="card-head"><div><h3>To do</h3><p class="card-sub">Tap the circle to tick a task off</p></div></div>
        ${open.length ? open.map(row).join("") : `<p class="empty">Nothing left for today.<br>Add a task or enjoy the gap.</p>`}
      </div>

      ${done.length ? `<div class="card">
        <div class="card-head"><div><h3>Done today</h3><p class="card-sub">${done.length} finished</p></div></div>
        ${done.map(row).join("")}
      </div>` : ""}

      <div class="card">
        <div class="card-head"><div><h3>What's wrong &amp; how to fix it</h3>
          <p class="card-sub">Based on your list, deadlines and today's progress</p></div></div>
        ${UI.insightBlock(Engine.insights.planner(user))}
      </div>
    </div>`;
  }

  const byTime = (a, b) => String(a.time || "99:99").localeCompare(String(b.time || "99:99"));

  function row(t) {
    const days = t.deadline ? UI.daysBetween(t.deadline) : null;
    const late = days !== null && days < 0 && !t.done;
    return `<div class="task ${t.done ? "is-done" : ""}">
      <button class="tick ${t.done ? "is-done" : ""}" data-tick="${t.id}" aria-label="Toggle done">✓</button>
      <div class="task-main">
        <div class="task-title">${esc(t.title)}</div>
        <div class="task-meta">
          ${t.time ? `<span class="tag">${UI.timeLabel(t.time)}${t.endTime ? "–" + UI.timeLabel(t.endTime) : ""}</span>` : ""}
          ${UI.priTag(t.priority)}
          ${t.deadline && !(t.auto && days === 0)
            ? `<span class="tag ${late ? "tag-late" : ""}">${late ? `${Math.abs(days)}d overdue` : days === 0 ? "due today" : `${days}d left`}</span>` : ""}
          ${t.auto ? `<span class="tag tag-auto">auto</span>` : ""}
        </div>
      </div>
      <div class="task-actions">
        <button class="icon-btn" data-edit="${t.id}" title="Edit">✎</button>
        <button class="icon-btn del" data-del="${t.id}" title="Delete">✕</button>
      </div>
    </div>`;
  }

  /* the add / edit dialog — priority first, then deadline */
  async function taskDialog(existing) {
    const isNew = !existing;
    const vals = await UI.modal(isNew ? "New task" : "Edit task", [
      { key: "title", label: "What do you have to do?", value: existing ? existing.title : "", required: true, placeholder: "e.g. Finish the assignment" },
      { key: "priority", label: "Priority", type: "chips", value: existing ? existing.priority : "medium",
        options: [{ value: "high", label: "High" }, { value: "medium", label: "Medium" }, { value: "low", label: "Low" }] },
      { key: "deadline", label: "Deadline", type: "date", value: existing ? existing.deadline : Store.todayISO(), required: true,
        help: "It stays on your list until you tick it done." },
      { key: "time", label: "Time of day (optional)", type: "time", value: existing ? existing.time : "" }
    ], { okText: isNew ? "Add task" : "Save changes" });
    if (!vals) return;

    Store.update(u => {
      if (isNew) {
        u.tasks.push({
          id: Store.uid(), title: vals.title, priority: vals.priority || "medium",
          deadline: vals.deadline, date: Store.todayISO(), time: vals.time || "", endTime: "",
          minutes: 30, tag: "personal", auto: false, done: false, doneAt: null,
          createdAt: new Date().toISOString()
        });
      } else {
        const t = u.tasks.find(x => x.id === existing.id);
        if (t) { t.title = vals.title; t.priority = vals.priority || t.priority; t.deadline = vals.deadline; t.time = vals.time || ""; }
      }
    });
    UI.toast(isNew ? "Task added" : "Task updated");
    App.refresh();
  }

  function mount(user) {
    $("#btn-add-task").onclick = () => taskDialog(null);

    $("#btn-regen").onclick = async () => {
      const ok = await UI.confirm("Rebuild today's plan?",
        "The generated tasks for today will be replaced with a fresh set from your profile and your 5-year answer. Tasks you added yourself are kept.",
        "Rebuild");
      if (!ok) return;
      Store.update(u => Engine.regeneratePlan(u));
      UI.toast("Day rebuilt");
      App.refresh();
    };

    $$("[data-tick]").forEach(b => b.onclick = () => {
      Store.update(u => {
        const t = u.tasks.find(x => x.id === b.dataset.tick);
        if (!t) return;
        t.done = !t.done;
        t.doneAt = t.done ? new Date().toISOString() : null;
      });
      App.refresh();
    });

    $$("[data-edit]").forEach(b => b.onclick = () => {
      const t = Store.get().tasks.find(x => x.id === b.dataset.edit);
      if (t) taskDialog(t);
    });

    $$("[data-del]").forEach(b => b.onclick = async () => {
      const t = Store.get().tasks.find(x => x.id === b.dataset.del);
      if (!t) return;
      const ok = await UI.confirm("Delete this task?", `"${t.title}" will be removed from your list.`, "Delete");
      if (!ok) return;
      Store.update(u => { u.tasks = u.tasks.filter(x => x.id !== b.dataset.del); });
      UI.toast("Deleted");
      App.refresh();
    });
  }

  return { render, mount };
})();
