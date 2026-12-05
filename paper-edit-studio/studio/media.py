"""ffmpeg / ffprobe helpers: probe, thumbnails, audio for transcription, proxies for vision."""
import json
import shutil
import subprocess
from pathlib import Path

VIDEO_EXTS = {".mp4", ".mov", ".m4v", ".mkv", ".avi", ".mxf", ".mts", ".m2ts", ".webm", ".3gp", ".wmv", ".mpg", ".mpeg"}


class MediaError(RuntimeError):
    pass


def check_tools():
    missing = [t for t in ("ffmpeg", "ffprobe") if not shutil.which(t)]
    return missing


def _run(cmd, timeout=1800):
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    if p.returncode != 0:
        raise MediaError(p.stderr.strip().splitlines()[-1] if p.stderr.strip() else f"{cmd[0]} failed")
    return p.stdout


def scan(folder: str):
    root = Path(folder).expanduser()
    if not root.is_dir():
        raise MediaError(f"Folder not found: {root}")
    files = [p for p in root.rglob("*")
             if p.is_file() and p.suffix.lower() in VIDEO_EXTS and not p.name.startswith("._")]
    return sorted(files, key=lambda p: str(p).lower())


def _fps(rate: str):
    try:
        n, d = rate.split("/")
        return round(float(n) / float(d), 3) if float(d) else None
    except (ValueError, AttributeError):
        return None


def probe(path: str) -> dict:
    out = json.loads(_run(["ffprobe", "-v", "error", "-print_format", "json",
                           "-show_format", "-show_streams", str(path)], timeout=120))
    fmt = out.get("format", {})
    streams = out.get("streams", [])
    v = next((s for s in streams if s.get("codec_type") == "video"), None)
    a = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if v is None:
        raise MediaError("No video stream")
    tags = {**fmt.get("tags", {}), **v.get("tags", {})}
    tmcd = next((s for s in streams if s.get("codec_tag_string") == "tmcd"), None)
    if tmcd:
        tags.update(tmcd.get("tags", {}))
    width, height = v.get("width"), v.get("height")
    rotate = str(tags.get("rotate", "")) or str(
        next((sd.get("rotation") for sd in v.get("side_data_list", []) if "rotation" in sd), ""))
    if rotate.lstrip("-") in ("90", "270"):
        width, height = height, width
    return {
        "duration": float(fmt.get("duration") or v.get("duration") or 0),
        "fps": _fps(v.get("avg_frame_rate")) or _fps(v.get("r_frame_rate")),
        "width": width,
        "height": height,
        "has_audio": 1 if a else 0,
        "size": int(fmt.get("size") or Path(path).stat().st_size),
        "start_tc": tags.get("timecode") or "",
        "created": tags.get("creation_time") or "",
    }


def thumbnail(path: str, out: Path, at: float):
    out.parent.mkdir(parents=True, exist_ok=True)
    _run(["ffmpeg", "-y", "-v", "error", "-ss", f"{max(at, 0):.2f}", "-i", str(path),
          "-frames:v", "1", "-vf", "scale=-2:270", "-q:v", "5", str(out)], timeout=120)
    return out


def extract_audio(path: str, out: Path):
    """Mono 16 kHz MP3: a few hundred KB per minute, which is all speech-to-text needs."""
    out.parent.mkdir(parents=True, exist_ok=True)
    _run(["ffmpeg", "-y", "-v", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", "16000",
          "-c:a", "libmp3lame", "-b:a", "48k", str(out)])
    return out


def make_proxy(path: str, out: Path, height=480):
    """Small H.264 proxy so a 4 GB camera file uploads to the vision model as ~10-30 MB.
    The models sample about 1 frame per second, so nothing they would see is lost."""
    out.parent.mkdir(parents=True, exist_ok=True)
    _run(["ffmpeg", "-y", "-v", "error", "-i", str(path),
          "-vf", f"scale=-2:'min({int(height)},ih)',fps=5", "-c:v", "libx264", "-preset", "veryfast",
          "-crf", "30", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ac", "1", "-b:a", "32k",
          "-movflags", "+faststart", str(out)])
    return out
