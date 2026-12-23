import json
import shutil
import subprocess
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import ASSETS_BG_DIR, FRONTEND_DIR, WORKSPACE_DIR
from .default_bgs import BG_CATEGORIES, ensure_default_backgrounds, infer_bg_category
from .face_tracker import analyze_clip, extract_key_frames
from .gemini_analyzer import (
    analyze_audio_with_gemini,
    analyze_silent_clips_with_gemini,
    analyze_text_only_with_gemini,
    generate_scene_images_with_gemini,
    generate_single_image_with_gemini,
    select_best_clips_with_gemini,
    test_gemini_connection,
)
from .sfx_generator import ensure_sfx_library, mix_audio_with_sfx
from .timeline_builder import (
    build_project_timeline,
    build_sfx_events,
    create_lightweight_audio_for_ai,
    create_silent_wav,
    extract_audio_from_video,
    get_media_duration,
    normalize_video_clip,
)

app = FastAPI(title="AI Auto Reel Editor")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory job status store (persisted to status.json per project)
_STATUS: Dict[str, Dict[str, Any]] = {}


def _set_status(project_id: str, state: str, progress: int, message: str, error: str = "") -> None:
    payload = {
        "project_id": project_id,
        "state": state,
        "progress": progress,
        "message": message,
        "error": error,
    }
    _STATUS[project_id] = payload
    proj_dir = WORKSPACE_DIR / project_id
    if proj_dir.exists():
        (proj_dir / "status.json").write_text(json.dumps(payload), encoding="utf-8")


def _get_status(project_id: str) -> Dict[str, Any]:
    if project_id in _STATUS:
        return _STATUS[project_id]
    status_file = WORKSPACE_DIR / project_id / "status.json"
    if status_file.exists():
        return json.loads(status_file.read_text(encoding="utf-8"))
    raise HTTPException(status_code=404, detail="Project not found")


@app.on_event("startup")
def startup_event() -> None:
    ensure_sfx_library()
    threading.Thread(target=ensure_default_backgrounds, daemon=True).start()


@app.get("/api/bg-categories")
def list_bg_categories() -> Dict[str, Any]:
    return {"categories": BG_CATEGORIES}


_SETTINGS_FILE = WORKSPACE_DIR / "settings.json"


def _load_settings() -> Dict[str, Any]:
    if _SETTINGS_FILE.exists():
        try:
            return json.loads(_SETTINGS_FILE.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def _save_settings(data: Dict[str, Any]) -> None:
    existing = _load_settings()
    existing.update(data)
    _SETTINGS_FILE.write_text(json.dumps(existing, indent=2), encoding="utf-8")


@app.get("/api/health")
def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.get("/api/settings")
def get_settings() -> Dict[str, Any]:
    s = _load_settings()
    return {
        "api_key": s.get("api_key", ""),
        "connected_model": s.get("connected_model", ""),
    }


@app.post("/api/test-key")
def test_key(api_key: str = Form(...)) -> Dict[str, Any]:
    cleaned = api_key.strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="Gemini API key is required.")
    try:
        res = test_gemini_connection(cleaned)
        _save_settings({"api_key": cleaned, "connected_model": res.get("model", "")})
        return res
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


