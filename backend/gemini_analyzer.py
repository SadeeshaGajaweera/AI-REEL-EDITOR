import json
import mimetypes
import re
import time
from pathlib import Path
from typing import Any, Dict, List
from google import genai
from google.genai import types


DEFAULT_MODELS = ["gemini-3.8-flash", "gemini-2.5-flash"]


def _make_client(api_key: str) -> genai.Client:
    return genai.Client(
        api_key=api_key.strip(),
        http_options=types.HttpOptions(timeout=300_000),
    )


def _is_transient_network_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return any(
        k in msg
        for k in (
            "disconnected",
            "remoteprotocolerror",
            "timeout",
            "timed out",
            "connection",
            "reset",
            "broken pipe",
            "eof",
            "503",
            "unavailable",
            "high demand",
            "overloaded",
            "429",
            "resource_exhausted",
        )
    )


def _get_candidate_models(client: genai.Client) -> List[str]:
    candidates = list(DEFAULT_MODELS)
    try:
        for m in client.models.list():
            name = (getattr(m, "name", "") or "").replace("models/", "")
            actions = getattr(m, "supported_actions", None) or []
            if "flash" in name.lower() and (not actions or "generateContent" in actions):
                if name not in candidates:
                    candidates.append(name)
    except Exception:
        pass
    return candidates


def _is_retryable_model_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return any(
        k in msg
        for k in (
            "not found",
            "404",
            "unsupported",
            "503",
            "unavailable",
            "high demand",
            "overloaded",
            "429",
            "resource_exhausted",
        )
    )


def test_gemini_connection(api_key: str) -> Dict[str, Any]:
    client = _make_client(api_key)
    # First validate the key via models.list() so transient 503 on one model doesn't reject a valid key
    available_flash: List[str] = []
    for m in client.models.list():
        name = (getattr(m, "name", "") or "").replace("models/", "")
        actions = getattr(m, "supported_actions", None) or []
        if "flash" in name.lower() and (not actions or "generateContent" in actions):
            available_flash.append(name)

    if not available_flash:
        raise RuntimeError("API key is valid, but no Flash models are enabled for this key.")

    # Try pinging a model, preferring DEFAULT_MODELS, but succeed if key is valid even under 503
    candidates = [m for m in DEFAULT_MODELS if m in available_flash] + [
        m for m in available_flash if m not in DEFAULT_MODELS
    ]
    for model_name in candidates[:5]:
        try:
            resp = client.models.generate_content(
                model=model_name,
                contents=["Reply with OK"],
            )
            if resp.text is not None:
                return {"connected": True, "model": model_name}
        except Exception as exc:
            if _is_retryable_model_error(exc):
                continue
            raise

    # Key itself was authenticated by models.list(), only generation had temporary 503 spikes
    return {"connected": True, "model": f"{candidates[0]} (ready, auto-fallback active)"}


def _generate_json_with_fallback(
    client: genai.Client,
    contents: List[Any],
    temperature: float = 0.3,
) -> Dict[str, Any]:
    last_err: Exception | None = None
    candidates = _get_candidate_models(client)
    for model_name in candidates:
        for attempt in range(3):
            try:
                resp = client.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        temperature=temperature,
                    ),
                )
                text = resp.text or "{}"
                return json.loads(text)
            except Exception as exc:
                last_err = exc
                if _is_transient_network_error(exc) and attempt < 2:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                if _is_retryable_model_error(exc):
                    break
                raise
    raise RuntimeError(f"Gemini request failed: {last_err}")


def _infer_icon_type(text: str) -> str:
    low = text.lower()
    if "whatsapp" in low or "වට්ස්ඇප්" in low:
        return "whatsapp"
    if re.search(r"07\d", low) or any(k in low for k in ("call", "කතා කරන්න", "අමතන්න", "දුරකථන", "phone")):
        return "call"
    if any(k in low for k in ("dm", "comment", "message", "inbox", "මැසේජ්")):
        return "message"
    if any(k in low for k in ("follow", "subscribe", "share")):
        return "follow"
    if any(k in low for k in ("රුපියල්", "rs", "lkr", "price", "money", "වියදම්", "ගාණ", "salary")):
        return "money"
    if any(k in low for k in ("safari", "jeep", "yala", "location", "එන්න", "visit")):
        return "location"
    return "none"


def _infer_sticker_type(text: str) -> str:
    low = text.lower()
    if any(k in low for k in ("🔥", "hot", "viral", "best", "සිරා", "නියම", "සුපිරි")):
        return "fire"
    if any(k in low for k in ("free", "no fees", "නොමිලේ", "gift", "bonus", "magic", "ai")):
        return "sparkle"
    if any(k in low for k in ("growth", "profit", "වැඩි", "success", "business", "100%", "boost")):
        return "arrow_up"
    if any(k in low for k in ("done", "easy", "හරි", "sure", "ready", "ලේසියි")):
        return "check"
    if any(k in low for k in ("love", "ආදරේ", "thanks", "thank", "ස්තුතියි")):
        return "heart"
    if any(k in low for k in ("now", "දැන්ම", "hurry", "fast", "ඉක්මනට", "today", "අද")):
        return "clock"
    if any(k in low for k in ("edit", "video", "camera", "shoot", "reel", "වීඩියෝ")):
        return "camera"
    if any(k in low for k in ("mistake", "warn", "නෑ", "බෑ", "zero", "problem")):
        return "warning"
    return "none"


def _normalize_words(seg: Dict[str, Any]) -> List[Dict[str, Any]]:
    start = float(seg["start"])
    end = float(seg["end"])
    dur = max(0.25, end - start)
    text = str(seg.get("text", "")).strip()
    emphasis = {w.lower().strip(".,!?") for w in seg.get("emphasis_words", [])}

    raw_words = seg.get("words") or []
    if isinstance(raw_words, list) and len(raw_words) > 0:
        normalized = []
        for w in raw_words:
            wt = str(w.get("word", "")).strip()
            if not wt:
                continue
            ws = max(start, min(end, float(w.get("start", start))))
            we = max(ws + 0.08, min(end, float(w.get("end", ws + 0.25))))
            clean_w = wt.lower().strip(".,!?")
            normalized.append({
                "word": wt,
                "start": round(ws, 3),
                "end": round(we, 3),
                "highlight": bool(w.get("highlight", clean_w in emphasis)),
            })
        if normalized:
            return normalized

    tokens = [t for t in text.split() if t]
    if not tokens:
        return []
    step = dur / len(tokens)
    out = []
    for i, tok in enumerate(tokens):
        ws = start + i * step
        we = start + (i + 1) * step
        clean_w = tok.lower().strip(".,!?")
        out.append({
            "word": tok,
            "start": round(ws, 3),
            "end": round(we, 3),
            "highlight": clean_w in emphasis,
        })
    return out


