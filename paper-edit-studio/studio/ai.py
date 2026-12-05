"""Model calls: Gemini watches clips (step 3); Gemini, Claude or GPT writes the paper edit (step 4)."""
import json
import re
import time
from pathlib import Path

import httpx

TIMEOUT = httpx.Timeout(900, connect=30)


class AIError(RuntimeError):
    pass


# ---------------------------------------------------------------- step 3: watch a clip

CLIP_SCHEMA = {
    "type": "object",
    "properties": {
        "summary": {"type": "string", "description": "One or two sentences: what this clip shows."},
        "shot_type": {"type": "string", "description": "e.g. wide, medium, close-up, extreme close-up, aerial, POV, over-the-shoulder"},
        "camera_movement": {"type": "string", "description": "e.g. static, handheld, pan, tilt, push in, gimbal follow, drone"},
        "setting": {"type": "string", "description": "Location, interior/exterior, time of day"},
        "subjects": {"type": "array", "items": {"type": "string"}, "description": "People, objects, animals in frame"},
        "actions": {"type": "array", "items": {"type": "string"}},
        "on_screen_text": {"type": "string", "description": "Readable signs, logos, captions; empty if none"},
        "mood": {"type": "string"},
        "lighting": {"type": "string"},
        "audio": {"type": "string", "description": "What can be heard: ambience, music, speech, silence"},
        "quality_issues": {"type": "array", "items": {"type": "string"},
                           "description": "Out of focus, shaky, overexposed, accidental recording, etc. Empty if clean"},
        "usable": {"type": "boolean", "description": "False if the clip is unusable (lens cap, pocket recording, etc.)"},
        "tags": {"type": "array", "items": {"type": "string"}, "description": "8-15 search keywords"},
        "moments": {
            "type": "array",
            "description": "The distinct usable shots/moments inside the clip, in order",
            "items": {
                "type": "object",
                "properties": {
                    "start": {"type": "number", "description": "seconds from clip start"},
                    "end": {"type": "number", "description": "seconds from clip start"},
                    "description": {"type": "string"},
                    "quality": {"type": "string", "enum": ["excellent", "good", "ok", "poor"]},
                },
                "required": ["start", "end", "description", "quality"],
            },
        },
        "best_use": {"type": "string", "description": "What kind of story beat this footage suits best"},
    },
    "required": ["summary", "shot_type", "camera_movement", "setting", "subjects", "actions", "mood",
                 "lighting", "audio", "quality_issues", "usable", "tags", "moments", "best_use"],
}

CLIP_PROMPT = """You are an assistant editor logging raw footage for a video edit.
Watch this clip ({kind}, {duration:.1f}s long) and log it precisely.
- Timestamps are seconds from the start of the clip and must lie between 0 and {duration:.1f}.
- Split the clip into its distinct moments (a new moment when the action, framing or subject changes).
- Rate each moment's visual quality honestly; flag focus, exposure, shake and framing problems.
- Be concrete and visual: say what is literally in frame, not what it might symbolise.
{extra}"""


def analyze_clip(proxy_path: Path, kind: str, duration: float, transcript_text: str, settings) -> dict:
    provider = settings["vision_provider"]
    extra = ""
    if kind == "aroll" and transcript_text:
        extra = ("This is A-roll (someone speaking). Describe the speaker, framing and background. "
                 f"What they say, for context: {transcript_text[:1500]}")
    prompt = CLIP_PROMPT.format(kind="A-roll" if kind == "aroll" else "B-roll", duration=duration, extra=extra)
    if provider == "mock":
        return _mock_clip(proxy_path, duration)
    if provider != "gemini":
        raise AIError(f"Unknown vision provider: {provider}")
    return _gemini_clip(proxy_path, prompt, settings)


def _gemini_client(settings):
    if not settings.get("gemini_api_key"):
        raise AIError("Add your Gemini API key in Settings")
    from google import genai
    return genai.Client(api_key=settings["gemini_api_key"])


def _gemini_clip(path, prompt, settings):
    from google.genai import types
    client = _gemini_client(settings)
    f = client.files.upload(file=str(path), config={"mime_type": "video/mp4"})
    try:
        deadline = time.time() + 600
        while f.state and f.state.name == "PROCESSING":
            if time.time() > deadline:
                raise AIError("Gemini took too long to process the upload")
            time.sleep(3)
            f = client.files.get(name=f.name)
        if f.state and f.state.name == "FAILED":
            raise AIError("Gemini could not process this video")
        resp = client.models.generate_content(
            model=settings["vision_model"],
            contents=[f, prompt],
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_json_schema=CLIP_SCHEMA,
                temperature=0.2,
            ),
        )
        return _parse_json(resp.text)
    finally:
        try:
            client.files.delete(name=f.name)
        except Exception:
            pass