def _run_analysis_pipeline(
    project_id: str,
    api_key: str,
    style_hint: str,
    sinhala_font: str,
    enhance_mode: str,
    script_text: str,
    edit_style: str,
    bg_category: str,
    base_url: str,
    raw_audio_path: Optional[Path],
    raw_clip_paths: List[Path],
) -> None:
    proj_dir = WORKSPACE_DIR / project_id
    raw_dir = proj_dir / "raw"
    media_dir = proj_dir / "media"
    frames_dir = proj_dir / "keyframes"

    try:
        clips_meta: List[Dict[str, Any]] = []
        audio_duration: float = 0.0
        is_silent_video = False

        # If Option 3 / Option 4 with no raw video clips uploaded, prepare default categorized background clips
        if len(raw_clip_paths) == 0:
            _set_status(project_id, "processing", 15, "Preparing default animated background videos...")
            bg_lib = ensure_default_backgrounds()
            if edit_style == "option4" and bg_category == "auto":
                chosen_cat = "hastha_rahas"
            else:
                chosen_cat = bg_category if bg_category in bg_lib else infer_bg_category(script_text or style_hint)
            ordered_cats = [chosen_cat] + [c for c in BG_CATEGORIES if c != chosen_cat]
            for i, cat in enumerate(ordered_cats[:3]):
                src_bg = bg_lib[cat]
                norm_name = f"clip_{i}.mp4"
                norm_path = media_dir / norm_name
                shutil.copy2(src_bg, norm_path)
                clips_meta.append({
                    "clip_index": i,
                    "filename": f"bg_{cat}.mp4",
                    "norm_filename": norm_name,
                    "norm_path": norm_path,
                    "analysis": {
                        "duration": 6.0,
                        "width": 540,
                        "height": 960,
                        "fps": 30.0,
                        "has_face": False,
                        "face_coverage": 0.0,
                        "avg_face_center": {"x": 0.5, "y": 0.45},
                        "avg_face_scale": 0.0,
                        "sharpness_score": 100.0,
                        "track": [],
                    },
                    "keyframes": [],
                })
        else:
            _set_status(project_id, "processing", 10, "Measuring audio, enhancing quality & normalizing clips...")
            total_clips = max(1, len(raw_clip_paths))
            for i, src_path in enumerate(raw_clip_paths):
                pct = 15 + int((i / total_clips) * 25)
                _set_status(project_id, "processing", pct, f"Enhancing & analyzing faces in clip {i + 1}/{total_clips}...")
                norm_name = f"clip_{i}.mp4"
                norm_path = media_dir / norm_name
                normalize_video_clip(src_path, norm_path, enhance_mode=enhance_mode)

                analysis = analyze_clip(norm_path, sample_fps=2.0)
                keyframes = extract_key_frames(norm_path, frames_dir, f"clip_{i}", num_frames=2)
                clips_meta.append({
                    "clip_index": i,
                    "filename": src_path.name,
                    "norm_filename": norm_name,
                    "norm_path": norm_path,
                    "analysis": analysis,
                    "keyframes": keyframes,
                })

        # Determine audio source
        if raw_audio_path is None and len(raw_clip_paths) > 0:
            extracted_wav = raw_dir / "extracted_audio.wav"
            found_audio = False
            for src_path in raw_clip_paths:
                if extract_audio_from_video(src_path, extracted_wav):
                    found_audio = True
                    break
            if found_audio:
                raw_audio_path = extracted_wav
            else:
                is_silent_video = True
                total_clip_dur = min(45.0, max(3.0, sum(c["analysis"]["duration"] for c in clips_meta)))
                raw_audio_path = create_silent_wav(raw_dir / "silent_audio.wav", total_clip_dur)

        _set_status(project_id, "processing", 48, "Gemini AI transcribing & designing kinetic subtitles...")
        if raw_audio_path is not None:
            audio_duration = get_media_duration(raw_audio_path)
            if is_silent_video:
                audio_plan = analyze_silent_clips_with_gemini(
                    api_key=api_key,
                    clips_info=clips_meta,
                    total_duration=audio_duration,
                    style_hint=style_hint,
                )
            else:
                ai_audio_path = raw_dir / "ai_audio.mp3"
                try:
                    create_lightweight_audio_for_ai(raw_audio_path, ai_audio_path)
                except Exception:
                    ai_audio_path = raw_audio_path
                audio_plan = analyze_audio_with_gemini(
                    api_key=api_key,
                    audio_path=ai_audio_path,
                    audio_duration=audio_duration,
                    style_hint=style_hint,
                    script_text=script_text,
                    edit_style=edit_style,
                )
        else:
            # Text-only Option 3 mode (no audio and no video uploaded)
            audio_plan = analyze_text_only_with_gemini(
                api_key=api_key,
                script_text=script_text,
                style_hint=style_hint,
                edit_style=edit_style,
            )
            segs = audio_plan.get("segments") or []
            audio_duration = max(4.0, float(segs[-1]["end"]) if segs else 8.0)
            raw_audio_path = create_silent_wav(raw_dir / "silent_audio.wav", audio_duration)

        # If bg_category is auto in Option 3 (or Option 4), re-pick primary default clip based on transcribed text
        if len(raw_clip_paths) == 0 and bg_category == "auto" and edit_style != "option4":
            full_spoken = " ".join(s.get("text", "") for s in audio_plan.get("segments", []))
            detected_cat = infer_bg_category(f"{script_text} {full_spoken} {style_hint}")
            bg_lib = ensure_default_backgrounds()
            if detected_cat in bg_lib:
                shutil.copy2(bg_lib[detected_cat], media_dir / "clip_0.mp4")
                clips_meta[0]["filename"] = f"bg_{detected_cat}.mp4"

        _set_status(project_id, "processing", 66, "Gemini AI selecting best footage, face tracking & slow-mo/speed-up...")
        enriched_segments = select_best_clips_with_gemini(
            api_key=api_key,
            clips_info=clips_meta,
            segments=audio_plan["segments"],
        )

        _set_status(project_id, "processing", 78, "Generating AI background & icon visuals with Gemini...")
        enriched_segments = generate_scene_images_with_gemini(
            api_key=api_key,
            segments=enriched_segments,
            media_dir=media_dir,
            project_id=project_id,
            base_url=base_url,
            max_images=5,
        )

        _set_status(project_id, "processing", 90, "Mixing subtle SFX & building timeline...")
        build_project_timeline(
            project_id=project_id,
            project_dir=proj_dir,
            base_url=base_url,
            raw_audio_path=raw_audio_path,
            audio_duration=audio_duration,
            language_detected=audio_plan.get("language_detected", "si-en"),
            segments=enriched_segments,
            clips_meta=clips_meta,
            sinhala_font=sinhala_font,
        )

        _set_status(project_id, "ready", 100, "AI edit ready! Preview or render your final video.")
    except Exception as exc:
        _set_status(project_id, "error", 0, "Analysis failed", error=str(exc))


