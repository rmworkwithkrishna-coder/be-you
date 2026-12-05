"""Team accounts: password logins, session cookies, admin and editor roles.

Admins manage teammates and the API keys. Editors do everything else.
The first person to open a fresh install creates the first admin account.
"""
import hashlib
import hmac
import secrets
import threading
import time

from fastapi import HTTPException, Request

from . import db

COOKIE = "pes_session"
SESSION_DAYS = 30
ROLES = ("admin", "editor")

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'editor',
    password TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at REAL NOT NULL,
    last_seen REAL
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires REAL NOT NULL
);
"""


def init():
    with db._lock:
        db.conn().executescript(SCHEMA)


# ---------------------------------------------------------------- passwords

def hash_password(pw: str) -> str:
    salt = secrets.token_bytes(16)
    n = 310_000
    h = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, n)
    return f"pbkdf2_sha256${n}${salt.hex()}${h.hex()}"


def check_password(pw: str, stored: str) -> bool:
    try:
        _, n, salt, h = stored.split("$")
        got = hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), int(n))
        return hmac.compare_digest(got.hex(), h)
    except ValueError:
        return False


def validate_password(pw: str):
    if len(pw or "") < 10:
        raise HTTPException(400, "Passwords need at least 10 characters")


# ---------------------------------------------------------------- login throttling

_fails = {}
_fails_lock = threading.Lock()


def throttle(key: str):
    with _fails_lock:
        recent = [t for t in _fails.get(key, []) if t > time.time() - 900]
        _fails[key] = recent
        if len(recent) >= 8:
            raise HTTPException(429, "Too many failed sign-ins. Try again in 15 minutes.")


def failed(key: str):
    with _fails_lock:
        _fails.setdefault(key, []).append(time.time())


# ---------------------------------------------------------------- sessions

def _h(token):
    return hashlib.sha256(token.encode()).hexdigest()


def new_session(user_id) -> str:
    token = secrets.token_urlsafe(32)
    db.run("DELETE FROM sessions WHERE expires < ?", (time.time(),))
    db.run("INSERT INTO sessions(token_hash, user_id, expires) VALUES(?,?,?)",
           (_h(token), user_id, time.time() + SESSION_DAYS * 86400))
    return token


def end_session(token):
    if token:
        db.run("DELETE FROM sessions WHERE token_hash=?", (_h(token),))


def end_all_sessions(user_id):
    db.run("DELETE FROM sessions WHERE user_id=?", (user_id,))


def user_for(request: Request):
    token = request.cookies.get(COOKIE)
    if not token:
        return None
    u = db.one("SELECT u.id, u.email, u.name, u.role, u.active, u.last_seen FROM sessions s "
               "JOIN users u ON u.id = s.user_id WHERE s.token_hash=? AND s.expires > ?", (_h(token), time.time()))
    if not u or not u["active"]:
        return None
    if (u["last_seen"] or 0) < time.time() - 300:
        db.update("users", u["id"], last_seen=time.time())
    return u


def has_users() -> bool:
    return db.one("SELECT COUNT(*) AS n FROM users")["n"] > 0


def set_cookie(response, request: Request, token):
    secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    response.set_cookie(COOKIE, token, max_age=SESSION_DAYS * 86400, httponly=True, samesite="lax",
                        secure=secure, path="/")


def require_admin(request: Request):
    u = request.state.user
    if u["role"] != "admin":
        raise HTTPException(403, "Only an admin can do that")
    return u
