/* ============================================================
   APP — navigation, screen switching, the once-a-day plan build
   ============================================================ */
const App = (function () {
  const { $, $$ } = UI;

  const TABS = [
    { id: "home",     label: "Home",     icon: "◍", sub: "Where everything stands today",   view: () => ViewHome },
    { id: "planner",  label: "Planner",  icon: "☑", sub: "Your day, built from your plans", view: () => ViewPlanner },
    { id: "goals",    label: "Goals",    icon: "◎", sub: "Deadlines and countdowns",        view: () => ViewGoals },
    { id: "food",     label: "Food",     icon: "🍽", sub: "What to eat and what it costs you", view: () => ViewFood },
    { id: "exercise", label: "Exercise", icon: "🏃", sub: "Move, and know what it burned",  view: () => ViewExercise },
    { id: "finance",  label: "Finance",  icon: "₹",  sub: "Income, split, and where it goes", view: () => ViewFinance },
    { id: "personal", label: "Personal", icon: "☺", sub: "You, your vision and your account", view: () => ViewPersonal }
  ];

  let currentTab = "home";
  let timer = null;

  function buildNav() {
    $("#side-nav").innerHTML = TABS.map(t =>
      `<button class="nav-item ${t.id === currentTab ? "is-active" : ""}" data-tab="${t.id}">
         <span class="nav-ico">${t.icon}</span><span>${t.label}</span></button>`).join("");
    $("#tabbar").innerHTML = TABS.map(t =>
      `<button class="tab-item ${t.id === currentTab ? "is-active" : ""}" data-tab="${t.id}">
         <span class="nav-ico">${t.icon}</span><span>${t.label}</span></button>`).join("");
    $$("[data-tab]").forEach(b => b.onclick = () => go(b.dataset.tab));
  }

  function go(tabId) {
    if (!TABS.some(t => t.id === tabId)) tabId = "home";
    currentTab = tabId;
    try { location.hash = tabId; } catch (e) { /* file:// with no hash support */ }
    buildNav();
    refresh();
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }

  function refresh() {
    const user = Store.get();
    if (!user) return;
    const tab = TABS.find(t => t.id === currentTab);
    $("#page-title").textContent = tab.label;
    $("#page-sub").textContent = tab.sub;
    $("#today-chip").textContent = UI.longToday();
    const view = tab.view();
    $("#content").innerHTML = view.render(user);
    view.mount(user);
    startTimer(view);
  }

  /* one shared interval keeps every countdown honest */
  function startTimer(view) {
    if (timer) clearInterval(timer);
    if (!view.tick) return;
    timer = setInterval(() => {
      if (!Store.get()) { clearInterval(timer); return; }
      view.tick();
    }, 1000);
  }

  function enterApp(user) {
    if (!user.onboarded) { Auth.startOnboarding(user, enterApp); return; }
    /* build today's plan if this is the first visit of the day */
    Store.update(u => { Engine.ensureTodayPlan(u); });
    $("#screen-auth").classList.add("is-hidden");
    $("#screen-onboard").classList.add("is-hidden");
    $("#screen-app").classList.remove("is-hidden");
    const fromHash = (location.hash || "").replace("#", "");
    currentTab = TABS.some(t => t.id === fromHash) ? fromHash : "home";
    buildNav();
    refresh();
  }

  function bindChrome() {
    const toggle = () => {
      Store.theme.toggle();
      const t = Store.theme.get();
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", t === "dark" ? "#151513" : "#faf9f7");
    };
    $("#btn-theme").onclick = toggle;
    $("#btn-theme-m").onclick = toggle;

    $("#btn-logout").onclick = async () => {
      const ok = await UI.confirm("Log out?", "Your data stays on this device. You will need your password to get back in.", "Log out");
      if (!ok) return;
      if (timer) clearInterval(timer);
      Store.logout();
      try { location.hash = ""; } catch (e) { /* embedded with no hash access */ }
      Auth.showAuth();
      Auth.switchTo("login");
    };

    /* topbar hairline once the page scrolls, on small screens */
    window.addEventListener("scroll", () => {
      const bar = document.querySelector(".topbar");
      if (bar) bar.classList.toggle("is-stuck", window.scrollY > 8);
    }, { passive: true });

    /* someone left the tab open overnight — rebuild for the new day */
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible" || !Store.get()) return;
      if (Store.get().meta.lastPlanDate !== Store.todayISO()) {
        Store.update(u => { Engine.ensureTodayPlan(u); });
        refresh();
      }
    });

    window.addEventListener("hashchange", () => {
      const h = (location.hash || "").replace("#", "");
      if (Store.get() && h && h !== currentTab && TABS.some(t => t.id === h)) go(h);
    });
  }

  function start() {
    document.documentElement.setAttribute("data-theme", Store.theme.get());
    bindChrome();
    Auth.bindAuth(enterApp);
    const resumed = Store.resume();
    if (resumed) enterApp(resumed);
    else Auth.showAuth();
  }

  return { start, go, refresh, TABS };
})();

document.addEventListener("DOMContentLoaded", App.start);
