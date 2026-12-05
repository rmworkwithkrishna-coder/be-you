"""SQLite storage. One file, data/studio.db; safe to use from worker threads."""
import json
import sqlite3
import threading
import time

from . import config

_lock = threading.RLock()
_conn = None

SCHEMA = """
CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    source_dir TEXT NOT NULL,
    script TEXT NOT NULL DEFAULT '',
    brief TEXT NOT NULL DEFAULT '',
    created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS videos (
    id INTEGER PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    path TEXT NOT NULL,
    filename TEXT NOT NULL,
    size INTEGER, duration REAL, fps REAL, width INTEGER, height INTEGER,
    has_audio INTEGER, start_tc TEXT, created TEXT,
    ingest_status TEXT NOT NULL DEFAULT 'pending',
    transcribe_status TEXT NOT NULL DEFAULT 'pending',
    analyze_status TEXT NOT NULL DEFAULT 'pending',
    error TEXT,
    transcript TEXT, transcript_text TEXT, language TEXT,
    speech_seconds REAL, word_count INTEGER,
    kind_auto TEXT, kind_override TEXT,
    analysis TEXT,
    notes TEXT NOT NULL DEFAULT '',
    UNIQUE(project_id, path)
);
CREATE TABLE IF NOT EXISTS paper_edits (
    id INTEGER PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    created_at REAL NOT NULL,
    provider TEXT, model TEXT,
    script TEXT, brief TEXT,
    status TEXT NOT NULL DEFAULT 'running',
    result TEXT, error TEXT
);
"""

JSON_COLS = {"transcript", "analysis", "result"}


def conn() -> sqlite3.Connection:
    global _conn
    with _lock:
        if _conn is None:
            config.DATA_DIR.mkdir(parents=True, exist_ok=True)
            _conn = sqlite3.connect(config.DATA_DIR / "studio.db", check_same_thread=False)
            _conn.row_factory = sqlite3.Row
            _conn.execute("PRAGMA journal_mode=WAL")
            _conn.execute("PRAGMA foreign_keys=ON")
            _conn.executescript(SCHEMA)
            _migrate(_conn)
        return _conn


MIGRATIONS = [
    ("projects", "created_by", "INTEGER"),
    ("paper_edits", "created_by", "INTEGER"),
]


def _migrate(c):
    for table, col, typ in MIGRATIONS:
        cols = {r[1] for r in c.execute(f"PRAGMA table_info({table})")}
        if col not in cols:
            c.execute(f"ALTER TABLE {table} ADD COLUMN {col} {typ}")
    c.commit()


def _row(r):
    if r is None:
        return None
    d = dict(r)
    for k in JSON_COLS & d.keys():
        if d[k]:
            try:
                d[k] = json.loads(d[k])
            except json.JSONDecodeError:
                pass
    if "kind_auto" in d:
        d["kind"] = d.get("kind_override") or d.get("kind_auto")
    return d


def q(sql, args=()):
    with _lock:
        return [_row(r) for r in conn().execute(sql, args).fetchall()]


def one(sql, args=()):
    with _lock:
        return _row(conn().execute(sql, args).fetchone())


def run(sql, args=()):
    with _lock:
        c = conn()
        cur = c.execute(sql, args)
        c.commit()
        return cur.lastrowid


def update(table, row_id, **fields):
    if not fields:
        return
    vals = [json.dumps(v) if k in JSON_COLS and v is not None and not isinstance(v, str) else v
            for k, v in fields.items()]
    sets = ", ".join(f"{k}=?" for k in fields)
    run(f"UPDATE {table} SET {sets} WHERE id=?", (*vals, row_id))


def now():
    return time.time()
