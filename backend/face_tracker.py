from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import cv2
import numpy as np

from .config import BASE_DIR


_YUNET_MODEL = BASE_DIR / "assets" / "models" / "face_detection_yunet_2023mar.onnx"


def _create_detector(width: int, height: int):
    if _YUNET_MODEL.exists() and hasattr(cv2, "FaceDetectorYN"):
        return ("yunet", cv2.FaceDetectorYN.create(str(_YUNET_MODEL), "", (width, height), 0.72, 0.3, 5000))
    if hasattr(cv2, "CascadeClassifier"):
        return ("haar", cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml"))
    return ("none", None)


def _detect_largest_face(detector_tuple, bgr_frame: np.ndarray) -> Optional[Tuple[int, int, int, int]]:
    kind, det = detector_tuple
    if det is None:
        return None
    if kind == "yunet":
        h, w = bgr_frame.shape[:2]
        det.setInputSize((w, h))
        _, faces = det.detect(bgr_frame)
        if faces is None or len(faces) == 0:
            return None
        # YuNet returns [x, y, w, h, ...landmarks..., score]
        best = max(faces, key=lambda f: float(f[2]) * float(f[3]))
        return int(best[0]), int(best[1]), int(best[2]), int(best[3])

    gray = cv2.equalizeHist(cv2.cvtColor(bgr_frame, cv2.COLOR_BGR2GRAY))
    faces = det.detectMultiScale(gray, scaleFactor=1.15, minNeighbors=5, minSize=(36, 36))
    if len(faces) == 0:
        return None
    best = max(faces, key=lambda b: int(b[2]) * int(b[3]))
    return int(best[0]), int(best[1]), int(best[2]), int(best[3])


def analyze_clip(clip_path: Path, sample_fps: float = 2.0) -> Dict[str, Any]:
    """Analyze a video clip for duration, sharpness, and face tracking coordinates."""
    cap = cv2.VideoCapture(str(clip_path))
    if not cap.isOpened():
        raise RuntimeError(f"Could not open video clip: {clip_path}")

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 1080)
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 1920)
    duration = frame_count / fps if fps > 0 and frame_count > 0 else 0.0

    step = max(1, int(round(fps / sample_fps)))
    samples: List[Dict[str, Any]] = []
    sharpness_vals: List[float] = []
    detector = None

    idx = 0
    while True:
        ret, frame = cap.read()
        if not ret:
            break
        if idx % step == 0:
            t = idx / fps
            # Resize for fast detection while preserving aspect ratio (low-RAM)
            target_w = 320
            scale = target_w / max(1, frame.shape[1])
            small = cv2.resize(
                frame,
                (target_w, max(1, int(frame.shape[0] * scale))),
                interpolation=cv2.INTER_AREA,
            )
            if detector is None:
                detector = _create_detector(small.shape[1], small.shape[0])

            gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)

            # Sharpness via Laplacian variance
            lap_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
            sharpness_vals.append(lap_var)

            face = _detect_largest_face(detector, small)
            if face is not None:
                fx, fy, fw, fh = face
                sh, sw = gray.shape[:2]
                cx = (fx + fw * 0.5) / sw
                cy = (fy + fh * 0.45) / sh  # slightly above geometric center for eyes
                fh_ratio = fh / sh
                samples.append({
                    "t": round(t, 3),
                    "has_face": True,
                    "cx": round(float(cx), 4),
                    "cy": round(float(cy), 4),
                    "fh_ratio": round(float(fh_ratio), 4),
                })
            else:
                samples.append({
                    "t": round(t, 3),
                    "has_face": False,
                    "cx": 0.5,
                    "cy": 0.42,
                    "fh_ratio": 0.0,
                })
        idx += 1

    cap.release()

    if duration <= 0 and samples:
        duration = samples[-1]["t"] + (1.0 / sample_fps)

    face_samples = [s for s in samples if s["has_face"]]
    has_face = len(face_samples) >= max(1, int(len(samples) * 0.2))

    if face_samples:
        avg_cx = float(np.median([s["cx"] for s in face_samples]))
        avg_cy = float(np.median([s["cy"] for s in face_samples]))
        avg_fh = float(np.median([s["fh_ratio"] for s in face_samples]))
    else:
        avg_cx, avg_cy, avg_fh = 0.5, 0.42, 0.0

    # Smooth face trajectory with EMA
    smoothed: List[Dict[str, Any]] = []
    cur_x, cur_y = avg_cx, avg_cy
    alpha = 0.35
    for s in samples:
        if s["has_face"]:
            cur_x = alpha * s["cx"] + (1 - alpha) * cur_x
            cur_y = alpha * s["cy"] + (1 - alpha) * cur_y
        smoothed.append({
            "t": s["t"],
            "cx": round(cur_x, 4),
            "cy": round(cur_y, 4),
            "has_face": s["has_face"],
        })

    return {
        "duration": round(duration, 3),
        "width": width,
        "height": height,
        "fps": round(fps, 2),
        "has_face": has_face,
        "face_coverage": round(len(face_samples) / max(1, len(samples)), 3),
        "avg_face_center": {"x": round(avg_cx, 4), "y": round(avg_cy, 4)},
        "avg_face_scale": round(avg_fh, 4),
        "sharpness_score": round(float(np.mean(sharpness_vals)) if sharpness_vals else 0.0, 2),
        "track": smoothed,
    }


def extract_key_frames(
    clip_path: Path, out_dir: Path, prefix: str, num_frames: int = 2
) -> List[Dict[str, Any]]:
    """Extract evenly spaced JPEG thumbnails from a clip for fast Gemini vision analysis."""
    out_dir.mkdir(parents=True, exist_ok=True)
    cap = cv2.VideoCapture(str(clip_path))
    if not cap.isOpened():
        return []

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    duration = total / fps if fps > 0 and total > 0 else 1.0

    extracted: List[Dict[str, Any]] = []
    for i in range(num_frames):
        frac = (i + 0.5) / num_frames
        frame_idx = min(max(0, int(total * frac)), max(0, total - 1))
        cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
        ret, frame = cap.read()
        if not ret:
            continue
        # Resize to 360px wide for fast API upload on slow connections
        scale = 360.0 / max(1, frame.shape[1])
        resized = cv2.resize(
            frame,
            (360, max(1, int(frame.shape[0] * scale))),
            interpolation=cv2.INTER_AREA,
        )
        out_path = out_dir / f"{prefix}_f{i}.jpg"
        cv2.imwrite(str(out_path), resized, [cv2.IMWRITE_JPEG_QUALITY, 75])
        extracted.append({
            "time": round(frac * duration, 2),
            "path": out_path,
        })

    cap.release()
    return extracted
