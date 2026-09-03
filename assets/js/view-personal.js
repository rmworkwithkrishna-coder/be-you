/* ============================================================
   PERSONAL — who you are, where you are going, how you feel,
   and the account controls.
   ============================================================ */
const ViewPersonal = (function () {
  const { $, $$, esc } = UI;

  const MOODS = [["1","😞","Rough"],["2","🙁","Low"],["3","😐","Okay"],["4","🙂","Good"],["5","😄","Great"]];

  function render(user) {
    const p = user.profile;
    const t = Engine.targets(user);
    const b = Engine.bmi(user);
    const tracks = (p.tracks || []).map(Engine.trackById).filter(Boolean);
    const todayMood = user.personal.moods.find(m => m.date === Store.todayISO());
    const recent = user.personal.moods.slice(-14);
    const sched = p.schedule || {};

    return `
    <div class="stack">
      <div class="card">
        <div class="card-head">
          <div><h3>${esc(p.name || user.username)}</h3>
            <p class="card-sub">${[p.age ? p.age + " years" : "", esc(p.gender || ""), esc(occLabel(p.occupation))].filter(Boolean).join(" · ")}</p></div>
          <button class="btn btn-sm" id="btn-edit-profile">Edit</button>
        </div>
        <div class="stat-row">
          <div class="stat"><p class="stat-label">Height</p><p class="stat-value">${p.heightCm || "—"} <small>cm</small></p></div>
          <div class="stat"><p class="stat-label">Weight</p><p class="stat-value">${p.weightKg || "—"} <small>kg</small></p></div>
          <div class="stat"><p class="stat-label">BMI</p><p class="stat-value">${b ? b.value : "—"} <small>${b ? esc(b.band) : ""}</small></p></div>
          <div class="stat"><p class="stat-label">Daily target</p><p class="stat-value">${UI.num(t.kcal)} <small>kcal</small></p></div>
        </div>
        ${sched.start ? `<p class="card-sub" style="margin-top:12px">Busy ${p.occupation === "freelancer"
          ? `${sched.hours} h a day from ${UI.timeLabel(sched.start)}`
          : `${UI.timeLabel(sched.start)} – ${UI.timeLabel(sched.end)}`}. The planner works around it.</p>` : ""}
      </div>

      <div class="card">
        <div class="card-head">
          <div><h3>Where you see yourself in 5 years</h3>
            <p class="card-sub">Your whole daily plan is generated from this</p></div>
          <button class="btn btn-sm" id="btn-edit-vision">Rewrite</button>
        </div>
        <p style="font-family:var(--serif);font-size:1.05rem;line-height:1.6">${p.vision ? esc(p.vision) : "<span class='empty' style='padding:0'>Not written yet.</span>"}</p>
        ${tracks.length ? `<div class="choices" style="margin-top:14px">
          ${tracks.map(tr => `<span class="choice" style="cursor:default">${esc(tr.label)}</span>`).join("")}
        </div>
        <p class="card-sub" style="margin-top:10px">These are the tracks your day gets built from. Rewrite the answer and the plan changes with it.</p>` : ""}
      </div>

      <div class="grid grid-2">
        <div class="card">
          <div class="card-head"><div><h3>Free time</h3></div><button class="btn btn-sm" id="btn-edit-free">Edit</button></div>
          <div class="choices">${(p.freeTime || []).length
            ? p.freeTime.map(x => `<span class="choice" style="cursor:default">${esc(x)}</span>`).join("")
            : `<p class="empty" style="padding:8px 0">Nothing listed.</p>`}</div>
        </div>
        <div class="card">
          <div class="card-head"><div><h3>What makes you happy</h3></div><button class="btn btn-sm" id="btn-edit-happy">Edit</button></div>
          <div class="choices">${(p.happy || []).length
            ? p.happy.map(x => `<span class="choice" style="cursor:default">${esc(x)}</span>`).join("")
            : `<p class="empty" style="padding:8px 0">Nothing listed.</p>`}</div>
          <p class="card-sub" style="margin-top:12px">The first of these gets a slot in your evening automatically.</p>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>How was today?</h3>
          <p class="card-sub">One tap. After two weeks the pattern starts telling you something.</p></div></div>
        <div class="choices" id="mood-picker">
          ${MOODS.map(([v, e, l]) => `<button class="choice ${todayMood && String(todayMood.score) === v ? "is-on" : ""}" data-mood="${v}" style="font-size:1rem">${e} ${l}</button>`).join("")}
        </div>
        ${recent.length ? `<div style="display:flex;gap:5px;align-items:flex-end;height:56px;margin-top:18px">
          ${recent.map(m => `<div title="${esc(m.date)} — ${m.score}/5" style="flex:1;min-width:6px;height:${m.score * 20}%;background:${m.score >= 4 ? "var(--ok)" : m.score === 3 ? "var(--warn)" : "var(--danger)"};border-radius:3px"></div>`).join("")}
        </div><p class="card-sub" style="margin-top:8px">Last ${recent.length} check-in${recent.length > 1 ? "s" : ""}</p>` : ""}
      </div>

      <div class="card">
        <div class="card-head"><div><h3>What's wrong &amp; how to fix it</h3>
          <p class="card-sub">Your profile, your answers and your mood pattern</p></div></div>
        ${UI.insightBlock(Engine.insights.personal(user))}
      </div>

      ${syncCard()}

      <div class="card">
        <div class="card-head"><div><h3>Account</h3><p class="card-sub">Signed in as ${esc(user.username)}</p></div></div>
        <div class="row">
          <button class="btn btn-sm" id="btn-chpass" style="flex:0 0 auto">Change password</button>
          <button class="btn btn-sm" id="btn-export" style="flex:0 0 auto">${UI.icon("download", 15)} Download my data</button>
          <button class="btn btn-sm btn-danger" id="btn-wipe" style="flex:0 0 auto">${UI.icon("trash", 15)} Delete account</button>
        </div>
        <p class="card-sub" style="margin-top:14px">Your data is stored in this browser only. Clearing site data removes it, so download a copy if it matters to you.</p>
      </div>
    </div>`;
  }

  const occLabel = (o) => ({ student: "Student", employed: "Employed", freelancer: "Freelancer", none: "Between things" }[o] || "");

  /* ---------- same account on every device ---------- */
  function syncCard() {
    const st = Sync.status();

    if (!st.configured) {
      return `<div class="card">
        <div class="card-head"><div><h3>Same account on your phone and computer</h3>
          <p class="card-sub">Not switched on yet</p></div></div>
        <p class="card-sub" style="line-height:1.65">
          Right now every browser keeps its own copy, which is why your phone and your
          computer do not see each other. Turning that into one shared account needs
          somewhere online to keep the data — free, and about five minutes to set up.
          The four steps are written at the top of <strong>assets/js/config.js</strong>,
          with the database snippet in <strong>SYNC-SETUP.md</strong>.
        </p>
        <p class="card-sub" style="margin-top:12px">Until then, <strong>Download my data</strong>
          below moves everything across by hand.</p>
      </div>`;
    }

    if (!st.connected) {
      return `<div class="card">
        <div class="card-head"><div><h3>Same account on your phone and computer</h3>
          <p class="card-sub">Sign in once here, then the same on your other device</p></div></div>
        <label class="field"><span>Email</span><input type="text" id="sync-email" placeholder="you@example.com"></label>
        <label class="field"><span>Sync password</span><input type="password" id="sync-pass" placeholder="At least 6 characters">
          <small class="sub">This is separate from the password you use to open the app.</small></label>
        <p class="form-msg" id="sync-msg"></p>
        <div class="row">
          <button class="btn btn-primary" id="sync-create" style="flex:0 0 auto">Create sync account</button>
          <button class="btn" id="sync-connect" style="flex:0 0 auto">I already have one</button>
        </div>
      </div>`;
    }

    return `<div class="card">
      <div class="card-head">
        <div><h3>Syncing across your devices</h3>
          <p class="card-sub">${esc(st.email)}${st.lastSync ? " · last synced " + timeAgo(st.lastSync) : ""}</p></div>
        <span class="tag tag-mine">on</span>
      </div>
      ${st.error ? `<p class="form-msg">${esc(st.error)}</p>` : ""}
      <p class="card-sub" style="line-height:1.65">Open the app on your other device, come to this
        tab and sign in with the same email and sync password. Both devices then share one account —
        changes on either show up on the other.</p>
      <div class="row" style="margin-top:14px">
        <button class="btn btn-primary" id="sync-now" style="flex:0 0 auto">${UI.icon("refresh", 15)} Sync now</button>
        <button class="btn" id="sync-off" style="flex:0 0 auto">Disconnect</button>
      </div>
    </div>`;
  }

  function timeAgo(iso) {
    const mins = Math.round((Date.now() - new Date(iso)) / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return mins + " min ago";
    const h = Math.round(mins / 60);
    if (h < 24) return h + (h === 1 ? " hour ago" : " hours ago");
    return UI.prettyDate(iso);
  }

  function mount(user) {
    $("#btn-edit-profile").onclick = async () => {
      const p = Store.get().profile;
      const vals = await UI.modal("Edit profile", [
        { key: "name", label: "Name", value: p.name, required: true },
        { key: "age", label: "Age", type: "number", value: p.age, min: 10, max: 100 },
        { key: "gender", label: "Gender", type: "chips", value: p.gender,
          options: ["Male", "Female", "Other"].map(g => ({ value: g, label: g })) },
        { key: "heightCm", label: "Height (cm)", type: "number", value: p.heightCm, min: 120, max: 230 },
        { key: "weightKg", label: "Weight (kg)", type: "number", value: p.weightKg, min: 25, max: 250, step: "0.5" },
        { key: "diet", label: "Diet", type: "chips", value: p.diet,
          options: [{ value: "veg", label: "Vegetarian" }, { value: "egg", label: "Veg + egg" }, { value: "nonveg", label: "Everything" }] },
        { key: "level", label: "Activity level", type: "chips", value: p.level,
          options: [{ value: "easy", label: "Mostly sitting" }, { value: "medium", label: "Somewhat active" }, { value: "hard", label: "Very active" }] },
        { key: "bodyGoal", label: "Body goal", type: "chips", value: p.bodyGoal || "maintain",
          options: [{ value: "lose", label: "Lose weight" }, { value: "maintain", label: "Maintain" }, { value: "gain", label: "Build muscle" }] }
      ], { okText: "Save profile" });
      if (!vals) return;
      Store.update(u => Object.assign(u.profile, {
        name: vals.name, age: vals.age, gender: vals.gender || u.profile.gender,
        heightCm: vals.heightCm, weightKg: vals.weightKg,
        diet: vals.diet || u.profile.diet, level: vals.level || u.profile.level,
        bodyGoal: vals.bodyGoal || u.profile.bodyGoal
      }));
      UI.toast("Profile updated");
      App.refresh();
    };

    $("#btn-edit-vision").onclick = async () => {
      const p = Store.get().profile;
      const vals = await UI.modal("Where do you see yourself in 5 years?", [
        { key: "vision", label: "Write it plainly", type: "textarea", value: p.vision, required: true },
        { key: "occupation", label: "What do you do now?", type: "chips", value: p.occupation,
          options: [{ value: "student", label: "Student" }, { value: "employed", label: "Employed" },
                    { value: "freelancer", label: "Freelancer" }, { value: "none", label: "Nothing right now" }] },
        { key: "start", label: "Busy from", type: "time", value: (p.schedule || {}).start },
        { key: "end", label: "Busy until", type: "time", value: (p.schedule || {}).end }
      ], { okText: "Save and rebuild my day",
           intro: "Changing this rebuilds today's generated tasks. Anything you added yourself stays." });
      if (!vals) return;
      Store.update(u => {
        u.profile.vision = vals.vision;
        u.profile.tracks = Engine.matchTracks(vals.vision);
        u.profile.bodyGoal = Engine.bodyGoalFrom(vals.vision) === "maintain" ? u.profile.bodyGoal : Engine.bodyGoalFrom(vals.vision);
        u.profile.occupation = vals.occupation || u.profile.occupation;
        u.profile.schedule.start = vals.start || u.profile.schedule.start;
        u.profile.schedule.end = vals.end || u.profile.schedule.end;
        Engine.regeneratePlan(u);
      });
      UI.toast("Plan rebuilt around your answer");
      App.refresh();
    };

    const listEditor = (key, title) => async () => {
      const p = Store.get().profile;
      const vals = await UI.modal(title, [
        { key: "list", label: "One per line, or separated by commas", type: "textarea", value: (p[key] || []).join(", ") }
      ], { okText: "Save" });
      if (!vals) return;
      const items = vals.list.split(/[,\n]/).map(s => s.trim()).filter(Boolean);
      Store.update(u => { u.profile[key] = items; });
      UI.toast("Saved");
      App.refresh();
    };
    $("#btn-edit-free").onclick = listEditor("freeTime", "What do you do in your free time?");
    $("#btn-edit-happy").onclick = listEditor("happy", "What do you do to be happy?");

    $$("[data-mood]").forEach(b => b.onclick = () => {
      const score = Number(b.dataset.mood);
      Store.update(u => {
        const today = Store.todayISO();
        const found = u.personal.moods.find(m => m.date === today);
        if (found) found.score = score;
        else u.personal.moods.push({ date: today, score });
        if (u.personal.moods.length > 400) u.personal.moods = u.personal.moods.slice(-400);
      });
      UI.toast("Noted");
      App.refresh();
    });

    /* ---------- sync ---------- */
    const syncMsg = () => $("#sync-msg");
    async function connect(kind) {
      const email = ($("#sync-email").value || "").trim();
      const pass = $("#sync-pass").value || "";
      const btn = kind === "create" ? $("#sync-create") : $("#sync-connect");
      const label = btn.textContent;
      syncMsg().className = "form-msg";
      syncMsg().textContent = "";
      btn.disabled = true; btn.textContent = kind === "create" ? "Creating…" : "Connecting…";
      try {
        if (kind === "create") await Sync.signUp(email, pass);
        else await Sync.signIn(email, pass);
        await Sync.run({ loud: true });
        UI.toast("Devices are linked");
        App.refresh();
      } catch (e) {
        syncMsg().textContent = e.message;
        btn.disabled = false; btn.textContent = label;
      }
    }
    if ($("#sync-create")) $("#sync-create").onclick = () => connect("create");
    if ($("#sync-connect")) $("#sync-connect").onclick = () => connect("connect");

    if ($("#sync-now")) $("#sync-now").onclick = async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      const was = btn.innerHTML;
      btn.textContent = "Syncing…";
      try {
        await Sync.run({ loud: true });
        UI.toast("Up to date");
      } catch (err) {
        UI.toast(err.message);
      }
      btn.disabled = false; btn.innerHTML = was;
      App.refresh();
    };

    if ($("#sync-off")) $("#sync-off").onclick = async () => {
      const ok = await UI.confirm("Disconnect this device?",
        "This device keeps its copy of everything and stops sending changes up. Your other devices are untouched.",
        "Disconnect");
      if (!ok) return;
      Sync.disconnect();
      UI.toast("Disconnected");
      App.refresh();
    };

    $("#btn-chpass").onclick = async () => {
      const vals = await UI.modal("Change password", [
        { key: "old", label: "Current password", type: "password", required: true },
        { key: "new1", label: "New password", type: "password", required: true },
        { key: "new2", label: "Repeat new password", type: "password", required: true }
      ], { okText: "Change it", validate: v => (v.new1 !== v.new2 ? "The new passwords do not match." : null) });
      if (!vals) return;
      try {
        await Store.changePassword(vals.old, vals.new1);
        UI.toast("Password changed");
      } catch (e) { UI.toast(e.message); }
    };

    $("#btn-export").onclick = async () => {
      const json = Store.exportJSON();
      const filename = `be-you-${Store.get().username}-${Store.todayISO()}.json`;

      /* Three ways this page can be running, and each saves differently.
         Embedded in a viewer, the host mediates the save; opened normally,
         an ordinary download works; embedded without that permission,
         hand the text over to copy instead. */
      const embedded = !!(window.claude && typeof window.claude.use === "function");
      if (embedded) {
        let downloads = null;
        try { downloads = await window.claude.use("downloads"); } catch (e) { downloads = null; }
        if (downloads) {
          try {
            await downloads.save({ filename, data: json });
            UI.toast("Saved");
          } catch (err) {
            UI.toast(err && err.code === "declined" ? "Save cancelled" : "Could not save the file");
          }
          return;
        }
        await UI.modal("Your data", [
          { key: "json", label: "Select all of this and copy it somewhere safe", type: "textarea", value: json }
        ], { okText: "Done", cancelText: "Close",
             intro: "Downloads are not available here, so here is the file's contents." });
        return;
      }

      const blob = new Blob([json], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    };

    $("#btn-wipe").onclick = async () => {
      const ok = await UI.confirm("Delete this account?",
        "Your profile, tasks, goals, logs and finances on this device will be erased. This cannot be undone.", "Delete everything");
      if (!ok) return;
      Store.deleteAccount();
      location.reload();
    };
  }

  return { render, mount };
})();
