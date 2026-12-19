import math
import subprocess
import wave
from pathlib import Path
from typing import Dict, List
import numpy as np

from .config import ASSETS_SFX_DIR


def _write_wav(path: Path, samples: np.ndarray, sample_rate: int = 44100) -> None:
    samples = np.clip(samples, -1.0, 1.0)
    pcm = (samples * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm.tobytes())


def ensure_sfx_library() -> Dict[str, Path]:
    """Generate clean procedural SFX WAVs if missing and return a name -> Path map."""
    sr = 44100
    rng = np.random.default_rng(42)
    files: Dict[str, Path] = {}

    # 1. whoosh.wav (0.38s airy transition sweep)
    whoosh_path = ASSETS_SFX_DIR / "whoosh.wav"
    if not whoosh_path.exists():
        dur = 0.38
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        noise = rng.normal(0, 1, len(t))
        # Simple moving-average smoothing envelope for warm whoosh
        env = np.sin(math.pi * (t / dur)) ** 1.6
        # Modulate with low sine for body
        body = 0.35 * np.sin(2 * math.pi * (140 + 260 * (t / dur)) * t)
        kernel = np.ones(18) / 18.0
        smooth_noise = np.convolve(noise, kernel, mode="same")
        sig = (smooth_noise * 0.7 + body) * env * 0.8
        _write_wav(whoosh_path, sig, sr)
    files["whoosh"] = whoosh_path

    # 2. pop.wav (0.14s punchy bubble pop for text/badge appearances)
    pop_path = ASSETS_SFX_DIR / "pop.wav"
    if not pop_path.exists():
        dur = 0.14
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        freq = 520 * np.exp(-24 * t) + 140
        phase = 2 * math.pi * np.cumsum(freq) / sr
        env = np.exp(-26 * t) * (1 - np.exp(-400 * t))
        sig = np.sin(phase) * env * 0.85
        _write_wav(pop_path, sig, sr)
    files["pop"] = pop_path

    # 3. boom.wav (0.65s deep sub impact for hero numbers / titles)
    boom_path = ASSETS_SFX_DIR / "boom.wav"
    if not boom_path.exists():
        dur = 0.65
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        freq = 120 * np.exp(-8 * t) + 42
        phase = 2 * math.pi * np.cumsum(freq) / sr
        env = np.exp(-5.5 * t) * (1 - np.exp(-250 * t))
        click_noise = rng.normal(0, 0.25, len(t)) * np.exp(-45 * t)
        sig = (np.sin(phase) * 0.9 + click_noise) * env * 0.9
        _write_wav(boom_path, sig, sr)
    files["boom"] = boom_path

    # 4. riser.wav (0.6s upward sweep before reveal)
    riser_path = ASSETS_SFX_DIR / "riser.wav"
    if not riser_path.exists():
        dur = 0.60
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        freq = 180 + 950 * ((t / dur) ** 2)
        phase = 2 * math.pi * np.cumsum(freq) / sr
        env = (t / dur) ** 1.5 * np.exp(-4 * np.maximum(0, t - 0.52))
        noise = rng.normal(0, 0.2, len(t)) * (t / dur)
        sig = (np.sin(phase) * 0.5 + noise) * env * 0.7
        _write_wav(riser_path, sig, sr)
    files["riser"] = riser_path

    # 5. click.wav (0.06s crisp caption tick)
    click_path = ASSETS_SFX_DIR / "click.wav"
    if not click_path.exists():
        dur = 0.06
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        env = np.exp(-85 * t)
        sig = (np.sin(2 * math.pi * 1600 * t) * 0.6 + np.sin(2 * math.pi * 3100 * t) * 0.3) * env * 0.65
        _write_wav(click_path, sig, sr)
    files["click"] = click_path

    # 6. chime.wav (0.45s bright glassmorphic card reveal)
    chime_path = ASSETS_SFX_DIR / "chime.wav"
    if not chime_path.exists():
        dur = 0.45
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        env = np.exp(-8 * t) * (1 - np.exp(-200 * t))
        sig = (
            0.5 * np.sin(2 * math.pi * 880 * t)
            + 0.35 * np.sin(2 * math.pi * 1318.5 * t)
            + 0.2 * np.sin(2 * math.pi * 1760 * t)
        ) * env * 0.6
        _write_wav(chime_path, sig, sr)
    files["chime"] = chime_path

    # 7. asmr_tap.wav (0.11s soft wooden/glass ASMR tap)
    asmr_tap_path = ASSETS_SFX_DIR / "asmr_tap.wav"
    if not asmr_tap_path.exists():
        dur = 0.11
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        env = np.exp(-42 * t) * (1 - np.exp(-900 * t))
        thump = np.sin(2 * math.pi * 320 * t) * 0.65 + np.sin(2 * math.pi * 780 * t) * 0.35
        tex = rng.normal(0, 0.15, len(t)) * np.exp(-90 * t)
        sig = (thump + tex) * env * 0.75
        _write_wav(asmr_tap_path, sig, sr)
    files["asmr_tap"] = asmr_tap_path

    # 8. asmr_paper.wav (0.32s crisp paper/page rustle ASMR)
    asmr_paper_path = ASSETS_SFX_DIR / "asmr_paper.wav"
    if not asmr_paper_path.exists():
        dur = 0.32
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        noise = rng.normal(0, 1, len(t))
        hp = np.diff(noise, prepend=noise[0])
        env = (np.sin(math.pi * (t / dur)) ** 1.4) * (0.65 + 0.35 * np.sin(2 * math.pi * 18 * t))
        sig = hp * env * 0.45
        _write_wav(asmr_paper_path, sig, sr)
    files["asmr_paper"] = asmr_paper_path

    # 9. asmr_keyboard.wav (0.18s double mechanical key-press ASMR)
    asmr_kb_path = ASSETS_SFX_DIR / "asmr_keyboard.wav"
    if not asmr_kb_path.exists():
        dur = 0.18
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        sig = np.zeros_like(t)
        for offset in (0.0, 0.08):
            mask = t >= offset
            dt = np.maximum(0.0, t - offset)
            e = np.exp(-70 * dt) * mask
            sig += (np.sin(2 * math.pi * 1250 * dt) * 0.45 + rng.normal(0, 0.35, len(t)) * np.exp(-120 * dt)) * e
        _write_wav(asmr_kb_path, sig * 0.75, sr)
    files["asmr_keyboard"] = asmr_kb_path

    # 10. asmr_shimmer.wav (0.55s airy crystal ASMR shimmer for AI images/stickers)
    asmr_shimmer_path = ASSETS_SFX_DIR / "asmr_shimmer.wav"
    if not asmr_shimmer_path.exists():
        dur = 0.55
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        env = np.sin(math.pi * (t / dur)) ** 1.3 * np.exp(-2.8 * t)
        tones = (
            0.35 * np.sin(2 * math.pi * 1567.98 * t)
            + 0.30 * np.sin(2 * math.pi * 2093.0 * t)
            + 0.25 * np.sin(2 * math.pi * 2637.02 * t)
        )
        air = np.diff(rng.normal(0, 0.18, len(t)), prepend=0)
        sig = (tones + air) * env * 0.55
        _write_wav(asmr_shimmer_path, sig, sr)
    files["asmr_shimmer"] = asmr_shimmer_path

    # 11. asmr_ting.wav (0.35s delicate glass ting for icons)
    asmr_ting_path = ASSETS_SFX_DIR / "asmr_ting.wav"
    if not asmr_ting_path.exists():
        dur = 0.35
        t = np.linspace(0, dur, int(sr * dur), endpoint=False)
        env = np.exp(-11 * t) * (1 - np.exp(-400 * t))
        sig = (0.65 * np.sin(2 * math.pi * 2217.46 * t) + 0.35 * np.sin(2 * math.pi * 3322.44 * t)) * env * 0.55
        _write_wav(asmr_ting_path, sig, sr)
    files["asmr_ting"] = asmr_ting_path

    return files


