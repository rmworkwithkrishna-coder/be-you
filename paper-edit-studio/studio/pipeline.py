"""The background job runner: ingest -> transcribe & sort -> analyse, resumable and in parallel.

Every clip remembers how far it got, so a stopped or crashed run picks up where it left off
and re-running a step only does the clips that still need it.
"""
import threading
import time
import traceback
from concurrent.futures import ThreadPoolExecutor, as_completed

from . import ai, config, db, media, paperedit
from .transcribe import transcribe

_jobs = {}  # project_id -> Job
_jobs_lock = threading.Lock()


class Job:
    def __init__(self, project_id, stages):
        self.project_id = project_id
        self.stages = stages
        self.stage = None
        self.total = self.done = self.failed = 0
        self.message = "Starting"
        self.cancel = threading.Event()
        self.started = time.time()
        self.finished = None
        self.log = []

    def note(self, msg):
        self.message = msg
        self.log = (self.log + [f"{time.strftime('%H:%M:%S')} {msg}"])[-200:]

    def state(self):
        return {"running": self.finished is None, "stages": self.stages, "stage": self.stage,
                "total": self.total, "done": self.done, "failed": self.failed, "message": self.message,
                "started": self.started, "finished": self.finished, "log": self.log[-40:]}


def project_dir(pid):
    return config.DATA_DIR / "projects" / str(pid)


def status(pid):
    j = _jobs.get(pid)
    return j.state() if j else {"running": False}


def start(pid, stages):
    with _jobs_lock:
        j = _jobs.get(pid)
        if j and j.finished is None:
            raise RuntimeError("A job is already running for this project")
        j = Job(pid, stages)
        _jobs[pid] = j
    threading.Thread(target=_run, args=(j,), daemon=True).start()
    return j.state()


def stop(pid):
    j = _jobs.get(pid)
    if j and j.finished is None:
        j.cancel.set()
        j.note("Stopping after the clips in progress…")


def _run(job):
    try:
        for stage in job.stages:
            if job.cancel.is_set():
                break
            job.stage = stage
            {"ingest": _ingest, "transcribe": _transcribe, "analyze": _analyze}[stage](job)
        job.note("Stopped" if job.cancel.is_set() else "Finished")
    except Exception as e:  # keep the server alive and tell the user
        traceback.print_exc()
        job.note(f"Error: {e}")
    finally:
        job.finished = time.time()


def _retry(fn, *args, attempts=3):
    for i in range(attempts):
        try:
            return fn(*args)
        except (ai.AIError, media.MediaError):
            raise
        except Exception as e:
            msg = str(e).lower()
            transient = any(k in msg for k in ("429", "rate", "quota", "timeout", "timed out", "503", "502",
                                               "500", "unavailable", "overloaded", "connection", "resource"))
            if i == attempts - 1 or not transient:
                raise
            time.sleep(5 * 3 ** i)


def _parallel(job, items, worker, concurrency, label):
    job.total, job.done, job.failed = len(items), 0, 0
    if not items:
        job.note(f"{label}: nothing to do")
        return
    job.note(f"{label}: {len(items)} clips")
    with ThreadPoolExecutor(max_workers=max(1, int(concurrency))) as pool:
        futures = {}
        for v in items:
            futures[pool.submit(_guard, job, worker, v)] = v
        for f in as_completed(futures):
            v = futures[f]
            ok, err = f.result()
            if ok:
                job.done += 1
            elif err != "cancelled":
                job.failed += 1
                job.note(f"✗ {v['filename']}: {err}")


def _guard(job, worker, v):
    if job.cancel.is_set():
        return False, "cancelled"
    try:
        worker(v)
        return True, None
    except Exception as e:
        return False, str(e)[:500]


# ---------------------------------------------------------------- step 1: ingest

def _ingest(job):
    p = db.one("SELECT * FROM projects WHERE id=?", (job.project_id,))
    files = media.scan(p["source_dir"])
    known = {v["path"] for v in db.q("SELECT path FROM videos WHERE project_id=?", (p["id"],))}
    for f in files:
        if str(f) not in known:
            db.run("INSERT OR IGNORE INTO videos(project_id, path, filename) VALUES(?,?,?)",
                   (p["id"], str(f), f.name))
    todo = db.q("SELECT * FROM videos WHERE project_id=? AND ingest_status!='done'", (p["id"],))
    out = project_dir(p["id"])

    def work(v):
        info = media.probe(v["path"])
        media.thumbnail(v["path"], out / "thumbs" / f"{v['id']}.jpg", min(1.0, info["duration"] / 2)
                        if info["duration"] < 4 else info["duration"] * 0.3)
        db.update("videos", v["id"], **info, ingest_status="done", error=None)
        if not info["has_audio"]:
            db.update("videos", v["id"], transcribe_status="done", kind_auto="broll",
                      transcript={"language": "", "segments": []}, transcript_text="",
                      speech_seconds=0, word_count=0)

    def safe(v):
        try:
            work(v)
        except Exception as e:
            db.update("videos", v["id"], ingest_status="error", error=f"Ingest: {e}")
            raise

    _parallel(job, todo, safe, 4, f"Reading {len(files)} files")


