import React, { useEffect, useRef, useState } from "react";
import { Player, PlayerRef } from "@remotion/player";
import {
  CheckCircle2,
  Clapperboard,
  Download,
  FileText,
  Film,
  FolderOpen,
  Gauge,
  ImagePlus,
  KeyRound,
  Loader2,
  Music,
  Save,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { AutoReelComposition } from "./remotion/AutoReelComposition";
import {
  LayoutStyle,
  MotionType,
  SpeedEffect,
  TimelineData,
  TimelineSegment,
} from "./remotion/types";

declare global {
  interface Window {
    pywebview?: {
      api?: {
        save_mp4?: (
          projectId: string,
          suggestedName?: string
        ) => Promise<{ saved: boolean; path?: string; cancelled?: boolean; error?: string }>;
      };
    };
  }
}

interface JobStatus {
  project_id: string;
  state: "idle" | "processing" | "ready" | "rendering" | "rendered" | "error";
  progress: number;
  message: string;
  error?: string;
}

interface SavedProjectItem {
  project_id: string;
  project_name: string;
  duration_sec: number;
  segment_count: number;
  updated_at: number;
  has_rendered: boolean;
}

const LAYOUT_OPTIONS: Array<{ value: LayoutStyle; label: string }> = [
  { value: "kinetic_pop", label: "Kinetic Pop (Clean Text)" },
  { value: "gold_blur_stack", label: "Opt5/2: Giant Center Gold + Blur" },
  { value: "purple_animated_cards", label: "Opt5: Purple Animated Grid Cards" },
  { value: "hastha_palm_reveal", label: "Opt4: Hastha Palm Reveal" },
  { value: "hastha_feature_cards", label: "Opt4: Hastha Gold Grid Cards" },
  { value: "hastha_steps", label: "Opt4: Hastha Numbered Steps" },
  { value: "hastha_price_rays", label: "Opt4: Hastha Rays & Price Cards" },
  { value: "hastha_kinetic_gold", label: "Opt4: Hastha Royal Kinetic Gold" },
  { value: "gold_blur_stack", label: "Opt2: Gold Stack + Blur VFX" },
  { value: "paper_editorial", label: "Opt2: Editorial Paper + Red" },
  { value: "noir_spotlight", label: "Opt2: Dark Magnify Spotlight" },
  { value: "collage_stickers", label: "Opt2: Collage + BGM Stickers" },
  { value: "paper_outro", label: "Opt2: Minimal Paper Outro" },
  { value: "top_header", label: "Top Header + Subtitles" },
  { value: "hero_behind", label: "Hero Big Text (HI / Follow)" },
  { value: "motion_card", label: "AI Background Motion Card" },
  { value: "broll_float", label: "Floating B-Roll / AI Card" },
];

const MOTION_OPTIONS: Array<{ value: MotionType; label: string }> = [
  { value: "face_zoom_in", label: "Face Zoom In" },
  { value: "face_zoom_out", label: "Face Zoom Out" },
  { value: "face_pan", label: "Face Pan" },
  { value: "dynamic_tilt", label: "Dynamic Tilt" },
  { value: "broll_float", label: "B-Roll Float" },
];

const SPEED_OPTIONS: Array<{ value: number; label: string; effect: SpeedEffect }> = [
  { value: 0.5, label: "0.5x Slow-Mo (Dramatic)", effect: "slow_mo" },
  { value: 0.65, label: "0.65x Smooth Slow-Mo", effect: "slow_mo" },
  { value: 0.75, label: "0.75x Light Slow-Mo", effect: "slow_mo" },
  { value: 1.0, label: "1.0x Normal Speed", effect: "normal" },
  { value: 1.25, label: "1.25x Crisp Fast", effect: "speed_up" },
  { value: 1.5, label: "1.5x Speed Up", effect: "speed_up" },
  { value: 2.0, label: "2.0x Hyper Fast", effect: "speed_up" },
];

const SINHALA_FONTS = [
  { value: "gemunu", label: "Gemunu Libre (Bold Viral)" },
  { value: "abhaya", label: "Abhaya Libre (FM Abhaya)" },
  { value: "yaldevi", label: "Yaldevi (Modern Clean)" },
  { value: "noto", label: "Noto Sans Sinhala" },
];

const COLOR_PRESETS = ["#FF7A00", "#22C55E", "#38BDF8", "#FF3B30", "#FACC15", "#A855F7"];

const ICON_OPTIONS = [
  { value: "none", label: "Icon: None" },
  { value: "call", label: "Icon: Call (Phone)" },
  { value: "whatsapp", label: "Icon: WhatsApp" },
  { value: "message", label: "Icon: Message / DM" },
  { value: "follow", label: "Icon: + Follow" },
  { value: "location", label: "Icon: Location" },
  { value: "money", label: "Icon: Money (Rs)" },
];

const STICKER_OPTIONS = [
  { value: "none", label: "Sticker: None" },
  { value: "spotify_wave", label: "🎵 Sticker: Spotify BGM Wave" },
  { value: "fire", label: "🔥 Sticker: HOT / Viral" },
  { value: "sparkle", label: "✨ Sticker: MAGIC" },
  { value: "arrow_up", label: "📈 Sticker: GROW" },
  { value: "check", label: "✅ Sticker: DONE" },
  { value: "heart", label: "❤️ Sticker: LOVE" },
  { value: "star", label: "⭐ Sticker: TOP" },
  { value: "warning", label: "⚠️ Sticker: ALERT" },
  { value: "camera", label: "🎬 Sticker: REEL" },
  { value: "clock", label: "⏳ Sticker: NOW" },
  { value: "crown", label: "👑 Sticker: PRO" },
];

const SFX_OPTIONS = [
  { value: "none", label: "Sound: None" },
  { value: "asmr_tap", label: "ASMR: Soft Tap" },
  { value: "asmr_paper", label: "ASMR: Paper Rustle" },
  { value: "asmr_keyboard", label: "ASMR: Key Click" },
  { value: "asmr_shimmer", label: "ASMR: Crystal Shimmer" },
  { value: "asmr_ting", label: "ASMR: Glass Ting" },
  { value: "whoosh", label: "SFX: Whoosh" },
  { value: "pop", label: "SFX: Pop" },
  { value: "boom", label: "SFX: Deep Boom" },
  { value: "riser", label: "SFX: Riser" },
  { value: "chime", label: "SFX: Chime" },
];

const BG_THEME_OPTIONS = [
  { value: "video_bg", label: "Video Clip Only (No Card BG)" },
  { value: "emerald", label: "Emerald Green" },
  { value: "midnight_blue", label: "Midnight Royal Blue" },
  { value: "sunset_amber", label: "Sunset Amber" },
  { value: "royal_purple", label: "Cyber Royal Purple" },
  { value: "crimson_dark", label: "Deep Crimson" },
  { value: "teal_ocean", label: "Ocean Teal" },
  { value: "obsidian_gold", label: "Obsidian Gold" },
];

const AUTOMATION_STAGES = [
  { id: 1, minPct: 5, label: "1. Quality Enhance & Clip Normalize" },
  { id: 2, minPct: 20, label: "2. Face Recognition & Framing" },
  { id: 3, minPct: 45, label: "3. Gemini AI Audio & Text Sync" },
  { id: 4, minPct: 62, label: "4. Slow-Mo, Speed-Up & Motion Cuts" },
  { id: 5, minPct: 75, label: "5. AI Scene Visuals, Icons & SFX Mix" },
];

const ClipzoLogo: React.FC = () => (
  <svg width="32" height="32" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="clipzoGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#00E5FF" />
        <stop offset="52%" stopColor="#A855F7" />
        <stop offset="100%" stopColor="#FF7A00" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="36" height="36" rx="11" fill="#101420" stroke="url(#clipzoGrad)" strokeWidth="2.4" />
    {/* Stylized C-aperture + kinetic play spark */}
    <path
      d="M24.5 11.5C22.8 10.2 20.6 9.5 18.2 9.5C12.8 9.5 8.5 13.8 8.5 19.2V20.8C8.5 26.2 12.8 30.5 18.2 30.5C20.6 30.5 22.8 29.8 24.5 28.5"
      stroke="url(#clipzoGrad)"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path d="M18 14L29 20L18 26V14Z" fill="url(#clipzoGrad)" />
    <circle cx="31.5" cy="10.5" r="2.2" fill="#00E5FF" />
  </svg>
);

export default function App() {
  const [apiKey, setApiKey] = useState<string>(
    () => localStorage.getItem("gemini_api_key") || ""
  );
  const [keyStatus, setKeyStatus] = useState<{
    state: "idle" | "checking" | "connected" | "error";
    message: string;
  }>({ state: "idle", message: "" });
  const [styleHint, setStyleHint] = useState<string>(
    "Viral Sinhala & English kinetic reel: fast cuts, slow-mo & speed-up pacing, two-tone highlights, top headers, face zoom, AI visuals, and subtle SFX"
  );
  const [sinhalaFont, setSinhalaFont] = useState<string>("gemunu");
  const [enhanceMode, setEnhanceMode] = useState<string>("vibrant");
  const [editStyle, setEditStyle] = useState<string>("option1");
  const [bgCategory, setBgCategory] = useState<string>("auto");
  const [scriptText, setScriptText] = useState<string>("");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [clipFiles, setClipFiles] = useState<File[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [status, setStatus] = useState<JobStatus | null>(null);
  const [timeline, setTimeline] = useState<TimelineData | null>(null);
  const [selectedSegId, setSelectedSegId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [generatingImg, setGeneratingImg] = useState(false);
  const [saveToast, setSaveToast] = useState<string>("");
  const [downloadMsg, setDownloadMsg] = useState<string>("");
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [savedProjects, setSavedProjects] = useState<SavedProjectItem[]>([]);

  const audioInputRef = useRef<HTMLInputElement>(null);
  const clipsInputRef = useRef<HTMLInputElement>(null);
  const scriptInputRef = useRef<HTMLInputElement>(null);
  const playerRef = useRef<PlayerRef>(null);

  useEffect(() => {
    localStorage.setItem("gemini_api_key", apiKey);
  }, [apiKey]);

  const fetchSavedProjects = async () => {
    try {
      const res = await fetch("/api/projects");
      if (res.ok) setSavedProjects(await res.json());
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchSavedProjects();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/settings");
        if (!res.ok) return;
        const data = await res.json();
        const savedKey = (data.api_key || "").trim();
        if (!savedKey || cancelled) return;

        setApiKey(savedKey);
        if (data.connected_model) {
          setKeyStatus({ state: "connected", message: `Connected (${data.connected_model})` });
          return;
        }
        const form = new FormData();
        form.append("api_key", savedKey);
        const testRes = await fetch("/api/test-key", { method: "POST", body: form });
        if (testRes.ok && !cancelled) {
          const testData = await testRes.json();
          setKeyStatus({ state: "connected", message: `Connected (${testData.model})` });
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleConnectKey = async () => {
    if (!apiKey.trim()) {
      setKeyStatus({ state: "error", message: "Please paste your Gemini API Key first." });
      return;
    }
    setKeyStatus({ state: "checking", message: "Connecting..." });
    try {
      const form = new FormData();
      form.append("api_key", apiKey.trim());
      const res = await fetch("/api/test-key", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setKeyStatus({ state: "error", message: data.detail || "Connection failed" });
        return;
      }
      setKeyStatus({ state: "connected", message: `Connected (${data.model})` });
    } catch {
      setKeyStatus({ state: "error", message: "Backend unreachable" });
    }
  };

  useEffect(() => {
    if (!projectId) return;
    if (status?.state === "ready" || status?.state === "rendered" || status?.state === "error") {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}/status`);
        if (!res.ok) return;
        const data: JobStatus = await res.json();
        setStatus(data);

        if (data.state === "ready" || data.state === "rendered") {
          const tlRes = await fetch(`/api/projects/${projectId}/timeline`);
          if (tlRes.ok) {
            const tl: TimelineData = await tlRes.json();
            setTimeline(tl);
            setSelectedSegId((prev) => prev ?? tl.segments[0]?.id ?? null);
            fetchSavedProjects();
          }
        }
      } catch {
        // ignore
      }
    }, 1200);

    return () => clearInterval(timer);
  }, [projectId, status?.state]);

  const handleOpenProject = async (pid: string) => {
    const [tlRes, stRes] = await Promise.all([
      fetch(`/api/projects/${pid}/timeline`),
      fetch(`/api/projects/${pid}/status`),
    ]);
    if (tlRes.ok) {
      const tl: TimelineData = await tlRes.json();
      setProjectId(pid);
      setTimeline(tl);
      setSelectedSegId(tl.segments[0]?.id ?? null);
      setSinhalaFont(tl.sinhala_font || "gemunu");
      setDownloadMsg("");
      if (stRes.ok) {
        setStatus(await stRes.json());
      } else {
        setStatus({ project_id: pid, state: "ready", progress: 100, message: "Loaded saved project" });
      }
      setProjectsOpen(false);
    }
  };

  const handleAutomate = async () => {
    if (!apiKey.trim()) {
      alert("Please enter your Gemini API Key first.");
      return;
    }
    if (clipFiles.length === 0 && !audioFile && !scriptText.trim()) {
      alert("Upload video clips, OR provide audio / script text for Option 3 (Default BG Videos).");
      return;
    }

    const form = new FormData();
    form.append("api_key", apiKey.trim());
    form.append("style_hint", styleHint);
    form.append("sinhala_font", sinhalaFont);
    form.append("enhance_mode", enhanceMode);
    form.append("edit_style", editStyle);
    form.append("bg_category", bgCategory);
    form.append("script_text", scriptText);
    if (audioFile) form.append("audio", audioFile);
    clipFiles.forEach((f) => form.append("clips", f));

    setTimeline(null);
    setSelectedSegId(null);
    setDownloadMsg("");
    setStatus({
      project_id: "",
      state: "processing",
      progress: 5,
      message: "Uploading media & starting automated pipeline...",
    });

    const res = await fetch("/api/analyze", { method: "POST", body: form });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: "Upload failed" }));
      setStatus({
        project_id: "",
        state: "error",
        progress: 0,
        message: "Failed to start automation",
        error: err.detail || "Unknown error",
      });
      return;
    }
    const data = await res.json();
    setProjectId(data.project_id);
  };

  const handleSegmentUpdate = (segId: number, patch: Partial<TimelineSegment>) => {
    if (!timeline) return;
    const updatedSegments = timeline.segments.map((s) => {
      if (s.id !== segId) return s;
      const next = { ...s, ...patch };
      if (patch.text !== undefined || patch.start !== undefined || patch.end !== undefined) {
        const tokens = next.text.split(/\s+/).filter(Boolean);
        const dur = Math.max(0.2, next.end - next.start);
        const step = dur / Math.max(1, tokens.length);
        next.words = tokens.map((tok, i) => ({
          word: tok,
          start: Number((next.start + i * step).toFixed(3)),
          end: Number((next.start + (i + 1) * step).toFixed(3)),
          highlight: s.words?.[i]?.highlight ?? i === tokens.length - 1,
        }));
      }
      if (patch.clip_index !== undefined) {
        const clip = timeline.clips.find((c) => c.clip_index === patch.clip_index);
        if (clip) {
          next.clip_url = clip.url;
          next.clip_filename = clip.filename;
          next.has_face = clip.has_face;
          next.face_center = clip.avg_face_center;
        }
      }
      return next;
    });
    setTimeline({ ...timeline, segments: updatedSegments });
  };

  const handleDeleteSegment = (segId: number) => {
    if (!timeline) return;
    const filtered = timeline.segments
      .filter((s) => s.id !== segId)
      .map((s, idx) => ({ ...s, id: idx + 1 }));
    setTimeline({ ...timeline, segments: filtered });
    if (selectedSegId === segId) {
      setSelectedSegId(filtered[0]?.id ?? null);
    }
  };

  const handleSplitSegment = (segId: number, cursorPos: number) => {
    if (!timeline) return;
    const targetIdx = timeline.segments.findIndex((s) => s.id === segId);
    if (targetIdx === -1) return;
    const seg = timeline.segments[targetIdx];
    const fullText = seg.text;

    let leftText = fullText.slice(0, cursorPos).trim();
    let rightText = fullText.slice(cursorPos).trim();
    if (!leftText || !rightText) {
      const words = fullText.split(/\s+/).filter(Boolean);
      if (words.length < 2) return;
      const mid = Math.ceil(words.length / 2);
      leftText = words.slice(0, mid).join(" ");
      rightText = words.slice(mid).join(" ");
    }

    const leftTokens = leftText.split(/\s+/).filter(Boolean);
    const rightTokens = rightText.split(/\s+/).filter(Boolean);
    const totalTokens = Math.max(1, leftTokens.length + rightTokens.length);
    const dur = Math.max(0.4, seg.end - seg.start);
    const splitTime = Number((seg.start + dur * (leftTokens.length / totalTokens)).toFixed(3));

    const buildWords = (tokens: string[], startT: number, endT: number) => {
      const d = Math.max(0.2, endT - startT);
      const step = d / Math.max(1, tokens.length);
      return tokens.map((tok, i) => ({
        word: tok,
        start: Number((startT + i * step).toFixed(3)),
        end: Number((startT + (i + 1) * step).toFixed(3)),
        highlight: i === tokens.length - 1,
      }));
    };

    const seg1: TimelineSegment = { ...seg, end: splitTime, text: leftText, words: buildWords(leftTokens, seg.start, splitTime) };
    const seg2: TimelineSegment = { ...seg, start: splitTime, text: rightText, words: buildWords(rightTokens, splitTime, seg.end) };

    const nextSegments = [
      ...timeline.segments.slice(0, targetIdx),
      seg1,
      seg2,
      ...timeline.segments.slice(targetIdx + 1),
    ].map((s, idx) => ({ ...s, id: idx + 1 }));

    setTimeline({ ...timeline, segments: nextSegments });
  };

  const handleGenerateSegmentImage = async (seg: TimelineSegment) => {
    if (!projectId) return;
    const prompt = (seg.image_prompt || seg.text || "").trim();
    if (!prompt) {
      alert("Enter an image prompt or text first.");
      return;
    }
    setGeneratingImg(true);
    try {
      const form = new FormData();
      form.append("prompt", prompt);
      form.append("api_key", apiKey.trim());
      const res = await fetch(`/api/projects/${projectId}/segments/${seg.id}/generate-image`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.detail || "Image generation failed.");
        return;
      }
      handleSegmentUpdate(seg.id, {
        bg_image_url: data.bg_image_url,
        image_placement: seg.image_placement || "floating_card",
      });
    } finally {
      setGeneratingImg(false);
    }
  };

  const handleSaveTimeline = async () => {
    if (!projectId || !timeline) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/timeline`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(timeline),
      });
      if (res.ok) {
        setSaveToast("Project Saved!");
        fetchSavedProjects();
        setTimeout(() => setSaveToast(""), 2500);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRender = async () => {
    if (!projectId || !timeline) return;
    await handleSaveTimeline();
    setDownloadMsg("");
    setStatus({ project_id: projectId, state: "rendering", progress: 5, message: "Starting safe-mode MP4 export..." });
    await fetch(`/api/projects/${projectId}/render`, { method: "POST" });
  };

  const handleDownloadMp4 = async () => {
    if (!projectId) return;
    setDownloadMsg("Saving MP4...");
    try {
      if (window.pywebview?.api?.save_mp4) {
        const res = await window.pywebview.api.save_mp4(projectId, timeline?.project_name || `CLIPZO_${projectId}`);
        if (res.cancelled) {
          setDownloadMsg("");
          return;
        }
        if (res.saved && res.path) {
          setDownloadMsg(`Saved to: ${res.path}`);
          return;
        }
      }
      const expRes = await fetch(`/api/projects/${projectId}/export-downloads`, { method: "POST" });
      if (expRes.ok) {
        const data = await expRes.json();
        setDownloadMsg(`Saved to Downloads: ${data.path}`);
        return;
      }
      window.open(`/api/projects/${projectId}/download`, "_blank");
      setDownloadMsg("Download started in browser.");
    } catch {
      setDownloadMsg("Could not save MP4. Please try again.");
    }
  };

  const selectAndSeekSegment = (seg: TimelineSegment) => {
    setSelectedSegId(seg.id);
    const fps = timeline?.fps || 30;
    playerRef.current?.seekTo(Math.max(0, Math.round(seg.start * fps)));
  };

  const isBusy = status?.state === "processing" || status?.state === "rendering";
  const selectedSeg =
    timeline?.segments.find((s) => s.id === selectedSegId) ||
    timeline?.segments[0] ||
    null;
  const totalDur = Math.max(1, timeline?.duration_sec || 10);

  return (
    <div className="app-shell">
      {/* CAPCUT-STYLE TOP STUDIO BAR */}
      <header className="topbar">
        <div className="brand">
          <ClipzoLogo />
          <span style={{ fontSize: 18, fontWeight: 900, letterSpacing: "0.04em" }}>
            CLIP<span style={{ background: "linear-gradient(90deg, #00e5ff, #a855f7, #ff7a00)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>ZO</span>
          </span>
          <span className="pill pill-cyan">AI Reel Studio</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {timeline && (
            <input
              className="input"
              style={{ width: 190, padding: "6px 10px", fontSize: 12 }}
              value={timeline.project_name || ""}
              placeholder="Project Name..."
              onChange={(e) => setTimeline({ ...timeline, project_name: e.target.value })}
            />
          )}
          {saveToast && <span style={{ fontSize: 12, color: "#4ade80", fontWeight: 700 }}>{saveToast}</span>}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              fetchSavedProjects();
              setProjectsOpen((v) => !v);
            }}
          >
            <FolderOpen size={14} color="#00e5ff" />
            Projects ({savedProjects.length})
          </button>
          {timeline && (
            <>
              <button className="btn btn-ghost" disabled={saving || isBusy} onClick={handleSaveTimeline}>
                <Save size={14} />
                {saving ? "Saving..." : "Save"}
              </button>
              <button className="btn btn-cyan" disabled={isBusy} onClick={handleRender}>
                <Sparkles size={14} />
                {status?.state === "rendering" ? `Exporting ${status.progress}%` : "Export MP4"}
              </button>
              {status?.state === "rendered" && projectId && (
                <button type="button" className="btn btn-primary" onClick={handleDownloadMp4}>
                  <Download size={14} />
                  Download
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {projectsOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.7)",
            zIndex: 50,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: 20,
          }}
        >
          <div className="card" style={{ width: "100%", maxWidth: 560, maxHeight: "80vh" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div className="card-title">
                <FolderOpen size={15} color="#00e5ff" />
                Saved Projects (Re-Edit Anytime)
              </div>
              <button type="button" className="btn btn-ghost" style={{ padding: "6px 10px" }} onClick={() => setProjectsOpen(false)}>
                <X size={14} />
              </button>
            </div>
            <div style={{ overflowY: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
              {savedProjects.length === 0 ? (
                <div style={{ fontSize: 13, color: "var(--muted)" }}>No saved projects yet.</div>
              ) : (
                savedProjects.map((p) => (
                  <div
                    key={p.project_id}
                    className="segment-item"
                    style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{p.project_name}</div>
                      <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 3 }}>
                        {p.duration_sec.toFixed(1)}s • {p.segment_count} clips {p.has_rendered ? "• MP4 Ready" : ""}
                      </div>
                    </div>
                    <button type="button" className="btn btn-cyan" style={{ padding: "7px 12px" }} onClick={() => handleOpenProject(p.project_id)}>
                      Open & Re-Edit
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <div className="studio-main">
        {/* UPPER 3-PANE CAPCUT WORKSPACE */}
        <main className="workspace-grid">
          {/* LEFT: MEDIA BIN & AUTOMATE CONTROLS */}
          <section className="card card-scroll">
            <div className="card-title">
              <Sparkles size={14} color="#00e5ff" />
              Media Bin & AI Automate
            </div>

            <div>
              <label className="field-label">
                <KeyRound size={11} style={{ verticalAlign: "middle", marginRight: 4 }} />
                Gemini API Key
              </label>
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  className="input"
                  type="password"
                  placeholder="AIzaSy..."
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    if (keyStatus.state !== "idle") setKeyStatus({ state: "idle", message: "" });
                  }}
                />
                <button
                  type="button"
                  className="btn btn-green"
                  style={{ whiteSpace: "nowrap", padding: "8px 12px" }}
                  disabled={keyStatus.state === "checking"}
                  onClick={handleConnectKey}
                >
                  {keyStatus.state === "checking" ? "..." : "Connect"}
                </button>
              </div>
              {keyStatus.message && (
                <div style={{ fontSize: 11, marginTop: 4, color: keyStatus.state === "connected" ? "#4ade80" : "#f87171" }}>
                  {keyStatus.message}
                </div>
              )}
            </div>

            <div>
              <label className="field-label">Edit Style Preset</label>
              <select className="select" value={editStyle} onChange={(e) => setEditStyle(e.target.value)}>
                <option value="option1">Option 1: Viral Talking-Head + Neon</option>
                <option value="option2">Option 2: Editorial Paper, Gold Blur VFX & Noir</option>
                <option value="option3">Option 3: Text + Audio Only (Default Topic BG Videos)</option>
                <option value="option4">Option 4: Hastha Rahas Royal Mystic + Gold Cards</option>
                <option value="option5">Option 5: Giant Center Gold + Purple Animated Cards</option>
              </select>
            </div>

            {(editStyle === "option3" || editStyle === "option4") && (
              <div>
                <label className="field-label">Default Background Video Category</label>
                <select className="select" value={bgCategory} onChange={(e) => setBgCategory(e.target.value)}>
                  <option value="auto">Auto (AI Picks by Topic / Hastha Rahas)</option>
                  <option value="hastha_rahas">Hastha Rahas (Royal Maroon + Gold Zodiac)</option>
                  <option value="astrology">Astrology / Planets & Cosmos</option>
                  <option value="business">Business / Finance & Growth</option>
                  <option value="nature">Nature / Travel & Safari</option>
                  <option value="tech">Tech / AI & Cyber</option>
                  <option value="motivation">Motivation / Dark Luxury</option>
                  <option value="calm">Calm / Aurora Waves</option>
                </select>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div>
                <label className="field-label">Sinhala Font</label>
                <select
                  className="select"
                  value={sinhalaFont}
                  onChange={(e) => {
                    const nextFont = e.target.value;
                    setSinhalaFont(nextFont);
                    if (timeline) setTimeline({ ...timeline, sinhala_font: nextFont });
                  }}
                >
                  {SINHALA_FONTS.map((f) => (
                    <option key={f.value} value={f.value}>{f.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Quality Enhancer</label>
                <select className="select" value={enhanceMode} onChange={(e) => setEnhanceMode(e.target.value)}>
                  <option value="vibrant">Vibrant Pro</option>
                  <option value="cinematic">Cinematic</option>
                  <option value="original">Original</option>
                </select>
              </div>
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <label className="field-label" style={{ marginBottom: 0 }}>
                  <FileText size={11} style={{ verticalAlign: "middle", marginRight: 4 }} />
                  Script Text (Optional)
                </label>
                <button type="button" className="btn btn-ghost" style={{ padding: "2px 8px", fontSize: 10 }} onClick={() => scriptInputRef.current?.click()}>
                  Upload .txt
                </button>
                <input
                  ref={scriptInputRef}
                  type="file"
                  accept=".txt,.srt,.md,text/plain"
                  hidden
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) setScriptText(await file.text());
                  }}
                />
              </div>
              <textarea
                className="textarea"
                rows={2}
                placeholder="Paste script or upload .txt..."
                value={scriptText}
                onChange={(e) => setScriptText(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">Edit Style Preset</label>
              <select className="select" value={editStyle} onChange={(e) => setEditStyle(e.target.value)}>
                <option value="option1">Option 1: Viral Talking-Head + Neon</option>
                <option value="option2">Option 2: Editorial Paper, Gold Blur VFX & Noir</option>
                <option value="option3">Option 3: Text + Audio Only (Default Topic BG Videos)</option>
                <option value="option4">Option 4: Hastha Rahas Royal Mystic + Gold Cards</option>
                <option value="option5">Option 5: Giant Center Gold + Purple Animated Cards</option>
              </select>
            </div>

            {(editStyle === "option3" || editStyle === "option4") && (
              <div>
                <label className="field-label">Default Background Video Category</label>
                <select className="select" value={bgCategory} onChange={(e) => setBgCategory(e.target.value)}>
                  <option value="auto">Auto (AI Picks by Topic / Hastha Rahas)</option>
                  <option value="hastha_rahas">Hastha Rahas (Royal Maroon + Gold Zodiac)</option>
                  <option value="astrology">Astrology / Planets & Cosmos</option>
                  <option value="business">Business / Finance & Growth</option>
                  <option value="nature">Nature / Travel & Safari</option>
                  <option value="tech">Tech / AI & Cyber</option>
                  <option value="motivation">Motivation / Dark Luxury</option>
                  <option value="calm">Calm / Aurora Waves</option>
                </select>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div className="dropzone" onClick={() => audioInputRef.current?.click()}>
                <Music size={15} color="#00e5ff" />
                <div style={{ fontSize: 11, marginTop: 4, overflow: "hidden", textOverflow: "ellipsis" }}>
                  {audioFile ? audioFile.name : "Audio (Optional)"}
                </div>
                <input ref={audioInputRef} type="file" accept="audio/*" hidden onChange={(e) => setAudioFile(e.target.files?.[0] || null)} />
              </div>

              <div className="dropzone" onClick={() => clipsInputRef.current?.click()}>
                <Clapperboard size={15} color="#ff7a00" />
                <div style={{ fontSize: 11, marginTop: 4 }}>
                  {clipFiles.length > 0 ? `${clipFiles.length} Clips Ready` : "Video Clips *"}
                </div>
                <input ref={clipsInputRef} type="file" accept="video/*" multiple hidden onChange={(e) => setClipFiles(Array.from(e.target.files || []))} />
              </div>
            </div>

            <div>
              <label className="field-label">Automation Style Prompt</label>
              <textarea className="textarea" rows={2} value={styleHint} onChange={(e) => setStyleHint(e.target.value)} />
            </div>

            <button className="btn btn-primary" style={{ padding: "12px 16px", fontSize: 13 }} disabled={isBusy} onClick={handleAutomate}>
              <Wand2 size={16} />
              {status?.state === "processing" ? `Automating Edit (${status.progress}%)...` : "Automate Edit"}
            </button>

            {status && (
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                <div className="progress-bar-wrap">
                  <div className="progress-bar-fill" style={{ width: `${status.progress}%` }} />
                </div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>{status.message} ({status.progress}%)</div>
                {status.error && (
                  <div style={{ fontSize: 11, color: "#f87171", background: "rgba(248,113,113,0.1)", padding: 7, borderRadius: 8 }}>
                    {status.error}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* CENTER: 9:16 PLAYER + LIVE AUTO-EDIT VISUALIZER */}
          <section className="card preview-stage">
            <div style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div className="card-title">
                <Film size={14} color="#22c55e" />
                Player • 9:16 Canvas
              </div>
              <span className="pill">1080×1920 • 30fps</span>
            </div>

            <div className="phone-frame">
              {status?.state === "processing" ? (
                <div className="pipeline-box">
                  <div style={{ fontSize: 13, fontWeight: 800, color: "#00e5ff", textAlign: "center", marginBottom: 4 }}>
                    Auto-Editing Your Reel...
                  </div>
                  {AUTOMATION_STAGES.map((st, idx) => {
                    const nextMin = AUTOMATION_STAGES[idx + 1]?.minPct ?? 100;
                    const isDone = status.progress >= nextMin;
                    const isActive = status.progress >= st.minPct && !isDone;
                    return (
                      <div key={st.id} className={`pipeline-step ${isDone ? "done" : isActive ? "active" : ""}`}>
                        {isDone ? (
                          <CheckCircle2 size={14} color="#4ade80" />
                        ) : isActive ? (
                          <Loader2 size={14} color="#00e5ff" />
                        ) : (
                          <span style={{ width: 14, textAlign: "center", opacity: 0.4 }}>•</span>
                        )}
                        <span>{st.label}</span>
                      </div>
                    );
                  })}
                  <div className="progress-bar-wrap" style={{ marginTop: 6 }}>
                    <div className="progress-bar-fill" style={{ width: `${status.progress}%` }} />
                  </div>
                  <div style={{ fontSize: 11, color: "var(--muted)", textAlign: "center" }}>
                    {status.message}
                  </div>
                </div>
              ) : timeline ? (
                <Player
                  ref={playerRef}
                  component={AutoReelComposition}
                  inputProps={timeline as unknown as Record<string, unknown>}
                  durationInFrames={Math.max(1, timeline.duration_frames)}
                  compositionWidth={1080}
                  compositionHeight={1920}
                  fps={timeline.fps || 30}
                  controls
                  loop
                  style={{ width: "100%", height: "100%" }}
                />
              ) : (
                <div style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center", color: "var(--muted)", fontSize: 12 }}>
                  <Upload size={26} color="#00e5ff" style={{ marginBottom: 10 }} />
                  Upload raw video clips and click <strong style={{ color: "#fff", marginTop: 4 }}>Automate Edit</strong> to watch the AI build your reel.
                </div>
              )}
            </div>

            {downloadMsg && (
              <div style={{ fontSize: 12, color: "#4ade80", textAlign: "center" }}>{downloadMsg}</div>
            )}
          </section>

          {/* RIGHT: SELECTED CLIP & TEXT INSPECTOR */}
          <section className="card card-scroll">
            <div className="card-title">
              <Scissors size={14} color="#ff7a00" />
              Inspector {selectedSeg ? `• Clip #${selectedSeg.id}` : ""}
            </div>

            {!selectedSeg || !timeline ? (
              <div style={{ fontSize: 12, color: "var(--muted)" }}>
                Select any clip or subtitle block on the bottom timeline to edit text, speed (slow-mo / fast), colors, icons, and motion.
              </div>
            ) : (
              <div className="segment-item">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--muted)" }}>
                    <input
                      className="input"
                      type="number"
                      step="0.1"
                      min="0"
                      value={selectedSeg.start}
                      onChange={(e) => handleSegmentUpdate(selectedSeg.id, { start: Math.max(0, Number(e.target.value)) })}
                      style={{ width: 58, padding: "4px 6px" }}
                    />
                    <span>–</span>
                    <input
                      className="input"
                      type="number"
                      step="0.1"
                      min="0.1"
                      value={selectedSeg.end}
                      onChange={(e) => handleSegmentUpdate(selectedSeg.id, { end: Math.max(selectedSeg.start + 0.1, Number(e.target.value)) })}
                      style={{ width: 58, padding: "4px 6px" }}
                    />
                    <span>s</span>
                  </div>
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    {selectedSeg.has_face && <span className="pill pill-face">Face</span>}
                    <button
                      type="button"
                      className="btn btn-ghost"
                      title="Delete segment"
                      style={{ padding: "4px 7px", color: "#f87171", borderColor: "rgba(248,113,113,0.3)" }}
                      onClick={() => handleDeleteSegment(selectedSeg.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                <input
                  className="input"
                  value={selectedSeg.text}
                  onChange={(e) => handleSegmentUpdate(selectedSeg.id, { text: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const pos = e.currentTarget.selectionStart ?? Math.floor(selectedSeg.text.length / 2);
                      handleSplitSegment(selectedSeg.id, pos);
                    }
                  }}
                />
                <div style={{ fontSize: 10, color: "var(--muted)", marginTop: -4 }}>
                  Press <strong>Enter</strong> inside text to split into two parts
                </div>

                {selectedSeg.layout_style === "top_header" && (
                  <input
                    className="input"
                    placeholder="Top Header Text (e.g. NO FEES)"
                    value={selectedSeg.header_text || ""}
                    onChange={(e) => handleSegmentUpdate(selectedSeg.id, { header_text: e.target.value })}
                  />
                )}

                {(selectedSeg.layout_style === "purple_animated_cards" || (selectedSeg.layout_style.startsWith("hastha_") && selectedSeg.layout_style !== "hastha_kinetic_gold")) && (
                  <textarea
                    className="textarea"
                    rows={2}
                    placeholder="Card / Step items (one per line)..."
                    value={(selectedSeg.sub_items || []).join("\n")}
                    onChange={(e) =>
                      handleSegmentUpdate(selectedSeg.id, {
                        sub_items: e.target.value.split("\n").map((x) => x.trim()).filter(Boolean),
                      })
                    }
                  />
                )}

                <div>
              <label className="field-label">Edit Style Preset</label>
              <select className="select" value={editStyle} onChange={(e) => setEditStyle(e.target.value)}>
                <option value="option1">Option 1: Viral Talking-Head + Neon</option>
                <option value="option2">Option 2: Editorial Paper, Gold Blur VFX & Noir</option>
                <option value="option3">Option 3: Text + Audio Only (Default Topic BG Videos)</option>
                <option value="option4">Option 4: Hastha Rahas Royal Mystic + Gold Cards</option>
                <option value="option5">Option 5: Giant Center Gold + Purple Animated Cards</option>
              </select>
            </div>

            {(editStyle === "option3" || editStyle === "option4") && (
              <div>
                <label className="field-label">Default Background Video Category</label>
                <select className="select" value={bgCategory} onChange={(e) => setBgCategory(e.target.value)}>
                  <option value="auto">Auto (AI Picks by Topic / Hastha Rahas)</option>
                  <option value="hastha_rahas">Hastha Rahas (Royal Maroon + Gold Zodiac)</option>
                  <option value="astrology">Astrology / Planets & Cosmos</option>
                  <option value="business">Business / Finance & Growth</option>
                  <option value="nature">Nature / Travel & Safari</option>
                  <option value="tech">Tech / AI & Cyber</option>
                  <option value="motivation">Motivation / Dark Luxury</option>
                  <option value="calm">Calm / Aurora Waves</option>
                </select>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <select
                    className="select"
                    value={selectedSeg.layout_style}
                    onChange={(e) => handleSegmentUpdate(selectedSeg.id, { layout_style: e.target.value as LayoutStyle })}
                  >
                    {LAYOUT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  <select
                    className="select"
                    value={selectedSeg.motion_type}
                    onChange={(e) => handleSegmentUpdate(selectedSeg.id, { motion_type: e.target.value as MotionType })}
                  >
                    {MOTION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>

                {/* SPEED / SLOW-MO CONTROL */}
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Gauge size={14} color="#00e5ff" />
                  <select
                    className="select"
                    value={selectedSeg.playback_rate ?? 1.0}
                    onChange={(e) => {
                      const rate = Number(e.target.value);
                      const eff: SpeedEffect = rate < 0.95 ? "slow_mo" : rate > 1.05 ? "speed_up" : "normal";
                      handleSegmentUpdate(selectedSeg.id, { playback_rate: rate, speed_effect: eff });
                    }}
                  >
                    {SPEED_OPTIONS.map((sp) => (
                      <option key={sp.value} value={sp.value}>Speed: {sp.label}</option>
                    ))}
                  </select>
                </div>

                <div>
              <label className="field-label">Edit Style Preset</label>
              <select className="select" value={editStyle} onChange={(e) => setEditStyle(e.target.value)}>
                <option value="option1">Option 1: Viral Talking-Head + Neon</option>
                <option value="option2">Option 2: Editorial Paper, Gold Blur VFX & Noir</option>
                <option value="option3">Option 3: Text + Audio Only (Default Topic BG Videos)</option>
                <option value="option4">Option 4: Hastha Rahas Royal Mystic + Gold Cards</option>
                <option value="option5">Option 5: Giant Center Gold + Purple Animated Cards</option>
              </select>
            </div>

            {(editStyle === "option3" || editStyle === "option4") && (
              <div>
                <label className="field-label">Default Background Video Category</label>
                <select className="select" value={bgCategory} onChange={(e) => setBgCategory(e.target.value)}>
                  <option value="auto">Auto (AI Picks by Topic / Hastha Rahas)</option>
                  <option value="hastha_rahas">Hastha Rahas (Royal Maroon + Gold Zodiac)</option>
                  <option value="astrology">Astrology / Planets & Cosmos</option>
                  <option value="business">Business / Finance & Growth</option>
                  <option value="nature">Nature / Travel & Safari</option>
                  <option value="tech">Tech / AI & Cyber</option>
                  <option value="motivation">Motivation / Dark Luxury</option>
                  <option value="calm">Calm / Aurora Waves</option>
                </select>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <select
                    className="select"
                    value={selectedSeg.clip_index}
                    onChange={(e) => handleSegmentUpdate(selectedSeg.id, { clip_index: Number(e.target.value) })}
                  >
                    {timeline.clips.map((c) => (
                      <option key={c.clip_index} value={c.clip_index}>Clip {c.clip_index + 1}: {c.filename}</option>
                    ))}
                  </select>
                  <select
                    className="select"
                    value={selectedSeg.icon_type || "none"}
                    onChange={(e) => handleSegmentUpdate(selectedSeg.id, { icon_type: e.target.value })}
                  >
                    {ICON_OPTIONS.map((ic) => <option key={ic.value} value={ic.value}>{ic.label}</option>)}
                  </select>
                </div>

                {/* STICKER & ASMR / SFX SELECTORS */}
                <div>
              <label className="field-label">Edit Style Preset</label>
              <select className="select" value={editStyle} onChange={(e) => setEditStyle(e.target.value)}>
                <option value="option1">Option 1: Viral Talking-Head + Neon</option>
                <option value="option2">Option 2: Editorial Paper, Gold Blur VFX & Noir</option>
                <option value="option3">Option 3: Text + Audio Only (Default Topic BG Videos)</option>
                <option value="option4">Option 4: Hastha Rahas Royal Mystic + Gold Cards</option>
                <option value="option5">Option 5: Giant Center Gold + Purple Animated Cards</option>
              </select>
            </div>

            {(editStyle === "option3" || editStyle === "option4") && (
              <div>
                <label className="field-label">Default Background Video Category</label>
                <select className="select" value={bgCategory} onChange={(e) => setBgCategory(e.target.value)}>
                  <option value="auto">Auto (AI Picks by Topic / Hastha Rahas)</option>
                  <option value="hastha_rahas">Hastha Rahas (Royal Maroon + Gold Zodiac)</option>
                  <option value="astrology">Astrology / Planets & Cosmos</option>
                  <option value="business">Business / Finance & Growth</option>
                  <option value="nature">Nature / Travel & Safari</option>
                  <option value="tech">Tech / AI & Cyber</option>
                  <option value="motivation">Motivation / Dark Luxury</option>
                  <option value="calm">Calm / Aurora Waves</option>
                </select>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <select
                    className="select"
                    value={selectedSeg.sticker_type || "none"}
                    onChange={(e) => handleSegmentUpdate(selectedSeg.id, { sticker_type: e.target.value })}
                  >
                    {STICKER_OPTIONS.map((st) => <option key={st.value} value={st.value}>{st.label}</option>)}
                  </select>
                  <select
                    className="select"
                    value={selectedSeg.sfx || "none"}
                    onChange={(e) => handleSegmentUpdate(selectedSeg.id, { sfx: e.target.value })}
                  >
                    {SFX_OPTIONS.map((sf) => <option key={sf.value} value={sf.value}>{sf.label}</option>)}
                  </select>
                </div>

                {/* GEMINI AI IMAGE GENERATOR FOR THIS TIMESTAMP */}
                <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: 8, borderRadius: 8, background: "rgba(0, 210, 211, 0.06)", border: "1px solid rgba(0, 210, 211, 0.2)" }}>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      className="input"
                      placeholder="AI Image prompt (e.g. safari jeep, glowing phone)..."
                      value={selectedSeg.image_prompt || ""}
                      onChange={(e) => handleSegmentUpdate(selectedSeg.id, { image_prompt: e.target.value })}
                    />
                    <button
                      type="button"
                      className="btn btn-cyan"
                      style={{ whiteSpace: "nowrap", padding: "7px 10px" }}
                      disabled={generatingImg}
                      onClick={() => handleGenerateSegmentImage(selectedSeg)}
                    >
                      <ImagePlus size={13} />
                      {generatingImg ? "..." : "Gen Img"}
                    </button>
                  </div>
                  {selectedSeg.bg_image_url && (
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <select
                        className="select"
                        value={selectedSeg.image_placement || "floating_card"}
                        onChange={(e) => handleSegmentUpdate(selectedSeg.id, { image_placement: e.target.value as "background" | "floating_card" })}
                      >
                        <option value="floating_card">Image: Floating Card</option>
                        <option value="background">Image: Full Background</option>
                      </select>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: "6px 8px", color: "#f87171" }}
                        onClick={() => handleSegmentUpdate(selectedSeg.id, { bg_image_url: undefined })}
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>

                {(selectedSeg.layout_style === "motion_card" || selectedSeg.layout_style === "broll_float") && (
                  <select
                    className="select"
                    value={selectedSeg.bg_theme || (selectedSeg.layout_style === "motion_card" ? "emerald" : "teal_ocean")}
                    onChange={(e) => handleSegmentUpdate(selectedSeg.id, { bg_theme: e.target.value })}
                  >
                    {BG_THEME_OPTIONS.map((bg) => <option key={bg.value} value={bg.value}>BG: {bg.label}</option>)}
                  </select>
                )}

                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--muted)" }}>
                    <input
                      type="checkbox"
                      checked={Boolean(selectedSeg.blur_pulse)}
                      onChange={(e) => handleSegmentUpdate(selectedSeg.id, { blur_pulse: e.target.checked })}
                    />
                    Blur VFX
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--muted)" }}>
                    Txt
                    <input type="color" value={selectedSeg.text_hex || "#FFFFFF"} onChange={(e) => handleSegmentUpdate(selectedSeg.id, { text_hex: e.target.value })} style={{ width: 24, height: 24, border: "none", background: "none", cursor: "pointer" }} />
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--muted)" }}>
                    Hi
                    <input type="color" value={selectedSeg.highlight_hex || (selectedSeg.accent_color === "green" ? "#22C55E" : "#FF7A00")} onChange={(e) => handleSegmentUpdate(selectedSeg.id, { highlight_hex: e.target.value })} style={{ width: 24, height: 24, border: "none", background: "none", cursor: "pointer" }} />
                  </label>
                  {COLOR_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => handleSegmentUpdate(selectedSeg.id, { highlight_hex: hex })}
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: "50%",
                        background: hex,
                        border: (selectedSeg.highlight_hex || "").toLowerCase() === hex.toLowerCase() ? "2px solid #fff" : "1px solid rgba(255,255,255,0.25)",
                        cursor: "pointer",
                        padding: 0,
                      }}
                    />
                  ))}
                </div>

                <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontSize: 10, color: "var(--muted)" }}>Size:</span>
                  <input type="range" min={0.5} max={1.8} step={0.05} value={selectedSeg.font_scale ?? 1.0} onChange={(e) => handleSegmentUpdate(selectedSeg.id, { font_scale: Number(e.target.value) })} style={{ width: 75 }} />
                  <span style={{ fontSize: 10, color: "var(--muted)" }}>{Math.round((selectedSeg.font_scale ?? 1.0) * 100)}%</span>
                  {[
                    { label: "Top", x: 50, y: 24 },
                    { label: "Mid", x: 50, y: 52 },
                    { label: "Bot", x: 50, y: 78 },
                  ].map((p) => (
                    <button key={p.label} type="button" className="btn btn-ghost" style={{ padding: "3px 7px", fontSize: 10 }} onClick={() => handleSegmentUpdate(selectedSeg.id, { text_x: p.x, text_y: p.y })}>
                      {p.label}
                    </button>
                  ))}
                  <span style={{ fontSize: 10, color: "var(--muted)" }}>X</span>
                  <input type="range" min={15} max={85} value={selectedSeg.text_x ?? 50} onChange={(e) => handleSegmentUpdate(selectedSeg.id, { text_x: Number(e.target.value) })} style={{ width: 50 }} />
                  <span style={{ fontSize: 10, color: "var(--muted)" }}>Y</span>
                  <input type="range" min={15} max={88} value={selectedSeg.text_y ?? 78} onChange={(e) => handleSegmentUpdate(selectedSeg.id, { text_y: Number(e.target.value) })} style={{ width: 50 }} />
                </div>
              </div>
            )}
          </section>
        </main>

        {/* BOTTOM CAPCUT MULTI-TRACK TIMELINE */}
        <section className="timeline-dock">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div className="card-title">
              <Clapperboard size={13} color="#00e5ff" />
              Multi-Track Timeline {timeline ? `• ${timeline.duration_sec.toFixed(1)}s • ${timeline.segments.length} Scenes` : ""}
            </div>
            <div style={{ fontSize: 11, color: "var(--muted)" }}>
              Click any block to inspect, adjust Slow-Mo / Speed-Up, or edit subtitles
            </div>
          </div>

          {!timeline ? (
            <div style={{ fontSize: 12, color: "var(--muted)", padding: "10px 0" }}>
              Timeline tracks (Video + Speed, Kinetic Subtitles + Icons, Audio + SFX) will appear here after Automate Edit completes.
            </div>
          ) : (
            <div className="timeline-tracks">
              {/* TRACK 1: VIDEO & SPEED */}
              <div className="track-row">
                <div className="track-label">Video & Speed</div>
                <div className="track-lane">
                  {timeline.segments.map((seg) => {
                    const leftPct = (seg.start / totalDur) * 100;
                    const widthPct = Math.max(1.8, ((seg.end - seg.start) / totalDur) * 100);
                    const rate = seg.playback_rate ?? 1.0;
                    const bg =
                      rate < 0.95
                        ? "linear-gradient(135deg, #2563eb, #1d4ed8)"
                        : rate > 1.05
                        ? "linear-gradient(135deg, #ea580c, #c2410c)"
                        : "linear-gradient(135deg, #1f2937, #111827)";
                    return (
                      <div
                        key={`v-${seg.id}`}
                        className={`track-block ${selectedSeg?.id === seg.id ? "selected" : ""}`}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%`, background: bg }}
                        onClick={() => selectAndSeekSegment(seg)}
                        title={`Clip ${seg.clip_index + 1} • ${rate}x • ${seg.motion_type}`}
                      >
                        <span>#{seg.id} C{seg.clip_index + 1}</span>
                        {rate !== 1.0 && (
                          <span style={{ color: "#fde047" }}>{rate}x</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* TRACK 2: KINETIC SUBTITLES & ICONS */}
              <div className="track-row">
                <div className="track-label">Texts & Icons</div>
                <div className="track-lane">
                  {timeline.segments.map((seg) => {
                    const leftPct = (seg.start / totalDur) * 100;
                    const widthPct = Math.max(1.8, ((seg.end - seg.start) / totalDur) * 100);
                    return (
                      <div
                        key={`t-${seg.id}`}
                        className={`track-block ${selectedSeg?.id === seg.id ? "selected" : ""}`}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          background: "rgba(255, 122, 0, 0.22)",
                          color: "#ffd6a5",
                        }}
                        onClick={() => selectAndSeekSegment(seg)}
                        title={seg.text}
                      >
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                          {seg.icon_type && seg.icon_type !== "none" ? `[${seg.icon_type}] ` : ""}
                          {seg.text}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* TRACK 3: AUDIO & SFX */}
              <div className="track-row">
                <div className="track-label">Audio & SFX</div>
                <div className="track-lane" style={{ background: "rgba(0, 210, 211, 0.08)" }}>
                  <div
                    className="track-block"
                    style={{
                      left: "0%",
                      width: "100%",
                      background: "linear-gradient(90deg, rgba(0,210,211,0.28), rgba(34,197,94,0.22))",
                      color: "#67e8f9",
                      cursor: "default",
                    }}
                  >
                    <span>Master Audio ({timeline.duration_sec.toFixed(1)}s)</span>
                    <span>{timeline.sfx_events.length} SFX Triggers</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