def mix_audio_with_sfx(
    base_audio_path: Path,
    sfx_events: List[dict],
    output_audio_path: Path,
    total_duration: float,
) -> Path:
    """Mix base voice/music audio with scheduled SFX events using FFmpeg."""
    sfx_lib = ensure_sfx_library()
    valid_events = [
        ev for ev in sfx_events
        if ev.get("sfx") in sfx_lib and 0.0 <= float(ev.get("time", -1)) < total_duration
    ]

    if not valid_events:
        cmd = [
            "ffmpeg", "-y", "-i", str(base_audio_path),
            "-t", f"{total_duration:.3f}",
            "-ar", "44100", "-ac", "2",
            str(output_audio_path),
        ]
        subprocess.run(cmd, check=True, capture_output=True)
        return output_audio_path

    # Cap to 40 SFX events so FFmpeg filter_complex stays fast and clean
    valid_events = valid_events[:40]

    inputs = ["-i", str(base_audio_path)]
    filter_parts = [f"[0:a]aresample=44100,apad,atrim=0:{total_duration:.3f},asetpts=PTS-STARTPTS,volume=1.0[base]"]
    mix_labels = ["[base]"]

    for idx, ev in enumerate(valid_events, start=1):
        sfx_path = sfx_lib[ev["sfx"]]
        delay_ms = max(0, int(float(ev["time"]) * 1000))
        vol = float(ev.get("volume", 0.55))
        inputs.extend(["-i", str(sfx_path)])
        label = f"[s{idx}]"
        filter_parts.append(
            f"[{idx}:a]aresample=44100,aformat=channel_layouts=stereo,volume={vol:.2f},adelay={delay_ms}|{delay_ms}{label}"
        )
        mix_labels.append(label)

    n_inputs = len(mix_labels)
    filter_parts.append(
        f"{''.join(mix_labels)}amix=inputs={n_inputs}:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[out]"
    )

    cmd = [
        "ffmpeg", "-y",
        *inputs,
        "-filter_complex", ";".join(filter_parts),
        "-map", "[out]",
        "-ar", "44100", "-ac", "2",
        "-t", f"{total_duration:.3f}",
        str(output_audio_path),
    ]
    subprocess.run(cmd, check=True, capture_output=True)
    return output_audio_path
