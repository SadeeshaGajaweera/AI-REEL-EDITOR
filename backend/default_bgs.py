import math
import subprocess
from pathlib import Path
from typing import Dict, List

import cv2
import numpy as np

from .config import ASSETS_BG_DIR, VIDEO_FPS

BG_CATEGORIES = [
    "hastha_rahas",
    "astrology",
    "business",
    "nature",
    "tech",
    "motivation",
    "calm",
]

_BG_WIDTH = 540
_BG_HEIGHT = 960
_BG_DURATION_SEC = 6.0


def _encode_frames_to_mp4(frames: List[np.ndarray], out_path: Path) -> None:
    temp_avi = out_path.with_suffix(".avi")
    fourcc = cv2.VideoWriter_fourcc(*"MJPG")
    writer = cv2.VideoWriter(str(temp_avi), fourcc, VIDEO_FPS, (_BG_WIDTH, _BG_HEIGHT))
    for f in frames:
        writer.write(f)
    writer.release()

    subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(temp_avi),
            "-c:v", "libx264", "-preset", "ultrafast", "-crf", "22",
            "-pix_fmt", "yuv420p", "-g", str(VIDEO_FPS), "-movflags", "+faststart",
            str(out_path),
        ],
        check=True,
        capture_output=True,
    )
    temp_avi.unlink(missing_ok=True)


def _render_astrology_frames(n_frames: int) -> List[np.ndarray]:
    rng = np.random.default_rng(101)
    stars = [(int(rng.integers(0, _BG_WIDTH)), int(rng.integers(0, _BG_HEIGHT)), float(rng.uniform(0.5, 2.2)), float(rng.uniform(0, 6.28))) for _ in range(110)]
    y_grid = np.linspace(0, 1, _BG_HEIGHT, dtype=np.float32)[:, None]
    x_grid = np.linspace(0, 1, _BG_WIDTH, dtype=np.float32)[None, :]
    # Deep cosmic nebula base (BGR)
    base = np.zeros((_BG_HEIGHT, _BG_WIDTH, 3), dtype=np.float32)
    base[:, :, 0] = 38 + 42 * np.sin(y_grid * math.pi)
    base[:, :, 1] = 10 + 20 * np.exp(-((x_grid - 0.5) ** 2 + (y_grid - 0.42) ** 2) * 5.0)
    base[:, :, 2] = 28 + 38 * np.exp(-((x_grid - 0.45) ** 2 + (y_grid - 0.38) ** 2) * 4.5)
    base_u8 = np.clip(base, 0, 255).astype(np.uint8)

    frames: List[np.ndarray] = []
    cx, cy = _BG_WIDTH // 2, int(_BG_HEIGHT * 0.42)
    for i in range(n_frames):
        t = (i / n_frames) * 2 * math.pi
        frame = base_u8.copy()
        # Twinkling stars
        for sx, sy, sr, ph in stars:
            tw = 0.55 + 0.45 * math.sin(t * 2 + ph)
            val = int(225 * tw)
            cv2.circle(frame, (sx, sy), max(1, int(sr)), (val, val, int(val * 0.9)), -1, cv2.LINE_AA)
        # Zodiac / planetary orbit rings
        for rx, ry, ang in [(190, 72, -16), (135, 52, 12), (245, 92, -6)]:
            cv2.ellipse(frame, (cx, cy), (rx, ry), ang, 0, 360, (120, 175, 225), 1, cv2.LINE_AA)
        # Central glowing planet (Saturn-like)
        cv2.circle(frame, (cx, cy), 68, (55, 130, 235), -1, cv2.LINE_AA)
        cv2.circle(frame, (cx - 18, cy - 18), 44, (90, 175, 255), -1, cv2.LINE_AA)
        cv2.ellipse(frame, (cx, cy), (128, 30), -18, 0, 360, (170, 220, 255), 4, cv2.LINE_AA)
        # Orbiting moons
        mx1 = int(cx + 190 * math.cos(t))
        my1 = int(cy + 72 * math.sin(t))
        cv2.circle(frame, (mx1, my1), 13, (255, 210, 110), -1, cv2.LINE_AA)
        mx2 = int(cx + 135 * math.cos(-t + 1.5))
        my2 = int(cy + 52 * math.sin(-t + 1.5))
        cv2.circle(frame, (mx2, my2), 9, (190, 130, 255), -1, cv2.LINE_AA)
        frames.append(frame)
    return frames