@app.post("/api/analyze")
async def analyze_project(
    request: Request,
    api_key: str = Form(...),
    style_hint: str = Form("Viral Sinhala/English kinetic reel with face zoom, top headers & subtle SFX"),
    sinhala_font: str = Form("gemunu"),
    enhance_mode: str = Form("vibrant"),
    script_text: str = Form(""),
    edit_style: str = Form("option1"),
    bg_category: str = Form("auto"),
    audio: Optional[UploadFile] = File(None),
    clips: List[UploadFile] = File(default=[]),
) -> Dict[str, Any]:
    if not api_key.strip():
        raise HTTPException(status_code=400, detail="Gemini API key is required.")
    has_audio = audio is not None and bool(audio.filename)
    has_clips = len(clips) > 0 and any(bool(c.filename) for c in clips)
    if not has_clips and not has_audio and not script_text.strip():
        raise HTTPException(status_code=400, detail="Please upload video clips, OR provide audio/script text for Option 3.")

    project_id = uuid.uuid4().hex[:10]
    proj_dir = WORKSPACE_DIR / project_id
    raw_dir = proj_dir / "raw"
    media_dir = proj_dir / "media"
    raw_dir.mkdir(parents=True, exist_ok=True)
    media_dir.mkdir(parents=True, exist_ok=True)

    raw_audio_path: Optional[Path] = None
    if audio is not None and audio.filename:
        audio_ext = Path(audio.filename).suffix or ".mp3"
        raw_audio_path = raw_dir / f"audio{audio_ext}"
        with raw_audio_path.open("wb") as f:
            shutil.copyfileobj(audio.file, f)

    raw_clip_paths: List[Path] = []
    for idx, clip in enumerate(clips):
        if not clip.filename:
            continue
        ext = Path(clip.filename or f"clip_{idx}.mp4").suffix or ".mp4"
        safe_name = f"raw_{idx}{ext}"
        dst = raw_dir / safe_name
        with dst.open("wb") as f:
            shutil.copyfileobj(clip.file, f)
        raw_clip_paths.append(dst)

    base_url = str(request.base_url).rstrip("/")
    _set_status(project_id, "processing", 5, "Files uploaded. Starting AI pipeline...")

    thread = threading.Thread(
        target=_run_analysis_pipeline,
        args=(project_id, api_key.strip(), style_hint, sinhala_font, enhance_mode, script_text, edit_style, bg_category, base_url, raw_audio_path, raw_clip_paths),
        daemon=True,
    )
    thread.start()

    return {"project_id": project_id, "status": "processing"}


