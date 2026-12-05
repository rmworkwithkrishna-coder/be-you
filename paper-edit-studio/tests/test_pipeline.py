"""End-to-end run on generated clips with the mock providers (no API keys, no network).

    python -m pytest tests -q        or        python tests/test_pipeline.py
"""
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
TMP = Path(tempfile.mkdtemp(prefix="pes-test-"))
os.environ["STUDIO_DATA"] = str(TMP / "data")
for k in ("transcribe", "vision", "edit"):
    os.environ[f"STUDIO_{k.upper()}_PROVIDER"] = "mock"

from fastapi.testclient import TestClient  # noqa: E402

from studio.server import app  # noqa: E402


def make_clip(path, seconds, audio):
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"testsrc2=size=640x360:rate=25:duration={seconds}"]
    if audio == "speech":
        cmd += ["-f", "lavfi", "-i", f"sine=frequency=220:duration={seconds}"]
    elif audio == "silent":
        cmd += ["-f", "lavfi", "-i", f"anullsrc=r=48000:cl=mono", "-t", str(seconds)]
    cmd += ["-c:v", "libx264", "-pix_fmt", "yuv420p"]
    if audio:
        cmd += ["-c:a", "aac", "-shortest"]
    if audio == "speech":
        cmd += ["-timecode", "10:00:00:00"]
    subprocess.run(cmd + [str(path)], check=True)


def wait(c, pid, timeout=120):
    t = time.time()
    while c.get(f"/api/projects/{pid}").json()["job"].get("running"):
        assert time.time() - t < timeout, "job timed out"
        time.sleep(0.3)
    return c.get(f"/api/projects/{pid}").json()