def _guess_audio_mime(path: Path) -> str:
    ext = path.suffix.lower()
    mapping = {
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".m4a": "audio/mp4",
        ".aac": "audio/aac",
        ".ogg": "audio/ogg",
        ".flac": "audio/flac",
    }
    return mapping.get(ext) or mimetypes.guess_type(str(path))[0] or "audio/mpeg"


def analyze_audio_with_gemini(
    api_key: str,
    audio_path: Path,
    audio_duration: float,
    style_hint: str = "Viral Sinhala/English kinetic reel (fast cuts, bold highlights, glassmorphic cards, face zoom)",
    script_text: str = "",
    edit_style: str = "option1",
) -> Dict[str, Any]:
    """Transcribe audio with Gemini and generate a kinetic reel subtitle + SFX plan."""
    client = _make_client(api_key)

    uploaded = None
    file_size = audio_path.stat().st_size if audio_path.exists() else 0
    if file_size <= 15 * 1024 * 1024:
        # Send inline bytes directly to avoid resumable-upload server disconnects
        audio_part: Any = types.Part.from_bytes(
            data=audio_path.read_bytes(),
            mime_type=_guess_audio_mime(audio_path),
        )
    elif edit_style == "option4":
        layout_guide = """
   - `layout_style` (OPTION 4 — HASTHA RAHAS ROYAL MYSTIC GOLD + CREATIVE KINETIC FUSION):
     * "hastha_palm_reveal": Glowing golden palm/mystic emblem with animated lines & callouts (`sub_items`: 2-4 short label strings like ["හද රේඛාව", "හිස් රේඛාව", "ජීවන රේඛාව"]). Great for intro hooks!
     * "hastha_feature_cards": Staggered popping 2x3 or 2x2 gold-bordered royal mystic cards (`sub_items`: 4-6 short category labels like ["ආදරය හා විවාහය", "රැකියාව හා ව්‍යාපාර", "ධනය හා භාග්‍යය", "පවුල් ජීවිතය", "විදේශ ගමන්", "ඉදිරි මඟ"]) under a glowing gold headline (`text`).
     * "hastha_steps": Numbered gold circle steps (`sub_items`: 2-3 clear action steps like ["දෙඅත්ලේ පැහැදිලි ඡායාරූප ගන්න", "නම, උපන් දිනය WhatsApp කරන්න", "සවිස්තරාත්මක PDF වාර්තාව ලබාගන්න"]) under a gold headline (`text`).
     * "hastha_price_rays": Rotating sunburst rays over royal maroon/violet with a bold gold headline (`text`) and popping price/offer pills (`sub_items`: e.g. ["මූලික විග්‍රහය | රු. 500/-", "සම්පූර්ණ විග්‍රහය | රු. 990/-"]).
     * "hastha_kinetic_gold": Creative kinetic Sinhala+English word-by-word pop-up + millisecond blur pulse + AI visuals/icons/stickers over the Hastha Rahas royal maroon-gold theme!
   - `sub_items`: Array of 2-6 short strings ONLY when using `hastha_palm_reveal`, `hastha_feature_cards`, `hastha_steps`, or `hastha_price_rays` (otherwise [])."""
    else:
        last_upload_err: Exception | None = None
        for attempt in range(3):
            try:
                uploaded = client.files.upload(file=str(audio_path))
                break
            except Exception as exc:
                last_upload_err = exc
                if _is_transient_network_error(exc) and attempt < 2:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                raise
        if uploaded is None:
            raise RuntimeError(f"Audio upload failed: {last_upload_err}")

        for _ in range(30):
            info = client.files.get(name=uploaded.name)
            state = getattr(info, "state", None)
            state_str = str(state).upper() if state else "ACTIVE"
            if "ACTIVE" in state_str or ("FAILED" not in state_str and "PROCESSING" not in state_str):
                break
            if "FAILED" in state_str:
                raise RuntimeError("Gemini failed to process the uploaded audio file.")
            time.sleep(1.0)
        audio_part = uploaded

    script_section = ""
    if script_text.strip():
        script_section = f"""
EXACT USER-PROVIDED SCRIPT / TEXT (ALIGN THIS EXACT TEXT TO THE AUDIO):
\"\"\"
{script_text.strip()}
\"\"\"
IMPORTANT: Use the exact words and spelling from the user-provided script above, and map each phrase/word to its exact spoken timestamp in the audio.
"""

    if edit_style == "option2":
        layout_guide = """
   - `layout_style` (OPTION 2 — EDITORIAL PAPER, GOLD BLUR VFX & DARK SPOTLIGHT):
     * "gold_blur_stack": Talking-head video with a millisecond background blur pulse + 3-tier stacked text (small tilted top word, GIANT gold gradient center word in `emphasis_words`, white bottom line). Use for key talking-head hooks!
     * "paper_editorial": Off-white textured paper background (#ECEBE6) with barcode HUD, `+ + +` markers, bold crimson-red (#D91E2A) & charcoal-black Sinhala typography, and an AI editorial illustration (`image_prompt`).
     * "noir_spotlight": Pitch-black (#0A0A0C) dramatic scene with crisp white text, corner reticle marks, and a sweeping magnifying-glass spotlight VFX.
     * "collage_stickers": Moody split-shadow editorial scene with floating Spotify/music waveform stickers (`sticker_type`: "spotify_wave") and AI visual collage (`image_prompt`).
     * "paper_outro": Minimalist centered clean black text on off-white paper for the final takeaway / CTA.
     * "kinetic_pop": Direct talking-head clip with crisp two-tone typography and subtle blur pulse on cut.
   - `blur_pulse`: true on "gold_blur_stack" and punchy talking-head cuts (blurs background video for ~350ms so text pops), false otherwise."""
    elif edit_style == "option4":
        layout_guide = """
   - `layout_style` (OPTION 4 — HASTHA RAHAS ROYAL MYSTIC GOLD + CREATIVE KINETIC FUSION):
     * "hastha_palm_reveal": Glowing golden palm/mystic emblem with animated lines & callouts (`sub_items`: 2-4 short label strings like ["හද රේඛාව", "හිස් රේඛාව", "ජීවන රේඛාව"]). Great for intro hooks!
     * "hastha_feature_cards": Staggered popping 2x3 or 2x2 gold-bordered royal mystic cards (`sub_items`: 4-6 short category labels like ["ආදරය හා විවාහය", "රැකියාව හා ව්‍යාපාර", "ධනය හා භාග්‍යය", "පවුල් ජීවිතය", "විදේශ ගමන්", "ඉදිරි මඟ"]) under a glowing gold headline (`text`).
     * "hastha_steps": Numbered gold circle steps (`sub_items`: 2-3 clear action steps like ["දෙඅත්ලේ පැහැදිලි ඡායාරූප ගන්න", "නම, උපන් දිනය WhatsApp කරන්න", "සවිස්තරාත්මක PDF වාර්තාව ලබාගන්න"]) under a gold headline (`text`).
     * "hastha_price_rays": Rotating sunburst rays over royal maroon/violet with a bold gold headline (`text`) and popping price/offer pills (`sub_items`: e.g. ["මූලික විග්‍රහය | රු. 500/-", "සම්පූර්ණ විග්‍රහය | රු. 990/-"]).
     * "hastha_kinetic_gold": Creative kinetic Sinhala+English word-by-word pop-up + millisecond blur pulse + AI visuals/icons/stickers over the Hastha Rahas royal maroon-gold theme!
   - `sub_items`: Array of 2-6 short strings ONLY when using `hastha_palm_reveal`, `hastha_feature_cards`, `hastha_steps`, or `hastha_price_rays` (otherwise [])."""
    else:
        layout_guide = """
   - `layout_style`:
     * "kinetic_pop": (USE THIS FOR ~60% OF SEGMENTS) Clean direct two-tone kinetic typography directly over the video (NO box around text), crisp white + orange/green/cyan highlight words.
     * "top_header": (LIKE VIRAL REEL HOOKS) Giant bold 1-3 word impact header at the TOP (e.g. "NO FEES", "EXPERIENCE", "A to Z", "START NOW") in `header_text`, paired with clean lower-third spoken subtitle in `text`.
     * "hero_behind": Giant bold impact word (e.g. "HI", "Follow", short 1-2 word hook)
     * "motion_card": Full-screen dark gradient kinetic text card with an AI-generated background image (`image_prompt`) for 1-2 key emotional/quote statements.
     * "broll_float": Rounded-corner floating B-roll or AI-generated visual card over stylized background."""

    prompt = f"""
You are an expert viral short-form video editor (TikTok / Instagram Reels / YouTube Shorts) specializing in frame-accurate kinetic typography edits in Sinhala, English, and Singlish (mixed Sinhala + English).

Listen carefully to the attached audio (EXACT total duration: {audio_duration:.3f} seconds).
Style goal: {style_hint}
{script_section}
CRITICAL TIMING & VERBATIM SYNC RULES:
1. TRANSCRIBE EVERYTHING SPOKEN IN THE AUDIO — DO NOT SKIP ANY WORD OR SENTENCE. Every single spoken phrase from 0.0s to {audio_duration:.3f}s must appear in `segments` and `words`.
2. Every `start` and `end` timestamp (in seconds, e.g. 1.42, 2.85) MUST match the EXACT moment the speaker starts and finishes that phrase in the audio. Listen to the actual voice onset and offset!
3. For every segment, provide word-level `words` with exact `start` and `end` in seconds matching when each individual word is spoken.
4. Segments must be in strict chronological order, non-overlapping (`segment[i].start >= segment[i-1].end`), and within `[0.0, {audio_duration:.3f}]`.
5. If there is a pause/silence in the audio, leave a gap between `segment[i].end` and `segment[i+1].start` so subtitles are NOT shown during silence.
6. Transcribe spoken words accurately in their natural script:
   - Use Sinhala Unicode script for Sinhala words (e.g., "මගේ නම්", "මට කියලා", "එකක් නෑ", "එයාලට තිබුණ")
   - Keep English terms/buzzwords in English (e.g., "Content", "Followers", "Business", "Trust", "Idea", "Staff", "Follow", "Video editor")
   - If the audio is purely English or instrumental/music with beats, generate punchy English captions or beat-synced hooks.
   - Keep each segment's `text` VERY SHORT (1 to 4 words max — break longer sentences into multiple fast-paced segments!) so text can be displayed BIG and bold on a 9:16 phone screen.
7. Keep segments tight (0.5s to 2.0s each) and match the exact style:
{layout_guide}
   - `header_text`: Short 1-3 word uppercase impact header ONLY for "top_header" (otherwise "").
   - `image_prompt`: Whenever the speaker mentions a concrete object, place, action, or concept (e.g. "safari jeep" -> "rugged safari jeep driving through Sri Lankan wilderness, golden hour, vertical", "brain / thinking" -> "minimalist monochrome anatomical brain illustration on clean paper background", "music / edit" -> "classical marble bust typing on laptop, moody editorial lighting"), write a concise English `image_prompt` (for 3 to 5 key segments). Otherwise "".
   - `image_placement`: "background" (full-screen atmospheric visual behind text) or "floating_card" (rounded floating card beside/above speaker).
   - `icon_type`: Choose an animated icon overlay when relevant: "call" (phone numbers, "කතා කරන්න", "අමතන්න", "call"), "whatsapp" ("WhatsApp"), "message" ("DM", "message", "comment"), "follow" ("follow", "subscribe"), "location" (travel, places, safari), "money" (price, "රුපියල්", rupees, salary), or "none".
   - `sticker_type`: Choose an animated reaction sticker when relevant: "spotify_wave", "fire", "sparkle", "arrow_up", "check", "heart", "star", "warning", "camera", "clock", "crown", or "none".
   - `badge`: ALWAYS `""` (empty string — do NOT add numbers above texts!)
   - `emphasis_words`: 1-2 key words in `text` to highlight in accent color
   - `accent_color`: "orange", "green", "red", or "gold"
   - `sfx`: "whoosh", "pop", "boom", "riser", "click", "chime", "asmr_tap", "asmr_paper", "asmr_keyboard", "asmr_shimmer", "asmr_ting", or "none" (use tactile ASMR sounds for reveals, icons, and text popups!)
   - `visual_cue`: "talking_head_face", "broll_action", or "motion_graphics"
   - `words`: array of {{ "word": string, "start": float, "end": float, "highlight": bool }}

Return ONLY valid JSON matching this exact schema:
{{
  "language_detected": "si-en",
  "segments": [
    {{
      "id": 1,
      "start": 0.0,
      "end": 1.6,
      "text": "අපේ අලුත්ම වැඩේ",
      "header_text": "",
      "image_prompt": "",
      "image_placement": "floating_card",
      "icon_type": "none",
      "sticker_type": "none",
      "blur_pulse": true,
      "badge": "",
      "emphasis_words": ["අලුත්ම"],
      "accent_color": "gold",
      "layout_style": "{'gold_blur_stack' if edit_style == 'option2' else 'kinetic_pop'}",
      "sfx": "whoosh",
      "visual_cue": "talking_head_face",
      "words": [
        {{"word": "අපේ", "start": 0.05, "end": 0.45, "highlight": false}},
        {{"word": "අලුත්ම", "start": 0.45, "end": 1.0, "highlight": true}},
        {{"word": "වැඩේ", "start": 1.0, "end": 1.55, "highlight": false}}
      ]
    }}
  ]
}}
"""

    try:
        data = _generate_json_with_fallback(client, [audio_part, prompt], temperature=0.05)
    finally:
        if uploaded is not None:
            try:
                client.files.delete(name=uploaded.name)
            except Exception:
                pass

    raw_segments = sorted(
        data.get("segments") or [],
        key=lambda x: float(x.get("start", 0.0)),
    )
    cleaned: List[Dict[str, Any]] = []
    for idx, seg in enumerate(raw_segments):
        s = max(0.0, float(seg.get("start", 0.0)))
        e = min(audio_duration, float(seg.get("end", s + 1.2)))
        if e <= s + 0.12 or s >= audio_duration:
            continue
        # Trim previous segment's end instead of pushing current segment's start forward (prevents cumulative sync drift)
        if cleaned and s < cleaned[-1]["end"]:
            cleaned[-1]["end"] = round(max(cleaned[-1]["start"] + 0.12, s), 3)
        style = seg.get("layout_style", "kinetic_pop")
        valid_styles = {
            "hero_behind", "kinetic_pop", "glass_pill", "motion_card", "broll_float", "top_header",
            "gold_blur_stack", "paper_editorial", "noir_spotlight", "collage_stickers", "paper_outro",
            "hastha_palm_reveal", "hastha_feature_cards", "hastha_steps", "hastha_price_rays", "hastha_kinetic_gold",
        }
        if style not in valid_styles:
            style = "hastha_kinetic_gold" if edit_style == "option4" else ("gold_blur_stack" if edit_style == "option2" else "kinetic_pop")
        sfx = seg.get("sfx", "pop")
        valid_sfx = {
            "whoosh", "pop", "boom", "riser", "click", "chime",
            "asmr_tap", "asmr_paper", "asmr_keyboard", "asmr_shimmer", "asmr_ting", "none",
        }
        if sfx not in valid_sfx:
            sfx = "asmr_tap"
        accent = seg.get("accent_color", "orange")
        if accent not in {"orange", "green", "red", "gold"}:
            accent = "gold" if edit_style == "option2" else "orange"

        raw_icon = str(seg.get("icon_type", "")).strip().lower()
        if raw_icon not in {"call", "whatsapp", "message", "follow", "location", "money", "none"}:
            raw_icon = "none"
        inferred_icon = _infer_icon_type(str(seg.get("text", "")))
        icon_type = inferred_icon if inferred_icon != "none" else raw_icon

        raw_sticker = str(seg.get("sticker_type", "")).strip().lower()
        if raw_sticker not in {"spotify_wave", "fire", "sparkle", "arrow_up", "check", "heart", "star", "warning", "camera", "clock", "crown", "none"}:
            raw_sticker = "none"
        inferred_sticker = _infer_sticker_type(str(seg.get("text", "")))
        sticker_type = inferred_sticker if inferred_sticker != "none" else raw_sticker

        img_placement = str(seg.get("image_placement", "floating_card")).strip().lower()
        if img_placement not in {"background", "floating_card"}:
            img_placement = "floating_card"

        blur_pulse = bool(seg.get("blur_pulse", style == "gold_blur_stack" or (edit_style == "option2" and idx % 3 == 0)))

        sub_items = [str(x).strip() for x in (seg.get("sub_items") or []) if str(x).strip()][:6]

        item = {
            "id": idx + 1,
            "start": round(s, 3),
            "end": round(e, 3),
            "text": str(seg.get("text", "")).strip(),
            "header_text": str(seg.get("header_text", "")).strip(),
            "sub_items": sub_items,
            "image_prompt": str(seg.get("image_prompt", "")).strip(),
            "image_placement": img_placement,
            "icon_type": icon_type,
            "sticker_type": sticker_type,
            "blur_pulse": blur_pulse,
            "badge": "",
            "emphasis_words": list(seg.get("emphasis_words") or []),
            "accent_color": accent,
            "layout_style": style,
            "sfx": sfx,
            "visual_cue": str(seg.get("visual_cue", "talking_head_face")),
        }
        item["words"] = _normalize_words(item)
        cleaned.append(item)

    # Auto-split any overly long segments (>4 words) into punchy 2-3 word chunks
    final_segments: List[Dict[str, Any]] = []
    for seg in cleaned:
        words = seg.get("words") or []
        if len(words) <= 4 or seg.get("sub_items"):
            final_segments.append(seg)
            continue
        chunk_size = 3
        for ci in range(0, len(words), chunk_size):
            chunk_words = words[ci : ci + chunk_size]
            if not chunk_words:
                continue
            cs = float(chunk_words[0]["start"])
            ce = float(chunk_words[-1]["end"])
            if ce <= cs + 0.1:
                ce = min(audio_duration, cs + 0.5)
            # Ensure at least one word in the chunk is highlighted for mixed large+small sizing
            if not any(w.get("highlight") for w in chunk_words):
                longest = max(chunk_words, key=lambda w: len(w.get("word", "")))
                longest["highlight"] = True
            sub = dict(seg)
            sub["start"] = round(cs, 3)
            sub["end"] = round(ce, 3)
            sub["text"] = " ".join(w["word"] for w in chunk_words)
            sub["words"] = chunk_words
            sub["icon_type"] = _infer_icon_type(sub["text"]) if _infer_icon_type(sub["text"]) != "none" else seg.get("icon_type", "none")
            final_segments.append(sub)

    for idx, seg in enumerate(final_segments):
        seg["id"] = idx + 1
    cleaned = final_segments

    if not cleaned:
        # Fallback single segment if audio was silent
        cleaned = [{
            "id": 1,
            "start": 0.0,
            "end": round(audio_duration, 3),
            "text": "Auto Reel Edit",
            "badge": "",
            "emphasis_words": ["Reel"],
            "accent_color": "orange",
            "layout_style": "kinetic_pop",
            "sfx": "boom",
            "visual_cue": "talking_head_face",
            "words": [{"word": "Auto", "start": 0.0, "end": round(audio_duration * 0.3, 3), "highlight": False},
                      {"word": "Reel", "start": round(audio_duration * 0.3, 3), "end": round(audio_duration * 0.65, 3), "highlight": True},
                      {"word": "Edit", "start": round(audio_duration * 0.65, 3), "end": round(audio_duration, 3), "highlight": False}],
        }]

    return {
        "language_detected": data.get("language_detected", "si-en"),
        "segments": cleaned,
    }


