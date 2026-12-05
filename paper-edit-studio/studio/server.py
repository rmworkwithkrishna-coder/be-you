"""HTTP API and the dashboard."""
import re
import shutil
from pathlib import Path

import time

from fastapi import Body, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, Response
from fastapi.staticfiles import StaticFiles

from . import auth, config, db, media, paperedit, pipeline

app = FastAPI(title="Paper Edit Studio")
STATIC = Path(__file__).parent / "static"
auth.init()

PUBLIC_API = ("/api/auth/", "/api/health")


@app.middleware("http")
async def require_login(request: Request, call_next):
    """Every API call needs a signed-in teammate, except signing in itself."""
    path = request.url.path
    if path.startswith("/api/") and not path.startswith(PUBLIC_API):
        user = auth.user_for(request)
        if not user:
            return JSONResponse({"detail": "Please sign in"}, status_code=401)
        request.state.user = user
    return await call_next(request)


def me(request: Request):
    return request.state.user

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
def get_settings(request: Request):
    s = config.public(config.load())
    if me(request)["role"] != "admin":  # editors only see whether a key is set
        for k in config.SECRET_KEYS:
            s[k] = "set" if s[k] else ""
    return s


@app.put("/api/settings")
def put_settings(request: Request, body: dict = Body(...)):
    auth.require_admin(request)
    return config.public(config.save(body))


@app.get("/api/models/gemini")
def gemini_models(request: Request):
    """The models your own Gemini key can call, so you can pick the current ones in Settings."""
    auth.require_admin(request)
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


# ---------------------------------------------------------------- sign-in

def _public_user(u):
    return {k: u[k] for k in ("id", "email", "name", "role") if k in u}


@app.get("/api/auth/me")
def auth_me(request: Request):
    u = auth.user_for(request)
    return {"user": _public_user(u) if u else None, "needs_setup": not auth.has_users(),
            "footage_root": config.FOOTAGE_ROOT}


@app.post("/api/auth/setup")
def auth_setup(request: Request, body: dict = Body(...)):
    """Create the first admin. Only works on a fresh install with no accounts."""
    with db._lock:
        if auth.has_users():
            raise HTTPException(403, "This studio is already set up. Sign in instead.")
        uid = _create_user(body, role="admin")
    return _login_response(request, uid)


@app.post("/api/auth/login")
def auth_login(request: Request, body: dict = Body(...)):
    email = (body.get("email") or "").strip().lower()
    ip = request.client.host if request.client else "?"
    auth.throttle(ip)
    auth.throttle(email)
    u = db.one("SELECT * FROM users WHERE email=?", (email,))
    if not u or not u["active"] or not auth.check_password(body.get("password") or "", u["password"]):
        auth.failed(ip)
        auth.failed(email)
        raise HTTPException(401, "Wrong email or password")
    return _login_response(request, u["id"])


@app.post("/api/auth/logout")
def auth_logout(request: Request):
    auth.end_session(request.cookies.get(auth.COOKIE))
    r = JSONResponse({"ok": True})
    r.delete_cookie(auth.COOKIE, path="/")
    return r


@app.post("/api/account/password")
def change_password(request: Request, body: dict = Body(...)):
    u = db.one("SELECT * FROM users WHERE id=?", (me(request)["id"],))
    if not auth.check_password(body.get("current") or "", u["password"]):
        raise HTTPException(400, "Your current password is wrong")
    auth.validate_password(body.get("new"))
    db.update("users", u["id"], password=auth.hash_password(body["new"]))
    auth.end_all_sessions(u["id"])
    return _login_response(request, u["id"])


def _login_response(request, uid):
    token = auth.new_session(uid)
    u = db.one("SELECT id, email, name, role FROM users WHERE id=?", (uid,))
    r = JSONResponse({"user": _public_user(u)})
    auth.set_cookie(r, request, token)
    return r


