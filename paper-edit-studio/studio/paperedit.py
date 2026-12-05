"""Step 4: match the script to the footage, and the exports (Markdown, CSV, EDL, footage logs)."""
import csv
import io
from collections import Counter

from . import ai

SYSTEM = """You are a senior documentary and commercial video editor building a PAPER EDIT.
You get the editor's script, a brief, and a log of every clip in a raw footage dump:
A-roll clips (people speaking) with timestamped transcripts, and B-roll clips with visual logs.

Your job: for every beat of the script, choose the exact footage to use.
Rules:
- Only use clip IDs that appear in the footage log. Never invent clips, quotes or timestamps.
- A-roll: when a script line is meant to be spoken on camera (an interview soundbite, a piece to camera),
  find where it is actually said and give the in/out points from the transcript timestamps. Quote what is said
  in the chosen range. If the script paraphrases, pick the closest real soundbite. If no A-roll covers the line,
  leave a_roll out and treat it as voice-over.
- B-roll: pick shots that literally show what the line talks about. Use the logged moment timestamps.
  Prefer good quality moments; avoid clips flagged unusable. Do not reuse the same moment twice unless
  there is no alternative. Give 1-4 B-roll shots per beat, roughly matching the beat's length.
- Order the beats to follow the script.
- Then list script beats nothing in the footage covers (missing_coverage) and strong footage that went
  unused but could help (unused_highlights).
All times are seconds from the start of the clip."""

SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string"},
        "overview": {"type": "string", "description": "2-4 sentences on the edit's structure and approach"},
        "beats": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "script_text": {"type": "string", "description": "The script line(s) this beat covers"},
                    "type": {"type": "string", "enum": ["a_roll", "voice_over", "b_roll_only", "title_card"]},
                    "a_roll": {
                        "type": "object",
                        "description": "Omit when no A-roll is used for this beat",
                        "properties": {
                            "clip_id": {"type": "string"},
                            "start": {"type": "number"},
                            "end": {"type": "number"},
                            "quote": {"type": "string"},
                        },
                        "required": ["clip_id", "start", "end", "quote"],
                    },
                    "b_roll": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "clip_id": {"type": "string"},
                                "start": {"type": "number"},
                                "end": {"type": "number"},
                                "why": {"type": "string"},
                            },
                            "required": ["clip_id", "start", "end", "why"],
                        },
                    },
                    "alternates": {"type": "array", "items": {"type": "string"},
                                   "description": "Other clip IDs that could work for this beat"},
                    "editor_note": {"type": "string"},
                },
                "required": ["script_text", "type", "b_roll", "alternates", "editor_note"],
            },
        },
        "missing_coverage": {"type": "array", "items": {"type": "string"}},
        "unused_highlights": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["title", "overview", "beats", "missing_coverage", "unused_highlights"],
}


def clip_ids(videos):
    """Short stable IDs the model can quote back: A001.. for A-roll, B001.. for B-roll."""
    ids, counters = {}, Counter()
    for v in sorted(videos, key=lambda v: v["id"]):
        k = "A" if v.get("kind") == "aroll" else "B"
        counters[k] += 1
        ids[v["id"]] = f"{k}{counters[k]:03d}"
    return ids


def ts(sec):
    sec = max(0.0, float(sec or 0))
    return f"{int(sec // 60):02d}:{sec % 60:04.1f}"


def footage_log(videos, ids):
    out = ["# A-ROLL (people speaking)\n"]
    for v in [v for v in videos if v.get("kind") == "aroll"]:
        out.append(f"## {ids[v['id']]}  ({v['filename']}, {v['duration']:.1f}s)")
        if v.get("notes"):
            out.append(f"Editor note: {v['notes']}")
        a = v.get("analysis") or {}
        if isinstance(a, dict) and a.get("summary"):
            out.append(f"Visual: {a['summary']} Shot: {a.get('shot_type', '')}.")
        for s in (v.get("transcript") or {}).get("segments", []):
            spk = f"S{s['speaker']} " if s.get("speaker") is not None else ""
            out.append(f"[{s['start']:.1f}-{s['end']:.1f}] {spk}{s['text']}")
        out.append("")
    out.append("\n# B-ROLL (visuals)\n")
    for v in [v for v in videos if v.get("kind") != "aroll"]:
        a = v.get("analysis") if isinstance(v.get("analysis"), dict) else None
        out.append(f"## {ids[v['id']]}  ({v['filename']}, {v['duration']:.1f}s)")
        if v.get("notes"):
            out.append(f"Editor note: {v['notes']}")
        if not a:
            out.append("(not analysed yet)\n")
            continue
        out.append(f"{a.get('summary', '')} | {a.get('shot_type', '')}, {a.get('camera_movement', '')} | "
                   f"{a.get('setting', '')} | mood: {a.get('mood', '')}"
                   + ("" if a.get("usable", True) else " | UNUSABLE"))
        if a.get("quality_issues"):
            out.append("Issues: " + "; ".join(a["quality_issues"]))
        out.append("Tags: " + ", ".join(a.get("tags", [])))
        for m in a.get("moments", []):
            out.append(f"[{m['start']:.1f}-{m['end']:.1f}] ({m.get('quality', '')}) {m['description']}")
        out.append("")
    return "\n".join(out)


