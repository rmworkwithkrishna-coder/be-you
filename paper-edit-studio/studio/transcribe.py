"""Speech-to-text providers. Each returns {"language": str, "segments": [{start, end, text, speaker}]}.

deepgram    Nova-3, fast and cheap, timestamps + speakers. Good default for big dumps.
assemblyai  Universal model, strong on accents and Indian languages, timestamps + speakers.
openai      whisper-1 (verbose_json) for segment timestamps. 25 MB per file (~65 min of our audio).
local       faster-whisper on your own machine. Free, slower, needs `pip install faster-whisper`.
mock        Fake text for any clip with audible sound. For trying the app without keys.
"""
import re
import subprocess
import threading
import time

import httpx

TIMEOUT = httpx.Timeout(600, connect=30)


class TranscribeError(RuntimeError):
    pass


def transcribe(audio_path, settings) -> dict:
    provider = settings["transcribe_provider"]
    fn = {"deepgram": _deepgram, "assemblyai": _assemblyai, "openai": _openai,
          "local": _local, "mock": _mock}.get(provider)
    if fn is None:
        raise TranscribeError(f"Unknown transcription provider: {provider}")
    return fn(str(audio_path), settings)


def _need(settings, key, label):
    if not settings.get(key):
        raise TranscribeError(f"Add your {label} API key in Settings")
    return settings[key]


def _deepgram(path, s):
    key = _need(s, "deepgram_api_key", "Deepgram")
    params = {"model": "nova-3", "smart_format": "true", "punctuate": "true",
              "utterances": "true", "diarize": "true"}
    if s.get("transcribe_language"):
        params["language"] = s["transcribe_language"]
    else:
        params["detect_language"] = "true"
    with open(path, "rb") as f:
        r = httpx.post("https://api.deepgram.com/v1/listen", params=params, content=f.read(),
                       headers={"Authorization": f"Token {key}", "Content-Type": "audio/mpeg"},
                       timeout=TIMEOUT)
    if r.status_code >= 400:
        raise TranscribeError(f"Deepgram {r.status_code}: {r.text[:300]}")
    res = r.json().get("results", {})
    lang = (res.get("channels") or [{}])[0].get("detected_language") or s.get("transcribe_language") or ""
    segs = [{"start": u["start"], "end": u["end"], "text": u["transcript"].strip(),
             "speaker": u.get("speaker")} for u in res.get("utterances", []) if u.get("transcript", "").strip()]
    return {"language": lang, "segments": segs}


def _assemblyai(path, s):
    key = _need(s, "assemblyai_api_key", "AssemblyAI")
    h = {"authorization": key}
    base = "https://api.assemblyai.com/v2"
    with httpx.Client(timeout=TIMEOUT, headers=h) as c:
        with open(path, "rb") as f:
            up = c.post(f"{base}/upload", content=f.read())
        if up.status_code >= 400:
            raise TranscribeError(f"AssemblyAI upload {up.status_code}: {up.text[:300]}")
        body = {"audio_url": up.json()["upload_url"], "speaker_labels": True}
        if s.get("transcribe_language"):
            body["language_code"] = s["transcribe_language"]
        else:
            body["language_detection"] = True
        job = c.post(f"{base}/transcript", json=body)
        if job.status_code >= 400:
            raise TranscribeError(f"AssemblyAI {job.status_code}: {job.text[:300]}")
        tid = job.json()["id"]
        deadline = time.time() + 1800
        while True:
            t = c.get(f"{base}/transcript/{tid}").json()
            if t["status"] == "completed":
                break
            if t["status"] == "error":
                if "no spoken audio" in (t.get("error") or "").lower():
                    return {"language": "", "segments": []}
                raise TranscribeError(f"AssemblyAI: {t.get('error')}")
            if time.time() > deadline:
                raise TranscribeError("AssemblyAI timed out")
            time.sleep(3)
        sents = c.get(f"{base}/transcript/{tid}/sentences").json().get("sentences", [])
    segs = [{"start": x["start"] / 1000, "end": x["end"] / 1000, "text": x["text"].strip(),
             "speaker": x.get("speaker")} for x in sents if x.get("text", "").strip()]
    return {"language": t.get("language_code") or "", "segments": segs}


def _openai(path, s):
    key = _need(s, "openai_api_key", "OpenAI")
    data = {"model": "whisper-1", "response_format": "verbose_json", "timestamp_granularities[]": "segment"}
    if s.get("transcribe_language"):
        data["language"] = s["transcribe_language"]
    with open(path, "rb") as f:
        r = httpx.post("https://api.openai.com/v1/audio/transcriptions",
                       headers={"Authorization": f"Bearer {key}"},
                       data=data, files={"file": ("audio.mp3", f, "audio/mpeg")}, timeout=TIMEOUT)
    if r.status_code >= 400:
        raise TranscribeError(f"OpenAI {r.status_code}: {r.text[:300]}")
    j = r.json()
    # Whisper invents words over silence; drop segments it is itself unsure contain speech.
    segs = [{"start": x["start"], "end": x["end"], "text": x["text"].strip(), "speaker": None}
            for x in j.get("segments", [])
            if x.get("text", "").strip() and x.get("no_speech_prob", 0) < 0.6]
    return {"language": j.get("language", ""), "segments": segs}


_local_model = None
_local_lock = threading.Lock()


def _local(path, s):
    global _local_model
    try:
        from faster_whisper import WhisperModel
    except ImportError as e:
        raise TranscribeError("Local transcription needs: pip install faster-whisper") from e
    with _local_lock:
        if _local_model is None:
            _local_model = WhisperModel("small", compute_type="int8")
        segments, info = _local_model.transcribe(path, vad_filter=True,
                                                 language=s.get("transcribe_language") or None)
        segs = [{"start": x.start, "end": x.end, "text": x.text.strip(), "speaker": None}
                for x in segments if x.text.strip()]
    return {"language": info.language, "segments": segs}


_FILLER = ("so the thing about this place is that every morning we start early and we "
           "talk to the people who come here because their stories matter to us").split()


def _mock(path, s):
    out = subprocess.run(["ffmpeg", "-v", "info", "-i", path, "-af", "volumedetect", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    m = re.search(r"mean_volume:\s*(-?[\d.]+|-inf)", out)
    d = re.search(r"Duration:\s*(\d+):(\d+):([\d.]+)", out)
    vol = float(m.group(1)) if m and m.group(1) != "-inf" else -99
    dur = int(d.group(1)) * 3600 + int(d.group(2)) * 60 + float(d.group(3)) if d else 0
    if vol < -45 or dur < 1:
        return {"language": "", "segments": []}
    segs, t, i = [], 0.0, 0
    while t < dur - 0.5:
        end = min(t + 4, dur)
        words = [_FILLER[(i + k) % len(_FILLER)] for k in range(10)]
        segs.append({"start": round(t, 2), "end": round(end, 2), "text": " ".join(words).capitalize() + ".",
                     "speaker": 0})
        t, i = end, i + 10
    return {"language": "en", "segments": segs}
