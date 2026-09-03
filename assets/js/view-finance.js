/* ============================================================
   FINANCE — income, a budget model you can lock, expenses by
   colour-coded bucket, and charts drawn as plain SVG.
   ============================================================ */
const ViewFinance = (function () {
  const { $, $$, esc, money } = UI;

  const COLORS = { need: "var(--need)", want: "var(--want)", save: "var(--save)" };
  const LABEL = { need: "Need", want: "Want", save: "Saving" };

  function render(user) {
    const b = Engine.budget(user);
    const f = user.finance;
    const models = DATA.BUDGET_MODELS;

    return `
    <div class="stack">
      <div class="card">
        <div class="card-head">
          <div><h3>Money in</h3><p class="card-sub">What actually reaches you each month</p></div>
          ${f.locked ? `<span class="tag">locked</span>` : ""}
        </div>
        <div class="row">
          <label class="field" style="margin-bottom:0">
            <span>Monthly income</span>
            <input type="number" id="fin-income" min="0" step="100" value="${f.income || ""}" placeholder="45000" ${f.locked ? "disabled" : ""}>
          </label>
          <label class="field" style="margin-bottom:0;max-width:110px">
            <span>Currency</span>
            <input type="text" id="fin-cur" value="${esc(user.profile.currency || "₹")}" maxlength="3" ${f.locked ? "disabled" : ""}>
          </label>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div><h3>Budget model</h3><p class="card-sub">Pick a split, then lock it so it stops being a suggestion</p></div>
        </div>
        <div class="choices" id="model-picker">
          ${models.map(m => `<button class="choice ${f.model === m.id ? "is-on" : ""}" data-model="${m.id}" ${f.locked ? "disabled" : ""}>${esc(m.name)}</button>`).join("")}
        </div>
        ${f.model ? `<p class="card-sub" style="margin-top:12px">${esc((Engine.modelById(f.model) || {}).note || "")}</p>` : ""}

        ${f.model === "custom" && !f.locked ? `
          <div class="row" style="margin-top:14px">
            ${["need", "want", "save"].map(k => `
              <label class="field" style="margin-bottom:0"><span>${LABEL[k]} %</span>
                <input type="number" id="cust-${k}" min="0" max="100" value="${f.custom[k]}"></label>`).join("")}
          </div>
          <button class="btn btn-sm" id="btn-custom-apply" style="margin-top:12px">Apply split</button>` : ""}

        ${b.split && b.income ? `
          <div style="margin-top:18px">
            <div class="split-bar">
              ${["need", "want", "save"].map(k => `
                <div class="split-seg" style="flex:${b.split[k]};background:${COLORS[k]}">${b.split[k]}%</div>`).join("")}
            </div>
            <div class="legend">
              ${["need", "want", "save"].map(k => `
                <span class="legend-item"><span class="swatch" style="background:${COLORS[k]}"></span>
                ${LABEL[k]}s — ${money(b.income * b.split[k] / 100, b.cur)}</span>`).join("")}
            </div>
          </div>
          <div class="row" style="margin-top:16px">
            <button class="btn ${f.locked ? "" : "btn-primary"} btn-sm" id="btn-lock" style="flex:0 0 auto">
              ${UI.icon("lock", 15)} ${f.locked ? "Unlock and change" : "Apply and lock this split"}</button>
          </div>` : `<p class="empty">Enter your income and pick a model to see the split.</p>`}
      </div>

      ${b.split && b.income ? `
      <div class="card">
        <div class="card-head">
          <div><h3>This month</h3><p class="card-sub">${UI.MONTHS[new Date().getMonth()]} · spent ${money(b.totalSpent, b.cur)} of ${money(b.income, b.cur)}</p></div>
          <button class="btn btn-primary btn-sm" id="btn-add-exp">${UI.icon("plus", 15)} Add expense</button>
        </div>
        ${b.buckets.map(bu => `
          <div class="bucket">
            <div class="bucket-top">
              <span><span class="swatch" style="background:${COLORS[bu.key]};display:inline-block;margin-right:7px"></span>${bu.label} <span class="log-sub">(${bu.pct}%)</span></span>
              <span class="mono">${money(bu.used, b.cur)} <span class="log-sub">/ ${money(bu.allowed, b.cur)}</span></span>
            </div>
            <div class="mini-bar"><span style="width:${Math.min(100, bu.usedPct)}%;background:${bu.used > bu.allowed && bu.key !== "save" ? "var(--danger)" : COLORS[bu.key]}"></span></div>
            <p class="log-sub" style="margin-top:6px">${bu.key === "save"
              ? (bu.used >= bu.allowed ? "Target met." : `${money(bu.allowed - bu.used, b.cur)} still to put aside.`)
              : (bu.left >= 0 ? `${money(bu.left, b.cur)} left to spend.` : `${money(-bu.left, b.cur)} over budget.`)}</p>
          </div>`).join("")}
      </div>

      <div class="card">
        <div class="card-head"><div><h3>Where it went</h3><p class="card-sub">Every expense this month, by day</p></div></div>
        <div class="chart-wrap">${barChart(b)}</div>
        <div class="legend">
          ${["need", "want", "save"].map(k => `<span class="legend-item"><span class="swatch" style="background:${COLORS[k]}"></span>${LABEL[k]}s ${money(b.spent[k], b.cur)}</span>`).join("")}
        </div>
        <div class="divider"></div>
        ${b.monthExp.length ? b.monthExp.slice().reverse().slice(0, 25).map(e => `
          <div class="expense">
            <span style="display:flex;align-items:center;gap:9px;min-width:0">
              <span class="swatch" style="background:${COLORS[e.bucket]}"></span>
              <span style="min-width:0"><span>${esc(e.title)}</span>
                <span class="log-sub"> · ${UI.prettyDate(e.date)}</span></span>
            </span>
            <span style="display:flex;align-items:center;gap:6px;flex:0 0 auto">
              <span class="mono">${money(e.amount, b.cur)}</span>
              <button class="icon-btn del" data-delexp="${e.id}" title="Remove">${UI.icon("close", 15)}</button>
            </span>
          </div>`).join("") : `<p class="empty">No expenses logged this month.</p>`}
      </div>` : ""}

      <div class="card">
        <div class="card-head"><div><h3>What's wrong &amp; how to fix it</h3>
          <p class="card-sub">Your split against what you actually spent</p></div></div>
        ${UI.insightBlock(Engine.insights.finance(user))}
      </div>
    </div>`;
  }

  /* stacked daily bars, drawn by hand so there is no chart library */
  function barChart(b) {
    const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
    const byDay = {};
    b.monthExp.forEach(e => {
      const d = Number((e.date || "").slice(8, 10));
      byDay[d] = byDay[d] || { need: 0, want: 0, save: 0 };
      byDay[d][e.bucket] += Number(e.amount) || 0;
    });
    const totals = Object.keys(byDay).map(d => byDay[d].need + byDay[d].want + byDay[d].save);
    const max = Math.max(1, ...totals);

    const W = 620, H = 170, padB = 22, padL = 4;
    const bw = (W - padL * 2) / daysInMonth;
    let bars = "";
    for (let d = 1; d <= daysInMonth; d++) {
      const v = byDay[d];
      const x = padL + (d - 1) * bw;
      if (!v) {
        bars += `<rect x="${x + bw * .18}" y="${H - padB - 2}" width="${bw * .64}" height="2" rx="1" fill="var(--line)"></rect>`;
        continue;
      }
      let y = H - padB;
      ["need", "want", "save"].forEach(k => {
        const h = (v[k] / max) * (H - padB - 14);
        if (h <= 0) return;
        y -= h;
        bars += `<rect x="${x + bw * .18}" y="${y}" width="${bw * .64}" height="${h}" fill="${COLORS[k]}"><title>${d} ${UI.MONTHS[new Date().getMonth()]} — ${LABEL[k]} ${UI.money(v[k], b.cur)}</title></rect>`;
      });
    }
    const ticks = [1, 8, 15, 22, daysInMonth].filter((v, i, a) => a.indexOf(v) === i)
      .map(d => `<text x="${padL + (d - .5) * bw}" y="${H - 6}" text-anchor="middle" font-size="10" fill="var(--text-3)">${d}</text>`).join("");
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Daily spending this month">
      <line x1="${padL}" y1="${H - padB}" x2="${W - padL}" y2="${H - padB}" stroke="var(--line)" stroke-width="1"></line>
      ${bars}${ticks}
    </svg>`;
  }

  async function expenseDialog(user) {
    const b = Engine.budget(user);
    const vals = await UI.modal("Add an expense", [
      { key: "title", label: "What was it for?", required: true, placeholder: "e.g. Groceries" },
      { key: "amount", label: `Amount (${b.cur})`, type: "number", required: true, min: 0, step: "1", placeholder: "500" },
      { key: "bucket", label: "Which bucket?", type: "chips", value: "need",
        options: [{ value: "need", label: "🟢 Need" }, { value: "want", label: "🟠 Want" }, { value: "save", label: "🔵 Saving" }],
        help: "Needs keep your life running. Wants are optional. Savings is money you put away." },
      { key: "date", label: "Date", type: "date", value: Store.todayISO(), required: true }
    ], { okText: "Add expense", validate: v => (v.amount == null || v.amount <= 0 ? "Enter an amount above zero." : null) });
    if (!vals) return;
    Store.update(u => {
      u.finance.expenses.push({ id: Store.uid(), title: vals.title, amount: Number(vals.amount),
        bucket: vals.bucket || "need", date: vals.date });
    });
    UI.toast("Expense added");
    App.refresh();
  }

  function mount(user) {
    const income = $("#fin-income");
    if (income) income.onchange = () => {
      Store.update(u => { u.finance.income = Math.max(0, Number(income.value) || 0); });
      App.refresh();
    };
    const cur = $("#fin-cur");
    if (cur) cur.onchange = () => {
      Store.update(u => { u.profile.currency = cur.value.trim() || "₹"; });
      App.refresh();
    };

    $$("[data-model]").forEach(btn => btn.onclick = () => {
      if (Store.get().finance.locked) return;
      Store.update(u => { u.finance.model = btn.dataset.model; });
      App.refresh();
    });

    const apply = $("#btn-custom-apply");
    if (apply) apply.onclick = () => {
      const n = Number($("#cust-need").value) || 0, w = Number($("#cust-want").value) || 0, s = Number($("#cust-save").value) || 0;
      if (n + w + s !== 100) { UI.toast("The three numbers must add up to 100"); return; }
      Store.update(u => { u.finance.custom = { need: n, want: w, save: s }; });
      UI.toast("Split applied");
      App.refresh();
    };

    const lock = $("#btn-lock");
    if (lock) lock.onclick = async () => {
      const f = Store.get().finance;
      if (f.locked) {
        const ok = await UI.confirm("Unlock the budget?",
          "You will be able to change your income and split again. Your expenses stay where they are.", "Unlock");
        if (!ok) return;
        Store.update(u => { u.finance.locked = false; });
        UI.toast("Unlocked");
      } else {
        Store.update(u => { u.finance.locked = true; });
        UI.toast("Locked in — now stick to it");
      }
      App.refresh();
    };

    const add = $("#btn-add-exp");
    if (add) add.onclick = () => expenseDialog(Store.get());

    $$("[data-delexp]").forEach(b2 => b2.onclick = () => {
      Store.update(u => { u.finance.expenses = u.finance.expenses.filter(e => e.id !== b2.dataset.delexp); Store.forget(b2.dataset.delexp); });
      App.refresh();
    });
  }

  return { render, mount };
})();