def build_prompt(script, brief, videos, ids):
    return (f"## BRIEF\n{brief or '(none)'}\n\n## SCRIPT\n{script}\n\n## FOOTAGE LOG\n"
            f"{footage_log(videos, ids)}\n\nBuild the paper edit now.")


def validate(result, videos, ids):
    """Resolve clip IDs to files, clamp times to real durations, and flag anything the model invented."""
    by_id = {ids[v["id"]]: v for v in videos if v["id"] in ids}
    warnings = []

    def fix(ref, where):
        if not ref:
            return None
        v = by_id.get(str(ref.get("clip_id", "")).strip().upper())
        if not v:
            warnings.append(f"{where}: unknown clip {ref.get('clip_id')!r} removed")
            return None
        dur = v.get("duration") or 0
        start = min(max(float(ref.get("start") or 0), 0), dur)
        end = min(max(float(ref.get("end") or 0), start), dur)
        if end - start < 0.5:
            end = min(start + 3, dur)
        return {**ref, "clip_id": ids[v["id"]], "video_id": v["id"], "filename": v["filename"],
                "path": v["path"], "start": round(start, 2), "end": round(end, 2)}

    for i, b in enumerate(result.get("beats", []), 1):
        b["index"] = i
        b["a_roll"] = fix(b.get("a_roll"), f"Beat {i} A-roll")
        b["b_roll"] = [x for x in (fix(r, f"Beat {i} B-roll") for r in b.get("b_roll") or []) if x]
    result["warnings"] = warnings
    return result


def mock_edit(script, videos, ids):
    lines = [l.strip() for l in script.splitlines() if l.strip()]
    ar = [v for v in videos if v.get("kind") == "aroll"]
    br = [v for v in videos if v.get("kind") != "aroll"]
    beats = []
    for i, line in enumerate(lines):
        a = ar[i % len(ar)] if ar and i % 2 == 0 else None
        b = br[i % len(br)] if br else None
        beats.append({
            "script_text": line, "type": "a_roll" if a else "voice_over",
            "a_roll": {"clip_id": ids[a["id"]], "start": 0, "end": min(4, a["duration"]), "quote": "(mock)"} if a else None,
            "b_roll": [{"clip_id": ids[b["id"]], "start": 0, "end": min(3, b["duration"]), "why": "mock match"}] if b else [],
            "alternates": [], "editor_note": "",
        })
    return {"title": "Mock paper edit", "overview": "Built by the mock provider.", "beats": beats,
            "missing_coverage": [], "unused_highlights": []}


# ---------------------------------------------------------------- exports

def to_markdown(pe, project_name):
    r = pe["result"]
    out = [f"# {r.get('title') or project_name} — paper edit", "",
           f"_{pe['provider']} / {pe['model']}_", "", r.get("overview", ""), ""]
    for b in r.get("beats", []):
        out.append(f"## {b['index']}. {b['type'].replace('_', ' ').upper()}")
        out.append(f"> {b['script_text']}")
        out.append("")
        if b.get("a_roll"):
            a = b["a_roll"]
            out.append(f"- **A-roll** `{a['filename']}` {ts(a['start'])} → {ts(a['end'])}  \n  “{a.get('quote', '')}”")
        for x in b.get("b_roll", []):
            out.append(f"- **B-roll** `{x['filename']}` {ts(x['start'])} → {ts(x['end'])} — {x.get('why', '')}")
        if b.get("alternates"):
            out.append(f"- Alternates: {', '.join(b['alternates'])}")
        if b.get("editor_note"):
            out.append(f"- Note: {b['editor_note']}")
        out.append("")
    for title, key in (("Missing coverage", "missing_coverage"), ("Unused highlights", "unused_highlights"),
                       ("Warnings", "warnings")):
        if r.get(key):
            out += [f"## {title}", *[f"- {x}" for x in r[key]], ""]
    return "\n".join(out)


