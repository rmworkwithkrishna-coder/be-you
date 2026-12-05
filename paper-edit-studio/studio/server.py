"""HTTP API and the dashboard."""
import re
import shutil
from pathlib import Path

from fastapi import Body, FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, PlainTextResponse, Response
from fastapi.staticfiles import StaticFiles

from . import config, db, media, paperedit, pipeline

app = FastAPI(title="Paper Edit Studio")
STATIC = Path(__file__).parent / "static"

LIST_COLS = ("id, filename, path, duration, fps, width, height, has_audio, size, ingest_status, "
             "transcribe_status, analyze_status, error, kind_auto, kind_override, word_count, "
             "speech_seconds, language, notes, transcript_text, analysis")


def _project(pid):
    p = db.one("SELECT * FROM projects WHERE id=?", (pid,))
    if not p:
        raise HTTPException(404, "Project not found")
    return p


def _stats(pid):
    vids = db.q(f"SELECT {LIST_COLS} FROM videos WHERE project_id=?", (pid,))
    c = lambda f: sum(1 for v in vids if f(v))
    return {
        "total": len(vids),
        "ingested": c(lambda v: v["ingest_status"] == "done"),
        "transcribed": c(lambda v: v["transcribe_status"] == "done"),
        "aroll": c(lambda v: v["kind"] == "aroll"),
        "broll": c(lambda v: v["kind"] == "broll"),
        "analyzed": c(lambda v: v["analyze_status"] == "done"),
        "errors": c(lambda v: "error" in (v["ingest_status"], v["transcribe_status"], v["analyze_status"])),
        "duration": round(sum(v["duration"] or 0 for v in vids), 1),
        "size": sum(v["size"] or 0 for v in vids),
    }


# ---------------------------------------------------------------- settings & health

@app.get("/api/health")
def health():
    return {"missing_tools": media.check_tools()}


@app.get("/api/settings")
def get_settings():
    return config.public(config.load())


@app.put("/api/settings")
def put_settings(body: dict = Body(...)):
    return config.public(config.save(body))


@app.get("/api/models/gemini")
def gemini_models():
    """The models your own Gemini key can call, so you can pick the current ones in Settings."""
    key = config.load().get("gemini_api_key")
    if not key:
        raise HTTPException(400, "Add your Gemini API key first")
    from google import genai
    try:
        ms = genai.Client(api_key=key).models.list()
        names = [m.name.removeprefix("models/") for m in ms
                 if "generateContent" in (m.supported_actions or []) and "gemini" in m.name]
    except Exception as e:
        raise HTTPException(502, f"Gemini: {e}")
    return sorted(set(names), reverse=True)


# ---------------------------------------------------------------- projects

@app.get("/api/projects")
def list_projects():
    return [{**p, "stats": _stats(p["id"])} for p in db.q("SELECT * FROM projects ORDER BY created_at DESC")]


@app.post("/api/projects")
def create_project(body: dict = Body(...)):
    name = (body.get("name") or "").strip() or "Untitled project"
    src = (body.get("source_dir") or "").strip()
    pid = db.run("INSERT INTO projects(name, source_dir, created_at) VALUES(?,?,?)", (name, src, db.now()))
    if not src:  # browser uploads go into the project's own folder
        src = str(pipeline.project_dir(pid) / "uploads")
        Path(src).mkdir(parents=True, exist_ok=True)
        db.update("projects", pid, source_dir=src)
    elif not Path(src).expanduser().is_dir():
        db.run("DELETE FROM projects WHERE id=?", (pid,))
        raise HTTPException(400, f"Folder not found on this computer: {src}")
    return get_project(pid)


@app.get("/api/projects/{pid}")
def get_project(pid: int):
    return {**_project(pid), "stats": _stats(pid), "job": pipeline.status(pid)}


@app.patch("/api/projects/{pid}")
def patch_project(pid: int, body: dict = Body(...)):
    _project(pid)
    fields = {k: body[k] for k in ("name", "script", "brief") if k in body}
    db.update("projects", pid, **fields)
    return get_project(pid)


@app.delete("/api/projects/{pid}")
def delete_project(pid: int):
    _project(pid)
    pipeline.stop(pid)
    db.run("DELETE FROM videos WHERE project_id=?", (pid,))
    db.run("DELETE FROM paper_edits WHERE project_id=?", (pid,))
    db.run("DELETE FROM projects WHERE id=?", (pid,))
    shutil.rmtree(pipeline.project_dir(pid), ignore_errors=True)  # only app data; your footage folder is untouched
    return {"ok": True}


@app.post("/api/projects/{pid}/upload")
async def upload(pid: int, files: list[UploadFile] = File(...)):
    p = _project(pid)
    dest = Path(p["source_dir"])
    dest.mkdir(parents=True, exist_ok=True)
    saved = []
    for f in files:
        name = Path(f.filename or "clip").name
        if Path(name).suffix.lower() not in media.VIDEO_EXTS:
            continue
        target = dest / name
        with open(target, "wb") as out:
            while chunk := await f.read(8 * 1024 * 1024):
                out.write(chunk)
        saved.append(name)
    return {"saved": saved}