def _render_business_frames(n_frames: int) -> List[np.ndarray]:
    rng = np.random.default_rng(202)
    particles = [(int(rng.integers(20, _BG_WIDTH - 20)), int(rng.integers(0, _BG_HEIGHT)), float(rng.uniform(0.5, 2.0))) for _ in range(45)]
    frames: List[np.ndarray] = []
    for i in range(n_frames):
        p = i / n_frames
        frame = np.full((_BG_HEIGHT, _BG_WIDTH, 3), (26, 18, 12), dtype=np.uint8)
        # Perspective grid lines
        for gx in range(0, _BG_WIDTH, 54):
            cv2.line(frame, (gx, 0), (gx, _BG_HEIGHT), (45, 36, 26), 1)
        for gy in range(0, _BG_HEIGHT, 64):
            y_off = int((gy + p * 64) % _BG_HEIGHT)
            cv2.line(frame, (0, y_off), (_BG_WIDTH, y_off), (45, 36, 26), 1)
        # Rising financial bars
        for b in range(7):
            bx = 48 + b * 68
            bh = int(140 + 180 * (0.5 + 0.5 * math.sin(p * 2 * math.pi + b * 0.7)) + b * 24)
            by = _BG_HEIGHT - 180 - bh
            cv2.rectangle(frame, (bx, by), (bx + 38, _BG_HEIGHT - 180), (40, 165, 95), -1)
            cv2.rectangle(frame, (bx, by), (bx + 38, by + 10), (90, 240, 160), -1)
        # Rising gold particles
        for px, py, sp in particles:
            ny = int((py - p * _BG_HEIGHT * sp) % _BG_HEIGHT)
            cv2.circle(frame, (px, ny), 3, (60, 200, 255), -1, cv2.LINE_AA)
        frames.append(frame)
    return frames


def _render_nature_frames(n_frames: int) -> List[np.ndarray]:
    y_grid = np.linspace(0, 1, _BG_HEIGHT, dtype=np.float32)[:, None]
    base = np.zeros((_BG_HEIGHT, _BG_WIDTH, 3), dtype=np.float32)
    base[:, :, 0] = 65 * (1 - y_grid) + 25 * y_grid
    base[:, :, 1] = 115 * (1 - y_grid) + 65 * y_grid
    base[:, :, 2] = 40 * (1 - y_grid) + 20 * y_grid
    base_u8 = np.clip(base, 0, 255).astype(np.uint8)
    frames: List[np.ndarray] = []
    for i in range(n_frames):
        t = (i / n_frames) * 2 * math.pi
        frame = base_u8.copy()
        # Golden sun glow
        sx = int(_BG_WIDTH * 0.5 + 30 * math.sin(t))
        sy = int(_BG_HEIGHT * 0.28)
        cv2.circle(frame, (sx, sy), 95, (110, 215, 255), -1, cv2.LINE_AA)
        cv2.circle(frame, (sx, sy), 52, (180, 245, 255), -1, cv2.LINE_AA)
        # Rolling mountain silhouettes
        for layer, (col, amp, y0) in enumerate([((28, 72, 34), 38, 620), ((18, 52, 22), 28, 730)]):
            pts = [(0, _BG_HEIGHT)]
            for x in range(0, _BG_WIDTH + 20, 20):
                yy = int(y0 + amp * math.sin(x * 0.014 + t + layer))
                pts.append((x, yy))
            pts.append((_BG_WIDTH, _BG_HEIGHT))
            cv2.fillPoly(frame, [np.array(pts, np.int32)], col)
        frames.append(frame)
    return frames


