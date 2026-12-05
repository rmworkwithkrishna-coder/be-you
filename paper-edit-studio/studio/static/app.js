// Paper Edit Studio dashboard. Plain JS, no build step.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ts = (s) => { s = Math.max(0, +s || 0); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${(s % 60).toFixed(1).padStart(4, "0")}`; };
const dur = (s) => { s = Math.round(+s || 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return h ? `${h}h ${m}m` : m ? `${m}m ${String(x).padStart(2, "0")}s` : `${x}s`; };
const gb = (b) => (b / 1e9 >= 1 ? (b / 1e9).toFixed(1) + " GB" : (b / 1e6).toFixed(0) + " MB");

async function api(path, opts = {}) {
  const init = { ...opts };
  if (opts.json !== undefined) { init.body = JSON.stringify(opts.json); init.headers = { "Content-Type": "application/json" }; delete init.json; }
  const r = await fetch("/api" + path, init);
  if (!r.ok) { let m = r.statusText; try { m = (await r.json()).detail || m; } catch {} throw new Error(m); }
  return r.json();
}

const state = { project: null, videos: [], kind: "all", q: "", editId: null, poll: null, settings: null };

function banner(msg) { const b = $("#banner"); b.textContent = msg || ""; b.hidden = !msg; if (msg) setTimeout(() => (b.hidden = true), 8000); }

// ------------------------------------------------------------------ routing
function route() {
  const m = location.hash.match(/^#\/p\/(\d+)/);
  if (m) openProject(+m[1]); else showHome();
}
window.addEventListener("hashchange", route);
$("#homeBtn").onclick = () => (location.hash = "");

async function showHome() {
  clearInterval(state.poll); state.project = null;
  $("#home").hidden = false; $("#project").hidden = true; $("#crumb").textContent = "";
  const list = await api("/projects");
  $("#projectList").innerHTML = list.length ? list.map((p) => `
    <div class="project" data-id="${p.id}">
      <h3>${esc(p.name)}</h3>
      <div class="meta">${p.stats.total} clips · ${dur(p.stats.duration)} · ${gb(p.stats.size)}<br>
        ${p.stats.aroll} A-roll · ${p.stats.broll} B-roll · ${p.stats.analyzed} analysed<br>${esc(p.source_dir)}</div>
    </div>`).join("") : `<div class="empty">No projects yet.</div>`;
  $$(".project").forEach((el) => (el.onclick = () => (location.hash = `#/p/${el.dataset.id}`)));
}

$("#newProject").onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  try {
    const p = await api("/projects", { method: "POST", json: { name: f.get("name"), source_dir: f.get("source_dir") } });
    e.target.reset(); location.hash = `#/p/${p.id}`;
  } catch (err) { banner(err.message); }
};

// ------------------------------------------------------------------ project
async function openProject(id) {
  $("#home").hidden = true; $("#project").hidden = false;
  if (!state.project || state.project.id !== id) { state.editId = null; state.videos = []; }
  await refresh(id, true);
  $("#script").value = state.project.script || ""; $("#brief").value = state.project.brief || "";
  $("#dlA").href = `/api/projects/${id}/export/aroll`; $("#dlB").href = `/api/projects/${id}/export/broll`;
  loadEdits();
  clearInterval(state.poll);
  state.poll = setInterval(() => refresh(id), 2000);
}

async function refresh(id, force) {
  const p = await api(`/projects/${id}`);
  const wasRunning = state.project?.job?.running;
  state.project = p;
  $("#crumb").textContent = "/ " + p.name;
  $("#sourceDir").textContent = p.source_dir;
  const s = p.stats;
  $("#s-ingest").textContent = `${s.ingested}/${s.total} clips · ${dur(s.duration)} · ${gb(s.size)}`;
  $("#s-transcribe").textContent = `${s.transcribed}/${s.ingested} done · ${s.aroll} A-roll · ${s.broll} B-roll`;
  $("#s-analyze").textContent = `${s.analyzed} clips analysed`;
  $('[data-step="ingest"]').classList.toggle("done", s.total > 0 && s.ingested === s.total);
  $('[data-step="transcribe"]').classList.toggle("done", s.ingested > 0 && s.transcribed === s.ingested);
  $('[data-step="analyze"]').classList.toggle("done", s.broll > 0 && s.analyzed >= s.broll);
  const j = p.job;
  $("#job").hidden = !j || !j.stages;
  const running = !!j?.running;
  $$("[data-run], #runAll").forEach((b) => (b.disabled = running));
  if (j && j.stages) {
    const names = { ingest: "Reading footage", transcribe: "Transcribing", analyze: "Analysing" };
    $("#jobStage").textContent = running ? names[j.stage] || "Working" : j.message;
    $("#jobBar").style.width = j.total ? `${(100 * (j.done + j.failed)) / j.total}%` : running ? "5%" : "100%";
    $("#jobMsg").textContent = j.total ? `${j.done} done${j.failed ? ` · ${j.failed} failed` : ""} of ${j.total}` : j.message;
    $("#jobLog").textContent = (j.log || []).join("\n");
    $("#stopBtn").hidden = !running;
  }
  // reload the clip list while a job runs, and once when it finishes
  if (force || running || wasRunning) await loadVideos();
}

async function loadVideos() {
  state.videos = await api(`/projects/${state.project.id}/videos`);
  renderGrid();
}

function hasError(v) { return [v.ingest_status, v.transcribe_status, v.analyze_status].includes("error"); }

function renderGrid() {
  const q = state.q.toLowerCase();
  const all = state.videos;
  $("#c-all").textContent = all.length;
  $("#c-aroll").textContent = all.filter((v) => v.kind === "aroll").length;
  $("#c-broll").textContent = all.filter((v) => v.kind === "broll").length;
  $("#c-error").textContent = all.filter(hasError).length;
  const list = all.filter((v) => {
    if (state.kind === "error" ? !hasError(v) : state.kind !== "all" && v.kind !== state.kind) return false;
    if (!q) return true;
    const a = v.analysis || {};
    return [v.filename, v.transcript_text, v.notes, a.summary, (a.tags || []).join(" "), (a.actions || []).join(" "), a.setting]
      .join(" ").toLowerCase().includes(q);
  });
  $("#emptyLib").hidden = all.length > 0;
  $("#grid").innerHTML = list.map(card).join("");
  $$(".clip").forEach((el) => (el.onclick = () => openClip(+el.dataset.id)));
}

function kindBadge(v) {
  if (hasError(v)) return `<span class="badge err">ERROR</span>`;
  if (!v.kind) return v.ingest_status === "done" ? `<span class="badge">UNSORTED</span>` : `<span class="badge run">NEW</span>`;
  return `<span class="badge ${v.kind}">${v.kind === "aroll" ? "A-ROLL" : "B-ROLL"}${v.kind_override ? " ✎" : ""}</span>`;
}

function card(v) {
  const a = v.analysis || {};
  const desc = v.kind === "aroll" ? v.transcript_text : a.summary || (v.transcript_text ? "“" + v.transcript_text + "”" : "");
  const pip = (s) => `<span class="pip ${s}" title="${s}"></span>`;
  return `<div class="clip" data-id="${v.id}">
    <div class="thumb" ${v.ingest_status === "done" ? `style="background-image:url(/api/videos/${v.id}/thumb?ok)"` : ""}>${kindBadge(v)}<span class="dur">${ts(v.duration)}</span></div>
    <div class="body">
      <div class="row"><span class="name" title="${esc(v.filename)}">${v.clip_id ? `<b>${v.clip_id}</b> · ` : ""}${esc(v.filename)}</span><span class="spacer"></span>
        <span class="pips">${pip(v.ingest_status)}${pip(v.transcribe_status)}${pip(v.analyze_status)}</span></div>
      <div class="desc">${esc(desc || (v.error ? v.error : "—"))}</div>
    </div></div>`;
}

$$("#kindFilter button").forEach((b) => (b.onclick = () => {
  $$("#kindFilter button").forEach((x) => x.classList.toggle("on", x === b));
  state.kind = b.dataset.kind; renderGrid();
}));
$("#search").oninput = (e) => { state.q = e.target.value; renderGrid(); };

// ------------------------------------------------------------------ clip drawer
async function openClip(id, seek) {
  const v = await api(`/videos/${id}`);
  const a = v.analysis || {};
  const segs = (v.transcript && v.transcript.segments) || [];
  const dl = (rows) => `<dl class="kv">${rows.filter((r) => r[1]).map(([k, x]) => `<dt>${k}</dt><dd>${esc(x)}</dd>`).join("")}</dl>`;
  $("#drawerBody").innerHTML = `
    <h2>${esc(v.filename)}</h2>
    <video id="player" src="/api/videos/${id}/media" controls preload="metadata"></video>
    <div class="row" style="margin:12px 0">
      ${kindBadge(v)}
      <div class="seg" id="kindSet">
        <button data-k="aroll" class="${v.kind === "aroll" ? "on" : ""}">A-roll</button>
        <button data-k="broll" class="${v.kind === "broll" ? "on" : ""}">B-roll</button>
        <button data-k="" title="Use the automatic decision">Auto (${v.kind_auto || "–"})</button>
      </div>
    </div>
    ${v.error ? `<div class="callout warn small">${esc(v.error)}</div>` : ""}
    ${dl([["Duration", ts(v.duration)], ["Resolution", v.width ? `${v.width}×${v.height} @ ${v.fps} fps` : ""], ["Size", v.size ? gb(v.size) : ""],
         ["Speech", v.word_count != null ? `${v.word_count} words, ${(v.speech_seconds || 0).toFixed(1)}s ${v.language ? "· " + v.language : ""}` : ""],
         ["Timecode", v.start_tc], ["Path", v.path]])}
    <label>Your notes (the paper edit sees these)<textarea id="clipNotes" rows="2">${esc(v.notes)}</textarea></label>
    ${a.summary ? `<h3>What's in it</h3><p>${esc(a.summary)}</p>
      ${dl([["Shot", [a.shot_type, a.camera_movement].filter(Boolean).join(", ")], ["Setting", a.setting], ["Subjects", (a.subjects || []).join(", ")],
           ["Actions", (a.actions || []).join("; ")], ["Mood", a.mood], ["Lighting", a.lighting], ["Audio", a.audio],
           ["On-screen text", a.on_screen_text], ["Issues", (a.quality_issues || []).join("; ")], ["Best use", a.best_use], ["Usable", a.usable === false ? "No" : "Yes"]])}
      <div class="tags">${(a.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
      <h3>Moments</h3>${(a.moments || []).map((m) => `<div class="seg-line" data-t="${m.start}"><span class="t">${ts(m.start)}–${ts(m.end)}</span><span>${esc(m.description)} <span class="muted">(${esc(m.quality)})</span></span></div>`).join("")}` : ""}
    ${segs.length ? `<h3>Transcript</h3>${segs.map((s) => `<div class="seg-line" data-t="${s.start}"><span class="t">${ts(s.start)}</span><span>${s.speaker != null ? `<span class="muted">S${s.speaker}</span> ` : ""}${esc(s.text)}</span></div>`).join("")}` : ""}`;
  $("#drawer").hidden = false;
  const player = $("#player");
  if (seek != null) player.addEventListener("loadedmetadata", () => { player.currentTime = seek; player.play().catch(() => {}); }, { once: true });
  $$(".seg-line").forEach((el) => (el.onclick = () => { player.currentTime = +el.dataset.t; player.play().catch(() => {}); }));
  $$("#kindSet button").forEach((b) => (b.onclick = async () => {
    await api(`/videos/${id}`, { method: "PATCH", json: { kind_override: b.dataset.k || null } });
    await loadVideos(); openClip(id);
  }));
  $("#clipNotes").onchange = (e) => api(`/videos/${id}`, { method: "PATCH", json: { notes: e.target.value } });
}
function closeDrawer() { const p = $("#player"); if (p) p.pause(); $("#drawer").hidden = true; }
$("#drawerClose").onclick = closeDrawer;
$("#drawer").onclick = (e) => { if (e.target.id === "drawer") closeDrawer(); };
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });

// ------------------------------------------------------------------ running steps
async function run(stages) {
  try {
    await api(`/projects/${state.project.id}/run`, { method: "POST", json: { stages, retry_errors: $("#retryErrors").checked } });
    refresh(state.project.id);
  } catch (e) { banner(e.message); }
}
$$("[data-run]").forEach((b) => (b.onclick = () => run([b.dataset.run])));
$("#runAll").onclick = () => run(["ingest", "transcribe", "analyze"]);
$("#stopBtn").onclick = () => api(`/projects/${state.project.id}/stop`, { method: "POST" });
$("#toEdit").onclick = () => showTab("edit");

// uploads
async function uploadFiles(files) {
  files = [...files]; if (!files.length) return;
  let done = 0;
  for (const f of files) {  // one at a time keeps memory flat for multi-GB files
    $("#uploadProgress").textContent = `Uploading ${done + 1}/${files.length}: ${f.name}`;
    const fd = new FormData(); fd.append("files", f);
    try { await fetch(`/api/projects/${state.project.id}/upload`, { method: "POST", body: fd }); done++; }
    catch (e) { banner(`Upload failed: ${f.name}`); }
  }
  $("#uploadProgress").textContent = `Uploaded ${done} files.`;
  run(["ingest"]);
}
$("#fileInput").onchange = (e) => uploadFiles(e.target.files);
const drop = $("#drop");
drop.ondragover = (e) => { e.preventDefault(); drop.classList.add("over"); };
drop.ondragleave = () => drop.classList.remove("over");
drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove("over"); uploadFiles(e.dataTransfer.files); };