def _create_user(body, role=None):
    email = (body.get("email") or "").strip().lower()
    name = (body.get("name") or "").strip() or email.split("@")[0]
    role = role or body.get("role") or "editor"
    if "@" not in email:
        raise HTTPException(400, "Enter a valid email")
    if role not in auth.ROLES:
        raise HTTPException(400, "Unknown role")
    auth.validate_password(body.get("password"))
    if db.one("SELECT id FROM users WHERE email=?", (email,)):
        raise HTTPException(409, "Someone already has that email")
    return db.run("INSERT INTO users(email, name, role, password, created_at) VALUES(?,?,?,?,?)",
                  (email, name, role, auth.hash_password(body["password"]), time.time()))


# ---------------------------------------------------------------- team (admins)

@app.get("/api/users")
def list_users(request: Request):
    auth.require_admin(request)
    return db.q("SELECT id, email, name, role, active, created_at, last_seen FROM users ORDER BY name COLLATE NOCASE")


@app.post("/api/users")
def add_user(request: Request, body: dict = Body(...)):
    auth.require_admin(request)
    uid = _create_user(body)
    return db.one("SELECT id, email, name, role, active, created_at, last_seen FROM users WHERE id=?", (uid,))


@app.patch("/api/users/{uid}")
def edit_user(uid: int, request: Request, body: dict = Body(...)):
    admin = auth.require_admin(request)
    u = db.one("SELECT * FROM users WHERE id=?", (uid,))
    if not u:
        raise HTTPException(404)
    fields = {}
    if "name" in body:
        fields["name"] = str(body["name"]).strip() or u["name"]
    if "role" in body:
        if body["role"] not in auth.ROLES:
            raise HTTPException(400, "Unknown role")
        fields["role"] = body["role"]
    if "active" in body:
        fields["active"] = 1 if body["active"] else 0
    if body.get("password"):
        auth.validate_password(body["password"])
        fields["password"] = auth.hash_password(body["password"])
    losing_admin = u["role"] == "admin" and (fields.get("role", "admin") != "admin" or fields.get("active", 1) == 0)
    if losing_admin:
        others = db.one("SELECT COUNT(*) AS n FROM users WHERE role='admin' AND active=1 AND id!=?", (uid,))["n"]
        if not others:
            raise HTTPException(400, "The studio needs at least one active admin")
    if uid == admin["id"] and fields.get("active") == 0:
        raise HTTPException(400, "You can't deactivate your own account")
    db.update("users", uid, **fields)
    if "password" in fields or fields.get("active") == 0:
        auth.end_all_sessions(uid)  # sign them out everywhere
    return db.one("SELECT id, email, name, role, active, created_at, last_seen FROM users WHERE id=?", (uid,))


# ---------------------------------------------------------------- projects

@app.get("/api/projects")
def list_projects():
    rows = db.q("SELECT p.*, u.name AS created_by_name FROM projects p LEFT JOIN users u ON u.id = p.created_by "
                "ORDER BY p.created_at DESC")
    return [{**p, "stats": _stats(p["id"])} for p in rows]


def _resolve_folder(src: str) -> str:
    """With STUDIO_FOOTAGE_ROOT set (a server or shared drive), folders must live inside it."""
    if config.FOOTAGE_ROOT:
        root = Path(config.FOOTAGE_ROOT).resolve()
        path = (root / src.lstrip("/\\")).resolve() if not Path(src).is_absolute() else Path(src).resolve()
        if path != root and root not in path.parents:
            raise HTTPException(400, f"Pick a folder inside the footage drive ({root})")
    else:
        path = Path(src).expanduser()
    if not path.is_dir():
        raise HTTPException(400, f"Folder not found: {src}")
    return str(path)


@app.post("/api/projects")
def create_project(request: Request, body: dict = Body(...)):
    name = (body.get("name") or "").strip() or "Untitled project"
    src = (body.get("source_dir") or "").strip()
    if src:
        src = _resolve_folder(src)
    pid = db.run("INSERT INTO projects(name, source_dir, created_at, created_by) VALUES(?,?,?,?)",
                 (name, src, db.now(), me(request)["id"]))
    if not src:  # browser uploads go into the project's own folder
        src = str(pipeline.project_dir(pid) / "uploads")
        Path(src).mkdir(parents=True, exist_ok=True)
        db.update("projects", pid, source_dir=src)
    return get_project(pid)