@app.post("/api/projects/{pid}/run")
def run(pid: int, body: dict = Body(...)):
    _project(pid)
    stages = [s for s in body.get("stages", []) if s in ("ingest", "transcribe", "analyze")]
    if not stages:
        raise HTTPException(400, "Nothing to run")
    if body.get("retry_errors"):
        for s in stages:
            db.run(f"UPDATE videos SET {s}_status='pending' WHERE project_id=? AND {s}_status='error'", (pid,))
    try:
        return pipeline.start(pid, stages)
    except RuntimeError as e:
        raise HTTPException(409, str(e))


@app.post("/api/projects/{pid}/stop")
def stop(pid: int):
    pipeline.stop(pid)
    return pipeline.status(pid)


@app.get("/api/projects/{pid}/videos")
def videos(pid: int):
    _project(pid)
    vids = db.q(f"SELECT {LIST_COLS} FROM videos WHERE project_id=? ORDER BY filename COLLATE NOCASE", (pid,))
    ids = paperedit.clip_ids([v for v in vids if v["kind"]])
    for v in vids:
        v["clip_id"] = ids.get(v["id"], "")
    return vids


@app.get("/api/videos/{vid}")
def video(vid: int):
    v = db.one("SELECT * FROM videos WHERE id=?", (vid,))
    if not v:
        raise HTTPException(404)
    return v


@app.patch("/api/videos/{vid}")
def patch_video(vid: int, body: dict = Body(...)):
    fields = {}
    if "kind_override" in body:
        k = body["kind_override"]
        fields["kind_override"] = k if k in ("aroll", "broll") else None
    if "notes" in body:
        fields["notes"] = str(body["notes"])[:2000]
    db.update("videos", vid, **fields)
    return video(vid)


@app.get("/api/videos/{vid}/thumb")
def thumb(vid: int):
    v = db.one("SELECT project_id FROM videos WHERE id=?", (vid,))
    f = v and pipeline.project_dir(v["project_id"]) / "thumbs" / f"{vid}.jpg"
    if not f or not f.exists():
        raise HTTPException(404)
    return FileResponse(f, headers={"Cache-Control": "max-age=86400"})


@app.get("/api/videos/{vid}/media")
def media_file(vid: int):
    v = db.one("SELECT path FROM videos WHERE id=?", (vid,))
    if not v or not Path(v["path"]).exists():
        raise HTTPException(404)
    return FileResponse(v["path"])


# ---------------------------------------------------------------- paper edits & exports

@app.get("/api/projects/{pid}/paper-edits")
def list_paper_edits(pid: int):
    return db.q("SELECT id, created_at, provider, model, status, error FROM paper_edits WHERE project_id=? "
                "ORDER BY created_at DESC", (pid,))


@app.post("/api/projects/{pid}/paper-edits")
def create_paper_edit(pid: int, body: dict = Body(default={})):
    p = _project(pid)
    script = (body.get("script") if body.get("script") is not None else p["script"]).strip()
    brief = (body.get("brief") if body.get("brief") is not None else p["brief"]).strip()
    if not script:
        raise HTTPException(400, "Write or paste the script first")
    db.update("projects", pid, script=script, brief=brief)
    return {"id": pipeline.generate_paper_edit(pid, script, brief)}


@app.get("/api/paper-edits/{eid}")
def get_paper_edit(eid: int):
    pe = db.one("SELECT * FROM paper_edits WHERE id=?", (eid,))
    if not pe:
        raise HTTPException(404)
    return pe


@app.delete("/api/paper-edits/{eid}")
def delete_paper_edit(eid: int):
    db.run("DELETE FROM paper_edits WHERE id=?", (eid,))
    return {"ok": True}


def _slug(s):
    return re.sub(r"[^A-Za-z0-9]+", "-", s).strip("-")[:60] or "project"


@app.get("/api/paper-edits/{eid}/export/{fmt}")
def export_paper_edit(eid: int, fmt: str):
    pe = get_paper_edit(eid)
    if pe["status"] != "done":
        raise HTTPException(400, "This paper edit is not finished")
    p = _project(pe["project_id"])
    base = f"{_slug(p['name'])}-paper-edit-{eid}"
    if fmt == "md":
        body, mime, ext = paperedit.to_markdown(pe, p["name"]), "text/markdown", "md"
    elif fmt == "csv":
        body, mime, ext = paperedit.to_csv(pe), "text/csv", "csv"
    elif fmt in ("edl-v1", "edl-v2"):
        vids = {v["id"]: v for v in db.q("SELECT * FROM videos WHERE project_id=?", (p["id"],))}
        body, mime, ext = paperedit.to_edl(pe, vids, fmt[-2:].upper()), "text/plain", f"{fmt[-2:]}.edl"
    else:
        raise HTTPException(404)
    return Response(body, media_type=mime,
                    headers={"Content-Disposition": f'attachment; filename="{base}.{ext}"'})


@app.get("/api/projects/{pid}/export/{kind}")
def export_logs(pid: int, kind: str):
    p = _project(pid)
    if kind not in ("aroll", "broll"):
        raise HTTPException(404)
    vids = db.q("SELECT * FROM videos WHERE project_id=? AND ingest_status='done' ORDER BY id", (pid,))
    body = paperedit.footage_doc(p, [v for v in vids if v["kind"]], kind)
    name = f"{_slug(p['name'])}-{'a-roll-transcripts' if kind == 'aroll' else 'b-roll-log'}.md"
    return PlainTextResponse(body, media_type="text/markdown",
                             headers={"Content-Disposition": f'attachment; filename="{name}"'})


app.mount("/", StaticFiles(directory=STATIC, html=True), name="static")
