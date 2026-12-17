import React, { useEffect, useRef, useState } from "react";
import { Player } from "@remotion/player";
import {
  Clapperboard,
  Download,
  FileText,
  Film,
  FolderOpen,
  KeyRound,
  Music,
  Save,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Wand2,
  X,
} from "lucide-react";
import { AutoReelComposition } from "./remotion/AutoReelComposition";
import {
  LayoutStyle,
  MotionType,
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

const SINHALA_FONTS = [
  { value: "gemunu", label: "Gemunu Libre (Bold Viral)" },
  { value: "abhaya", label: "Abhaya Libre (FM Abhaya Style)" },
  { value: "yaldevi", label: "Yaldevi (Modern Clean)" },
  { value: "noto", label: "Noto Sans Sinhala (Classic)" },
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

const KinetixCutLogo: React.FC = () => (
  <svg width="30" height="30" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="kcGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FF7A00" />
        <stop offset="50%" stopColor="#FF3B30" />
        <stop offset="100%" stopColor="#00E5FF" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="32" height="32" rx="9" fill="#141824" stroke="url(#kcGrad)" strokeWidth="2.2" />
    <path d="M12 10L25 18L12 26V10Z" fill="url(#kcGrad)" />
    <path d="M9 14L17 18L9 22" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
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
    "Viral Sinhala & English kinetic reel: fast cuts, two-tone highlights, top impact headers, face-centered zoom, AI background visuals, and subtle SFX"
  );
  const [sinhalaFont, setSinhalaFont] = useState<string>("gemunu");
  const [enhanceMode, setEnhanceMode] = useState<string>("vibrant");
  const [scriptText, setScriptText] = useState<string>("");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [clipFiles, setClipFiles] = useState<File[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [status, setStatus] = useState<JobStatus | null>(null);
  const [timeline, setTimeline] = useState<TimelineData | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveToast, setSaveToast] = useState<string>("");
  const [downloadMsg, setDownloadMsg] = useState<string>("");
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [savedProjects, setSavedProjects] = useState<SavedProjectItem[]>([]);

  const audioInputRef = useRef<HTMLInputElement>(null);
  const clipsInputRef = useRef<HTMLInputElement>(null);
  const scriptInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    localStorage.setItem("gemini_api_key", apiKey);
  }, [apiKey]);

  const fetchSavedProjects = async () => {
    try {
      const res = await fetch("/api/projects");
      if (res.ok) {
        setSavedProjects(await res.json());
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchSavedProjects();
  }, []);

  // Auto-load saved Gemini API key & connection status on startup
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
          setKeyStatus({
            state: "connected",
            message: `Connected (${data.connected_model})`,
          });
          return;
        }
        const form = new FormData();
        form.append("api_key", savedKey);
        const testRes = await fetch("/api/test-key", { method: "POST", body: form });
        if (testRes.ok && !cancelled) {
          const testData = await testRes.json();
          setKeyStatus({
            state: "connected",
            message: `Connected (${testData.model})`,
          });
        }
      } catch {
        // ignore startup fetch errors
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

  // Poll job status while processing or rendering
  useEffect(() => {
    if (!projectId) return;
    if (
      status?.state === "ready" ||
      status?.state === "rendered" ||
      status?.state === "error"
    ) {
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
            fetchSavedProjects();
          }
        }
      } catch {
        // ignore transient poll errors
      }
    }, 1500);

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
      setSinhalaFont(tl.sinhala_font || "gemunu");
      setDownloadMsg("");
      if (stRes.ok) {
        setStatus(await stRes.json());
      } else {
        setStatus({
          project_id: pid,
          state: "ready",
          progress: 100,
          message: "Loaded saved project",
        });
      }
      setProjectsOpen(false);
    }
  };

  const handleAnalyze = async () => {
    if (!apiKey.trim()) {
      alert("Please enter your Gemini API Key first.");
      return;
    }
    if (clipFiles.length === 0) {
      alert("Please upload at least one raw video clip.");
      return;
    }

    const form = new FormData();
    form.append("api_key", apiKey.trim());
    form.append("style_hint", styleHint);
    form.append("sinhala_font", sinhalaFont);
    form.append("enhance_mode", enhanceMode);
    form.append("script_text", scriptText);
    if (audioFile) {
      form.append("audio", audioFile);
    }
    clipFiles.forEach((f) => form.append("clips", f));

    setTimeline(null);
    setDownloadMsg("");
    setStatus({
      project_id: "",
      state: "processing",
      progress: 3,
      message: "Uploading media to local backend...",
    });

    const res = await fetch("/api/analyze", {
      method: "POST",
      body: form,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: "Upload failed" }));
      setStatus({
        project_id: "",
        state: "error",
        progress: 0,
        message: "Failed to start analysis",
        error: err.detail || "Unknown error",
      });
      return;
    }
    const data = await res.json();
    setProjectId(data.project_id);
  };

  const handleSegmentUpdate = (
    segId: number,
    patch: Partial<TimelineSegment>
  ) => {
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
  };

  const handleSplitSegment = (segId: number, cursorPos: number) => {
    if (!timeline) return;
    const targetIdx = timeline.segments.findIndex((s) => s.id === segId);
    if (targetIdx === -1) return;
    const seg = timeline.segments[targetIdx];
    const fullText = seg.text;

    let leftText = fullText.slice(0, cursorPos).trim();
    let rightText = fullText.slice(cursorPos).trim();

    // If cursor is at very start/end, split at middle word boundary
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

    const seg1: TimelineSegment = {
      ...seg,
      end: splitTime,
      text: leftText,
      words: buildWords(leftTokens, seg.start, splitTime),
    };
    const seg2: TimelineSegment = {
      ...seg,
      start: splitTime,
      text: rightText,
      words: buildWords(rightTokens, splitTime, seg.end),
    };

    const nextSegments = [
      ...timeline.segments.slice(0, targetIdx),
      seg1,
      seg2,
      ...timeline.segments.slice(targetIdx + 1),
    ].map((s, idx) => ({ ...s, id: idx + 1 }));

    setTimeline({ ...timeline, segments: nextSegments });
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
    setStatus({
      project_id: projectId,
      state: "rendering",
      progress: 5,
      message: "Starting Remotion MP4 render...",
    });
    await fetch(`/api/projects/${projectId}/render`, { method: "POST" });
  };

  const handleDownloadMp4 = async () => {
    if (!projectId) return;
    setDownloadMsg("Saving MP4...");
    try {
      // 1. Native pywebview Save As dialog when running in desktop app
      if (window.pywebview?.api?.save_mp4) {
        const res = await window.pywebview.api.save_mp4(
          projectId,
          timeline?.project_name || `KinetixCut_${projectId}`
        );
        if (res.cancelled) {
          setDownloadMsg("");
          return;
        }
        if (res.saved && res.path) {
          setDownloadMsg(`Saved to: ${res.path}`);
          return;
        }
      }

      // 2. Fallback: copy directly to user's Downloads folder via backend
      const expRes = await fetch(`/api/projects/${projectId}/export-downloads`, {
        method: "POST",
      });
      if (expRes.ok) {
        const data = await expRes.json();
        setDownloadMsg(`Saved to Downloads: ${data.path}`);
        return;
      }

      // 3. Browser fallback
      window.open(`/api/projects/${projectId}/download`, "_blank");
      setDownloadMsg("Download started in browser.");
    } catch {
      setDownloadMsg("Could not save MP4. Please try again.");
    }
  };

  const isBusy =
    status?.state === "processing" || status?.state === "rendering";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <KinetixCutLogo />
          <span style={{ fontSize: 18, letterSpacing: "-0.02em" }}>
            Kinetix<span style={{ color: "#ff7a00" }}>Cut</span>
          </span>
          <span className="pill pill-orange">Auto Kinetic Studio</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {saveToast && (
            <span style={{ fontSize: 12, color: "#4ade80", fontWeight: 700 }}>
              {saveToast}
            </span>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: "7px 12px", fontSize: 12 }}
            onClick={() => {
              fetchSavedProjects();
              setProjectsOpen((v) => !v);
            }}
          >
            <FolderOpen size={14} color="#ff7a00" />
            Saved Projects ({savedProjects.length})
          </button>
        </div>
      </header>

      {projectsOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.65)",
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
                <FolderOpen size={15} color="#ff7a00" />
                Saved Projects (Re-Edit Anytime)
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: "6px 10px" }}
                onClick={() => setProjectsOpen(false)}
              >
                <X size={14} />
              </button>
            </div>
            <div style={{ overflowY: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
              {savedProjects.length === 0 ? (
                <div style={{ fontSize: 13, color: "var(--muted)" }}>
                  No saved projects yet. Create your first edit!
                </div>
              ) : (
                savedProjects.map((p) => (
                  <div
                    key={p.project_id}
                    className="segment-item"
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{p.project_name}</div>
                      <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 3 }}>
                        {p.duration_sec.toFixed(1)}s • {p.segment_count} scenes{" "}
                        {p.has_rendered ? "• MP4 Ready" : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: "8px 14px", fontSize: 12 }}
                      onClick={() => handleOpenProject(p.project_id)}
                    >
                      Open & Re-Edit
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <main className="workspace-grid">
        {/* LEFT: Upload & AI Controls */}
        <section className="card">
          <div className="card-title">
            <Sparkles size={15} color="#ff7a00" />
            1. Media & Gemini AI Setup
          </div>

          <div>
            <label className="field-label">
              <KeyRound size={12} style={{ verticalAlign: "middle", marginRight: 5 }} />
              Gemini API Key
            </label>
            <div style={{ display: "flex", gap: 8 }}>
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
                style={{ whiteSpace: "nowrap", padding: "10px 14px" }}
                disabled={keyStatus.state === "checking"}
                onClick={handleConnectKey}
              >
                {keyStatus.state === "checking" ? "..." : "Connect"}
              </button>
            </div>
            {keyStatus.message && (
              <div
                style={{
                  fontSize: 11,
                  marginTop: 6,
                  color:
                    keyStatus.state === "connected"
                      ? "#4ade80"
                      : keyStatus.state === "error"
                      ? "#f87171"
                      : "var(--muted)",
                }}
              >
                {keyStatus.message}
              </div>
            )}
          </div>

          <div>
            <label className="field-label">Style & Subtitle Prompt</label>
            <textarea
              className="textarea"
              rows={3}
              value={styleHint}
              onChange={(e) => setStyleHint(e.target.value)}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <div>
              <label className="field-label">Sinhala Font Style</label>
              <select
                className="select"
                value={sinhalaFont}
                onChange={(e) => {
                  const nextFont = e.target.value;
                  setSinhalaFont(nextFont);
                  if (timeline) {
                    setTimeline({ ...timeline, sinhala_font: nextFont });
                  }
                }}
              >
                {SINHALA_FONTS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">Video Quality Enhancer</label>
              <select
                className="select"
                value={enhanceMode}
                onChange={(e) => setEnhanceMode(e.target.value)}
              >
                <option value="vibrant">Vibrant Pro Enhance</option>
                <option value="cinematic">Cinematic Contrast</option>
                <option value="original">Natural (Original)</option>
              </select>
            </div>
          </div>

          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <label className="field-label" style={{ marginBottom: 0 }}>
                <FileText size={12} style={{ verticalAlign: "middle", marginRight: 5 }} />
                Script / Lyrics Text (Optional — for exact sync)
              </label>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: "3px 8px", fontSize: 11 }}
                onClick={() => scriptInputRef.current?.click()}
              >
                Upload .txt
              </button>
              <input
                ref={scriptInputRef}
                type="file"
                accept=".txt,.srt,.md,text/plain"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setScriptText(await file.text());
                  }
                }}
              />
            </div>
            <textarea
              className="textarea"
              rows={2}
              placeholder="Paste Sinhala/English script here or upload a .txt file to sync exact words to audio..."
              value={scriptText}
              onChange={(e) => setScriptText(e.target.value)}
            />
          </div>

          <div>
            <label className="field-label">
              <Music size={12} style={{ verticalAlign: "middle", marginRight: 5 }} />
              Audio Track (Optional — uses raw video audio if empty)
            </label>
            <div
              className="dropzone"
              onClick={() => audioInputRef.current?.click()}
            >
              <Upload size={18} color="#ff7a00" />
              <div style={{ fontSize: 12, marginTop: 6 }}>
                {audioFile ? audioFile.name : "Click to upload MP3 / WAV / M4A"}
              </div>
              <input
                ref={audioInputRef}
                type="file"
                accept="audio/*"
                hidden
                onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
              />
            </div>
          </div>

          <div>
            <label className="field-label">
              <Film size={12} style={{ verticalAlign: "middle", marginRight: 5 }} />
              Raw Video Clips ({clipFiles.length} selected)
            </label>
            <div
              className="dropzone"
              onClick={() => clipsInputRef.current?.click()}
            >
              <Clapperboard size={18} color="#22c55e" />
              <div style={{ fontSize: 12, marginTop: 6 }}>
                {clipFiles.length > 0
                  ? clipFiles.map((f) => f.name).join(", ")
                  : "Click to select multiple MP4 / MOV clips"}
              </div>
              <input
                ref={clipsInputRef}
                type="file"
                accept="video/*"
                multiple
                hidden
                onChange={(e) =>
                  setClipFiles(Array.from(e.target.files || []))
                }
              />
            </div>
          </div>

          <button
            className="btn btn-primary"
            disabled={isBusy}
            onClick={handleAnalyze}
          >
            <Wand2 size={16} />
            {status?.state === "processing"
              ? "AI Editing in Progress..."
              : "Auto-Edit with Gemini AI"}
          </button>

          {status && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div className="progress-bar-wrap">
                <div
                  className="progress-bar-fill"
                  style={{ width: `${status.progress}%` }}
                />
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)" }}>
                {status.message} ({status.progress}%)
              </div>
              {status.error && (
                <div
                  style={{
                    fontSize: 12,
                    color: "#f87171",
                    background: "rgba(248,113,113,0.1)",
                    padding: 8,
                    borderRadius: 8,
                    wordBreak: "break-word",
                  }}
                >
                  {status.error}
                </div>
              )}
            </div>
          )}
        </section>

        {/* CENTER: Live 9:16 Remotion Preview & Render */}
        <section className="card preview-stage">
          <div
            style={{
              width: "100%",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
            }}
          >
            <div className="card-title">
              <Film size={15} color="#22c55e" />
              2. Live 9:16 Kinetic Preview
            </div>
            {timeline && (
              <input
                className="input"
                style={{ maxWidth: 210, padding: "6px 10px", fontSize: 12 }}
                value={timeline.project_name || ""}
                placeholder="Project Name..."
                onChange={(e) =>
                  setTimeline({ ...timeline, project_name: e.target.value })
                }
              />
            )}
          </div>

          <div className="phone-frame">
            {timeline ? (
              <Player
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
              <div
                style={{
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: 24,
                  textAlign: "center",
                  color: "var(--muted)",
                  fontSize: 13,
                }}
              >
                Upload your raw video clips (and optional audio) and click{" "}
                <strong style={{ color: "#fff", marginTop: 4 }}>
                  Auto-Edit with Gemini AI
                </strong>{" "}
                to preview your kinetic reel here.
              </div>
            )}
          </div>

          {timeline && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 8,
                width: "100%",
              }}
            >
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
                <button
                  className="btn btn-ghost"
                  disabled={saving || isBusy}
                  onClick={handleSaveTimeline}
                >
                  <Save size={15} />
                  {saving ? "Saving..." : "Save Project"}
                </button>

                <button
                  className="btn btn-green"
                  disabled={isBusy}
                  onClick={handleRender}
                >
                  <Sparkles size={15} />
                  {status?.state === "rendering"
                    ? "Rendering MP4..."
                    : "Render Final MP4"}
                </button>

                {status?.state === "rendered" && projectId && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleDownloadMp4}
                  >
                    <Download size={15} />
                    Download MP4
                  </button>
                )}
              </div>
              {downloadMsg && (
                <div style={{ fontSize: 12, color: "#4ade80", textAlign: "center" }}>
                  {downloadMsg}
                </div>
              )}
            </div>
          )}
        </section>

        {/* RIGHT: Segment & Face-Motion Timeline Editor */}
        <section className="card">
          <div className="card-title">
            <UserCheck size={15} color="#ff7a00" />
            3. Timeline, Texts & Color Editor
          </div>

          {!timeline ? (
            <div style={{ fontSize: 13, color: "var(--muted)" }}>
              AI-generated segments, Sinhala/English subtitles, custom text colors,
              face-tracking zooms, and SFX triggers will appear here for manual editing.
            </div>
          ) : (
            <div className="segment-list">
              {timeline.segments.map((seg) => (
                <div key={seg.id} className="segment-item">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--muted)" }}>
                      <span>#{seg.id}</span>
                      <input
                        className="input"
                        type="number"
                        step="0.1"
                        min="0"
                        value={seg.start}
                        onChange={(e) =>
                          handleSegmentUpdate(seg.id, { start: Math.max(0, Number(e.target.value)) })
                        }
                        style={{ width: 58, padding: "3px 6px", fontSize: 11 }}
                        title="Start time (sec)"
                      />
                      <span>–</span>
                      <input
                        className="input"
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={seg.end}
                        onChange={(e) =>
                          handleSegmentUpdate(seg.id, { end: Math.max(seg.start + 0.1, Number(e.target.value)) })
                        }
                        style={{ width: 58, padding: "3px 6px", fontSize: 11 }}
                        title="End time (sec)"
                      />
                      <span>s</span>
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      {seg.has_face && (
                        <span className="pill pill-face">Face</span>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost"
                        title="Delete this text segment"
                        style={{ padding: "4px 6px", color: "#f87171", borderColor: "rgba(248,113,113,0.3)" }}
                        onClick={() => handleDeleteSegment(seg.id)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>

                  <input
                    className="input"
                    value={seg.text}
                    title="Press Enter at cursor to split into two parts"
                    onChange={(e) =>
                      handleSegmentUpdate(seg.id, { text: e.target.value })
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const pos = e.currentTarget.selectionStart ?? Math.floor(seg.text.length / 2);
                        handleSplitSegment(seg.id, pos);
                      }
                    }}
                  />
                  <div style={{ fontSize: 10, color: "var(--muted)", marginTop: -4 }}>
                    Tip: Place cursor & press <strong>Enter</strong> to split text into parts
                  </div>

                  {seg.layout_style === "top_header" && (
                    <input
                      className="input"
                      placeholder="Top Header Text (e.g. NO FEES)"
                      value={seg.header_text || ""}
                      onChange={(e) =>
                        handleSegmentUpdate(seg.id, { header_text: e.target.value })
                      }
                    />
                  )}

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: 8,
                    }}
                  >
                    <select
                      className="select"
                      value={seg.layout_style}
                      onChange={(e) =>
                        handleSegmentUpdate(seg.id, {
                          layout_style: e.target.value as LayoutStyle,
                        })
                      }
                    >
                      {LAYOUT_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>

                    <select
                      className="select"
                      value={seg.motion_type}
                      onChange={(e) =>
                        handleSegmentUpdate(seg.id, {
                          motion_type: e.target.value as MotionType,
                        })
                      }
                    >
                      {MOTION_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr auto auto",
                      gap: 8,
                      alignItems: "center",
                    }}
                  >
                    <select
                      className="select"
                      value={seg.clip_index}
                      onChange={(e) =>
                        handleSegmentUpdate(seg.id, {
                          clip_index: Number(e.target.value),
                        })
                      }
                    >
                      {timeline.clips.map((c) => (
                        <option key={c.clip_index} value={c.clip_index}>
                          Clip {c.clip_index + 1}: {c.filename}
                        </option>
                      ))}
                    </select>

                    <label
                      title="Normal Text Color"
                      style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--muted)" }}
                    >
                      Txt
                      <input
                        type="color"
                        value={seg.text_hex || "#FFFFFF"}
                        onChange={(e) =>
                          handleSegmentUpdate(seg.id, { text_hex: e.target.value })
                        }
                        style={{ width: 26, height: 26, border: "none", background: "none", cursor: "pointer" }}
                      />
                    </label>

                    <label
                      title="Highlight / Accent Color"
                      style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--muted)" }}
                    >
                      Hi
                      <input
                        type="color"
                        value={
                          seg.highlight_hex ||
                          (seg.accent_color === "green" ? "#22C55E" : "#FF7A00")
                        }
                        onChange={(e) =>
                          handleSegmentUpdate(seg.id, { highlight_hex: e.target.value })
                        }
                        style={{ width: 26, height: 26, border: "none", background: "none", cursor: "pointer" }}
                      />
                    </label>
                  </div>

                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <span style={{ fontSize: 10, color: "var(--muted)" }}>Presets:</span>
                    {COLOR_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => handleSegmentUpdate(seg.id, { highlight_hex: hex })}
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: "50%",
                          background: hex,
                          border:
                            (seg.highlight_hex || "").toLowerCase() === hex.toLowerCase()
                              ? "2px solid #fff"
                              : "1px solid rgba(255,255,255,0.25)",
                          cursor: "pointer",
                          padding: 0,
                        }}
                      />
                    ))}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "center" }}>
                    <select
                      className="select"
                      value={seg.icon_type || "none"}
                      onChange={(e) =>
                        handleSegmentUpdate(seg.id, { icon_type: e.target.value })
                      }
                    >
                      {ICON_OPTIONS.map((ic) => (
                        <option key={ic.value} value={ic.value}>
                          {ic.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {(seg.layout_style === "motion_card" || seg.layout_style === "broll_float") && (
                    <select
                      className="select"
                      value={seg.bg_theme || (seg.layout_style === "motion_card" ? "emerald" : "teal_ocean")}
                      onChange={(e) =>
                        handleSegmentUpdate(seg.id, { bg_theme: e.target.value })
                      }
                    >
                      {BG_THEME_OPTIONS.map((bg) => (
                        <option key={bg.value} value={bg.value}>
                          BG: {bg.label}
                        </option>
                      ))}
                    </select>
                  )}

                  <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                    <span style={{ fontSize: 10, color: "var(--muted)" }}>Size:</span>
                    <input
                      type="range"
                      min={0.5}
                      max={1.8}
                      step={0.05}
                      value={seg.font_scale ?? 1.0}
                      onChange={(e) =>
                        handleSegmentUpdate(seg.id, { font_scale: Number(e.target.value) })
                      }
                      style={{ width: 85 }}
                    />
                    <span style={{ fontSize: 10, color: "var(--muted)", minWidth: 32 }}>
                      {Math.round((seg.font_scale ?? 1.0) * 100)}%
                    </span>
                    <span style={{ fontSize: 10, color: "var(--muted)", marginLeft: 4 }}>Move:</span>
                    {[
                      { label: "Top", x: 50, y: 24 },
                      { label: "Mid", x: 50, y: 52 },
                      { label: "Bot", x: 50, y: 78 },
                    ].map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: "3px 8px", fontSize: 10 }}
                        onClick={() =>
                          handleSegmentUpdate(seg.id, { text_x: p.x, text_y: p.y })
                        }
                      >
                        {p.label}
                      </button>
                    ))}
                    <span style={{ fontSize: 10, color: "var(--muted)", marginLeft: 4 }}>X</span>
                    <input
                      type="range"
                      min={15}
                      max={85}
                      value={seg.text_x ?? 50}
                      onChange={(e) =>
                        handleSegmentUpdate(seg.id, { text_x: Number(e.target.value) })
                      }
                      style={{ width: 58 }}
                    />
                    <span style={{ fontSize: 10, color: "var(--muted)" }}>Y</span>
                    <input
                      type="range"
                      min={15}
                      max={88}
                      value={seg.text_y ?? 78}
                      onChange={(e) =>
                        handleSegmentUpdate(seg.id, { text_y: Number(e.target.value) })
                      }
                      style={{ width: 58 }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
