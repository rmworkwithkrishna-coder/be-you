/* ============================================================
   PLANNER — a month calendar, and the plan for whichever day is
   selected. Every task is editable, tickable and deletable.
   ============================================================ */
const ViewPlanner = (function () {
  const { $, $$, esc } = UI;

  let selected = null;              // ISO date being viewed
  let cursor = null;                // {y, m} month the calendar is showing

  function today() { return Store.todayISO(); }
  function ensureState() {
    if (!selected) selected = today();
    if (!cursor) { const d = new Date(selected + "T00:00:00"); cursor = { y: d.getFullYear(), m: d.getMonth() }; }
  }

  function render(user) {
    ensureState();
    const p = Engine.progress(user, selected);
    const list = Engine.tasksForDate(user, selected);
    const open = list.filter(t => !Engine.taskDone(t, selected)).sort(byTime);
    const done = list.filter(t => Engine.taskDone(t, selected)).sort(byTime);
    const busy = Engine.busyBlock(user.profile);
    const isToday = selected === today();
    const isPast = selected < today();

    return `
    <div class="stack">
      ${calendarCard(user)}

      <div class="card">
        <div class="card-head">
          <div>
            <h3>${isToday ? "Today" : UI.weekdayLong(selected)}</h3>
            <p class="card-sub">${UI.prettyDate(selected)} · ${p.done}/${p.total} done</p>
          </div>
          <div class="row" style="flex:0 0 auto">
            <button class="btn btn-primary btn-sm" id="btn-add-task" style="flex:0 0 auto">${UI.icon("plus", 15)} New task</button>
            ${isPast ? "" : `<button class="btn btn-sm" id="btn-regen" style="flex:0 0 auto" title="Rebuild the generated part of this day">${UI.icon("refresh", 15)} Rebuild</button>`}
            ${list.length ? `<button class="btn btn-sm btn-danger" id="btn-clear-day" style="flex:0 0 auto" title="Remove everything from this day">${UI.icon("trash", 15)} Clear day</button>` : ""}
          </div>
        </div>
        <div class="bigbar"><span style="width:${p.pct}%"></span></div>
        ${busy && !isPast ? `<p class="card-sub" style="margin-top:10px">${UI.icon("lock")} ${esc(busy.title)}, ${UI.timeLabel(Engine.toHHMM(busy.start))} – ${UI.timeLabel(Engine.toHHMM(busy.end))}</p>` : ""}
      </div>

      <div class="card">
        <div class="card-head"><div><h3>${isPast ? "What was planned" : "To do"}</h3>
          <p class="card-sub">${isPast ? "A day that has already gone" : "Tap the circle to tick a task off"}</p></div></div>
        ${open.length ? open.map(row).join("")
          : `<p class="empty">${isPast ? "Nothing was left open on this day." : "Nothing left here.<br>Add a task, or enjoy the gap."}</p>`}
      </div>

      ${done.length ? `<div class="card">
        <div class="card-head"><div><h3>Done</h3><p class="card-sub">${done.length} finished</p></div></div>
        ${done.map(row).join("")}
      </div>` : ""}

      <div class="card">
        <div class="card-head"><div><h3>What's wrong &amp; how to fix it</h3>
          <p class="card-sub">Based on your list, deadlines and today's progress</p></div></div>
        ${UI.insightBlock(Engine.insights.planner(user))}
      </div>
    </div>`;
  }

  /* ---------- the calendar ---------- */
  function calendarCard(user) {
    const cells = Engine.calendarMonth(user, cursor.y, cursor.m);
    const label = `${UI.MONTHS_LONG[cursor.m]} ${cursor.y}`;
    return `
    <div class="card">
      <div class="card-head" style="margin-bottom:10px">
        <div><h3>${esc(label)}</h3></div>
        <div class="cal-nav">
          <button class="icon-btn" id="cal-prev" aria-label="Previous month">${UI.icon("chevronLeft")}</button>
          <button class="btn btn-sm" id="cal-today">Today</button>
          <button class="icon-btn" id="cal-next" aria-label="Next month">${UI.icon("chevronRight")}</button>
        </div>
      </div>
      <div class="cal-grid cal-head">
        ${["S","M","T","W","T","F","S"].map(d => `<div class="cal-dow">${d}</div>`).join("")}
      </div>
      <div class="cal-grid" id="cal-grid">
        ${cells.map(c => c ? cellHTML(c) : `<div class="cal-cell is-blank"></div>`).join("")}
      </div>
    </div>`;
  }

  function cellHTML(c) {
    const state = c.total === 0 ? "" : c.pct === 100 ? "is-full" : c.done > 0 ? "is-part" : "is-open";
    return `<button class="cal-cell ${state} ${c.today ? "is-today" : ""} ${c.iso === selected ? "is-sel" : ""} ${c.past ? "is-past" : ""}"
              data-day="${c.iso}" aria-label="${c.iso}, ${c.done} of ${c.total} done">
      <span class="cal-num">${c.day}</span>
      <span class="cal-marks">
        ${c.total ? `<span class="cal-ring" style="--pct:${c.pct}"></span>` : `<span class="cal-dot-empty"></span>`}
        ${c.goals ? `<span class="cal-goal" title="${c.goals} goal deadline"></span>` : ""}
      </span>
    </button>`;
  }

  const byTime = (a, b) => String(a.time || "99:99").localeCompare(String(b.time || "99:99"));

  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function repeatLabel(days) {
    if (!days || !days.length) return "";
    if (days.length === 7) return "every day";
    const sorted = days.slice().sort();
    if (sorted.join() === "1,2,3,4,5") return "weekdays";
    if (sorted.join() === "0,6") return "weekends";
    return sorted.map(d => DOW[d]).join(" ");
  }

  function row(t) {
    const repeats = Engine.isRepeating(t);
    const isDone = Engine.taskDone(t, selected);
    const days = !repeats && t.deadline ? UI.daysBetween(t.deadline) : null;
    const late = days !== null && days < 0 && !isDone;
    return `<div class="task ${isDone ? "is-done" : ""}">
      <button class="tick ${isDone ? "is-done" : ""}" data-tick="${t.id}" aria-label="Toggle done">${UI.icon("check", 13)}</button>
      <div class="task-main">
        <div class="task-title">${esc(t.title)}</div>
        <div class="task-meta">
          ${t.time ? `<span class="tag">${UI.timeLabel(t.time)}${t.endTime ? "–" + UI.timeLabel(t.endTime) : ""}</span>` : ""}
          ${UI.priTag(t.priority)}
          ${repeats ? `<span class="tag tag-repeat">${UI.icon("refresh", 11)} ${repeatLabel(t.repeat)}</span>` : ""}
          ${!repeats && t.deadline && !(t.auto && days === 0)
            ? `<span class="tag ${late ? "tag-late" : ""}">${late ? `${Math.abs(days)}d overdue` : days === 0 ? "due today" : `${days}d left`}</span>` : ""}
          ${t.auto ? "" : `<span class="tag tag-mine">yours</span>`}
        </div>
      </div>
      <div class="task-actions">
        <button class="icon-btn" data-edit="${t.id}" title="Edit">${UI.icon("pencil")}</button>
        <button class="icon-btn del" data-del="${t.id}" title="Delete">${UI.icon("close")}</button>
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
      { key: "repeat", label: "Repeat on", type: "weekdays", value: existing ? (existing.repeat || []) : [],
        help: "Leave all off for a one-off task. Pick days and it comes back every one of them." },
      { key: "deadline", label: "Deadline", type: "date", value: existing ? existing.deadline : selected, required: true,
        help: "Ignored for a repeating task. Otherwise it stays on your list until you tick it done." },
      { key: "time", label: "Time of day (optional)", type: "time", value: existing ? existing.time : "" }
    ], { okText: isNew ? "Add task" : "Save changes" });
    if (!vals) return;

    Store.update(u => {
      const repeat = vals.repeat || [];
      if (isNew) {
        u.tasks.push({
          id: Store.uid(), title: vals.title, priority: vals.priority || "medium",
          deadline: vals.deadline, date: vals.deadline, time: vals.time || "", endTime: "",
          minutes: 30, tag: "personal", auto: false, done: false, doneAt: null,
          repeat, startDate: repeat.length ? selected : "", doneOn: {}, skipOn: {},
          createdAt: new Date().toISOString()
        });
      } else {
        const t = u.tasks.find(x => x.id === existing.id);
        if (t) {
          t.title = vals.title;
          t.priority = vals.priority || t.priority;
          t.deadline = vals.deadline;
          t.time = vals.time || "";
          if (repeat.length && !Engine.isRepeating(t)) { t.startDate = selected; t.doneOn = {}; t.skipOn = {}; }
          t.repeat = repeat;
        }
      }
    });
    UI.toast(isNew ? "Task added" : "Task updated");
    App.refresh();
  }

  function mount(user) {
    /* calendar */
    $("#cal-prev").onclick = () => { cursor.m--; if (cursor.m < 0) { cursor.m = 11; cursor.y--; } App.refresh(); };
    $("#cal-next").onclick = () => { cursor.m++; if (cursor.m > 11) { cursor.m = 0; cursor.y++; } App.refresh(); };
    $("#cal-today").onclick = () => {
      selected = today();
      const d = new Date();
      cursor = { y: d.getFullYear(), m: d.getMonth() };
      App.refresh();
    };
    $$("[data-day]").forEach(b => b.onclick = () => {
      selected = b.dataset.day;
      /* a future day the user has never opened gets built on the spot */
      if (selected > today()) Store.update(u => { Engine.ensurePlanFor(u, selected); });
      App.refresh();
    });

    $("#btn-add-task").onclick = () => taskDialog(null);

    const regen = $("#btn-regen");
    if (regen) regen.onclick = async () => {
      const ok = await UI.confirm("Rebuild this day?",
        "The generated tasks for this day will be replaced with a fresh set from your profile and your 5-year answer. Tasks you added yourself are kept.",
        "Rebuild");
      if (!ok) return;
      Store.update(u => Engine.regeneratePlan(u, selected));
      UI.toast("Day rebuilt");
      App.refresh();
    };

    $$("[data-tick]").forEach(b => b.onclick = () => {
      Store.update(u => Engine.toggleTask(u, b.dataset.tick, selected));
      App.refresh();
    });

    const clear = $("#btn-clear-day");
    if (clear) clear.onclick = async () => {
      const day = Engine.dayBreakdown(Store.get(), selected);

      /* With no repeating tasks on the day there is nothing to decide. */
      if (!day.repeating) {
        const ok = await UI.confirm("Clear this day?",
          `All ${day.total} task${day.total === 1 ? "" : "s"} on ${UI.prettyDate(selected)} will be removed.`,
          "Clear the day");
        if (!ok) return;
        Store.update(u => Engine.clearDay(u, selected).forEach(id => Store.forget(id)));
        UI.toast("Day cleared");
        App.refresh();
        return;
      }

      const vals = await UI.modal("Clear this day?", [
        { key: "repeats", label: `Your ${day.repeating} repeating task${day.repeating === 1 ? "" : "s"}`,
          type: "chips", value: "keep",
          options: [{ value: "keep", label: "Keep them here" }, { value: "clear", label: "Clear them too" }],
          help: "Cleared repeating tasks are only skipped for this one day — they still come back on their other days." }
      ], {
        intro: `${day.oneOff} one-off task${day.oneOff === 1 ? "" : "s"} on ${UI.prettyDate(selected)} will be removed.`,
        okText: "Clear the day", cancelText: "Cancel"
      });
      if (!vals) return;

      const keepRepeating = vals.repeats !== "clear";
      Store.update(u => Engine.clearDay(u, selected, { keepRepeating }).forEach(id => Store.forget(id)));
      UI.toast(keepRepeating ? "Cleared — repeating tasks kept" : "Day cleared");
      App.refresh();
    };

    $$("[data-edit]").forEach(b => b.onclick = () => {
      const t = Store.get().tasks.find(x => x.id === b.dataset.edit);
      if (t) taskDialog(t);
    });

    $$("[data-del]").forEach(b => b.onclick = async () => {
      const t = Store.get().tasks.find(x => x.id === b.dataset.del);
      if (!t) return;
      const ok = await UI.confirm("Delete this task?", `"${t.title}" will be removed from your list.`, "Delete");
      if (!ok) return;
      Store.update(u => { u.tasks = u.tasks.filter(x => x.id !== b.dataset.del); Store.forget(b.dataset.del); });
      UI.toast("Deleted");
      App.refresh();
    });
  }

  return { render, mount, goToToday: () => { selected = today(); cursor = null; } };
})();
