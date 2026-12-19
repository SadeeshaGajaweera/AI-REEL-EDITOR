import json
import subprocess
import time
from pathlib import Path
from typing import Any, Dict, List

from .config import VIDEO_FPS
from .sfx_generator import mix_audio_with_sfx


def extract_audio_from_video(video_path: Path, out_wav: Path) -> bool:
    """Extract audio stream from a raw video clip. Returns True if an audio stream existed."""
    probe = subprocess.run(
        [
            "ffprobe", "-v", "error", "-select_streams", "a:0",
            "-show_entries", "stream=codec_type",
            "-of", "default=noprint_wrappers=1:nokey=1",
            str(video_path),
        ],
        capture_output=True,
        text=True,
    )
    if "audio" not in (probe.stdout or "").lower():
        return False
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(video_path), "-vn", "-ar", "44100", "-ac", "2", str(out_wav)],
        check=True,
        capture_output=True,
    )
    return out_wav.exists() and out_wav.stat().st_size > 1000


def create_lightweight_audio_for_ai(src_audio: Path, out_mp3: Path) -> Path:
    """Create a tiny 32kbps mono MP3 for ultra-fast Gemini transcription without timeouts."""
    subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(src_audio),
            "-vn", "-ac", "1", "-ar", "16000", "-b:a", "32k",
            str(out_mp3),
        ],
        check=True,
        capture_output=True,
    )
    return out_mp3


def create_silent_wav(out_wav: Path, duration: float) -> Path:
    subprocess.run(
        [
            "ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
            "-t", f"{max(1.0, duration):.3f}", str(out_wav),
        ],
        check=True,
        capture_output=True,
    )
    return out_wav


def get_media_duration(path: Path) -> float:
    cmd = [
        "ffprobe",
        "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        str(path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return max(0.5, float(res.stdout.strip() or 1.0))


def normalize_video_clip(
    src_path: Path, dst_path: Path, enhance_mode: str = "vibrant"
) -> Path:
    """Transcode clip to 540x960 30fps H.264 with 1s keyframes for smooth 4GB-RAM preview & fast render."""
    vf_parts = [
        "scale='min(540,iw)':'min(960,ih)':force_original_aspect_ratio=decrease",
        "pad=ceil(iw/2)*2:ceil(ih/2)*2",
    ]
    if enhance_mode == "vibrant":
        vf_parts.append("eq=contrast=1.08:saturation=1.18:brightness=0.02")
        vf_parts.append("unsharp=5:5:0.75:3:3:0.35")
    elif enhance_mode == "cinematic":
        vf_parts.append("eq=contrast=1.14:saturation=1.08:gamma=0.96")
        vf_parts.append("unsharp=5:5:0.65:3:3:0.30")

    cmd = [
        "ffmpeg", "-y",
        "-i", str(src_path),
        "-an",
        "-vf", ",".join(vf_parts),
        "-r", str(VIDEO_FPS),
        "-g", str(VIDEO_FPS),
        "-threads", "2",
        "-c:v", "libx264",
        "-preset", "ultrafast",
        "-crf", "22",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        str(dst_path),
    ]
    subprocess.run(cmd, check=True, capture_output=True)
    return dst_path


def build_sfx_events(segments: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    events: List[Dict[str, Any]] = []
    last_sfx_time = -2.0
    for idx, seg in enumerate(segments):
        t = float(seg["start"])
        style = seg.get("layout_style", "kinetic_pop")
        sfx = seg.get("sfx", "none")
        has_img = bool(seg.get("bg_image_url"))
        has_icon = bool(seg.get("icon_type") and seg.get("icon_type") != "none")
        has_sticker = bool(seg.get("sticker_type") and seg.get("sticker_type") != "none")

        if idx == 0:
            events.append({"time": round(t, 3), "sfx": "whoosh", "volume": 0.24})
            last_sfx_time = t
            continue

        if sfx and sfx != "none" and (t - last_sfx_time) >= 1.1:
            vol = 0.24 if sfx in {"boom", "whoosh", "riser"} else 0.19
            events.append({"time": round(t, 3), "sfx": sfx, "volume": vol})
            last_sfx_time = t
        elif has_img and (t - last_sfx_time) >= 1.0:
            events.append({"time": round(t, 3), "sfx": "asmr_shimmer", "volume": 0.22})
            last_sfx_time = t
        elif (has_icon or has_sticker) and (t - last_sfx_time) >= 1.1:
            events.append({"time": round(t, 3), "sfx": "asmr_ting" if has_icon else "asmr_tap", "volume": 0.19})
            last_sfx_time = t
        elif style in {"broll_float", "motion_card"} and (t - last_sfx_time) >= 1.2:
            events.append({"time": round(max(0.0, t - 0.06), 3), "sfx": "whoosh", "volume": 0.20})
            last_sfx_time = t
    return events


def build_project_timeline(
    project_id: str,
    project_dir: Path,
    base_url: str,
    raw_audio_path: Path,
    audio_duration: float,
    language_detected: str,
    segments: List[Dict[str, Any]],
    clips_meta: List[Dict[str, Any]],
    sinhala_font: str = "gemunu",
) -> Dict[str, Any]:
    media_dir = project_dir / "media"
    media_dir.mkdir(parents=True, exist_ok=True)

    sfx_events = build_sfx_events(segments)
    mixed_wav = media_dir / "mixed_audio.wav"
    mix_audio_with_sfx(raw_audio_path, sfx_events, mixed_wav, audio_duration)

    # Also encode AAC/MP3 for lightweight browser playback
    mixed_mp3 = media_dir / "mixed_audio.mp3"
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(mixed_wav), "-c:a", "libmp3lame", "-q:a", "2", str(mixed_mp3)],
        check=True,
        capture_output=True,
    )

    clip_urls = {
        c["clip_index"]: f"{base_url}/api/projects/{project_id}/media/{c['norm_filename']}"
        for c in clips_meta
    }

    timeline_segments = []
    for seg in segments:
        cidx = seg["clip_index"]
        s_copy = dict(seg)
        s_copy["clip_url"] = clip_urls.get(cidx, "")
        timeline_segments.append(s_copy)

    timeline = {
        "project_id": project_id,
        "project_name": f"CLIPZO Project {project_id[:6].upper()}",
        "updated_at": int(time.time()),
        "width": 1080,
        "height": 1920,
        "fps": VIDEO_FPS,
        "duration_sec": round(audio_duration, 3),
        "duration_frames": max(1, int(round(audio_duration * VIDEO_FPS))),
        "language_detected": language_detected,
        "sinhala_font": sinhala_font,
        "audio_url": f"{base_url}/api/projects/{project_id}/media/mixed_audio.mp3",
        "sfx_events": sfx_events,
        "clips": [
            {
                "clip_index": c["clip_index"],
                "filename": c["filename"],
                "url": clip_urls[c["clip_index"]],
                "duration": c["analysis"]["duration"],
                "has_face": c["analysis"]["has_face"],
                "avg_face_center": c["analysis"]["avg_face_center"],
                "sharpness_score": c["analysis"]["sharpness_score"],
            }
            for c in clips_meta
        ],
        "segments": timeline_segments,
    }

    (project_dir / "timeline.json").write_text(
        json.dumps(timeline, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return timeline
