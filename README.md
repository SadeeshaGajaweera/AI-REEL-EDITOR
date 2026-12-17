# AI Auto Reel Editor (Local Studio)

An automated 9:16 short-form video editor inspired by viral Sinhala/English kinetic reels.

## Features
- **Gemini AI Audio Transcription & Director**: Transcribes Sinhala, English, and mixed Singlish audio with timestamps, emphasis highlights, and layout styles (`hero_behind`, `kinetic_pop`, `glass_pill`, `motion_card`, `broll_float`).
- **AI Best Footage Selection**: Analyzes keyframes from all uploaded video clips and matches the sharpest, most relevant moments to each audio segment.
- **OpenCV Face Recognition & Motion Tracking**: Detects faces in talking-head clips and applies smooth face-centered zoom-in, zoom-out, and pan movements.
- **Procedural SFX Mixer**: Bundles `whoosh`, `pop`, `boom`, `riser`, `click`, and `chime` sound effects and mixes them onto your audio track with FFmpeg.
- **Live Preview & MP4 Export**: Preview in real time with Remotion Player, tweak any subtitle/style/clip, and render a 1080x1920 30fps MP4 locally.

## Run Locally
Double-click `start_app.bat` or run:
```powershell
.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```
Then open `http://127.0.0.1:8000` in your browser.