// ------------------------------------------------------------------ tabs
function showTab(name) {
  $$(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === name));
  $$(".tab-body").forEach((b) => (b.hidden = b.id !== "tab-" + name));
}
$$(".tab").forEach((t) => (t.onclick = () => showTab(t.dataset.tab)));

// ------------------------------------------------------------------ paper edit
let saveTimer;
for (const id of ["script", "brief"]) {
  $("#" + id).oninput = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => api(`/projects/${state.project.id}`, { method: "PATCH", json: { script: $("#script").value, brief: $("#brief").value } }), 600);
  };
}

$("#genEdit").onclick = async () => {
  try {
    const { id } = await api(`/projects/${state.project.id}/paper-edits`, { method: "POST", json: { script: $("#script").value, brief: $("#brief").value } });
    state.editId = id; loadEdits();
  } catch (e) { banner(e.message); }
};

let editPoll;
async function loadEdits() {
  const list = await api(`/projects/${state.project.id}/paper-edits`);
  $("#s-edit").textContent = list.length ? `${list.length} version${list.length > 1 ? "s" : ""}` : "";
  if (!state.editId && list.length) state.editId = list[0].id;
  $("#editList").innerHTML = list.map((e) => `<div class="edit-item ${e.id === state.editId ? "on" : ""}" data-id="${e.id}">
    <span>#${e.id} · ${new Date(e.created_at * 1000).toLocaleString()}<br><span class="muted">${esc(e.provider)} · ${esc(e.model)}</span></span>
    <span class="badge ${e.status === "done" ? "broll" : e.status === "error" ? "err" : "run"}">${e.status.toUpperCase()}</span></div>`).join("") || `<div class="muted small">None yet.</div>`;
  $$(".edit-item").forEach((el) => (el.onclick = () => { state.editId = +el.dataset.id; loadEdits(); }));
  clearTimeout(editPoll);
  if (list.some((e) => e.status === "running")) editPoll = setTimeout(loadEdits, 2500);
  if (state.editId) showEdit(state.editId);
  const s = state.settings || (state.settings = await api("/settings"));
  $("#editModel").textContent = `${s.edit_provider} · ${s.edit_model}`;
}