def _render_tech_frames(n_frames: int) -> List[np.ndarray]:
    frames: List[np.ndarray] = []
    for i in range(n_frames):
        t = (i / n_frames) * 2 * math.pi
        frame = np.full((_BG_HEIGHT, _BG_WIDTH, 3), (22, 12, 10), dtype=np.uint8)
        for r in range(6):
            rad = int(((i * 6 + r * 70) % 420) + 20)
            alpha_c = max(35, 220 - rad // 2)
            cv2.circle(frame, (_BG_WIDTH // 2, _BG_HEIGHT // 2), rad, (alpha_c, int(alpha_c * 0.8), 20), 2, cv2.LINE_AA)
        for k in range(10):
            y = int((k * 96 + (i * 8)) % _BG_HEIGHT)
            cv2.line(frame, (0, y), (_BG_WIDTH, y), (90, 65, 20), 1)
        frames.append(frame)
    return frames


def _render_motivation_frames(n_frames: int) -> List[np.ndarray]:
    rng = np.random.default_rng(303)
    embers = [(int(rng.integers(0, _BG_WIDTH)), int(rng.integers(0, _BG_HEIGHT)), int(rng.integers(2, 5))) for _ in range(55)]
    frames: List[np.ndarray] = []
    for i in range(n_frames):
        p = i / n_frames
        frame = np.full((_BG_HEIGHT, _BG_WIDTH, 3), (14, 14, 24), dtype=np.uint8)
        cv2.circle(frame, (_BG_WIDTH // 2, int(_BG_HEIGHT * 0.4)), 210, (18, 42, 95), -1, cv2.LINE_AA)
        for ex, ey, er in embers:
            ny = int((ey - p * _BG_HEIGHT) % _BG_HEIGHT)
            nx = int((ex + 18 * math.sin(p * 2 * math.pi + ey * 0.05)) % _BG_WIDTH)
            cv2.circle(frame, (nx, ny), er, (35, 130, 255), -1, cv2.LINE_AA)
        frames.append(frame)
    return frames


def _render_calm_frames(n_frames: int) -> List[np.ndarray]:
    frames: List[np.ndarray] = []
    for i in range(n_frames):
        t = (i / n_frames) * 2 * math.pi
        frame = np.full((_BG_HEIGHT, _BG_WIDTH, 3), (28, 22, 16), dtype=np.uint8)
        for w, col in enumerate([(135, 105, 45), (165, 135, 70), (110, 160, 120)]):
            pts = [(0, _BG_HEIGHT)]
            for x in range(0, _BG_WIDTH + 20, 20):
                yy = int(380 + w * 130 + 48 * math.sin(x * 0.012 + t + w))
                pts.append((x, yy))
            pts.append((_BG_WIDTH, _BG_HEIGHT))
            cv2.fillPoly(frame, [np.array(pts, np.int32)], col)
        frames.append(frame)
    return frames


def _render_hastha_rahas_frames(n_frames: int) -> List[np.ndarray]:
    rng = np.random.default_rng(777)
    stars = [(int(rng.integers(0, _BG_WIDTH)), int(rng.integers(0, _BG_HEIGHT)), float(rng.uniform(0.6, 2.4)), float(rng.uniform(0, 6.28))) for _ in range(95)]
    y_grid = np.linspace(0, 1, _BG_HEIGHT, dtype=np.float32)[:, None]
    x_grid = np.linspace(0, 1, _BG_WIDTH, dtype=np.float32)[None, :]
    # Hastha Rahas Royal Mystic Maroon/Burgundy-Violet gradient (BGR)
    glow = np.exp(-((x_grid - 0.5) ** 2 + (y_grid - 0.45) ** 2) * 3.8)
    base = np.zeros((_BG_HEIGHT, _BG_WIDTH, 3), dtype=np.float32)
    base[:, :, 0] = 24 + 34 * glow  # B
    base[:, :, 1] = 6 + 12 * glow   # G
    base[:, :, 2] = 36 + 52 * glow  # R (rich maroon/burgundy)
    base_u8 = np.clip(base, 0, 255).astype(np.uint8)

    frames: List[np.ndarray] = []
    cx, cy = _BG_WIDTH // 2, int(_BG_HEIGHT * 0.48)
    for i in range(n_frames):
        t = (i / n_frames) * 2 * math.pi
        frame = base_u8.copy()
        # Subtle rotating zodiac rings in warm gold
        for rad in (135, 195, 255):
            cv2.circle(frame, (cx, cy), rad, (42, 78, 118), 1, cv2.LINE_AA)
        for k in range(12):
            ang = t * 0.25 + k * (math.pi / 6)
            x1 = int(cx + 135 * math.cos(ang))
            y1 = int(cy + 135 * math.sin(ang))
            x2 = int(cx + 255 * math.cos(ang))
            y2 = int(cy + 255 * math.sin(ang))
            cv2.line(frame, (x1, y1), (x2, y2), (38, 68, 102), 1, cv2.LINE_AA)
        # Twinkling golden dust particles
        for sx, sy, sr, ph in stars:
            tw = 0.45 + 0.55 * math.sin(t * 2 + ph)
            ny = int((sy - (i / n_frames) * 45) % _BG_HEIGHT)
            cv2.circle(frame, (sx, ny), max(1, int(sr)), (int(70 * tw), int(185 * tw), int(245 * tw)), -1, cv2.LINE_AA)
        frames.append(frame)
    return frames


def ensure_default_backgrounds() -> Dict[str, Path]:
    """Generate categorized looping 9:16 background MP4s if missing."""
    n_frames = int(_BG_DURATION_SEC * VIDEO_FPS)
    renderers = {
        "hastha_rahas": _render_hastha_rahas_frames,
        "astrology": _render_astrology_frames,
        "business": _render_business_frames,
        "nature": _render_nature_frames,
        "tech": _render_tech_frames,
        "motivation": _render_motivation_frames,
        "calm": _render_calm_frames,
    }
    out: Dict[str, Path] = {}
    for cat, fn in renderers.items():
        mp4_path = ASSETS_BG_DIR / f"{cat}.mp4"
        if not mp4_path.exists():
            frames = fn(n_frames)
            _encode_frames_to_mp4(frames, mp4_path)
        out[cat] = mp4_path
    return out


def infer_bg_category(text: str) -> str:
    low = text.lower()
    if any(k in low for k in ("astrology", "zodiac", "horoscope", "planet", "graha", "ලග්න", "ග්‍රහ", "නැකත්", "ජ්‍යොතිෂ", "තරු", "රාශි", "සෙනසුරු", "ගුරු")):
        return "astrology"
    if any(k in low for k in ("business", "money", "profit", "rupees", "රුපියල්", "ව්‍යාපාර", "සල්ලි", "ආදායම", "marketing", "sales")):
        return "business"
    if any(k in low for k in ("nature", "safari", "travel", "jungle", "forest", "mountain", "beach", "yala", "සංචාර", "පරිසර", "වනාන්තර")):
        return "nature"
    if any(k in low for k in ("ai", "tech", "code", "software", "app", "digital", "video edit", "youtube", "tiktok")):
        return "tech"
    if any(k in low for k in ("calm", "relax", "sleep", "meditate", "peace", "සැනසීම", "නිදහස")):
        return "calm"
    return "motivation"