def test_full_pipeline():
    footage = TMP / "footage"
    (footage / "day2").mkdir(parents=True)
    make_clip(footage / "interview_01.mp4", 12, "speech")
    make_clip(footage / "day2" / "interview_02.mov", 9, "speech")
    make_clip(footage / "street_wide.mp4", 6, "silent")
    make_clip(footage / "day2" / "drone_noaudio.mp4", 5, None)
    (footage / "notes.txt").write_text("not a video")

    c = TestClient(app)
    assert c.get("/api/projects").status_code == 401  # nothing without signing in
    assert c.get("/api/auth/me").json()["needs_setup"] is True
    r = c.post("/api/auth/setup", json={"name": "Owner", "email": "owner@example.com", "password": "correct-horse-1"})
    assert r.status_code == 200, r.text
    assert c.post("/api/auth/setup", json={"email": "x@example.com", "password": "another-pass-1"}).status_code == 403
    r = c.post("/api/projects", json={"name": "Test shoot", "source_dir": str(footage)})
    assert r.status_code == 200, r.text
    pid = r.json()["id"]

    c.post(f"/api/projects/{pid}/run", json={"stages": ["ingest", "transcribe", "analyze"]})
    p = wait(c, pid)
    s = p["stats"]
    assert s == {**s, "total": 4, "ingested": 4, "transcribed": 4, "aroll": 2, "broll": 2, "analyzed": 2, "errors": 0}, s

    vids = c.get(f"/api/projects/{pid}/videos").json()
    by = {v["filename"]: v for v in vids}
    assert by["interview_01.mp4"]["kind"] == "aroll" and by["interview_01.mp4"]["clip_id"].startswith("A")
    assert by["drone_noaudio.mp4"]["kind"] == "broll" and by["drone_noaudio.mp4"]["analysis"]["moments"]
    assert c.get(f"/api/videos/{by['street_wide.mp4']['id']}/thumb").status_code == 200

    # manual override sticks, and re-running does nothing new
    c.patch(f"/api/videos/{by['street_wide.mp4']['id']}", json={"kind_override": "aroll", "notes": "use the end"})
    assert c.get(f"/api/videos/{by['street_wide.mp4']['id']}").json()["kind"] == "aroll"
    c.patch(f"/api/videos/{by['street_wide.mp4']['id']}", json={"kind_override": None})
    c.post(f"/api/projects/{pid}/run", json={"stages": ["transcribe"]})
    assert wait(c, pid)["job"]["total"] == 0

    assert "interview_01.mp4" in c.get(f"/api/projects/{pid}/export/aroll").text
    assert "Mock description" in c.get(f"/api/projects/{pid}/export/broll").text

    script = "We open on the city.\nThe founder tells us why.\nThe team at work.\nWe close on the skyline."
    eid = c.post(f"/api/projects/{pid}/paper-edits", json={"script": script, "brief": "short"}).json()["id"]
    for _ in range(100):
        pe = c.get(f"/api/paper-edits/{eid}").json()
        if pe["status"] != "running":
            break
        time.sleep(0.2)
    assert pe["status"] == "done", pe
    beats = pe["result"]["beats"]
    assert len(beats) == 4 and beats[0]["a_roll"]["filename"].startswith("interview")
    assert all(x["path"] for b in beats for x in b["b_roll"])

    md = c.get(f"/api/paper-edits/{eid}/export/md").text
    assert "We open on the city." in md
    csv = c.get(f"/api/paper-edits/{eid}/export/csv").text
    assert csv.splitlines()[0].startswith("beat,type,script")
    v1 = c.get(f"/api/paper-edits/{eid}/export/edl-v1").text
    v2 = c.get(f"/api/paper-edits/{eid}/export/edl-v2").text
    assert "FCM: NON-DROP FRAME" in v1 and "* FROM CLIP NAME: interview_0" in v1
    assert "AA/V  C        10:00:00:00 10:00:04:00 01:00:00:00 01:00:04:00" in v1  # source TC honours camera timecode
    assert "001  " in v2

    # the validator drops clips the model made up
    from studio import paperedit
    fake = {"beats": [{"script_text": "x", "type": "a_roll", "a_roll": {"clip_id": "A999", "start": 0, "end": 3, "quote": ""},
                       "b_roll": [{"clip_id": "B001", "start": -4, "end": 999, "why": ""}]}]}
    vs = [v for v in vids if v["kind"]]
    out = paperedit.validate(fake, vs, paperedit.clip_ids(vs))
    assert out["beats"][0]["a_roll"] is None and out["warnings"]
    br = out["beats"][0]["b_roll"][0]
    assert br["start"] == 0 and br["end"] <= max(v["duration"] for v in vs)

    # --- team: an editor can work but not see keys, change settings or delete others' projects
    c.put("/api/settings", json={"gemini_api_key": "secret-key-1234"})
    assert c.post("/api/users", json={"name": "Ed", "email": "ed@example.com", "password": "short"}).status_code == 400
    assert c.post("/api/users", json={"name": "Ed", "email": "ed@example.com", "password": "editor-pass-1"}).status_code == 200
    ed = TestClient(app)
    assert ed.post("/api/auth/login", json={"email": "ed@example.com", "password": "wrong-password"}).status_code == 401
    assert ed.post("/api/auth/login", json={"email": "ED@example.com", "password": "editor-pass-1"}).status_code == 200
    assert ed.get("/api/settings").json()["gemini_api_key"] == "set"
    assert ed.put("/api/settings", json={"edit_provider": "openai"}).status_code == 403
    assert ed.get("/api/users").status_code == 403
    assert ed.delete(f"/api/projects/{pid}").status_code == 403
    assert len(ed.get(f"/api/projects/{pid}/videos").json()) == 4  # shared library
    assert ed.get(f"/api/videos/{by['street_wide.mp4']['id']}/thumb").status_code == 200

    # resumable chunked upload into an upload-only project
    up = ed.post("/api/projects", json={"name": "Uploads"}).json()
    data = (footage / "street_wide.mp4").read_bytes()
    q = f"/api/projects/{up['id']}/upload?name=clip.mp4&total={len(data)}"
    assert ed.put(q + "&offset=0", content=data[:1000]).json() == {"received": 1000, "done": False}
    assert ed.put(q + "&offset=0", content=data[:1000]).status_code == 409  # wrong offset is refused
    assert ed.get(q).json()["received"] == 1000  # the browser asks where to resume
    assert ed.put(q + "&offset=1000", content=data[1000:]).json()["done"] is True
    assert (Path(up["source_dir"]) / "clip.mp4").read_bytes() == data
    assert ed.put(f"/api/projects/{up['id']}/upload?name=evil.sh&total=3&offset=0", content=b"abc").status_code == 400
    assert ed.delete(f"/api/projects/{up['id']}").json()["ok"]  # their own project

    # deactivating signs them out; the last admin can't be removed
    me_id = c.get("/api/auth/me").json()["user"]["id"]
    ed_id = next(u["id"] for u in c.get("/api/users").json() if u["email"] == "ed@example.com")
    c.patch(f"/api/users/{ed_id}", json={"active": False})
    assert ed.get("/api/projects").status_code == 401
    assert c.patch(f"/api/users/{me_id}", json={"role": "editor"}).status_code == 400

    assert c.delete(f"/api/projects/{pid}").json()["ok"]
    assert (footage / "interview_01.mp4").exists()  # deleting a project never touches the footage


if __name__ == "__main__":
    test_full_pipeline()
    print("ok")