# ---------------------------------------------------------------- step 2: transcribe & sort

def classify(segments, duration, settings):
    words = sum(len(s["text"].split()) for s in segments)
    speech = sum(max(0, s["end"] - s["start"]) for s in segments)
    ratio = speech / duration if duration else 0
    is_a = words >= settings["aroll_min_words"] and ratio >= settings["aroll_min_speech_ratio"]
    return ("aroll" if is_a else "broll"), words, speech


def _transcribe(job):
    settings = config.load()
    todo = db.q("SELECT * FROM videos WHERE project_id=? AND ingest_status='done' AND transcribe_status!='done'",
                (job.project_id,))
    out = project_dir(job.project_id) / "audio"

    def work(v):
        db.update("videos", v["id"], transcribe_status="running")
        try:
            audio = media.extract_audio(v["path"], out / f"{v['id']}.mp3")
            t = _retry(transcribe, audio, settings)
            kind, words, speech = classify(t["segments"], v["duration"], settings)
            db.update("videos", v["id"], transcript=t, language=t.get("language"),
                      transcript_text=" ".join(s["text"] for s in t["segments"]),
                      word_count=words, speech_seconds=round(speech, 2), kind_auto=kind,
                      transcribe_status="done", error=None)
            audio.unlink(missing_ok=True)
        except Exception as e:
            db.update("videos", v["id"], transcribe_status="error", error=f"Transcribe: {e}")
            raise

    _parallel(job, todo, work, settings["concurrency_transcribe"], "Transcribing")


# ---------------------------------------------------------------- step 3: analyse

def _analyze(job):
    settings = config.load()
    vids = db.q("SELECT * FROM videos WHERE project_id=? AND ingest_status='done' AND transcribe_status='done' "
                "AND analyze_status!='done'", (job.project_id,))
    todo = [v for v in vids if v["kind"] == "broll" or settings["analyze_aroll"]]
    out = project_dir(job.project_id) / "proxies"

    def work(v):
        db.update("videos", v["id"], analyze_status="running")
        proxy = out / f"{v['id']}.mp4"
        try:
            media.make_proxy(v["path"], proxy, settings["proxy_height"])
            a = _retry(ai.analyze_clip, proxy, v["kind"], v["duration"], v.get("transcript_text") or "", settings)
            db.update("videos", v["id"], analysis=a, analyze_status="done", error=None)
        except Exception as e:
            db.update("videos", v["id"], analyze_status="error", error=f"Analyse: {e}")
            raise
        finally:
            proxy.unlink(missing_ok=True)

    _parallel(job, todo, work, settings["concurrency_vision"], "Analysing footage")


# ---------------------------------------------------------------- step 4: paper edit

def generate_paper_edit(pid, script, brief, user_id=None):
    settings = config.load()
    pe_id = db.run("INSERT INTO paper_edits(project_id, created_at, provider, model, script, brief, status, "
                   "created_by) VALUES(?,?,?,?,?,?, 'running', ?)",
                   (pid, db.now(), settings["edit_provider"], settings["edit_model"], script, brief, user_id))

    def work():
        try:
            videos = [v for v in db.q("SELECT * FROM videos WHERE project_id=? AND ingest_status='done' "
                                      "ORDER BY id", (pid,)) if v["kind"]]
            if not videos:
                raise RuntimeError("No sorted footage yet: run steps 1 and 2 first")
            ids = paperedit.clip_ids(videos)
            if settings["edit_provider"] == "mock":
                result = paperedit.mock_edit(script, videos, ids)
            else:
                result = _retry(ai.complete_json, paperedit.SYSTEM,
                                paperedit.build_prompt(script, brief, videos, ids), paperedit.SCHEMA, settings)
            result = paperedit.validate(result, videos, ids)
            db.update("paper_edits", pe_id, result=result, status="done")
        except Exception as e:
            traceback.print_exc()
            db.update("paper_edits", pe_id, status="error", error=str(e)[:1000])

    threading.Thread(target=work, daemon=True).start()
    return pe_id