def _mock_clip(path, duration):
    name = Path(path).stem
    half = round(duration / 2, 2)
    return {
        "summary": f"Mock description of clip {name}.", "shot_type": "wide", "camera_movement": "static",
        "setting": "exterior, daytime", "subjects": ["test pattern"], "actions": ["colour bars move"],
        "on_screen_text": "", "mood": "neutral", "lighting": "even", "audio": "tone",
        "quality_issues": [], "usable": True, "tags": ["test", "pattern", name],
        "moments": [{"start": 0, "end": half, "description": "first half", "quality": "good"},
                    {"start": half, "end": round(duration, 2), "description": "second half", "quality": "ok"}],
        "best_use": "establishing shot",
    }


# ---------------------------------------------------------------- step 4: write the paper edit

def complete_json(system: str, user: str, schema: dict, settings) -> dict:
    """Ask the chosen model for one JSON object matching `schema`."""
    provider, model = settings["edit_provider"], settings["edit_model"]
    if provider == "mock":
        return None  # caller builds a mock edit
    if provider == "gemini":
        from google.genai import types
        client = _gemini_client(settings)
        resp = client.models.generate_content(
            model=model, contents=user,
            config=types.GenerateContentConfig(system_instruction=system, temperature=0.3,
                                               response_mime_type="application/json",
                                               response_json_schema=schema))
        return _parse_json(resp.text)
    if provider == "anthropic":
        key = settings.get("anthropic_api_key") or _missing("Anthropic")
        tool = {"name": "submit_paper_edit", "description": "Submit the finished paper edit.",
                "input_schema": schema}
        body = {"model": model, "max_tokens": 32000, "system": system, "stream": True,
                "messages": [{"role": "user", "content": user}],
                "tools": [tool], "tool_choice": {"type": "tool", "name": "submit_paper_edit"}}
        # Streamed so long edits are not cut off by idle HTTP timeouts.
        parts, stop = [], None
        with httpx.stream("POST", "https://api.anthropic.com/v1/messages", json=body, timeout=TIMEOUT,
                          headers={"x-api-key": key, "anthropic-version": "2023-06-01"}) as r:
            if r.status_code >= 400:
                raise AIError(f"Anthropic {r.status_code}: {r.read().decode()[:400]}")
            for line in r.iter_lines():
                if not line.startswith("data:"):
                    continue
                ev = json.loads(line[5:])
                if ev.get("type") == "content_block_delta" and ev["delta"].get("type") == "input_json_delta":
                    parts.append(ev["delta"]["partial_json"])
                elif ev.get("type") == "message_delta":
                    stop = ev.get("delta", {}).get("stop_reason")
                elif ev.get("type") == "error":
                    raise AIError(f"Anthropic: {ev.get('error', {}).get('message')}")
        if stop == "max_tokens":
            raise AIError("The paper edit was longer than the model's output limit; split the script")
        return _parse_json("".join(parts))
    if provider == "openai":
        key = settings.get("openai_api_key") or _missing("OpenAI")
        body = {"model": model, "messages": [{"role": "system", "content": system},
                                             {"role": "user", "content": user}],
                "response_format": {"type": "json_schema",
                                    "json_schema": {"name": "paper_edit", "schema": schema}}}
        r = httpx.post("https://api.openai.com/v1/chat/completions", json=body, timeout=TIMEOUT,
                       headers={"Authorization": f"Bearer {key}"})
        if r.status_code >= 400:
            raise AIError(f"OpenAI {r.status_code}: {r.text[:400]}")
        return _parse_json(r.json()["choices"][0]["message"]["content"])
    raise AIError(f"Unknown paper-edit provider: {provider}")


def _missing(label):
    raise AIError(f"Add your {label} API key in Settings")


def _parse_json(text: str):
    if not text:
        raise AIError("The model returned an empty answer")
    text = text.strip()
    m = re.match(r"^```(?:json)?\s*(.*?)\s*```$", text, re.S)
    if m:
        text = m.group(1)
    try:
        return json.loads(text)
    except json.JSONDecodeError as e:
        raise AIError(f"The model returned malformed JSON: {e}") from e