@app.get("/api/projects/{pid}")
def get_project(pid: int):
    p = _project(pid)
    owner = db.one("SELECT name FROM users WHERE id=?", (p.get("created_by"),)) if p.get("created_by") else None
    return {**p, "created_by_name": owner and owner["name"], "stats": _stats(pid), "job": pipeline.status(pid)}


@app.patch("/api/projects/{pid}")
def patch_project(pid: int, body: dict = Body(...)):
    _project(pid)
    fields = {k: body[k] for k in ("name", "script", "brief") if k in body}
    db.update("projects", pid, **fields)
    return get_project(pid)


@app.delete("/api/projects/{pid}")
def delete_project(pid: int, request: Request):
    p = _project(pid)
    u = me(request)
    if u["role"] != "admin" and p.get("created_by") != u["id"]:
        raise HTTPException(403, "Only the person who made this project, or an admin, can delete it")
    pipeline.stop(pid)
    db.run("DELETE FROM videos WHERE project_id=?", (pid,))
    db.run("DELETE FROM paper_edits WHERE project_id=?", (pid,))
    db.run("DELETE FROM projects WHERE id=?", (pid,))
    shutil.rmtree(pipeline.project_dir(pid), ignore_errors=True)  # only app data; your footage folder is untouched
    return {"ok": True}


# Uploads arrive in chunks, so a dropped connection resumes where it stopped
# instead of starting a 4 GB file again.

def _upload_paths(p, name):
    name = Path(name or "").name.strip()
    if not name or name.startswith(".") or Path(name).suffix.lower() not in media.VIDEO_EXTS:
        raise HTTPException(400, f"Not a video file: {name}")
    dest = Path(p["source_dir"])
    dest.mkdir(parents=True, exist_ok=True)
    return dest / name, dest / f".{name}.part"


@app.get("/api/projects/{pid}/upload")
def upload_status(pid: int, name: str, total: int):
    final, part = _upload_paths(_project(pid), name)
    if final.exists() and final.stat().st_size == total:
        return {"received": total, "done": True}
    return {"received": part.stat().st_size if part.exists() else 0, "done": False}


@app.put("/api/projects/{pid}/upload")
async def upload_chunk(pid: int, name: str, offset: int, total: int, request: Request):
    final, part = _upload_paths(_project(pid), name)
    have = part.stat().st_size if part.exists() else 0
    if offset != have:
        return JSONResponse({"detail": "offset mismatch", "received": have}, status_code=409)
    with open(part, "ab") as out:
        async for chunk in request.stream():
            out.write(chunk)
            have += len(chunk)
            if have > total:
                break
    if have > total:
        part.unlink(missing_ok=True)
        raise HTTPException(400, "Upload was larger than announced; start this file again")
    if have == total:
        if final.exists():
            stem, ext = final.stem, final.suffix
            i = 2
            while (final.parent / f"{stem} ({i}){ext}").exists():
                i += 1
            final = final.parent / f"{stem} ({i}){ext}"
        part.rename(final)
        return {"received": have, "done": True, "saved_as": final.name}
    return {"received": have, "done": False}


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
    return db.q("SELECT e.id, e.created_at, e.provider, e.model, e.status, e.error, u.name AS created_by_name "
                "FROM paper_edits e LEFT JOIN users u ON u.id = e.created_by WHERE e.project_id=? "
                "ORDER BY e.created_at DESC", (pid,))


@app.post("/api/projects/{pid}/paper-edits")
def create_paper_edit(pid: int, request: Request, body: dict = Body(default={})):
    p = _project(pid)
    script = (body.get("script") if body.get("script") is not None else p["script"]).strip()
    brief = (body.get("brief") if body.get("brief") is not None else p["brief"]).strip()
    if not script:
        raise HTTPException(400, "Write or paste the script first")
    db.update("projects", pid, script=script, brief=brief)
    return {"id": pipeline.generate_paper_edit(pid, script, brief, me(request)["id"])}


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
