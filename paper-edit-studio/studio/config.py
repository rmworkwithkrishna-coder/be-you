"""Settings: API keys, provider choices and tuning, kept in data/settings.json.

Environment variables (GEMINI_API_KEY, OPENAI_API_KEY, DEEPGRAM_API_KEY,
ANTHROPIC_API_KEY, ASSEMBLYAI_API_KEY) fill in any key left blank in the file.
"""
import json
import os
import threading
from pathlib import Path

DATA_DIR = Path(os.environ.get("STUDIO_DATA", Path(__file__).resolve().parent.parent / "data"))
SETTINGS_FILE = DATA_DIR / "settings.json"
# On a shared server: the folder (or mounted drive) footage folders must live in. Blank = anywhere.
FOOTAGE_ROOT = os.environ.get("STUDIO_FOOTAGE_ROOT", "")

SECRET_KEYS = ("gemini_api_key", "openai_api_key", "deepgram_api_key", "anthropic_api_key", "assemblyai_api_key")

DEFAULTS = {
    "gemini_api_key": "",
    "openai_api_key": "",
    "deepgram_api_key": "",
    "anthropic_api_key": "",
    "assemblyai_api_key": "",
    # Step 2: who transcribes. deepgram | assemblyai | openai | local | mock
    "transcribe_provider": "deepgram",
    "transcribe_language": "",  # blank = auto-detect
    # Step 3: who watches the footage. gemini | mock
    "vision_provider": "gemini",
    "vision_model": "gemini-2.5-flash",
    "analyze_aroll": False,  # also describe the visuals of A-roll clips
    # Step 4: who writes the paper edit. gemini | anthropic | openai | mock
    "edit_provider": "gemini",
    "edit_model": "gemini-2.5-pro",
    # Tuning
    "concurrency_transcribe": 6,
    "concurrency_vision": 4,
    "aroll_min_words": 12,
    "aroll_min_speech_ratio": 0.2,
    "proxy_height": 480,
}

ENV_FOR = {
    "gemini_api_key": ("GEMINI_API_KEY", "GOOGLE_API_KEY"),
    "openai_api_key": ("OPENAI_API_KEY",),
    "deepgram_api_key": ("DEEPGRAM_API_KEY",),
    "anthropic_api_key": ("ANTHROPIC_API_KEY",),
    "assemblyai_api_key": ("ASSEMBLYAI_API_KEY",),
}

_lock = threading.Lock()


def load() -> dict:
    data = dict(DEFAULTS)
    if SETTINGS_FILE.exists():
        try:
            data.update(json.loads(SETTINGS_FILE.read_text()))
        except json.JSONDecodeError:
            pass
    for key, names in ENV_FOR.items():
        if not data.get(key):
            for n in names:
                if os.environ.get(n):
                    data[key] = os.environ[n]
                    break
    for n in ("transcribe_provider", "vision_provider", "edit_provider"):
        env = os.environ.get("STUDIO_" + n.upper())
        if env:
            data[n] = env
    return data


def save(changes: dict) -> dict:
    with _lock:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        current = {}
        if SETTINGS_FILE.exists():
            try:
                current = json.loads(SETTINGS_FILE.read_text())
            except json.JSONDecodeError:
                current = {}
        for k, v in changes.items():
            if k not in DEFAULTS:
                continue
            if k in SECRET_KEYS and (v is None or str(v).startswith("••")):
                continue  # masked value sent back unchanged
            if isinstance(DEFAULTS[k], bool):
                v = bool(v)
            elif isinstance(DEFAULTS[k], int):
                v = int(v)
            elif isinstance(DEFAULTS[k], float):
                v = float(v)
            current[k] = v
        SETTINGS_FILE.write_text(json.dumps(current, indent=2))
        try:
            os.chmod(SETTINGS_FILE, 0o600)
        except OSError:
            pass
    return load()


def public(settings: dict) -> dict:
    """Settings safe to send to the browser: keys masked."""
    out = dict(settings)
    for k in SECRET_KEYS:
        v = out.get(k) or ""
        out[k] = ("••••" + v[-4:]) if v else ""
    return out
