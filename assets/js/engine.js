/* ============================================================
   ENGINE — the thinking part of the app
   - reads the profile (present) + the 5-year answer (future)
   - builds the daily plan
   - parses free-text food / exercise into calories
   - runs the budget model
   - produces the "what's wrong / how to fix" advice per tab
   ============================================================ */
const Engine = (function () {

  const D = DATA;
  const todayISO = Store.todayISO;

  /* ============================================================
     1. VISION → TRACKS
     ============================================================ */
  function matchTracks(text) {
    const t = " " + String(text || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ") + " ";
    const scored = D.VISION_TRACKS.map(track => {
      let score = 0;
      track.keywords.forEach(k => { if (t.includes(" " + k) || t.includes(k + " ")) score += k.length > 5 ? 2 : 1; });
      return { id: track.id, score };
    }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
    const ids = scored.slice(0, 3).map(x => x.id);
    return ids.length ? ids : ["career", "mind"];   // sensible default
  }

  function trackById(id) { return D.VISION_TRACKS.find(t => t.id === id); }

  function bodyGoalFrom(text) {
    const t = String(text || "").toLowerCase();
    if (/(lose|weight loss|slim|fat loss|reduce|belly|skinny|lean down)/.test(t)) return "lose";
    if (/(muscle|bulk|gain|mass|bigger|strong|physique|abs|gym)/.test(t)) return "gain";
    return "maintain";
  }

  /* ============================================================
     2. DAILY PLAN GENERATION
     ============================================================ */
  const SLOT_WINDOWS = {
    morning:   ["06:00", "11:30"],
    afternoon: ["12:00", "17:00"],
    evening:   ["17:00", "21:00"],
    night:     ["21:00", "23:30"],
    anytime:   ["12:00", "21:00"]
  };
  const SLOT_ORDER = ["morning", "afternoon", "evening", "anytime", "night"];

  const toMin = (hhmm) => { const [h, m] = String(hhmm).split(":").map(Number); return (h || 0) * 60 + (m || 0); };
  const toHHMM = (mins) => {
    mins = Math.max(0, Math.min(24 * 60 - 1, Math.round(mins)));
    return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  };

  /* the fixed block: college / job / freelance hours */
  function busyBlock(profile) {
    const s = profile.schedule || {};
    const occ = profile.occupation;
    if (occ === "student" || occ === "employed") {
      if (!s.start || !s.end) return null;
      let a = toMin(s.start), b = toMin(s.end);
      if (b <= a) b = a + 8 * 60;                       // overnight / bad input → assume 8h
      return { start: a, end: b, title: D.OCCUPATION_TASKS[occ].t };
    }
    if (occ === "freelancer") {
      const hours = Number(s.hours) || 6;
      const a = toMin(s.start || "10:00");
      return { start: a, end: a + hours * 60, title: D.OCCUPATION_TASKS.freelancer.t };
    }
    return null;
  }

  function generatePlan(user, dateISO) {
    const p = user.profile;
    const date = dateISO || todayISO();
    const busy = busyBlock(p);
    const tracks = (p.tracks && p.tracks.length ? p.tracks : matchTracks(p.vision)).map(trackById).filter(Boolean);

    /* --- collect the candidate tasks ---
       The base routine is the skeleton of the day and always stays.
       Everything the vision adds competes for a limited number of
       slots, highest priority first, so the day stays finishable. */
    const MAX_EXTRAS = 6;
    const wanted = D.BASE_TASKS.map(t => Object.assign({}, t));
    const extras = [];

    tracks.forEach((track, i) => {
      track.tasks.forEach(t => {
        if (i === 0 || t.pri === "high") extras.push(Object.assign({}, t, { track: track.id }));
      });
    });

    /* one thing that makes them happy, one free-time thing */
    const happy = (p.happy || [])[0];
    if (happy) extras.push(Object.assign({}, D.HAPPY_TASK, { t: `Time for ${happy.toLowerCase()}`, track: "joy" }));
    const free = (p.freeTime || []).find(f => f.toLowerCase() !== String(happy || "").toLowerCase());
    if (free) extras.push({ t: `Unwind: ${free.toLowerCase()}`, min: 30, slot: "night", pri: "low", tag: "joy" });

    const weight = { high: 0, medium: 1, low: 2 };
    extras.sort((a, b) => weight[a.pri] - weight[b.pri])
          .slice(0, MAX_EXTRAS)
          .forEach(t => wanted.push(t));

    /* --- lay them out on one shared timeline ---
       Meals are anchored to real clock times; everything else queues
       up around them and around your work or college block. */
    const out = [];
    const blocks = [];

    if (busy) {
      blocks.push({ start: busy.start, end: busy.end });
      out.push(makeTask({
        t: busy.title, min: busy.end - busy.start, pri: "high", tag: "fixed",
        time: toHHMM(busy.start), endTime: toHHMM(busy.end)
      }, date));
    }

    /* anchored tasks first, so the queue has to work around them */
    wanted.filter(t => t.at).forEach(t => {
      let start = toMin(t.at);
      if (busy && start < busy.end && start + t.min > busy.start) {
        /* breakfast moves before the block, dinner after it;
           lunch stays put — eating during a break is normal */
        if (t.slot === "morning") start = Math.max(300, busy.start - t.min - 15);
        else if (t.slot === "night") start = busy.end + 30;
      }
      blocks.push({ start, end: start + t.min });
      out.push(makeTask(Object.assign({}, t, { time: toHHMM(start), endTime: toHHMM(start + t.min) }), date));
    });

    /* then the queue, slot by slot, on a cursor that never goes backwards */
    let cursor = 0;
    SLOT_ORDER.forEach(slot => {
      const win = SLOT_WINDOWS[slot];
      cursor = Math.max(cursor, toMin(win[0]));
      wanted.filter(t => !t.at && (t.slot || "anytime") === slot).forEach(t => {
        const start = firstFreeSlot(cursor, t.min, blocks);
        const end = start + t.min;
        blocks.push({ start, end });
        out.push(makeTask(Object.assign({}, t, { time: toHHMM(start), endTime: toHHMM(end) }), date));
        cursor = end + 10;
      });
    });

    out.sort((a, b) => String(a.time).localeCompare(String(b.time)));
    return out;
  }

  /* walk forward until the whole task fits in a gap */
  function firstFreeSlot(from, dur, blocks) {
    let start = from;
    for (let guard = 0; guard < 40; guard++) {
      const clash = blocks.find(b => start < b.end && start + dur > b.start);
      if (!clash) return start;
      start = clash.end + 10;
    }
    return start;
  }

  function makeTask(t, date) {
    return {
      id: Store.uid(),
      title: t.t,
      priority: t.pri || "medium",
      deadline: date,
      date: date,
      time: t.time || "",
      endTime: t.endTime || "",
      minutes: t.min || 30,
      tag: t.tag || (t.track || "general"),
      auto: true,
      done: false,
      doneAt: null,
      createdAt: new Date().toISOString()
    };
  }

  /* ---------- repeating tasks ----------
     A repeating task is stored once and appears on every weekday it is
     set for. Because one row covers many days, "done" has to be kept
     per date rather than as a single flag. */
  const isRepeating = (t) => !!(t.repeat && t.repeat.length);

  function occursOn(t, date) {
    if (!isRepeating(t)) return false;
    const start = String(t.startDate || t.createdAt || "").slice(0, 10);
    if (start && date < start) return false;
    if (t.skipOn && t.skipOn[date]) return false;          // cleared for this one day
    const dow = new Date(date + "T00:00:00").getDay();
    return t.repeat.indexOf(dow) !== -1;
  }

  function taskDone(t, date) {
    if (!isRepeating(t)) return !!t.done;
    return !!(t.doneOn && t.doneOn[date || todayISO()]);
  }

  function toggleTask(user, id, date) {
    const t = user.tasks.find(x => x.id === id);
    if (!t) return;
    const day = date || todayISO();
    if (isRepeating(t)) {
      t.doneOn = t.doneOn || {};
      if (t.doneOn[day]) delete t.doneOn[day];
      else t.doneOn[day] = new Date().toISOString();
    } else {
      t.done = !t.done;
      t.doneAt = t.done ? new Date().toISOString() : null;
    }
  }

  /* What belongs on a given day's screen.
     Today carries every open one-off forward; other days show only what
     was planned for them, so looking back shows what actually happened. */
  function tasksForDate(user, dateISO) {
    const date = dateISO || todayISO();
    const isToday = date === todayISO();
    return user.tasks.filter(t => {
      if (t.auto) return t.date === date;
      if (isRepeating(t)) return occursOn(t, date);
      if (isToday) return !t.done || (t.doneAt || "").slice(0, 10) === date;
      return t.deadline === date || (t.doneAt || "").slice(0, 10) === date;
    });
  }
  const tasksForToday = tasksForDate;

  /* Wipe a single day.
     Repeating tasks are kept by default — clearing a cluttered day should
     not cost you your habits. Pass keepRepeating: false and they are only
     skipped for this one date; they still come back on their other days. */
  function clearDay(user, dateISO, opts) {
    const date = dateISO || todayISO();
    const keepRepeating = !opts || opts.keepRepeating !== false;
    const removed = [];
    user.tasks = user.tasks.filter(t => {
      if (isRepeating(t)) {
        if (!keepRepeating && occursOn(t, date)) {
          t.skipOn = t.skipOn || {};
          t.skipOn[date] = true;
        }
        return true;                       // never deleted outright
      }
      const onThisDay = t.auto ? t.date === date
        : (date === todayISO() ? !t.done : t.deadline === date);
      if (onThisDay) { removed.push(t.id); return false; }
      return true;
    });
    return removed;
  }

  /* how a day splits, for the clear-day dialog */
  function dayBreakdown(user, dateISO) {
    const date = dateISO || todayISO();
    const list = tasksForDate(user, date);
    const repeating = list.filter(isRepeating);
    return { total: list.length, repeating: repeating.length, oneOff: list.length - repeating.length };
  }

  function progress(user, dateISO) {
    const date = dateISO || todayISO();
    const list = tasksForDate(user, date);
    const done = list.filter(t => taskDone(t, date)).length;
    return { done, total: list.length, pct: list.length ? Math.round((done / list.length) * 100) : 0 };
  }

  /* One entry per day that has anything on it — what the calendar draws. */
  function calendarMonth(user, year, month) {
    const first = new Date(year, month, 1);
    const days = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < first.getDay(); i++) cells.push(null);       // lead-in blanks
    for (let d = 1; d <= days; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const p = progress(user, iso);
      const goals = user.goals.filter(g => !g.done && g.due === iso).length;
      cells.push({ day: d, iso, total: p.total, done: p.done, pct: p.pct, goals,
                   today: iso === todayISO(), past: iso < todayISO() });
    }
    return cells;
  }

  /* Fresh plan for the day. Past days are kept so the calendar has a
     history to show; only very old ones are pruned. Manual tasks are
     never touched. */
  const KEEP_DAYS = 120;

  function pruneOldDays(user) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - KEEP_DAYS);
    const limit = todayISO(cutoff);
    user.tasks = user.tasks.filter(t => !(t.auto && t.date < limit));
  }

  function ensureTodayPlan(user) {
    const date = todayISO();
    if (user.meta.lastPlanDate === date) return false;
    ensurePlanFor(user, date);
    user.meta.lastPlanDate = date;
    pruneOldDays(user);
    return true;
  }

  /* Build a day on demand — used when the calendar lands on a day that
     was never opened. Past days are left as they were. */
  function ensurePlanFor(user, date) {
    if (date < todayISO()) return false;
    if (user.tasks.some(t => t.auto && t.date === date)) return false;
    user.tasks = user.tasks.concat(generatePlan(user, date));
    return true;
  }

  function regeneratePlan(user, dateISO) {
    const date = dateISO || todayISO();
    user.tasks = user.tasks.filter(t => !(t.auto && t.date === date));
    user.tasks = user.tasks.concat(generatePlan(user, date));
    if (date === todayISO()) user.meta.lastPlanDate = date;
  }

  /* ============================================================
     3. CALORIE TARGETS
     ============================================================ */
  function targets(user) {
    const p = user.profile;
    const w = Number(p.weightKg) || 70;
    const h = Number(p.heightCm) || 170;
    const age = Number(p.age) || 25;
    const male = (p.gender || "").toLowerCase().startsWith("m");
    /* Mifflin-St Jeor */
    const bmr = 10 * w + 6.25 * h - 5 * age + (male ? 5 : -161);
    const factor = { easy: 1.375, medium: 1.55, hard: 1.725 }[p.level] || 1.4;
    let tdee = bmr * factor;
    const goal = p.bodyGoal || "maintain";
    if (goal === "lose") tdee *= 0.85;
    if (goal === "gain") tdee *= 1.12;
    return {
      bmr: Math.round(bmr),
      kcal: Math.round(tdee / 10) * 10,
      protein: Math.round(w * (goal === "gain" ? 1.8 : goal === "lose" ? 1.6 : 1.2)),
      water: Math.round((w * 0.033) * 10) / 10,
      burn: goal === "lose" ? 400 : goal === "gain" ? 250 : 300,
      goal
    };
  }

  function bmi(user) {
    const w = Number(user.profile.weightKg), h = Number(user.profile.heightCm);
    if (!w || !h) return null;
    const v = w / Math.pow(h / 100, 2);
    let band = "healthy";
    if (v < 18.5) band = "underweight"; else if (v >= 25 && v < 30) band = "overweight"; else if (v >= 30) band = "obese";
    return { value: Math.round(v * 10) / 10, band };
  }

  /* ============================================================
     4. FOOD PARSER  ("2 roti, 1 bowl dal, 200g rice")
     ============================================================ */
  const WORD_NUM = { a:1, an:1, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10,
                     half:0.5, quarter:0.25, couple:2, few:3, dozen:12 };
  const SERVING_UNITS = ["bowl","bowls","katori","cup","cups","plate","plates","glass","glasses","serving","servings","portion","portions","packet","packets","scoop","scoops"];
  const PIECE_UNITS = ["piece","pieces","pc","pcs","no","nos","slice","slices","roti","chapati"];
  const SPOON = { tbsp:15, tablespoon:15, tablespoons:15, tsp:5, teaspoon:5, teaspoons:5 };

  /* index every name + alias once, longest first so "brown bread" wins over "bread" */
  const FOOD_INDEX = (function () {
    const idx = [];
    D.FOODS.forEach(f => {
      [f.n].concat(f.alt || []).forEach(name => idx.push({ key: name.toLowerCase(), food: f }));
    });
    return idx.sort((a, b) => b.key.length - a.key.length);
  })();

  function splitItems(text) {
    return String(text || "")
      .replace(/\b(and|with|plus|along with)\b/gi, ",")
      .replace(/[+&;\n\r]/g, ",")
      .split(",")
      .map(s => s.trim())
      .filter(Boolean);
  }

  function parseQty(chunk) {
    let qty = null, unit = null, rest = chunk;
    /* leading number, possibly a fraction like 1/2 */
    let m = rest.match(/^(\d+\s*\/\s*\d+|\d+(?:\.\d+)?)\s*/);
    if (m) {
      qty = m[1].includes("/") ? (Number(m[1].split("/")[0]) / Number(m[1].split("/")[1])) : Number(m[1]);
      rest = rest.slice(m[0].length);
    } else {
      m = rest.match(/^([a-z]+)\s+/i);
      if (m && WORD_NUM[m[1].toLowerCase()] != null) { qty = WORD_NUM[m[1].toLowerCase()]; rest = rest.slice(m[0].length); }
    }
    /* unit right after the number: 200g / 250 ml / 2 bowls.
       Matched as a whole token — otherwise "glass" is read as grams. */
    m = rest.match(/^([a-z]+)\.?(?=\s|$)/i);
    if (m) {
      const u = m[1].toLowerCase();
      if (/^(kgs?|kilograms?)$/.test(u)) { unit = "g"; qty = (qty || 1) * 1000; rest = rest.slice(m[0].length); }
      else if (/^(g|gm|gms|grams?)$/.test(u)) { unit = "g"; rest = rest.slice(m[0].length); }
      else if (/^(ml)$/.test(u)) { unit = "ml"; rest = rest.slice(m[0].length); }
      else if (/^(l|litres?|liters?)$/.test(u)) { unit = "ml"; qty = (qty || 1) * 1000; rest = rest.slice(m[0].length); }
      else if (SERVING_UNITS.includes(u)) { unit = "serving"; rest = rest.slice(m[0].length); }
      else if (SPOON[u] != null) { unit = "spoon"; qty = (qty || 1) * SPOON[u]; rest = rest.slice(m[0].length); }
      else if (PIECE_UNITS.includes(u) && !FOOD_INDEX.some(f => f.key === u)) { unit = "pc"; rest = rest.slice(m[0].length); }
      /* anything else is part of the food's name, so leave it alone */
    }
    rest = rest.replace(/^(of|de)\s+/i, "").trim();
    /* trailing "200g" form: "rice 200g" */
    if (!unit) {
      const tm = rest.match(/\s(\d+(?:\.\d+)?)\s*(g|gm|grams?|ml)\.?$/i);
      if (tm) { qty = Number(tm[1]); unit = /ml/i.test(tm[2]) ? "ml" : "g"; rest = rest.slice(0, tm.index).trim(); }
    }
    return { qty: qty == null ? 1 : qty, unit, name: rest.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim() };
  }

  function findFood(name) {
    if (!name) return null;
    const hit = FOOD_INDEX.find(f => name === f.key || name.includes(f.key) ||
      (f.key.length > 4 && name.replace(/s$/, "") === f.key.replace(/s$/, "")));
    return hit ? hit.food : null;
  }

  function parseFood(text) {
    const items = [], unknown = [];
    splitItems(text).forEach(chunk => {
      const q = parseQty(chunk);
      const food = findFood(q.name);
      if (!food) { if (q.name) unknown.push(chunk.trim()); return; }

      let grams = null, count = null;
      if (food.u === "pc") {
        count = q.unit === "g" || q.unit === "ml" ? Math.max(1, Math.round(q.qty / 50)) : q.qty;
      } else if (q.unit === "g" || q.unit === "ml" || q.unit === "spoon") {
        grams = q.qty;
      } else if (q.unit === "serving" || q.unit == null || q.unit === "pc") {
        grams = q.qty * (food.gPer || 100);
      }
      const mult = food.u === "pc" ? count / food.base : grams / food.base;
      items.push({
        name: food.n,
        qtyLabel: food.u === "pc" ? `${trimNum(count)} × ${food.n}` : `${trimNum(grams)}${food.u} ${food.n}`,
        kcal: Math.round(food.kcal * mult),
        p: round1(food.p * mult), c: round1(food.c * mult), f: round1(food.f * mult),
        kind: food.kind
      });
    });
    const total = items.reduce((a, i) => ({
      kcal: a.kcal + i.kcal, p: round1(a.p + i.p), c: round1(a.c + i.c), f: round1(a.f + i.f)
    }), { kcal: 0, p: 0, c: 0, f: 0 });
    return { items, unknown, total };
  }

  const round1 = (n) => Math.round(n * 10) / 10;
  const trimNum = (n) => (Math.round(n * 10) / 10).toString().replace(/\.0$/, "");

  /* ============================================================
     5. EXERCISE PARSER  ("ran 30 min, 20 pushups, cycling 1 hour")
     ============================================================ */
  const EX_INDEX = (function () {
    const idx = [];
    D.EXERCISES.forEach(e => [e.n].concat(e.alt || []).forEach(k => idx.push({ key: k.toLowerCase(), ex: e })));
    D.REP_MOVES.forEach(e => [e.n].concat(e.alt || []).forEach(k => idx.push({ key: k.toLowerCase(), rep: e })));
    return idx.sort((a, b) => b.key.length - a.key.length);
  })();

  /* rough pace, minutes per km */
  const PACE = { running: 6, walking: 12, "brisk walking": 10, cycling: 3, swimming: 20, hiking: 12 };

  function parseExercise(text, weightKg) {
    const kg = Number(weightKg) || 70;
    const items = [], unknown = [];
    splitItems(text).forEach(chunk => {
      const low = " " + chunk.toLowerCase().replace(/[^a-z0-9\s./]/g, " ") + " ";
      const hit = EX_INDEX.find(e => low.includes(" " + e.key + " ") || low.includes(" " + e.key + "s "));
      if (!hit) { if (chunk.trim()) unknown.push(chunk.trim()); return; }

      /* minutes: "30 min", "1 hour", "45 mins", "1.5 hrs" */
      let mins = null;
      let m = low.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h)\b/);
      if (m) mins = Number(m[1]) * 60;
      if (mins == null) { m = low.match(/(\d+(?:\.\d+)?)\s*(minutes?|mins?|m)\b/); if (m) mins = Number(m[1]); }
      /* distance: "5 km" */
      let km = null;
      m = low.match(/(\d+(?:\.\d+)?)\s*(kms?|kilometers?|kilometres?)\b/);
      if (m) km = Number(m[1]);

      if (hit.rep) {
        const rm = low.match(/(\d+)\s*(reps?|times?)?\b/);
        const reps = rm ? Number(rm[1]) : 20;
        const kcal = Math.round(hit.rep.kcal * reps * (kg / 70));
        items.push({ name: hit.rep.n, detail: `${reps} reps`, minutes: Math.max(1, Math.round(reps * 0.05)), kcal });
        return;
      }
      const ex = hit.ex;
      if (mins == null && km != null) mins = km * (PACE[ex.n] || 10);
      if (mins == null) mins = 30;
      const kcal = Math.round(ex.met * 3.5 * kg / 200 * mins);
      items.push({ name: ex.n, detail: km ? `${trimNum(km)} km · ${Math.round(mins)} min` : `${Math.round(mins)} min`, minutes: Math.round(mins), kcal });
    });
    const total = items.reduce((a, i) => ({ kcal: a.kcal + i.kcal, minutes: a.minutes + i.minutes }), { kcal: 0, minutes: 0 });
    return { items, unknown, total };
  }

  /* ============================================================
     6. SUGGESTIONS THAT NEVER RUN OUT
     Combinations are picked with a moving cursor, so pressing
     "show me more" keeps producing fresh sets.
     ============================================================ */
  function pick(pool, i) { return pool[((i % pool.length) + pool.length) % pool.length]; }

  function suggestMeals(user, meal, cursor, count) {
    const parts = D.MEAL_PARTS[meal] || D.MEAL_PARTS.lunch;
    const p = user.profile;
    const t = targets(user);
    const veg = p.diet === "veg";
    const eggOk = p.diet === "egg" || p.diet === "nonveg";
    const okItem = (x) => {
      if (x.veg === 0) {
        const isEgg = /egg/i.test(x.n);
        if (veg) return false;
        if (isEgg) return eggOk;
        return p.diet === "nonveg";
      }
      return true;
    };
    const prefer = (x) => {
      let s = 0;
      const tags = x.tags || [];
      if (t.goal === "gain" && tags.includes("high-protein")) s += 2;
      if (t.goal === "lose" && (tags.includes("light") || x.kcal < 300)) s += 2;
      if (t.goal === "lose" && tags.includes("high-protein")) s += 1;
      if (p.level === "hard" && tags.includes("high-protein")) s += 1;
      return s;
    };
    const bases = parts.base.filter(okItem).sort((a, b) => prefer(b) - prefer(a));
    const sides = parts.side.filter(okItem);
    const drinks = parts.drink;
    const strong = Math.max(3, Math.ceil(bases.length * 0.6));   // stay in the better-fitting half

    const out = [];
    for (let i = 0; i < (count || 4); i++) {
      const k = cursor + i;
      const b = pick(bases.slice(0, strong), k * 3 + i);
      const s = pick(sides, k * 5 + i * 2);
      const dr = pick(drinks, k * 7 + i);
      const name = s.n ? `${b.n} + ${s.n}` : b.n;
      out.push({
        name,
        with: dr.n,
        kcal: b.kcal + (s.kcal || 0) + (dr.kcal || 0),
        tags: (b.tags || []).concat(s.tags || [])
      });
    }
    return out;
  }

  function suggestWorkouts(user, kind, cursor, count) {
    const p = user.profile;
    const kg = Number(p.weightKg) || 70;
    const pool = kind === "daily" ? D.WORKOUTS.daily : D.WORKOUTS.morning
      .filter(w => {
        if (p.level === "easy") return w.level !== "hard";
        if (p.level === "hard") return w.level !== "easy";
        return true;
      });
    const list = pool.length ? pool : D.WORKOUTS.morning;
    const out = [];
    for (let i = 0; i < (count || 4); i++) {
      const w = pick(list, (cursor + i) * 3 + i);
      out.push({ name: w.n, minutes: w.min, kcal: Math.round(w.met * 3.5 * kg / 200 * w.min), level: w.level || "any" });
    }
    return out;
  }

  function randomQuote(idx) {
    const q = D.QUOTES[((idx % D.QUOTES.length) + D.QUOTES.length) % D.QUOTES.length];
    return { text: q[0], by: q[1] };
  }

  /* ============================================================
     7. FINANCE
     ============================================================ */
  function modelById(id) { return D.BUDGET_MODELS.find(m => m.id === id); }

  function budget(user) {
    const f = user.finance;
    const cur = user.profile.currency || "₹";
    const m = modelById(f.model);
    const split = f.model === "custom" ? f.custom : (m ? { need: m.need, want: m.want, save: m.save } : null);
    const income = Number(f.income) || 0;
    const month = todayISO().slice(0, 7);
    const monthExp = f.expenses.filter(e => (e.date || "").slice(0, 7) === month);
    const spent = { need: 0, want: 0, save: 0 };
    monthExp.forEach(e => { spent[e.bucket] = (spent[e.bucket] || 0) + Number(e.amount || 0); });
    const totalSpent = spent.need + spent.want + spent.save;

    const buckets = ["need", "want", "save"].map(b => {
      const allowed = split ? income * split[b] / 100 : 0;
      const used = spent[b];
      return {
        key: b,
        label: { need: "Needs", want: "Wants", save: "Savings" }[b],
        pct: split ? split[b] : 0,
        allowed, used,
        left: allowed - used,
        usedPct: allowed > 0 ? Math.round(used / allowed * 100) : (used > 0 ? 100 : 0)
      };
    });
    return { cur, income, split, buckets, spent, totalSpent, left: income - totalSpent, month, monthExp,
             savedActual: income - spent.need - spent.want };
  }

  /* ============================================================
     8. "WHAT'S WRONG / HOW TO FIX" — one set of rules per tab
     ============================================================ */
  const L = { bad: "bad", warn: "warn", good: "good" };

  const insights = {
    planner(user) {
      const out = [];
      const prog = progress(user);
      const open = user.tasks.filter(t => !taskDone(t, todayISO()));
      const overdue = open.filter(t => !isRepeating(t) && t.deadline && UI.daysBetween(t.deadline) < 0);
      const highOpen = open.filter(t => t.priority === "high");
      const manual = user.tasks.filter(t => !t.auto);

      if (overdue.length) out.push({ level: L.bad,
        problem: `${overdue.length} task${overdue.length > 1 ? "s are" : " is"} past its deadline.`,
        fix: `Open the oldest one — "${overdue[0].title}" — and either do it in the next hour or give it a new, honest deadline. A stale list stops meaning anything.` });

      if (prog.total && prog.pct < 30 && new Date().getHours() >= 15) out.push({ level: L.bad,
        problem: `Only ${prog.pct}% of today is done and it is already afternoon.`,
        fix: `Pick the single highest-priority task and do just 15 minutes of it. Starting is the part you are stuck on, not finishing.` });

      if (highOpen.length > 6) out.push({ level: L.warn,
        problem: `${highOpen.length} tasks are marked high priority.`,
        fix: `If everything is urgent, nothing is. Keep three as high and move the rest to medium.` });

      if (prog.total > 14) out.push({ level: L.warn,
        problem: `Today has ${prog.total} tasks on it — that is more than most days can hold.`,
        fix: `Move anything that is not tied to your 5-year answer to tomorrow. A day you can finish beats a day that looks impressive.` });

      if (!manual.length) out.push({ level: L.warn,
        problem: "Every task here was generated for you.",
        fix: "Add at least one task of your own with New task — the plan works better when it carries the things only you know about." });

      const streak = doneStreak(user);
      if (prog.pct === 100 && prog.total) out.push({ level: L.good,
        problem: "Today is fully ticked off.",
        fix: `Close the app and enjoy it. ${streak > 1 ? `That is ${streak} days in a row.` : ""}` });

      return out;
    },

    goals(user) {
      const out = [];
      const open = user.goals.filter(g => !g.done);
      if (!open.length) out.push({ level: L.warn,
        problem: "No open goal with a deadline.",
        fix: "Add one goal for this week and one for this year. A deadline is what turns a wish into a plan." });

      const soon = open.filter(g => { const d = UI.daysBetween(g.due); return d >= 0 && d <= 7; });
      const late = open.filter(g => UI.daysBetween(g.due) < 0);
      if (late.length) out.push({ level: L.bad,
        problem: `${late.length} goal${late.length > 1 ? "s have" : " has"} passed its deadline without being closed.`,
        fix: `Be honest with "${late[0].title}": either mark it done, push the date once with a reason, or delete it. Do not let it sit there.` });
      if (soon.length) out.push({ level: L.warn,
        problem: `${soon.length} goal${soon.length > 1 ? "s are" : " is"} due within a week.`,
        fix: `Break "${soon[0].title}" into daily tasks in the planner today, otherwise the deadline will arrive on its own.` });

      const noProgress = open.filter(g => (g.progress || 0) === 0 && UI.daysBetween(g.due) < 30);
      if (noProgress.length) out.push({ level: L.warn,
        problem: `"${noProgress[0].title}" is at 0% with under a month to go.`,
        fix: "Move its progress slider after every session. Seeing 10% is what keeps you coming back." });

      if (open.length > 7) out.push({ level: L.warn,
        problem: `${open.length} goals are open at once.`,
        fix: "Choose the three that matter this quarter and pause the rest. Split attention is the usual reason goals die." });

      if (open.length && !late.length && open.every(g => (g.progress || 0) > 0)) out.push({ level: L.good,
        problem: "Every open goal has movement on it.",
        fix: "Keep the weekly ones small enough to actually finish — that is what is working here." });
      return out;
    },

    food(user) {
      const out = [];
      const t = targets(user);
      const today = user.food.logs.filter(l => l.date === todayISO());
      const kcal = today.reduce((a, l) => a + (l.kcal || 0), 0);
      const protein = today.reduce((a, l) => a + (l.p || 0), 0);
      const junk = user.food.logs.filter(l => (l.date || "") >= weekAgo()).reduce((a, l) => a + (l.junk || 0), 0);
      const last7 = new Set(user.food.logs.filter(l => (l.date || "") >= weekAgo()).map(l => l.date)).size;

      if (!today.length) out.push({ level: L.warn,
        problem: "Nothing logged today.",
        fix: `Type what you ate in the box above — even roughly. Your target is about ${t.kcal} kcal and ${t.protein} g of protein.` });

      if (kcal > 0 && kcal < t.kcal * 0.6 && new Date().getHours() >= 20) out.push({ level: L.bad,
        problem: `Only ${Math.round(kcal)} kcal logged against a ${t.kcal} kcal target.`,
        fix: "Either you under-ate or you under-logged. Both are worth fixing — eating too little makes tomorrow's plan collapse." });

      if (kcal > t.kcal * 1.15) out.push({ level: L.bad,
        problem: `You are ${Math.round(kcal - t.kcal)} kcal over today's target.`,
        fix: "Make the next meal protein and vegetables only, and add a 30-minute walk. One heavy day is not a problem; a heavy week is." });

      if (today.length && protein < t.protein * 0.7) out.push({ level: L.warn,
        problem: `Protein is low — ${Math.round(protein)} g against ${t.protein} g.`,
        fix: "Add one of: 2 eggs, 100 g paneer, a bowl of dal, or a scoop of whey. Protein is what protects muscle while you change weight." });

      if (junk >= 3) out.push({ level: L.warn,
        problem: `${junk} fried / sugary items in the last 7 days.`,
        fix: "Pick two fixed days for those instead of letting them land randomly. Planned treats do far less damage than unplanned ones." });

      if (last7 >= 5) out.push({ level: L.good,
        problem: `You logged food on ${last7} of the last 7 days.`,
        fix: "That consistency is the whole trick. Keep logging even on the bad days — especially on the bad days." });
      return out;
    },

    exercise(user) {
      const out = [];
      const t = targets(user);
      const logs = user.exercise.logs;
      const week = logs.filter(l => (l.date || "") >= weekAgo());
      const days = new Set(week.map(l => l.date)).size;
      const mins = week.reduce((a, l) => a + (l.minutes || 0), 0);
      const todayLog = logs.filter(l => l.date === todayISO());

      if (!logs.length) out.push({ level: L.warn,
        problem: "No workout logged yet.",
        fix: "Start with a 20-minute walk today and log it. The first entry is worth more than the perfect plan." });
      else if (!days) out.push({ level: L.bad,
        problem: "Nothing in the last 7 days.",
        fix: "Put a 30-minute session in tomorrow morning's planner and treat it like your work hours — not optional." });

      if (days >= 1 && days <= 2) out.push({ level: L.warn,
        problem: `Only ${days} active day${days > 1 ? "s" : ""} this week.`,
        fix: "Aim for 4. Two of them can be a walk or a game — it does not all have to be the gym." });

      if (mins > 0 && mins < 150) out.push({ level: L.warn,
        problem: `${mins} minutes this week, below the 150-minute health guideline.`,
        fix: `Add ${Math.ceil((150 - mins) / 30)} more short sessions this week. Twenty minutes counts.` });

      if (days >= 6) out.push({ level: L.warn,
        problem: `${days} days in a row without a rest day.`,
        fix: "Book one full rest day. Muscle is built while you recover, not while you train." });

      if (!todayLog.length && new Date().getHours() >= 19) out.push({ level: L.warn,
        problem: "No movement logged today.",
        fix: "A 15-minute walk after dinner still counts and helps you sleep. Do that and log it." });

      if (days >= 4 && days <= 5 && mins >= 150) out.push({ level: L.good,
        problem: `${days} active days and ${mins} minutes this week.`,
        fix: `You are ahead of the ${t.burn} kcal/day target. Keep the load steady rather than pushing harder.` });
      return out;
    },

    finance(user) {
      const out = [];
      const b = budget(user);
      if (!b.income) { out.push({ level: L.warn,
        problem: "No income entered.",
        fix: "Put in what you actually receive each month — after tax, after deductions. Everything else on this tab depends on it." }); return out; }
      if (!b.split) { out.push({ level: L.warn,
        problem: "No budget model applied.",
        fix: "Pick 50/30/20 if you are unsure. You can lock it once you are happy with the split." }); return out; }

      b.buckets.forEach(bu => {
        if (bu.used > bu.allowed && bu.key !== "save") out.push({ level: L.bad,
          problem: `${bu.label} are over budget by ${UI.money(bu.used - bu.allowed, b.cur)}.`,
          fix: bu.key === "want"
            ? "Wants are the easiest line to cut. Move the next two planned wants into next month and the split repairs itself."
            : "Needs over budget usually means rent, EMI or bills are too heavy for this income. Either the model is wrong (try 60/30/10) or one fixed cost has to go." });
      });

      const savedPct = b.income ? (b.savedActual / b.income) * 100 : 0;
      if (savedPct < (b.split.save || 0) && b.totalSpent > 0) out.push({ level: L.warn,
        problem: `You are on track to save ${Math.round(Math.max(0, savedPct))}% instead of ${b.split.save}%.`,
        fix: "Move the savings out on the day the money arrives, not at the end of the month. What stays in the spending account gets spent." });

      if (b.spent.want > b.spent.need && b.spent.need > 0) out.push({ level: L.bad,
        problem: "You spent more on wants than on needs this month.",
        fix: "Re-tag your expenses honestly first — some of those wants may be needs. If the tags are right, cap wants at a weekly amount you withdraw once." });

      if (!b.monthExp.length) out.push({ level: L.warn,
        problem: "No expenses logged this month.",
        fix: "Log every expense for 7 days, even the ₹20 ones. The leak is almost always in the small repeated things." });

      if (b.monthExp.length >= 5 && b.totalSpent <= b.income * 0.8 && !out.some(i => i.level === L.bad)) out.push({ level: L.good,
        problem: `You are inside the model with ${UI.money(b.left, b.cur)} unspent.`,
        fix: "Send that surplus somewhere it cannot be touched easily — that is what turns a good month into progress." });
      return out;
    },

    personal(user) {
      const out = [];
      const p = user.profile;
      if (!p.vision) out.push({ level: L.bad,
        problem: "No 5-year answer on file.",
        fix: "Write it in the box above. The whole planner is generated from it — without it you get a generic day." });
      if (!p.weightKg || !p.heightCm) out.push({ level: L.warn,
        problem: "Height or weight is missing.",
        fix: "Add both so calories eaten and burned are calculated for your body instead of an average one." });
      if (!(p.happy || []).length) out.push({ level: L.warn,
        problem: "Nothing listed under what makes you happy.",
        fix: "Add two things. They get scheduled into your evenings — a plan with no joy in it does not survive the month." });

      const moods = user.personal.moods.slice(-7);
      const low = moods.filter(m => m.score <= 2).length;
      if (moods.length >= 4 && low >= 3) out.push({ level: L.bad,
        problem: `${low} low days out of your last ${moods.length} check-ins.`,
        fix: "Cut tomorrow's task list in half and put one thing you enjoy in the evening slot. If the low patch lasts more than two weeks, talk to someone you trust." });
      if (!moods.length) out.push({ level: L.warn,
        problem: "No mood check-ins yet.",
        fix: "Tap how the day felt each night. After two weeks the pattern tells you which parts of your routine are draining you." });
      if (moods.length >= 5 && low === 0) out.push({ level: L.good,
        problem: "A steady stretch of good days.",
        fix: "Note what is different about this period in your journal — that is the routine to protect." });
      return out;
    },

    home(user) {
      /* the two or three most urgent things across the whole app */
      const all = []
        .concat(insights.planner(user).map(i => Object.assign({ tab: "planner" }, i)))
        .concat(insights.goals(user).map(i => Object.assign({ tab: "goals" }, i)))
        .concat(insights.finance(user).map(i => Object.assign({ tab: "finance" }, i)))
        .concat(insights.food(user).map(i => Object.assign({ tab: "food" }, i)))
        .concat(insights.exercise(user).map(i => Object.assign({ tab: "exercise" }, i)));
      const rank = { bad: 0, warn: 1, good: 2 };
      return all.sort((a, b) => rank[a.level] - rank[b.level]).slice(0, 3);
    }
  };

  function weekAgo() {
    const d = new Date(); d.setDate(d.getDate() - 6);
    return todayISO(d);
  }

  function doneStreak(user) {
    let streak = 0;
    for (let i = 0; i < 60; i++) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const iso = todayISO(d);
      const day = tasksForDate(user, iso);
      if (!day.length) { if (i === 0) continue; break; }
      if (day.every(t => taskDone(t, iso))) streak++; else break;
    }
    return streak;
  }

  return {
    matchTracks, trackById, bodyGoalFrom, generatePlan, makeTask, tasksForToday, tasksForDate,
    isRepeating, occursOn, taskDone, toggleTask, clearDay, dayBreakdown,
    progress, calendarMonth, ensureTodayPlan, ensurePlanFor, regeneratePlan, pruneOldDays, targets, bmi, parseFood, parseExercise,
    suggestMeals, suggestWorkouts, randomQuote, budget, modelById, insights, doneStreak, weekAgo,
    busyBlock, toHHMM, toMin
  };
})();
