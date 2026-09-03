/* ============================================================
   AUTH — login, signup, and the onboarding questionnaire
   ============================================================ */
const Auth = (function () {
  const { $, $$, esc } = UI;

  /* ---------------- login / signup ---------------- */
  function showAuth() {
    $("#screen-auth").classList.remove("is-hidden");
    $("#screen-onboard").classList.add("is-hidden");
    $("#screen-app").classList.add("is-hidden");
  }

  function switchTo(which) {
    $$("#auth-seg .seg-btn").forEach(b => b.classList.toggle("is-active", b.dataset.auth === which));
    $("#form-login").classList.toggle("is-hidden", which !== "login");
    $("#form-signup").classList.toggle("is-hidden", which !== "signup");
    $("#login-msg").textContent = "";
    $("#signup-msg").textContent = "";
  }

  /* Google sits above the password form. If no client ID is configured
     the whole block stays hidden and nothing about it is mentioned. */
  async function bindGoogle(onReady) {
    if (!GoogleAuth.configured()) return;
    const mount = $("#google-btn");
    const msg = $("#google-msg");
    const shown = await GoogleAuth.mountButton(mount,
      (identity) => {
        msg.textContent = "";
        try {
          const { user } = Store.loginWithGoogle(identity);
          onReady(user);
        } catch (err) {
          msg.textContent = err.message;
        }
      },
      (error) => { msg.textContent = error; });
    if (shown) $("#auth-divider").classList.remove("is-hidden");
  }

  function bindAuth(onReady) {
    bindGoogle(onReady);
    $$("#auth-seg .seg-btn").forEach(b => b.onclick = () => switchTo(b.dataset.auth));
    $$("[data-auth-switch]").forEach(b => b.onclick = () => switchTo(b.dataset.authSwitch));

    $("#form-login").onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector("button[type=submit]");
      const msg = $("#login-msg");
      msg.className = "form-msg"; msg.textContent = "";
      btn.disabled = true; btn.textContent = "Checking…";
      try {
        const user = await Store.login($("#login-user").value, $("#login-pass").value);
        $("#login-pass").value = "";
        onReady(user);
      } catch (err) {
        msg.textContent = err.message;
      } finally {
        btn.disabled = false; btn.textContent = "Log in";
      }
    };

    $("#form-signup").onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector("button[type=submit]");
      const msg = $("#signup-msg");
      msg.className = "form-msg"; msg.textContent = "";
      const pass = $("#signup-pass").value, pass2 = $("#signup-pass2").value;
      if (pass !== pass2) { msg.textContent = "The two passwords do not match."; return; }
      btn.disabled = true; btn.textContent = "Creating…";
      try {
        const user = await Store.signup($("#signup-user").value, pass);
        $("#signup-pass").value = ""; $("#signup-pass2").value = "";
        onReady(user);
      } catch (err) {
        msg.textContent = err.message;
      } finally {
        btn.disabled = false; btn.textContent = "Continue";
      }
    };
  }

  /* ============================================================
     ONBOARDING
     ============================================================ */
  const FREE_TIME = ["Scrolling social media","Watching series or films","Gaming","Reading","Music","Sports","Sleeping","Meeting friends","Cooking","Walking","Learning something","Nothing in particular"];
  const HAPPY = ["Family time","Friends","Music","Working out","Being outdoors","Creating something","Learning","Travelling","Food","Praying / meditating","Finishing my work","Playing a sport"];

  let draft = null, step = 0, onDone = null;

  const STEPS = [
    {
      id: "who",
      title: "First, the basics",
      help: "This is only stored on your device.",
      render: () => `
        <label class="field"><span>Your name</span>
          <input type="text" id="q-name" value="${esc(draft.name || "")}" placeholder="What should we call you?" required></label>
        <div class="row">
          <label class="field"><span>Age</span>
            <input type="number" id="q-age" min="10" max="100" value="${draft.age || ""}" placeholder="24" required></label>
          <label class="field"><span>Gender</span>
            <div class="choices" data-single="gender">
              ${["Male","Female","Other"].map(g => `<button type="button" class="choice ${draft.gender === g ? "is-on" : ""}" data-val="${g}">${g}</button>`).join("")}
            </div>
          </label>
        </div>`,
      read: () => {
        draft.name = $("#q-name").value.trim();
        draft.age = Number($("#q-age").value) || null;
        if (!draft.name) return "Please enter your name.";
        if (!draft.age) return "Please enter your age.";
        if (!draft.gender) return "Please pick one so calories can be calculated correctly.";
      }
    },
    {
      id: "occupation",
      title: "What do you do?",
      help: "Your day gets built around this.",
      render: () => `
        <div class="choices" data-single="occupation" style="flex-direction:column;align-items:stretch">
          ${[["student","Student — school or college"],["employed","Employed — a job with fixed hours"],
             ["freelancer","Freelancer — my own hours"],["none","Nothing right now"]]
            .map(([v, l]) => `<button type="button" class="choice ${draft.occupation === v ? "is-on" : ""}" data-val="${v}" style="border-radius:12px;text-align:left;padding:14px 16px">${l}</button>`).join("")}
        </div>`,
      read: () => { if (!draft.occupation) return "Pick one to continue."; }
    },
    {
      id: "timing",
      title: "When are you busy?",
      help: "The planner will never schedule anything on top of these hours.",
      skip: () => draft.occupation === "none",
      render: () => {
        if (draft.occupation === "freelancer") {
          return `<label class="field"><span>How many hours do you work on a normal day?</span>
                    <input type="number" id="q-hours" min="1" max="16" step="0.5" value="${draft.hours || 6}" required></label>
                  <label class="field"><span>Usual start time</span>
                    <input type="time" id="q-start" value="${draft.start || "10:00"}"></label>`;
        }
        const what = draft.occupation === "student" ? "college / school" : "work";
        return `<div class="row">
            <label class="field"><span>${what} starts</span><input type="time" id="q-start" value="${draft.start || (draft.occupation === "student" ? "09:00" : "10:00")}" required></label>
            <label class="field"><span>${what} ends</span><input type="time" id="q-end" value="${draft.end || (draft.occupation === "student" ? "15:30" : "18:30")}" required></label>
          </div>
          <small class="sub">Roughly is fine — you can change it later in Personal.</small>`;
      },
      read: () => {
        if (draft.occupation === "freelancer") {
          draft.hours = Number($("#q-hours").value) || 6;
          draft.start = $("#q-start").value || "10:00";
          if (draft.hours <= 0 || draft.hours > 16) return "Enter a realistic number of hours.";
          return;
        }
        draft.start = $("#q-start").value;
        draft.end = $("#q-end").value;
        if (!draft.start || !draft.end) return "Please fill both times.";
      }
    },
    {
      id: "free",
      title: "What do you do in your free time?",
      help: "Pick as many as are true. Being honest here makes the plan realistic.",
      render: () => chipGrid("freeTime", FREE_TIME, draft.freeTime) +
        `<label class="field" style="margin-top:14px"><span>Anything else?</span>
          <input type="text" id="q-free-other" placeholder="Add your own, separated by commas" value="${esc((draft.freeOther || ""))}"></label>`,
      read: () => {
        draft.freeOther = $("#q-free-other").value.trim();
        const extra = draft.freeOther ? draft.freeOther.split(",").map(s => s.trim()).filter(Boolean) : [];
        draft.freeTime = uniq((draft.freeTime || []).concat(extra));
        if (!draft.freeTime.length) return "Pick at least one — or type your own.";
      }
    },
    {
      id: "happy",
      title: "What do you do to be happy?",
      help: "These get a real slot in your evenings. They are not an afterthought.",
      render: () => chipGrid("happy", HAPPY, draft.happy) +
        `<label class="field" style="margin-top:14px"><span>Anything else?</span>
          <input type="text" id="q-happy-other" placeholder="Add your own, separated by commas" value="${esc((draft.happyOther || ""))}"></label>`,
      read: () => {
        draft.happyOther = $("#q-happy-other").value.trim();
        const extra = draft.happyOther ? draft.happyOther.split(",").map(s => s.trim()).filter(Boolean) : [];
        draft.happy = uniq((draft.happy || []).concat(extra));
        if (!draft.happy.length) return "Pick at least one — or type your own.";
      }
    },
    {
      id: "vision",
      title: "Where do you see yourself in 5 years?",
      help: "Write it plainly. This is the single most important answer — your daily plan is built backwards from it.",
      render: () => `
        <label class="field">
          <textarea id="q-vision" style="min-height:130px" placeholder="e.g. Fit and around 70 kg, working as a senior developer, with 6 months of savings in the bank and a calmer head.">${esc(draft.vision || "")}</textarea>
          <small class="sub">Mention health, work, money, study, family — whatever is actually true for you.</small>
        </label>
        <div id="vision-echo"></div>`,
      after: () => {
        const ta = $("#q-vision");
        const echo = $("#vision-echo");
        const paint = () => {
          const ids = Engine.matchTracks(ta.value);
          if (!ta.value.trim()) { echo.innerHTML = ""; return; }
          echo.innerHTML = `<p class="card-sub">Your day will be built around: <strong>${
            ids.map(i => esc(Engine.trackById(i).label)).join(", ")}</strong>.</p>`;
        };
        ta.addEventListener("input", paint);
        paint();
      },
      read: () => {
        draft.vision = $("#q-vision").value.trim();
        if (draft.vision.length < 12) return "Give it a sentence or two — the plan depends on it.";
        draft.tracks = Engine.matchTracks(draft.vision);
        draft.bodyGoal = Engine.bodyGoalFrom(draft.vision);
      }
    },
    {
      id: "body",
      title: "A few numbers for the food and exercise tabs",
      help: "Used to work out your calories. Skip-able, but the numbers get much better with them.",
      render: () => `
        <div class="row">
          <label class="field"><span>Height (cm)</span><input type="number" id="q-height" min="120" max="230" value="${draft.heightCm || ""}" placeholder="172"></label>
          <label class="field"><span>Weight (kg)</span><input type="number" id="q-weight" min="25" max="250" step="0.5" value="${draft.weightKg || ""}" placeholder="68"></label>
        </div>
        <label class="field"><span>What do you eat?</span>
          <div class="choices" data-single="diet">
            ${[["veg","Vegetarian"],["egg","Veg + egg"],["nonveg","Everything"]]
              .map(([v,l]) => `<button type="button" class="choice ${draft.diet === v ? "is-on" : ""}" data-val="${v}">${l}</button>`).join("")}
          </div></label>
        <label class="field"><span>How active are you today — honestly?</span>
          <div class="choices" data-single="level">
            ${[["easy","Mostly sitting"],["medium","Somewhat active"],["hard","Very active / train hard"]]
              .map(([v,l]) => `<button type="button" class="choice ${draft.level === v ? "is-on" : ""}" data-val="${v}">${l}</button>`).join("")}
          </div></label>`,
      read: () => {
        draft.heightCm = Number($("#q-height").value) || null;
        draft.weightKg = Number($("#q-weight").value) || null;
        draft.diet = draft.diet || "veg";
        draft.level = draft.level || "easy";
      }
    }
  ];

  function chipGrid(key, options, selected) {
    const sel = selected || [];
    return `<div class="choices" data-multi="${key}">` + options.map(o =>
      `<button type="button" class="choice ${sel.includes(o) ? "is-on" : ""}" data-val="${esc(o)}">${esc(o)}</button>`).join("") + `</div>`;
  }
  const uniq = (arr) => Array.from(new Set(arr.filter(Boolean)));

  function visibleSteps() { return STEPS.filter(s => !(s.skip && s.skip())); }

  function paint() {
    const steps = visibleSteps();
    step = Math.max(0, Math.min(step, steps.length - 1));
    const s = steps[step];
    $("#onboard-body").innerHTML =
      `<p class="q-title">${esc(s.title)}</p><p class="q-help">${esc(s.help)}</p><div class="q-body">${s.render()}</div>`;
    $("#onboard-progress").style.width = ((step) / steps.length * 100) + "%";
    $("#onboard-step-count").textContent = `Step ${step + 1} of ${steps.length}`;
    $("#onboard-msg").textContent = "";
    $("#onboard-back").style.visibility = step === 0 ? "hidden" : "visible";
    $("#onboard-next").textContent = step === steps.length - 1 ? "Build my plan" : "Next";

    /* single-choice groups */
    $$("[data-single]", $("#onboard-body")).forEach(group => {
      group.onclick = (e) => {
        const btn = e.target.closest(".choice"); if (!btn) return;
        $$(".choice", group).forEach(c => c.classList.remove("is-on"));
        btn.classList.add("is-on");
        draft[group.dataset.single] = btn.dataset.val;
        if (group.dataset.single === "occupation") { /* timing step may appear/disappear */ }
      };
    });
    /* multi-choice groups */
    $$("[data-multi]", $("#onboard-body")).forEach(group => {
      group.onclick = (e) => {
        const btn = e.target.closest(".choice"); if (!btn) return;
        btn.classList.toggle("is-on");
        const key = group.dataset.multi;
        draft[key] = $$(".choice.is-on", group).map(c => c.dataset.val);
      };
    });
    if (s.after) s.after();
    window.scrollTo(0, 0);
  }

  function startOnboarding(user, done) {
    onDone = done;
    const p = user.profile || {};
    draft = {
      name: p.name || user.username, age: p.age, gender: p.gender, occupation: p.occupation,
      start: (p.schedule || {}).start, end: (p.schedule || {}).end, hours: (p.schedule || {}).hours,
      freeTime: p.freeTime || [], happy: p.happy || [], vision: p.vision || "",
      heightCm: p.heightCm, weightKg: p.weightKg, diet: p.diet, level: p.level, bodyGoal: p.bodyGoal
    };
    step = 0;
    $("#screen-auth").classList.add("is-hidden");
    $("#screen-app").classList.add("is-hidden");
    $("#screen-onboard").classList.remove("is-hidden");
    paint();

    $("#onboard-back").onclick = () => { step--; paint(); };
    $("#form-onboard").onsubmit = (e) => {
      e.preventDefault();
      const steps = visibleSteps();
      const err = steps[step].read && steps[step].read();
      if (err) { $("#onboard-msg").textContent = err; return; }
      if (step < steps.length - 1) { step++; paint(); return; }
      finish();
    };
  }

  function finish() {
    Store.update(u => {
      u.profile.name = draft.name;
      u.profile.age = draft.age;
      u.profile.gender = draft.gender;
      u.profile.occupation = draft.occupation;
      u.profile.schedule = { start: draft.start || "", end: draft.end || "", hours: draft.hours || null, days: [] };
      u.profile.freeTime = draft.freeTime || [];
      u.profile.happy = draft.happy || [];
      u.profile.vision = draft.vision;
      u.profile.tracks = draft.tracks || Engine.matchTracks(draft.vision);
      u.profile.bodyGoal = draft.bodyGoal || Engine.bodyGoalFrom(draft.vision);
      u.profile.heightCm = draft.heightCm;
      u.profile.weightKg = draft.weightKg;
      u.profile.diet = draft.diet || "veg";
      u.profile.level = draft.level || "easy";
      u.onboarded = true;
      Engine.regeneratePlan(u);
    });
    onDone(Store.get());
  }

  return { showAuth, bindAuth, startOnboarding, switchTo };
})();