async function showEdit(id) {
  const pe = await api(`/paper-edits/${id}`);
  const box = $("#editResult");
  if (pe.status === "running") { box.innerHTML = `<div class="empty">Writing the paper edit… a big dump can take a few minutes.</div>`; return; }
  if (pe.status === "error") { box.innerHTML = `<div class="callout warn"><b>That didn't work.</b><br>${esc(pe.error)}</div>`; return; }
  const r = pe.result;
  const shot = (x, label, extra) => `<div class="shot" data-vid="${x.video_id}" data-t="${x.start}">
      <div class="thumb" style="background-image:url(/api/videos/${x.video_id}/thumb)"><span class="badge ${label === "A" ? "aroll" : "broll"}">${label}-ROLL</span></div>
      <div class="what"><span class="file">${esc(x.clip_id)} · ${esc(x.filename)}</span> <span class="muted">${ts(x.start)} → ${ts(x.end)} (${(x.end - x.start).toFixed(1)}s)</span><br>${extra}</div></div>`;
  const list = (title, items, cls = "") => items && items.length ? `<div class="callout ${cls}"><b>${title}</b><ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : "";
  box.innerHTML = `
    <h2>${esc(r.title)}</h2><p class="muted">${esc(r.overview)}</p>
    <div class="exports">
      ${[["md", "Markdown"], ["csv", "CSV / Sheets"], ["edl-v1", "EDL · V1 A-roll"], ["edl-v2", "EDL · V2 B-roll"]]
        .map(([f, l]) => `<a class="ghost tiny" href="/api/paper-edits/${id}/export/${f}" download>${l} ↓</a>`).join("")}
      <button class="ghost tiny" id="delEdit">Delete version</button>
    </div>
    ${list("Check these", r.warnings, "warn")}
    ${r.beats.map((b) => `<div class="beat">
      <div class="beat-head"><span class="idx">${b.index}</span><span class="badge">${esc(b.type.replace(/_/g, " ").toUpperCase())}</span></div>
      <blockquote>${esc(b.script_text)}</blockquote>
      ${b.a_roll ? shot(b.a_roll, "A", `“${esc(b.a_roll.quote)}”`) : ""}
      ${(b.b_roll || []).map((x) => shot(x, "B", esc(x.why))).join("")}
      ${b.alternates && b.alternates.length ? `<div class="note">Alternates: ${esc(b.alternates.join(", "))}</div>` : ""}
      ${b.editor_note ? `<div class="note">✎ ${esc(b.editor_note)}</div>` : ""}
    </div>`).join("")}
    ${list("Missing coverage", r.missing_coverage, "warn")}${list("Unused highlights", r.unused_highlights)}`;
  $$(".shot", box).forEach((el) => (el.onclick = () => openClip(+el.dataset.vid, +el.dataset.t)));
  $("#delEdit").onclick = async () => { if (!confirm("Delete this version?")) return; await api(`/paper-edits/${id}`, { method: "DELETE" }); state.editId = null; loadEdits(); };
}

// ------------------------------------------------------------------ settings
$("#settingsBtn").onclick = async () => {
  const s = await api("/settings");
  const f = $("#settingsForm");
  for (const el of f.elements) {
    if (!el.name || !(el.name in s)) continue;
    if (el.type === "checkbox") el.checked = !!s[el.name]; else el.value = s[el.name];
  }
  $("#settings").showModal();
};
async function saveSettings() {
  const body = {};
  for (const el of $("#settingsForm").elements) {
    if (!el.name) continue;
    body[el.name] = el.type === "checkbox" ? el.checked : el.value;
  }
  state.settings = await api("/settings", { method: "PUT", json: body });
}
$("#saveSettings").onclick = async (e) => {
  e.preventDefault();
  try { await saveSettings(); $("#settings").close(); if (state.project) loadEdits(); }
  catch (err) { banner(err.message); }
};

$("#loadModels").onclick = async () => {
  $("#modelsMsg").textContent = " Loading…";
  try {
    await saveSettings();  // a freshly pasted key is saved first
    const ms = await api("/models/gemini");
    $("#geminiModels").innerHTML = ms.map((m) => `<option value="${esc(m)}">`).join("");
    $("#modelsMsg").textContent = ` ${ms.length} models — pick from the Model boxes.`;
  } catch (e) { $("#modelsMsg").textContent = " " + e.message; }
};

(async () => {
  try { const h = await api("/health"); if (h.missing_tools.length) banner(`Install ${h.missing_tools.join(" and ")} — the studio needs it to read video. See the README.`); } catch {}
  route();
})();