def to_csv(pe):
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["beat", "type", "script", "track", "clip_id", "file", "in", "out", "duration", "quote_or_reason",
                "path"])
    for b in pe["result"].get("beats", []):
        rows = ([("A-roll", b["a_roll"], b["a_roll"].get("quote", ""))] if b.get("a_roll") else []) + \
               [("B-roll", x, x.get("why", "")) for x in b.get("b_roll", [])]
        if not rows:
            w.writerow([b["index"], b["type"], b["script_text"], "", "", "", "", "", "", b.get("editor_note", ""), ""])
        for track, ref, txt in rows:
            w.writerow([b["index"], b["type"], b["script_text"], track, ref["clip_id"], ref["filename"],
                        ts(ref["start"]), ts(ref["end"]), round(ref["end"] - ref["start"], 2), txt, ref["path"]])
    return buf.getvalue()


def _tc_to_frames(tc, fps):
    try:
        parts = [int(p) for p in tc.replace(";", ":").split(":")]
        h, m, s, f = parts
        return ((h * 60 + m) * 60 + s) * fps + f
    except (ValueError, AttributeError):
        return 0


def _frames_to_tc(n, fps):
    n = int(round(n))
    f = n % fps
    s = n // fps
    return f"{s // 3600:02d}:{s // 60 % 60:02d}:{s % 60:02d}:{f:02d}"


def to_edl(pe, videos_by_id, track="V1"):
    """CMX3600 EDL. V1 is the A-roll spine (B-roll fills beats with no A-roll); V2 holds B-roll cutaways
    at the same record times, so importing both into the same sequence lays the edit out on two tracks."""
    beats = pe["result"].get("beats", [])
    fps_counts = Counter(round(v.get("fps") or 25) for v in videos_by_id.values())
    fps = fps_counts.most_common(1)[0][0] if fps_counts else 25
    rec = 3600 * fps  # 01:00:00:00
    lines = [f"TITLE: {pe['result'].get('title', 'Paper edit')} {track}", "FCM: NON-DROP FRAME", ""]
    n = 0

    def event(ref, rec_in, max_len=None):
        nonlocal n
        v = videos_by_id[ref["video_id"]]
        src0 = _tc_to_frames(v.get("start_tc") or "", fps)
        length = (ref["end"] - ref["start"]) * fps
        if max_len is not None:
            length = min(length, max_len)
        if length < 1:
            return 0
        n += 1
        sin = src0 + ref["start"] * fps
        reel = ref["clip_id"]  # unique, unlike truncated file names; the clip name comment relinks the file
        chan = "AA/V" if track == "V1" and reel.startswith("A") else "V"
        lines.append(f"{n:03d}  {reel:<8} {chan:<5} C        {_frames_to_tc(sin, fps)} {_frames_to_tc(sin + length, fps)} "
                     f"{_frames_to_tc(rec_in, fps)} {_frames_to_tc(rec_in + length, fps)}")
        lines.append(f"* FROM CLIP NAME: {v['filename']}")
        lines.append("")
        return length

    for b in beats:
        broll = b.get("b_roll", [])
        if b.get("a_roll"):
            a_len = (b["a_roll"]["end"] - b["a_roll"]["start"]) * fps
            if track == "V1":
                event(b["a_roll"], rec)
            else:
                t = rec
                for x in broll:
                    if t >= rec + a_len:
                        break
                    t += event(x, t, rec + a_len - t)
            rec += a_len
        else:
            t = rec
            for x in broll:
                length = (x["end"] - x["start"]) * fps
                if track == "V1":
                    event(x, t)
                t += length
            rec = t
    return "\n".join(lines) + "\n"


def footage_doc(project, videos, kind):
    """The two documents the old workflow produced by hand: A-roll transcripts and B-roll descriptions."""
    ids = clip_ids(videos)
    out = [f"# {project['name']} — {'A-roll transcripts' if kind == 'aroll' else 'B-roll log'}", ""]
    for v in videos:
        if (v.get("kind") == "aroll") != (kind == "aroll"):
            continue
        out.append(f"## {ids[v['id']]} — {v['filename']} ({ts(v['duration'])})")
        if kind == "aroll":
            for s in (v.get("transcript") or {}).get("segments", []):
                out.append(f"[{ts(s['start'])}–{ts(s['end'])}] {s['text']}")
        else:
            a = v.get("analysis") if isinstance(v.get("analysis"), dict) else {}
            if not a:
                out.append("_Not analysed yet._")
            else:
                out.append(a.get("summary", ""))
                out.append(f"**Shot:** {a.get('shot_type', '')}, {a.get('camera_movement', '')} · "
                           f"**Setting:** {a.get('setting', '')} · **Mood:** {a.get('mood', '')}")
                out.append(f"**Tags:** {', '.join(a.get('tags', []))}")
                for m in a.get("moments", []):
                    out.append(f"- {ts(m['start'])}–{ts(m['end'])} ({m.get('quality', '')}): {m['description']}")
        out.append("")
    return "\n".join(out)