@app.get("/api/projects")
def list_projects() -> List[Dict[str, Any]]:
    projects: List[Dict[str, Any]] = []
    if not WORKSPACE_DIR.exists():
        return projects
    for pdir in WORKSPACE_DIR.iterdir():
        if not pdir.is_dir():
            continue
        tl_path = pdir / "timeline.json"
        if not tl_path.exists():
            continue
        try:
            tl = json.loads(tl_path.read_text(encoding="utf-8"))
            projects.append({
                "project_id": pdir.name,
                "project_name": tl.get("project_name") or f"Project {pdir.name[:6]}",
                "duration_sec": tl.get("duration_sec", 0),
                "segment_count": len(tl.get("segments") or []),
                "updated_at": tl.get("updated_at") or int(tl_path.stat().st_mtime),
                "has_rendered": (pdir / "final_reel.mp4").exists(),
            })
        except Exception:
            continue
    projects.sort(key=lambda x: x.get("updated_at", 0), reverse=True)
    return projects


@app.get("/api/projects/{project_id}/status")
def project_status(project_id: str) -> Dict[str, Any]:
    return _get_status(project_id)


@app.get("/api/projects/{project_id}/timeline")
def get_timeline(project_id: str) -> Dict[str, Any]:
    tl_path = WORKSPACE_DIR / project_id / "timeline.json"
    if not tl_path.exists():
        raise HTTPException(status_code=404, detail="Timeline not ready yet")
    return json.loads(tl_path.read_text(encoding="utf-8"))


@app.put("/api/projects/{project_id}/timeline")
def update_timeline(project_id: str, timeline: Dict[str, Any]) -> Dict[str, Any]:
    proj_dir = WORKSPACE_DIR / project_id
    tl_path = proj_dir / "timeline.json"
    if not tl_path.exists():
        raise HTTPException(status_code=404, detail="Project not found")
    timeline["updated_at"] = int(time.time())

    # Re-mix SFX/ASMR events onto audio if raw audio exists
    raw_dir = proj_dir / "raw"
    media_dir = proj_dir / "media"
    raw_candidates = list(raw_dir.glob("audio.*")) + list(raw_dir.glob("extracted_audio.*")) + list(raw_dir.glob("silent_audio.*"))
    if raw_candidates:
        try:
            sfx_events = build_sfx_events(timeline.get("segments") or [])
            timeline["sfx_events"] = sfx_events
            mixed_wav = media_dir / "mixed_audio.wav"
            mix_audio_with_sfx(raw_candidates[0], sfx_events, mixed_wav, float(timeline.get("duration_sec", 10.0)))
            mixed_mp3 = media_dir / "mixed_audio.mp3"
            subprocess.run(
                ["ffmpeg", "-y", "-i", str(mixed_wav), "-c:a", "libmp3lame", "-q:a", "2", str(mixed_mp3)],
                check=True,
                capture_output=True,
            )
        except Exception:
            pass

    tl_path.write_text(json.dumps(timeline, ensure_ascii=False, indent=2), encoding="utf-8")
    return {"status": "saved", "updated_at": timeline["updated_at"]}


@app.post("/api/projects/{project_id}/segments/{seg_id}/generate-image")
def generate_segment_image(
    request: Request,
    project_id: str,
    seg_id: int,
    prompt: str = Form(...),
    api_key: str = Form(""),
) -> Dict[str, Any]:
    proj_dir = WORKSPACE_DIR / project_id
    tl_path = proj_dir / "timeline.json"
    if not tl_path.exists():
        raise HTTPException(status_code=404, detail="Project not found")

    key = api_key.strip() or _load_settings().get("api_key", "")
    if not key:
        raise HTTPException(status_code=400, detail="Gemini API key is required.")

    media_dir = proj_dir / "media"
    media_dir.mkdir(parents=True, exist_ok=True)
    fname = f"gen_img_{seg_id}_{int(time.time())}.png"
    out_path = media_dir / fname
    ok = generate_single_image_with_gemini(key, prompt.strip(), out_path)
    if not ok:
        raise HTTPException(status_code=502, detail="Gemini image generation did not return an image for this prompt/key.")

    base_url = str(request.base_url).rstrip("/")
    img_url = f"{base_url}/api/projects/{project_id}/media/{fname}"
    return {"bg_image_url": img_url}