def select_best_clips_with_gemini(
    api_key: str,
    clips_info: List[Dict[str, Any]],
    segments: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Use Gemini Vision on sampled clip keyframes + face-tracking data to pick the best footage for each segment."""
    client = _make_client(api_key)

    clip_summaries = []
    contents: List[Any] = []

    for c in clips_info:
        clip_summaries.append({
            "clip_index": c["clip_index"],
            "filename": c["filename"],
            "duration": c["analysis"]["duration"],
            "has_face": c["analysis"]["has_face"],
            "face_coverage": c["analysis"]["face_coverage"],
            "avg_face_center": c["analysis"]["avg_face_center"],
            "sharpness_score": c["analysis"]["sharpness_score"],
        })
        contents.append(
            f"Clip {c['clip_index']} ({c['filename']}, duration={c['analysis']['duration']}s, has_face={c['analysis']['has_face']}, sharpness={c['analysis']['sharpness_score']}):"
        )
        for kf in c.get("keyframes", []):
            kf_path = Path(kf["path"])
            if kf_path.exists():
                contents.append(f"  Frame at {kf['time']}s:")
                contents.append(
                    types.Part.from_bytes(
                        data=kf_path.read_bytes(),
                        mime_type="image/jpeg",
                    )
                )

    seg_brief = [
        {
            "id": s["id"],
            "start": s["start"],
            "end": s["end"],
            "duration": round(s["end"] - s["start"], 2),
            "text": s["text"],
            "layout_style": s["layout_style"],
            "visual_cue": s["visual_cue"],
        }
        for s in segments
    ]

    prompt = f"""
You are an expert video editor selecting the BEST footage moments from the user's raw video clips to match each audio/subtitle segment.

Clips metadata:
{json.dumps(clip_summaries, indent=2)}

Timeline segments to fill:
{json.dumps(seg_brief, indent=2)}

Rules:
1. Analyze the visual frames of each clip. Pick the sharpest, best-composed, most expressive moments.
2. Prefer clips with `has_face: true` for `"talking_head_face"` / `"kinetic_pop"` / `"hero_behind"` segments.
3. Prefer B-roll / action / non-face or dynamic clips for `"broll_float"` / `"broll_action"` segments (or different angles if all clips have faces).
4. Vary `trim_start` across segments so the video doesn't repeat the exact same 1 second over and over.
5. Make sure `trim_start >= 0` and `trim_end <= clip_duration`, and `(trim_end - trim_start)` is at least the segment duration (or close; it will loop/slow slightly if clip is shorter).
6. For `motion_type`, choose one of:
   - "face_zoom_in" (smooth push-in toward detected face!)
   - "face_zoom_out" (smooth pull-out from detected face)
   - "face_pan" (subtle pan centered on face)
   - "broll_float" (floating rounded card with gentle zoom)
   - "dynamic_tilt" (subtle 1-2 deg tilt + punch zoom)
7. For `speed_effect` and `playback_rate`, add dynamic CapCut-style speed pacing:
   - "slow_mo" (`playback_rate`: 0.5 or 0.75) for dramatic hero moments, emotional quotes, or smooth B-roll reveals
   - "speed_up" (`playback_rate`: 1.4 or 1.75) for fast-paced action B-roll or energetic transitions
   - "normal" (`playback_rate`: 1.0) for standard talking-head speech so lip-sync stays natural

Return ONLY valid JSON:
{{
  "assignments": [
    {{
      "segment_id": 1,
      "clip_index": 0,
      "trim_start": 0.5,
      "trim_end": 2.5,
      "motion_type": "face_zoom_in",
      "speed_effect": "normal",
      "playback_rate": 1.0,
      "reason": "Clear face expression matching intro"
    }}
  ]
}}
"""
    contents.append(prompt)

    try:
        data = _generate_json_with_fallback(client, contents, temperature=0.3)
        assignments = {int(a["segment_id"]): a for a in (data.get("assignments") or [])}
    except Exception:
        assignments = {}

    # Merge & validate assignments with deterministic fallback
    n_clips = len(clips_info)
    face_clips = [c["clip_index"] for c in clips_info if c["analysis"]["has_face"]]
    broll_clips = [c["clip_index"] for c in clips_info if not c["analysis"]["has_face"]]

    enriched_segments: List[Dict[str, Any]] = []
    for idx, seg in enumerate(segments):
        seg_id = seg["id"]
        seg_dur = max(0.3, seg["end"] - seg["start"])
        a = assignments.get(seg_id, {})

        clip_idx = a.get("clip_index")
        if not isinstance(clip_idx, int) or clip_idx < 0 or clip_idx >= n_clips:
            if seg["visual_cue"] == "broll_action" and broll_clips:
                clip_idx = broll_clips[idx % len(broll_clips)]
            elif face_clips:
                clip_idx = face_clips[idx % len(face_clips)]
            elif edit_style == "option4":
        layout_guide = """
   - `layout_style` (OPTION 4 — HASTHA RAHAS ROYAL MYSTIC GOLD + CREATIVE KINETIC FUSION):
     * "hastha_palm_reveal": Glowing golden palm/mystic emblem with animated lines & callouts (`sub_items`: 2-4 short label strings like ["හද රේඛාව", "හිස් රේඛාව", "ජීවන රේඛාව"]). Great for intro hooks!
     * "hastha_feature_cards": Staggered popping 2x3 or 2x2 gold-bordered royal mystic cards (`sub_items`: 4-6 short category labels like ["ආදරය හා විවාහය", "රැකියාව හා ව්‍යාපාර", "ධනය හා භාග්‍යය", "පවුල් ජීවිතය", "විදේශ ගමන්", "ඉදිරි මඟ"]) under a glowing gold headline (`text`).
     * "hastha_steps": Numbered gold circle steps (`sub_items`: 2-3 clear action steps like ["දෙඅත්ලේ පැහැදිලි ඡායාරූප ගන්න", "නම, උපන් දිනය WhatsApp කරන්න", "සවිස්තරාත්මක PDF වාර්තාව ලබාගන්න"]) under a gold headline (`text`).
     * "hastha_price_rays": Rotating sunburst rays over royal maroon/violet with a bold gold headline (`text`) and popping price/offer pills (`sub_items`: e.g. ["මූලික විග්‍රහය | රු. 500/-", "සම්පූර්ණ විග්‍රහය | රු. 990/-"]).
     * "hastha_kinetic_gold": Creative kinetic Sinhala+English word-by-word pop-up + millisecond blur pulse + AI visuals/icons/stickers over the Hastha Rahas royal maroon-gold theme!
   - `sub_items`: Array of 2-6 short strings ONLY when using `hastha_palm_reveal`, `hastha_feature_cards`, `hastha_steps`, or `hastha_price_rays` (otherwise [])."""
    else:
                clip_idx = idx % n_clips

        clip_meta = clips_info[clip_idx]
        clip_dur = max(0.5, float(clip_meta["analysis"]["duration"]))

        trim_start = float(a.get("trim_start", (idx * 1.1) % max(0.5, clip_dur - min(clip_dur, seg_dur))))
        trim_start = max(0.0, min(trim_start, max(0.0, clip_dur - 0.4)))
        trim_end = float(a.get("trim_end", trim_start + seg_dur))
        trim_end = max(trim_start + 0.35, min(clip_dur, trim_end))

        motion = a.get("motion_type")
        if motion not in {"face_zoom_in", "face_zoom_out", "face_pan", "broll_float", "dynamic_tilt"}:
            if seg["layout_style"] == "broll_float":
                motion = "broll_float"
            elif clip_meta["analysis"]["has_face"]:
                motion = "face_zoom_in" if idx % 2 == 0 else "face_zoom_out"
            elif edit_style == "option4":
        layout_guide = """
   - `layout_style` (OPTION 4 — HASTHA RAHAS ROYAL MYSTIC GOLD + CREATIVE KINETIC FUSION):
     * "hastha_palm_reveal": Glowing golden palm/mystic emblem with animated lines & callouts (`sub_items`: 2-4 short label strings like ["හද රේඛාව", "හිස් රේඛාව", "ජීවන රේඛාව"]). Great for intro hooks!
     * "hastha_feature_cards": Staggered popping 2x3 or 2x2 gold-bordered royal mystic cards (`sub_items`: 4-6 short category labels like ["ආදරය හා විවාහය", "රැකියාව හා ව්‍යාපාර", "ධනය හා භාග්‍යය", "පවුල් ජීවිතය", "විදේශ ගමන්", "ඉදිරි මඟ"]) under a glowing gold headline (`text`).
     * "hastha_steps": Numbered gold circle steps (`sub_items`: 2-3 clear action steps like ["දෙඅත්ලේ පැහැදිලි ඡායාරූප ගන්න", "නම, උපන් දිනය WhatsApp කරන්න", "සවිස්තරාත්මක PDF වාර්තාව ලබාගන්න"]) under a gold headline (`text`).
     * "hastha_price_rays": Rotating sunburst rays over royal maroon/violet with a bold gold headline (`text`) and popping price/offer pills (`sub_items`: e.g. ["මූලික විග්‍රහය | රු. 500/-", "සම්පූර්ණ විග්‍රහය | රු. 990/-"]).
     * "hastha_kinetic_gold": Creative kinetic Sinhala+English word-by-word pop-up + millisecond blur pulse + AI visuals/icons/stickers over the Hastha Rahas royal maroon-gold theme!
   - `sub_items`: Array of 2-6 short strings ONLY when using `hastha_palm_reveal`, `hastha_feature_cards`, `hastha_steps`, or `hastha_price_rays` (otherwise [])."""
    else:
                motion = "dynamic_tilt"

        speed_effect = str(a.get("speed_effect", "")).strip().lower()
        if speed_effect not in {"normal", "slow_mo", "speed_up", "speed_ramp"}:
            if seg.get("layout_style") in {"broll_float", "motion_card"}:
                speed_effect = "slow_mo"
            elif seg.get("visual_cue") == "broll_action" and idx % 2 == 1:
                speed_effect = "speed_up"
            elif edit_style == "option4":
        layout_guide = """
   - `layout_style` (OPTION 4 — HASTHA RAHAS ROYAL MYSTIC GOLD + CREATIVE KINETIC FUSION):
     * "hastha_palm_reveal": Glowing golden palm/mystic emblem with animated lines & callouts (`sub_items`: 2-4 short label strings like ["හද රේඛාව", "හිස් රේඛාව", "ජීවන රේඛාව"]). Great for intro hooks!
     * "hastha_feature_cards": Staggered popping 2x3 or 2x2 gold-bordered royal mystic cards (`sub_items`: 4-6 short category labels like ["ආදරය හා විවාහය", "රැකියාව හා ව්‍යාපාර", "ධනය හා භාග්‍යය", "පවුල් ජීවිතය", "විදේශ ගමන්", "ඉදිරි මඟ"]) under a glowing gold headline (`text`).
     * "hastha_steps": Numbered gold circle steps (`sub_items`: 2-3 clear action steps like ["දෙඅත්ලේ පැහැදිලි ඡායාරූප ගන්න", "නම, උපන් දිනය WhatsApp කරන්න", "සවිස්තරාත්මක PDF වාර්තාව ලබාගන්න"]) under a gold headline (`text`).
     * "hastha_price_rays": Rotating sunburst rays over royal maroon/violet with a bold gold headline (`text`) and popping price/offer pills (`sub_items`: e.g. ["මූලික විග්‍රහය | රු. 500/-", "සම්පූර්ණ විග්‍රහය | රු. 990/-"]).
     * "hastha_kinetic_gold": Creative kinetic Sinhala+English word-by-word pop-up + millisecond blur pulse + AI visuals/icons/stickers over the Hastha Rahas royal maroon-gold theme!
   - `sub_items`: Array of 2-6 short strings ONLY when using `hastha_palm_reveal`, `hastha_feature_cards`, `hastha_steps`, or `hastha_price_rays` (otherwise [])."""
    else:
                speed_effect = "normal"

        raw_rate = a.get("playback_rate")
        if isinstance(raw_rate, (int, float)) and 0.4 <= float(raw_rate) <= 2.5:
            playback_rate = round(float(raw_rate), 2)
        elif speed_effect == "slow_mo":
            playback_rate = 0.65
        elif speed_effect == "speed_up":
            playback_rate = 1.5
        elif edit_style == "option4":
        layout_guide = """
   - `layout_style` (OPTION 4 — HASTHA RAHAS ROYAL MYSTIC GOLD + CREATIVE KINETIC FUSION):
     * "hastha_palm_reveal": Glowing golden palm/mystic emblem with animated lines & callouts (`sub_items`: 2-4 short label strings like ["හද රේඛාව", "හිස් රේඛාව", "ජීවන රේඛාව"]). Great for intro hooks!
     * "hastha_feature_cards": Staggered popping 2x3 or 2x2 gold-bordered royal mystic cards (`sub_items`: 4-6 short category labels like ["ආදරය හා විවාහය", "රැකියාව හා ව්‍යාපාර", "ධනය හා භාග්‍යය", "පවුල් ජීවිතය", "විදේශ ගමන්", "ඉදිරි මඟ"]) under a glowing gold headline (`text`).
     * "hastha_steps": Numbered gold circle steps (`sub_items`: 2-3 clear action steps like ["දෙඅත්ලේ පැහැදිලි ඡායාරූප ගන්න", "නම, උපන් දිනය WhatsApp කරන්න", "සවිස්තරාත්මක PDF වාර්තාව ලබාගන්න"]) under a gold headline (`text`).
     * "hastha_price_rays": Rotating sunburst rays over royal maroon/violet with a bold gold headline (`text`) and popping price/offer pills (`sub_items`: e.g. ["මූලික විග්‍රහය | රු. 500/-", "සම්පූර්ණ විග්‍රහය | රු. 990/-"]).
     * "hastha_kinetic_gold": Creative kinetic Sinhala+English word-by-word pop-up + millisecond blur pulse + AI visuals/icons/stickers over the Hastha Rahas royal maroon-gold theme!
   - `sub_items`: Array of 2-6 short strings ONLY when using `hastha_palm_reveal`, `hastha_feature_cards`, `hastha_steps`, or `hastha_price_rays` (otherwise [])."""
    else:
            playback_rate = 1.0

        enriched = dict(seg)
        enriched.update({
            "clip_index": clip_idx,
            "clip_filename": clip_meta["filename"],
            "trim_start": round(trim_start, 3),
            "trim_end": round(trim_end, 3),
            "motion_type": motion,
            "speed_effect": speed_effect,
            "playback_rate": playback_rate,
            "has_face": clip_meta["analysis"]["has_face"],
            "face_center": clip_meta["analysis"]["avg_face_center"],
            "reason": str(a.get("reason", "")),
        })
        enriched_segments.append(enriched)

    return enriched_segments


def generate_single_image_with_gemini(
    api_key: str,
    prompt_text: str,
    out_path: Path,
) -> bool:
    """Generate a single 9:16 image with Gemini (supports Gemini image models + Imagen fallback)."""
    client = _make_client(api_key)
    full_prompt = f"{prompt_text}. Vertical 9:16 composition, cinematic lighting, ultra clean, NO text, NO letters, NO watermark."

    image_models = ["gemini-2.5-flash-image", "gemini-2.0-flash-exp-image-generation"]
    imagen_models: List[str] = []
    try:
        for m in client.models.list():
            name = (getattr(m, "name", "") or "").replace("models/", "")
            if "imagen" in name.lower():
                if name not in imagen_models:
                    imagen_models.append(name)
            elif "image" in name.lower() and name not in image_models:
                image_models.append(name)
    except Exception:
        pass

    img_bytes: bytes | None = None
    for model_name in image_models:
        try:
            resp = client.models.generate_content(
                model=model_name,
                contents=[full_prompt],
                config=types.GenerateContentConfig(
                    response_modalities=["IMAGE", "TEXT"],
                ),
            )
            for cand in (resp.candidates or []):
                for part in (cand.content.parts or []):
                    inline = getattr(part, "inline_data", None)
                    if inline and getattr(inline, "data", None):
                        img_bytes = inline.data
                        break
                if img_bytes:
                    break
            if img_bytes:
                break
        except Exception:
            continue

    if not img_bytes:
        for im_model in (imagen_models or ["imagen-3.0-generate-002"]):
            try:
                res = client.models.generate_images(
                    model=im_model,
                    prompt=full_prompt,
                    config=types.GenerateImagesConfig(
                        number_of_images=1,
                        aspect_ratio="9:16",
                    ),
                )
                gen = (getattr(res, "generated_images", None) or [])
                if gen and getattr(gen[0], "image", None) and getattr(gen[0].image, "image_bytes", None):
                    img_bytes = gen[0].image.image_bytes
                    break
            except Exception:
                continue

    if img_bytes:
        out_path.write_bytes(img_bytes)
        return True
    return False


def generate_scene_images_with_gemini(
    api_key: str,
    segments: List[Dict[str, Any]],
    media_dir: Path,
    project_id: str,
    base_url: str,
    max_images: int = 5,
) -> List[Dict[str, Any]]:
    """Generate AI background / floating card images via Gemini for segments that specify image_prompt."""
    generated_count = 0

    for seg in segments:
        if generated_count >= max_images:
            break
        prompt_text = (seg.get("image_prompt") or "").strip()
        if not prompt_text and seg.get("layout_style") in {"motion_card", "broll_float"}:
            prompt_text = f"Cinematic vertical 9:16 moody aesthetic background for: {seg.get('text', 'creative story')}, high contrast, no text"
        if not prompt_text and seg.get("icon_type") in {"location", "money"} and generated_count < 3:
            prompt_text = f"Cinematic vertical 9:16 atmospheric photography representing: {seg.get('text', 'scene')}, dramatic lighting, no text"
        if not prompt_text:
            continue

        fname = f"gen_img_{seg['id']}_{int(time.time())}.png"
        out_path = media_dir / fname
        if generate_single_image_with_gemini(api_key, prompt_text, out_path):
            seg["bg_image_url"] = f"{base_url}/api/projects/{project_id}/media/{fname}"
            generated_count += 1

    return segments


def analyze_text_only_with_gemini(
    api_key: str,
    script_text: str,
    style_hint: str = "Viral Sinhala/English kinetic reel",
    edit_style: str = "option3",
) -> Dict[str, Any]:
    """Build a full kinetic reel timeline when the user only provides text/script (no audio or video)."""
    client = _make_client(api_key)
    opt4_hint = ""
    if edit_style == "option4":
        opt4_hint = """
Use Option 4 (Hastha Rahas Royal Mystic Maroon + Gold) layouts:
- "hastha_palm_reveal" (with `sub_items`: 2-4 palm/key callouts)
- "hastha_feature_cards" (with `sub_items`: 4-6 short category labels)
- "hastha_steps" (with `sub_items`: 2-3 numbered steps)
- "hastha_price_rays" (with `sub_items`: 1-2 offer/price pills)
- "hastha_kinetic_gold" (punchy kinetic text over Hastha Rahas background)
"""
    prompt = f"""
You are an expert viral short-form video editor. The user provided ONLY text/script (no audio or video clips):
\"\"\"
{script_text.strip()}
\"\"\"
Style goal: {style_hint}
{opt4_hint}
Break this script into tight, punchy kinetic segments (1.4s to 2.8s each) starting from 0.0s.
Choose rich animations, `sub_items` (when using card/step/palm layouts), `icon_type`, `sticker_type`, `image_prompt` (for 2-3 key moments), `sfx` (including ASMR sounds like "asmr_shimmer", "asmr_tap", "asmr_ting", "whoosh", "pop", "boom"), and word-level timings.

Return ONLY valid JSON with `"language_detected"` and `"segments"` matching the exact schema.
"""
    data = _generate_json_with_fallback(client, [prompt], temperature=0.2)
    raw_segments = sorted(data.get("segments") or [], key=lambda x: float(x.get("start", 0.0)))
    cleaned: List[Dict[str, Any]] = []
    cur_t = 0.0
    for idx, seg in enumerate(raw_segments):
        txt = str(seg.get("text", "")).strip()
        if not txt:
            continue
        dur = max(1.2, min(3.5, float(seg.get("end", cur_t + 1.8)) - float(seg.get("start", cur_t))))
        s = round(cur_t, 3)
        e = round(cur_t + dur, 3)
        cur_t = e
        sub_items = [str(x).strip() for x in (seg.get("sub_items") or []) if str(x).strip()][:6]
        item = {
            "id": idx + 1,
            "start": s,
            "end": e,
            "text": txt,
            "header_text": str(seg.get("header_text", "")).strip(),
            "sub_items": sub_items,
            "image_prompt": str(seg.get("image_prompt", "")).strip(),
            "image_placement": "floating_card",
            "icon_type": _infer_icon_type(txt),
            "sticker_type": _infer_sticker_type(txt),
            "blur_pulse": idx % 2 == 0,
            "badge": "",
            "emphasis_words": list(seg.get("emphasis_words") or []),
            "accent_color": "gold" if edit_style == "option4" else (seg.get("accent_color", "orange") if seg.get("accent_color") in {"orange", "green", "red", "gold"} else "orange"),
            "layout_style": seg.get("layout_style", "hastha_kinetic_gold" if edit_style == "option4" else "kinetic_pop"),
            "sfx": seg.get("sfx", "asmr_shimmer" if edit_style == "option4" else "asmr_tap"),
            "visual_cue": "motion_graphics",
        }
        item["words"] = _normalize_words(item)
        cleaned.append(item)
    return {"language_detected": data.get("language_detected", "si-en"), "segments": cleaned}


def analyze_silent_clips_with_gemini(
    api_key: str,
    clips_info: List[Dict[str, Any]],
    total_duration: float,
    style_hint: str,
) -> Dict[str, Any]:
    """Generate a kinetic reel plan from visual keyframes when raw video has no audio."""
    client = _make_client(api_key)
    contents: List[Any] = []
    for c in clips_info:
        contents.append(f"Clip {c['clip_index']} ({c['filename']}, duration={c['analysis']['duration']}s):")
        for kf in c.get("keyframes", []):
            kf_path = Path(kf["path"])
            if kf_path.exists():
                contents.append(types.Part.from_bytes(data=kf_path.read_bytes(), mime_type="image/jpeg"))

    prompt = f"""
You are an expert viral short-form video editor. The user provided silent raw video clips (total timeline duration: {total_duration:.2f}s) with NO voiceover audio.
Style goal: {style_hint}

Look at the keyframes and create a dynamic {total_duration:.2f}s visual story with punchy English/Sinhala kinetic captions, top headers, and 1-2 AI background image prompts covering 0.0s to {total_duration:.2f}s.
Return ONLY valid JSON with `"language_detected"` and `"segments"` matching the exact schema (each segment having `id`, `start`, `end`, `text`, `header_text`, `image_prompt`, `emphasis_words`, `accent_color`, `layout_style`, `sfx`, `visual_cue`, `words`).
"""
    contents.append(prompt)
    data = _generate_json_with_fallback(client, contents, temperature=0.35)
    raw_segments = sorted(data.get("segments") or [], key=lambda x: float(x.get("start", 0.0)))
    cleaned: List[Dict[str, Any]] = []
    prev_end = 0.0
    for idx, seg in enumerate(raw_segments):
        s = max(prev_end, max(0.0, float(seg.get("start", prev_end))))
        e = min(total_duration, float(seg.get("end", s + 2.0)))
        if e <= s + 0.2:
            continue
        prev_end = e
        raw_icon = str(seg.get("icon_type", "")).strip().lower()
        if raw_icon not in {"call", "whatsapp", "message", "follow", "location", "money", "none"}:
            raw_icon = "none"
        inferred_icon = _infer_icon_type(str(seg.get("text", "")))
        icon_type = inferred_icon if inferred_icon != "none" else raw_icon

        sub_items = [str(x).strip() for x in (seg.get("sub_items") or []) if str(x).strip()][:6]

        item = {
            "id": idx + 1,
            "start": round(s, 3),
            "end": round(e, 3),
            "text": str(seg.get("text", "")).strip(),
            "header_text": str(seg.get("header_text", "")).strip(),
            "sub_items": sub_items,
            "image_prompt": str(seg.get("image_prompt", "")).strip(),
            "icon_type": icon_type,
            "badge": "",
            "emphasis_words": list(seg.get("emphasis_words") or []),
            "accent_color": seg.get("accent_color", "orange") if seg.get("accent_color") in {"orange", "green"} else "orange",
            "layout_style": seg.get("layout_style", "kinetic_pop"),
            "sfx": seg.get("sfx", "whoosh"),
            "visual_cue": seg.get("visual_cue", "talking_head_face"),
        }
        item["words"] = _normalize_words(item)
        cleaned.append(item)

    # Auto-split any overly long segments (>4 words) into punchy 2-3 word chunks
    final_segments: List[Dict[str, Any]] = []
    for seg in cleaned:
        words = seg.get("words") or []
        if len(words) <= 4 or seg.get("sub_items"):
            final_segments.append(seg)
            continue
        chunk_size = 3
        for ci in range(0, len(words), chunk_size):
            chunk_words = words[ci : ci + chunk_size]
            if not chunk_words:
                continue
            cs = float(chunk_words[0]["start"])
            ce = float(chunk_words[-1]["end"])
            if ce <= cs + 0.1:
                ce = min(audio_duration, cs + 0.5)
            # Ensure at least one word in the chunk is highlighted for mixed large+small sizing
            if not any(w.get("highlight") for w in chunk_words):
                longest = max(chunk_words, key=lambda w: len(w.get("word", "")))
                longest["highlight"] = True
            sub = dict(seg)
            sub["start"] = round(cs, 3)
            sub["end"] = round(ce, 3)
            sub["text"] = " ".join(w["word"] for w in chunk_words)
            sub["words"] = chunk_words
            sub["icon_type"] = _infer_icon_type(sub["text"]) if _infer_icon_type(sub["text"]) != "none" else seg.get("icon_type", "none")
            final_segments.append(sub)

    for idx, seg in enumerate(final_segments):
        seg["id"] = idx + 1
    cleaned = final_segments
    return {"language_detected": data.get("language_detected", "en"), "segments": cleaned}