def _run_render_job(project_id: str) -> None:
    proj_dir = WORKSPACE_DIR / project_id
    tl_path = proj_dir / "timeline.json"
    out_mp4 = proj_dir / "final_reel.mp4"

    try:
        _set_status(project_id, "rendering", 10, "Preparing safe-mode Remotion render...")
        remotion_bin = FRONTEND_DIR / "node_modules" / ".bin" / "remotion.cmd"
        exe = str(remotion_bin) if remotion_bin.exists() else "npx.cmd"
        cmd = (
            [exe]
            if remotion_bin.exists()
            else [exe, "remotion"]
        ) + [
            "render",
            "src/remotion/index.ts",
            "AutoReel",
            str(out_mp4),
            f"--props={str(tl_path)}",
            "--gl=swiftshader",
            "--concurrency=1",
            "--offthreadvideo-cache-size-in-bytes=67108864",
            "--timeout=180000",
            "--overwrite",
        ]
        creation_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)
        proc = subprocess.Popen(
            cmd,
            cwd=str(FRONTEND_DIR),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            creationflags=creation_flags,
        )
        tail_lines: List[str] = []
        assert proc.stdout is not None
        for line in proc.stdout:
            clean = line.strip()
            if not clean:
                continue
            tail_lines.append(clean)
            if len(tail_lines) > 25:
                tail_lines.pop(0)
            if "Bundling" in clean:
                _set_status(project_id, "rendering", 14, "Bundling animations & fonts...")
            elif "Rendered " in clean:
                # Parse e.g. "Rendered 120/900"
                try:
                    part = clean.split("Rendered ", 1)[1].split()[0].rstrip(",")
                    cur, tot = part.split("/")
                    pct = 18 + int((int(cur) / max(1, int(tot))) * 68)
                    _set_status(project_id, "rendering", min(86, pct), f"Rendering frames ({cur}/{tot})...")
                except Exception:
                    pass
            elif "Encoded " in clean:
                _set_status(project_id, "rendering", 92, "Encoding final MP4...")

        rc = proc.wait()
        if rc != 0:
            raise RuntimeError("\n".join(tail_lines[-10:]) or f"Remotion exited with code {rc}")

        _set_status(project_id, "rendered", 100, "Final MP4 rendered successfully!")
    except Exception as exc:
        _set_status(project_id, "error", 0, "Render failed", error=str(exc))


@app.post("/api/projects/{project_id}/render")
def start_render(project_id: str) -> Dict[str, Any]:
    tl_path = WORKSPACE_DIR / project_id / "timeline.json"
    if not tl_path.exists():
        raise HTTPException(status_code=404, detail="Timeline not found")

    _set_status(project_id, "rendering", 5, "Starting Remotion MP4 render...")
    thread = threading.Thread(target=_run_render_job, args=(project_id,), daemon=True)
    thread.start()
    return {"status": "rendering"}


@app.get("/api/projects/{project_id}/media/{filename}")
def get_project_media(project_id: str, filename: str) -> FileResponse:
    media_path = (WORKSPACE_DIR / project_id / "media" / filename).resolve()
    allowed_root = (WORKSPACE_DIR / project_id / "media").resolve()
    if not str(media_path).startswith(str(allowed_root)) or not media_path.exists():
        raise HTTPException(status_code=404, detail="Media file not found")
    return FileResponse(media_path)


@app.get("/api/projects/{project_id}/download")
def download_final_video(project_id: str) -> FileResponse:
    out_mp4 = WORKSPACE_DIR / project_id / "final_reel.mp4"
    if not out_mp4.exists():
        raise HTTPException(status_code=404, detail="Rendered video not found")
    return FileResponse(
        out_mp4,
        media_type="video/mp4",
        filename=f"CLIPZO_{project_id}.mp4",
    )


@app.post("/api/projects/{project_id}/export-downloads")
def export_to_downloads(project_id: str) -> Dict[str, Any]:
    out_mp4 = WORKSPACE_DIR / project_id / "final_reel.mp4"
    if not out_mp4.exists():
        raise HTTPException(status_code=404, detail="Rendered video not found")
    downloads_dir = Path.home() / "Downloads"
    downloads_dir.mkdir(parents=True, exist_ok=True)
    dest = downloads_dir / f"CLIPZO_{project_id}.mp4"
    shutil.copy2(out_mp4, dest)
    return {"saved": True, "path": str(dest)}


# Serve built frontend if present
dist_dir = FRONTEND_DIR / "dist"
if dist_dir.exists():
    app.mount("/", StaticFiles(directory=str(dist_dir), html=True), name="frontend")
