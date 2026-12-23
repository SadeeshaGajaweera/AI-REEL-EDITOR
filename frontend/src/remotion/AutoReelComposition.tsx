import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  OffthreadVideo,
  Sequence,
  Video,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useRemotionEnvironment,
  useVideoConfig,
} from "remotion";
import { TimelineData, TimelineSegment } from "./types";

const ACCENT_HEX: Record<string, string> = {
  orange: "#FF7A00",
  green: "#22C55E",
  red: "#D91E2A",
  gold: "#FACC15",
};

const BG_THEMES: Record<string, { bg: string; orb: string }> = {
  emerald: {
    bg: "radial-gradient(circle at 50% 45%, #195e39 0%, #0b2e1b 48%, #04120b 100%)",
    orb: "#22C55E",
  },
  midnight_blue: {
    bg: "radial-gradient(circle at 50% 45%, #163b7a 0%, #0a1b3d 50%, #030917 100%)",
    orb: "#38BDF8",
  },
  sunset_amber: {
    bg: "radial-gradient(circle at 50% 45%, #7c2d12 0%, #3b1206 50%, #120502 100%)",
    orb: "#FF7A00",
  },
  royal_purple: {
    bg: "radial-gradient(circle at 50% 45%, #4c1d95 0%, #220b47 50%, #0b031a 100%)",
    orb: "#A855F7",
  },
  crimson_dark: {
    bg: "radial-gradient(circle at 50% 45%, #7f1d1d 0%, #3b0a0a 50%, #120202 100%)",
    orb: "#EF4444",
  },
  teal_ocean: {
    bg: "radial-gradient(circle at 50% 45%, #115e59 0%, #072f2d 50%, #021211 100%)",
    orb: "#2DD4BF",
  },
  obsidian_gold: {
    bg: "radial-gradient(circle at 50% 45%, #524011 0%, #241b05 50%, #0a0802 100%)",
    orb: "#FACC15",
  },
};

const SINHALA_FONT_MAP: Record<string, string> = {
  gemunu: "'GemunuLibreLocal', 'Space Grotesk', 'Montserrat', sans-serif",
  abhaya: "'AbhayaLibreLocal', 'Space Grotesk', 'Montserrat', sans-serif",
  yaldevi: "'YaldeviLocal', 'Space Grotesk', 'Montserrat', sans-serif",
  noto: "'NotoSansSinhalaLocal', 'Space Grotesk', 'Montserrat', sans-serif",
};

const DISPLAY_STACK =
  "'Syne', 'Bebas Neue', 'GemunuLibreLocal', 'Montserrat', sans-serif";
const SERIF_STACK =
  "'Playfair Display', 'AbhayaLibreLocal', Georgia, serif";

const LocalFontFaces: React.FC = () => (
  <style>
    {`
      @font-face {
        font-family: 'GemunuLibreLocal';
        src: url('${staticFile("fonts/GemunuLibre-ExtraBold.ttf")}') format('truetype');
        font-weight: 400 900;
        font-style: normal;
      }
      @font-face {
        font-family: 'AbhayaLibreLocal';
        src: url('${staticFile("fonts/AbhayaLibre-ExtraBold.ttf")}') format('truetype');
        font-weight: 400 900;
        font-style: normal;
      }
      @font-face {
        font-family: 'YaldeviLocal';
        src: url('${staticFile("fonts/Yaldevi-Bold.ttf")}') format('truetype');
        font-weight: 400 900;
        font-style: normal;
      }
      @font-face {
        font-family: 'NotoSansSinhalaLocal';
        src: url('${staticFile("fonts/NotoSansSinhala-Bold.ttf")}') format('truetype');
        font-weight: 400 900;
        font-style: normal;
      }
    `}
  </style>
);

const AnimatedOverlayIcon: React.FC<{
  iconType?: string;
  textOffsetFrames: number;
  textDurationFrames: number;
}> = ({ iconType, textOffsetFrames, textDurationFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (!iconType || iconType === "none") return null;

  const localFrame = frame - textOffsetFrames;
  if (localFrame < -2 || localFrame > textDurationFrames) return null;

  const pop = spring({
    frame: Math.max(0, localFrame),
    fps,
    config: { damping: 9, stiffness: 260, mass: 0.55 },
  });

  const scale = interpolate(pop, [0, 1], [0.2, 1.0]);
  const wiggle =
    iconType === "call" || iconType === "whatsapp"
      ? Math.sin((localFrame / fps) * 18) * 7
      : Math.sin((localFrame / fps) * 6) * 3;
  const pulseRing = 1 + (Math.sin((localFrame / fps) * 10) * 0.12 + 0.12);

  const renderSvg = () => {
    if (iconType === "call") {
      return (
        <div
          style={{
            width: 112,
            height: 112,
            borderRadius: "50%",
            background: "linear-gradient(135deg, #22C55E, #16A34A)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 14px 40px rgba(34,197,94,0.65), 0 0 0 10px rgba(34,197,94,0.22)",
            border: "3px solid rgba(255,255,255,0.65)",
          }}
        >
          <svg width="58" height="58" viewBox="0 0 24 24" fill="none">
            <path
              d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"
              fill="#FFFFFF"
            />
          </svg>
        </div>
      );
    }
    if (iconType === "whatsapp") {
      return (
        <div
          style={{
            width: 112,
            height: 112,
            borderRadius: "50%",
            background: "linear-gradient(135deg, #25D366, #128C7E)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 14px 40px rgba(37,211,102,0.65)",
            border: "3px solid rgba(255,255,255,0.7)",
          }}
        >
          <svg width="62" height="62" viewBox="0 0 24 24" fill="none">
            <path
              d="M20.5 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20.5l1.5-4.8A8.5 8.5 0 1 1 20.5 11.5z"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M9.5 8.8c.2-.4.4-.4.7-.4h.6c.2 0 .4.1.5.4l.7 1.7c.1.2 0 .5-.1.6l-.5.6c-.1.1-.1.3 0 .5a6.5 6.5 0 0 0 2.4 2.3c.2.1.4.1.5 0l.7-.7c.2-.2.4-.2.6-.1l1.6.8c.2.1.4.3.3.6-.1.9-.9 1.6-1.9 1.6-2.5 0-5.8-2.9-6.3-5.6-.2-.7 0-1.4.2-1.7z"
              fill="#FFFFFF"
            />
          </svg>
        </div>
      );
    }
    if (iconType === "message") {
      return (
        <div
          style={{
            width: 106,
            height: 106,
            borderRadius: "28px",
            background: "linear-gradient(135deg, #38BDF8, #2563EB)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 14px 36px rgba(56,189,248,0.6)",
            border: "3px solid rgba(255,255,255,0.65)",
          }}
        >
          <svg width="54" height="54" viewBox="0 0 24 24" fill="none">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" fill="#FFFFFF" />
          </svg>
        </div>
      );
    }
    if (iconType === "follow") {
      return (
        <div
          style={{
            padding: "14px 32px",
            borderRadius: 999,
            background: "linear-gradient(135deg, #FF3B30, #FF7A00)",
            color: "#fff",
            fontWeight: 900,
            fontSize: 34,
            letterSpacing: "0.06em",
            boxShadow: "0 14px 36px rgba(255,59,48,0.6)",
            border: "2.5px solid rgba(255,255,255,0.7)",
          }}
        >
          + FOLLOW
        </div>
      );
    }
    if (iconType === "location") {
      return (
        <div
          style={{
            width: 104,
            height: 104,
            borderRadius: "50%",
            background: "linear-gradient(135deg, #FF7A00, #EA580C)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 14px 36px rgba(255,122,0,0.6)",
            border: "3px solid rgba(255,255,255,0.65)",
          }}
        >
          <svg width="52" height="52" viewBox="0 0 24 24" fill="none">
            <path
              d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"
              fill="#FFFFFF"
            />
            <circle cx="12" cy="10" r="3.2" fill="#EA580C" />
          </svg>
        </div>
      );
    }
    // money
    return (
      <div
        style={{
          width: 104,
          height: 104,
          borderRadius: "50%",
          background: "linear-gradient(135deg, #FACC15, #CA8A04)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 14px 36px rgba(250,204,21,0.55)",
          border: "3px solid rgba(255,255,255,0.75)",
          color: "#111827",
          fontWeight: 900,
          fontSize: 44,
        }}
      >
        Rs
      </div>
    );
  };

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        marginBottom: 22,
        transform: `scale(${(scale * pulseRing).toFixed(3)}) rotate(${wiggle.toFixed(1)}deg)`,
      }}
    >
      {renderSvg()}
    </div>
  );
};

const STICKER_META: Record<string, { emoji: string; bg: string; label: string }> = {
  spotify_wave: { emoji: "🎵", bg: "linear-gradient(135deg, #1DB954, #111827)", label: "BGM" },
  fire: { emoji: "🔥", bg: "linear-gradient(135deg, #FF512F, #F09819)", label: "HOT" },
  sparkle: { emoji: "✨", bg: "linear-gradient(135deg, #A855F7, #00E5FF)", label: "MAGIC" },
  arrow_up: { emoji: "📈", bg: "linear-gradient(135deg, #16A34A, #22C55E)", label: "GROW" },
  check: { emoji: "✅", bg: "linear-gradient(135deg, #059669, #10B981)", label: "DONE" },
  heart: { emoji: "❤️", bg: "linear-gradient(135deg, #E11D48, #FB7185)", label: "LOVE" },
  star: { emoji: "⭐", bg: "linear-gradient(135deg, #EAB308, #F59E0B)", label: "TOP" },
  warning: { emoji: "⚠️", bg: "linear-gradient(135deg, #DC2626, #F97316)", label: "ALERT" },
  camera: { emoji: "🎬", bg: "linear-gradient(135deg, #2563EB, #06B6D4)", label: "REEL" },
  clock: { emoji: "⏳", bg: "linear-gradient(135deg, #EA580C, #FACC15)", label: "NOW" },
  crown: { emoji: "👑", bg: "linear-gradient(135deg, #CA8A04, #FDE047)", label: "PRO" },
};

const AnimatedSticker: React.FC<{
  stickerType?: string;
  textOffsetFrames: number;
  textDurationFrames: number;
}> = ({ stickerType, textOffsetFrames, textDurationFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (!stickerType || stickerType === "none" || !STICKER_META[stickerType]) return null;
  const localFrame = frame - textOffsetFrames;
  if (localFrame < -2 || localFrame > textDurationFrames) return null;

  const meta = STICKER_META[stickerType];
  const pop = spring({
    frame: Math.max(0, localFrame),
    fps,
    config: { damping: 10, stiffness: 260, mass: 0.5 },
  });
  const floatY = Math.sin((localFrame / fps) * 6) * 8;
  const rot = Math.sin((localFrame / fps) * 4) * 5 - 4;
  const scale = interpolate(pop, [0, 1], [0.2, 1.0]);

  return (
    <div
      style={{
        position: "absolute",
        left: 48,
        top: 165,
        zIndex: 5,
        pointerEvents: "none",
        transform: `translateY(${floatY.toFixed(1)}px) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(1)}deg)`,
        opacity: interpolate(pop, [0, 0.3], [0, 1], { extrapolateRight: "clamp" }),
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "12px 22px",
          borderRadius: 999,
          background: meta.bg,
          border: "2.5px solid rgba(255,255,255,0.75)",
          boxShadow: "0 16px 40px rgba(0,0,0,0.55)",
        }}
      >
        <span style={{ fontSize: 44, lineHeight: 1 }}>{meta.emoji}</span>
        <span
          style={{
            fontFamily: DISPLAY_STACK,
            fontSize: 26,
            fontWeight: 900,
            color: "#FFFFFF",
            letterSpacing: "0.08em",
            textShadow: "0 2px 8px rgba(0,0,0,0.4)",
          }}
        >
          {meta.label}
        </span>
      </div>
    </div>
  );
};


const FaceMotionVideo: React.FC<{
  segment: TimelineSegment;
  durationFrames: number;
  isCard?: boolean;
  isIntro?: boolean;
}> = ({ segment, durationFrames, isCard = false, isIntro = false }) => {
  const frame = useCurrentFrame();
  const progress = Math.min(1, Math.max(0, frame / Math.max(1, durationFrames)));

  const cx = segment.face_center?.x ?? 0.5;
  const cy = segment.face_center?.y ?? 0.42;

  let scale = 1.05;
  let tx = 0;
  let ty = 0;
  let rot = 0;

  const entryPunch = isIntro
    ? interpolate(frame, [0, 12], [1.26, 1.0], {
        extrapolateRight: "clamp",
        easing: Easing.out(Easing.exp),
      })
    : interpolate(frame, [0, 7], [1.09, 1.0], {
        extrapolateRight: "clamp",
        easing: Easing.out(Easing.cubic),
      });

  if (segment.motion_type === "face_zoom_in") {
    scale = interpolate(progress, [0, 1], [1.04, 1.24]) * entryPunch;
    tx = interpolate(progress, [0, 1], [0, (0.5 - cx) * 18]);
    ty = interpolate(progress, [0, 1], [0, (0.45 - cy) * 14]);
  } else if (segment.motion_type === "face_zoom_out") {
    scale = interpolate(progress, [0, 1], [1.24, 1.04]);
    tx = interpolate(progress, [0, 1], [(0.5 - cx) * 16, 0]);
    ty = interpolate(progress, [0, 1], [(0.45 - cy) * 12, 0]);
  } else if (segment.motion_type === "face_pan") {
    scale = 1.16 * entryPunch;
    tx = interpolate(progress, [0, 1], [-2.5, 2.5]) + (0.5 - cx) * 12;
    ty = (0.45 - cy) * 10;
  } else if (segment.motion_type === "dynamic_tilt") {
    scale = interpolate(progress, [0, 1], [1.08, 1.18]) * entryPunch;
    rot = interpolate(progress, [0, 1], [-1.4, 1.1]);
  } else {
    scale = interpolate(progress, [0, 1], [1.02, 1.1]);
  }

  // Millisecond background blur pulse VFX (sharp -> 9px blur for ~350ms -> sharp)
  const blurPulsePx = segment.blur_pulse
    ? interpolate(frame, [0, 4, 10, 18], [0, 9, 8, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 0;

  const startFromFrame = Math.max(0, Math.round(segment.trim_start * 30));
  const { isRendering } = useRemotionEnvironment();
  const VideoComp = isRendering ? OffthreadVideo : Video;
  const playbackRate = Math.min(2.5, Math.max(0.4, segment.playback_rate ?? 1.0));

  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        borderRadius: isCard ? 44 : 0,
        backgroundColor: "#0a0a0a",
      }}
    >
      {segment.clip_url ? (
        <VideoComp
          src={segment.clip_url}
          startFrom={startFromFrame}
          playbackRate={playbackRate}
          loop
          muted
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: `${(cx * 100).toFixed(1)}% ${(cy * 100).toFixed(1)}%`,
            transformOrigin: `${cx * 100}% ${cy * 100}%`,
            transform: `scale(${scale.toFixed(4)}) translate(${tx.toFixed(2)}%, ${ty.toFixed(2)}%) rotate(${rot.toFixed(2)}deg)`,
            filter: `contrast(1.07) saturate(1.14)${blurPulsePx > 0.3 ? ` blur(${blurPulsePx.toFixed(1)}px)` : ""}`,
          }}
        />
      ) : null}

      {/* Cinematic vignette for subtitle legibility */}
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.0) 35%, rgba(0,0,0,0.24) 68%, rgba(0,0,0,0.72) 100%)",
          pointerEvents: "none",
        }}
      />

      {/* Intro spotlight sweep */}
      {isIntro && (
        <AbsoluteFill
          style={{
            background: `radial-gradient(circle at ${interpolate(frame, [0, 26], [20, 80], { extrapolateRight: "clamp" })}% 30%, rgba(255,122,0,0.20) 0%, transparent 55%)`,
            opacity: interpolate(frame, [0, 26], [0.85, 0], { extrapolateRight: "clamp" }),
            pointerEvents: "none",
          }}
        />
      )}
    </AbsoluteFill>
  );
};

const KineticWords: React.FC<{
  segment: TimelineSegment;
  textDurationFrames: number;
  fontFamily: string;
  fontSize?: number;
  tiltDeg?: number;
}> = ({
  segment,
  textDurationFrames,
  fontFamily,
  fontSize = 62,
  tiltDeg = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentSec = segment.start + frame / fps;
  const accent = segment.highlight_hex || ACCENT_HEX[segment.accent_color] || ACCENT_HEX.orange;
  const normalTextColor = segment.text_hex || "#FFFFFF";

  const exitFrames = Math.min(5, Math.max(2, Math.floor(textDurationFrames * 0.18)));
  const fadeOut = interpolate(
    frame,
    [Math.max(0, textDurationFrames - exitFrames), Math.max(1, textDurationFrames)],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );
  const exitSlideY = interpolate(
    frame,
    [Math.max(0, textDurationFrames - exitFrames), Math.max(1, textDurationFrames)],
    [0, -10],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const wordCount = segment.words.length;
  const charCount = (segment.text || "").length;
  // Base size for small/secondary words vs large highlighted words (1080x1920 canvas)
  const smallSize =
    charCount > 28 ? 58 :
    wordCount <= 2 ? 78 :
    68;
  const largeSize =
    wordCount === 1 ? 136 :
    charCount > 24 ? 96 :
    116;

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "baseline",
        maxWidth: "90%",
        width: "100%",
        margin: "0 auto",
        gap: "8px 16px",
        padding: "0 36px",
        transform: `rotate(${tiltDeg}deg) translateY(${exitSlideY.toFixed(1)}px)`,
        opacity: fadeOut,
        fontFamily,
        textAlign: "center",
      }}
    >
      {segment.words.map((w, i) => {
        const wordStartFrame = Math.max(0, Math.round((w.start - segment.start) * fps));
        const localFrame = frame - wordStartFrame;
        const pop = spring({
          frame: Math.max(0, localFrame),
          fps,
          config: { damping: 9, stiffness: 280, mass: 0.5 },
        });
        const visible = localFrame >= -1;
        const isActive = currentSec >= w.start && currentSec <= w.end + 0.15;
        const isLarge = w.highlight || (wordCount <= 2 && i === wordCount - 1);

        // Energetic pop-up with overshoot
        const baseScale = visible ? interpolate(pop, [0, 1], [0.3, isActive ? 1.14 : 1.0]) : 0;
        const slideY = visible ? interpolate(pop, [0, 1], [36, 0]) : 36;
        const wordTilt = isLarge ? (i % 2 === 0 ? -2.5 : 2) : 0;
        const opacity = visible ? interpolate(pop, [0, 0.35], [0, 1], { extrapolateRight: "clamp" }) : 0;

        const color = isLarge || isActive ? accent : normalTextColor;
        const sizeMult = segment.font_scale ?? 1.0;
        const computedFontSize = (isLarge ? Math.max(fontSize * 1.15, largeSize) : smallSize) * sizeMult;

        return (
          <span
            key={`${i}-${w.word}`}
            style={{
              display: "inline-block",
              fontSize: computedFontSize,
              fontWeight: isLarge ? 900 : 700,
              color,
              lineHeight: 1.08,
              maxWidth: "100%",
              overflowWrap: "break-word",
              opacity,
              transform: `translateY(${slideY.toFixed(1)}px) scale(${baseScale.toFixed(3)}) rotate(${wordTilt}deg)`,
              textShadow: isLarge
                ? `0 10px 28px rgba(0,0,0,0.92), 0 0 36px ${accent}88`
                : "0 8px 22px rgba(0,0,0,0.96), 0 2px 8px rgba(0,0,0,0.98)",
            }}
          >
            {w.word}
          </span>
        );
      })}
    </div>
  );
};

const HasthaBackdrop: React.FC<{
  segment: TimelineSegment;
  durationFrames: number;
  withRays?: boolean;
}> = ({ segment, durationFrames, withRays = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rot = (frame / fps) * 6;

  return (
    <AbsoluteFill
      style={{
        background:
          "radial-gradient(circle at 50% 42%, #4A1432 0%, #240A18 48%, #12040B 100%)",
      }}
    >
      {segment.clip_url ? (
        <AbsoluteFill style={{ opacity: 0.42 }}>
          <FaceMotionVideo segment={segment} durationFrames={durationFrames} />
        </AbsoluteFill>
      ) : null}

      {/* Rotating Zodiac Wheel */}
      <svg
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: 980,
          height: 980,
          transform: `translate(-50%, -50%) rotate(${rot.toFixed(1)}deg)`,
          opacity: 0.18,
          pointerEvents: "none",
        }}
        viewBox="0 0 400 400"
      >
        <circle cx="200" cy="200" r="185" stroke="#E5B95C" strokeWidth="1.5" fill="none" />
        <circle cx="200" cy="200" r="140" stroke="#E5B95C" strokeWidth="1.2" fill="none" />
        <circle cx="200" cy="200" r="95" stroke="#E5B95C" strokeWidth="1" fill="none" />
        {Array.from({ length: 12 }).map((_, i) => {
          const a = (i * 30 * Math.PI) / 180;
          return (
            <line
              key={i}
              x1={200 + 95 * Math.cos(a)}
              y1={200 + 95 * Math.sin(a)}
              x2={200 + 185 * Math.cos(a)}
              y2={200 + 185 * Math.sin(a)}
              stroke="#E5B95C"
              strokeWidth="1"
            />
          );
        })}
      </svg>

      {/* Optional Rotating Sunburst Rays (for offer/price reveal) */}
      {withRays && (
        <svg
          style={{
            position: "absolute",
            left: "50%",
            top: "56%",
            width: 1400,
            height: 1400,
            transform: `translate(-50%, -50%) rotate(${(rot * 0.7).toFixed(1)}deg)`,
            opacity: 0.14,
            pointerEvents: "none",
          }}
          viewBox="0 0 400 400"
        >
          {Array.from({ length: 18 }).map((_, i) => {
            const a1 = ((i * 20 - 5) * Math.PI) / 180;
            const a2 = ((i * 20 + 5) * Math.PI) / 180;
            return (
              <polygon
                key={i}
                points={`200,200 ${200 + 200 * Math.cos(a1)},${200 + 200 * Math.sin(a1)} ${200 + 200 * Math.cos(a2)},${200 + 200 * Math.sin(a2)}`}
                fill="#FACC15"
              />
            );
          })}
        </svg>
      )}

      {/* Ornate Gold Corner Filigree */}
      {[
        { top: 44, left: 40, rotDeg: 0 },
        { top: 44, right: 40, rotDeg: 90 },
        { bottom: 44, right: 40, rotDeg: 180 },
        { bottom: 44, left: 40, rotDeg: 270 },
      ].map((c, idx) => (
        <svg
          key={idx}
          width="74"
          height="74"
          viewBox="0 0 80 80"
          style={{
            position: "absolute",
            top: c.top,
            left: c.left,
            right: c.right,
            bottom: c.bottom,
            transform: `rotate(${c.rotDeg}deg)`,
            opacity: 0.75,
            pointerEvents: "none",
          }}
        >
          <path d="M4 70 V14 C4 8 8 4 14 4 H70" stroke="#E5B95C" strokeWidth="3" fill="none" />
          <path d="M14 50 V18 C14 15 15 14 18 14 H50" stroke="#E5B95C" strokeWidth="1.6" fill="none" />
          <circle cx="14" cy="14" r="4" fill="#FACC15" />
        </svg>
      ))}
    </AbsoluteFill>
  );
};

const HASTHA_CARD_ICONS = ["❤️", "💼", "💰", "🏠", "✈️", "⭐"];
const HASTHA_STEP_ICONS = ["📸", "📱", "📄"];

const SegmentScene: React.FC<{
  segment: TimelineSegment;
  durationFrames: number;
  textOffsetFrames: number;
  textDurationFrames: number;
  isIntro: boolean;
  sinhalaFontStack: string;
}> = ({
  segment,
  durationFrames,
  textOffsetFrames,
  textDurationFrames,
  isIntro,
  sinhalaFontStack,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const accent = segment.highlight_hex || ACCENT_HEX[segment.accent_color] || ACCENT_HEX.orange;
  const textVisible =
    frame >= textOffsetFrames && frame <= textOffsetFrames + textDurationFrames;

  // Zero-black-shade transition: solid opacity=1 with crisp whip-zoom/slide entrance
  const crossIn = 1;

  const enterSpring = spring({
    frame: Math.max(0, frame - textOffsetFrames),
    fps,
    config: { damping: 12, stiffness: 210, mass: 0.6 },
  });

  if (segment.layout_style === "hastha_palm_reveal") {
    const callouts = (segment.sub_items && segment.sub_items.length > 0)
      ? segment.sub_items
      : ["හද රේඛාව", "හිස් රේඛාව", "ජීවන රේඛාව"];
    const lineDraw = interpolate(frame, [4, 24], [220, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    return (
      <AbsoluteFill style={{ opacity: crossIn }}>
        <HasthaBackdrop segment={segment} durationFrames={durationFrames} />
        <AnimatedSticker stickerType={segment.sticker_type} textOffsetFrames={textOffsetFrames} textDurationFrames={textDurationFrames} />
        {textVisible && (
          <div style={{ position: "absolute", top: 155, width: "100%", textAlign: "center", padding: "0 48px", zIndex: 4 }}>
            <div style={{ fontFamily: sinhalaFontStack, fontSize: 72 * (segment.font_scale ?? 1.0), fontWeight: 900, color: "#FACC15", textShadow: "0 10px 30px rgba(0,0,0,0.9), 0 0 28px rgba(250,204,21,0.45)", transform: `scale(${enterSpring.toFixed(3)})` }}>
              {segment.text}
            </div>
          </div>
        )}
        {/* Glowing Golden Palm SVG + Animated Palm Lines */}
        <div style={{ position: "absolute", left: "50%", top: "55%", transform: "translate(-50%, -50%)", zIndex: 3 }}>
          <svg width="430" height="520" viewBox="0 0 300 360" fill="none">
            <path
              d="M95 320 V200 L72 135 C68 122 85 114 94 128 L112 168 V74 C112 60 132 60 132 74 V156 V48 C132 34 154 34 154 48 V156 V62 C154 48 176 48 176 62 V164 V95 C176 82 196 82 196 95 V215 L224 176 C234 164 250 176 240 192 L198 268 V320 Z"
              stroke="#E5B95C"
              strokeWidth="4.5"
              fill="rgba(74, 20, 50, 0.55)"
            />
            <circle cx="152" cy="222" r="22" stroke="#FACC15" strokeWidth="2.5" fill="rgba(250,204,21,0.18)" />
            <path d="M112 196 Q155 184 192 204" stroke="#38BDF8" strokeWidth="4" strokeDasharray="220" strokeDashoffset={lineDraw} strokeLinecap="round" />
            <path d="M110 218 Q152 222 188 238" stroke="#FACC15" strokeWidth="4" strokeDasharray="220" strokeDashoffset={lineDraw} strokeLinecap="round" />
            <path d="M126 205 Q138 258 164 294" stroke="#FB7185" strokeWidth="4" strokeDasharray="220" strokeDashoffset={lineDraw} strokeLinecap="round" />
          </svg>
        </div>
        {/* Floating Callout Badges */}
        {callouts.slice(0, 4).map((label, ci) => {
          const pop = spring({ frame: Math.max(0, frame - (textOffsetFrames + 6 + ci * 5)), fps, config: { damping: 11, stiffness: 220 } });
          const positions = [
            { top: "39%", left: "6%" },
            { top: "49%", right: "6%" },
            { top: "63%", left: "6%" },
            { top: "73%", right: "6%" },
          ][ci];
          return (
            <div
              key={ci}
              style={{
                position: "absolute",
                ...positions,
                padding: "10px 20px",
                borderRadius: 14,
                background: "rgba(36, 10, 24, 0.88)",
                border: "1.8px solid #E5B95C",
                color: "#FFFFFF",
                fontFamily: sinhalaFontStack,
                fontSize: 30,
                fontWeight: 800,
                boxShadow: "0 12px 30px rgba(0,0,0,0.65)",
                transform: `scale(${pop.toFixed(3)})`,
                opacity: pop,
                zIndex: 5,
              }}
            >
              {label}
            </div>
          );
        })}
      </AbsoluteFill>
    );
  }

  if (segment.layout_style === "purple_animated_cards" || segment.layout_style === "hastha_feature_cards") {
    const isPurpleOpt5 = segment.layout_style === "purple_animated_cards";
    const items = (segment.sub_items && segment.sub_items.length > 0)
      ? segment.sub_items
      : ["ආදරය හා විවාහය", "රැකියාව හා ව්‍යාපාර", "ධනය හා භාග්‍යය", "පවුල් ජීවිතය", "විදේශ ගමන්", "ඉදිරි මඟ"];
    return (
      <AbsoluteFill
        style={{
          opacity: crossIn,
          background: isPurpleOpt5
            ? "radial-gradient(circle at 50% 42%, #4B157A 0%, #260A42 52%, #130421 100%)"
            : undefined,
        }}
      >
        {!isPurpleOpt5 && <HasthaBackdrop segment={segment} durationFrames={durationFrames} />}
        {textVisible && (
          <div style={{ position: "absolute", top: 135, width: "100%", textAlign: "center", padding: "0 44px", zIndex: 4 }}>
            <div style={{ fontFamily: sinhalaFontStack, fontSize: 68 * (segment.font_scale ?? 1.0), fontWeight: 900, color: "#FACC15", textShadow: "0 10px 28px rgba(0,0,0,0.9), 0 0 24px rgba(250,204,21,0.4)", transform: `scale(${enterSpring.toFixed(3)})` }}>
              {segment.text}
            </div>
          </div>
        )}
        <div
          style={{
            position: "absolute",
            top: "54%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            width: "88%",
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 22,
            zIndex: 4,
          }}
        >
          {items.slice(0, 6).map((label, idx) => {
            const pop = spring({ frame: Math.max(0, frame - (textOffsetFrames + idx * 4)), fps, config: { damping: 10, stiffness: 240, mass: 0.55 } });
            // Continuous lively animation on the icon inside each card
            const iconBob = Math.sin((frame / fps) * 5 + idx * 1.1) * 7;
            const iconPulse = 1 + Math.sin((frame / fps) * 6 + idx) * 0.1;
            const iconTilt = Math.sin((frame / fps) * 4 + idx * 0.8) * 8;
            return (
              <div
                key={idx}
                style={{
                  background: isPurpleOpt5
                    ? "linear-gradient(145deg, rgba(84, 26, 138, 0.92), rgba(45, 12, 78, 0.96))"
                    : "linear-gradient(145deg, rgba(64, 22, 82, 0.92), rgba(32, 10, 44, 0.95))",
                  border: "2.4px solid #E5B95C",
                  borderRadius: 24,
                  padding: "26px 16px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 12,
                  textAlign: "center",
                  boxShadow: "0 18px 40px rgba(0,0,0,0.55)",
                  transform: `scale(${pop.toFixed(3)})`,
                  opacity: pop,
                }}
              >
                <span
                  style={{
                    fontSize: 60,
                    lineHeight: 1,
                    display: "inline-block",
                    transform: `translateY(${iconBob.toFixed(1)}px) scale(${iconPulse.toFixed(3)}) rotate(${iconTilt.toFixed(1)}deg)`,
                  }}
                >
                  {HASTHA_CARD_ICONS[idx % HASTHA_CARD_ICONS.length]}
                </span>
                <span style={{ fontFamily: sinhalaFontStack, fontSize: 32, fontWeight: 800, color: "#FFFFFF", lineHeight: 1.2 }}>{label}</span>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    );
  }

  if (segment.layout_style === "hastha_steps") {
    const steps = (segment.sub_items && segment.sub_items.length > 0)
      ? segment.sub_items
      : ["දෙඅත්ලේ පැහැදිලි ඡායාරූප ගන්න", "නම, උපන් දිනය WhatsApp කරන්න", "සවිස්තරාත්මක PDF වාර්තාව ලබාගන්න"];
    return (
      <AbsoluteFill style={{ opacity: crossIn }}>
        <HasthaBackdrop segment={segment} durationFrames={durationFrames} />
        {textVisible && (
          <div style={{ position: "absolute", top: 145, width: "100%", textAlign: "center", padding: "0 44px", zIndex: 4 }}>
            <div style={{ fontFamily: sinhalaFontStack, fontSize: 68 * (segment.font_scale ?? 1.0), fontWeight: 900, color: "#FACC15", textShadow: "0 10px 28px rgba(0,0,0,0.9)", transform: `scale(${enterSpring.toFixed(3)})` }}>
              {segment.text}
            </div>
          </div>
        )}
        <div
          style={{
            position: "absolute",
            top: "54%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            width: "88%",
            display: "flex",
            flexDirection: "column",
            gap: 26,
            zIndex: 4,
          }}
        >
          {steps.slice(0, 3).map((stepText, idx) => {
            const pop = spring({ frame: Math.max(0, frame - (textOffsetFrames + idx * 5)), fps, config: { damping: 11, stiffness: 220 } });
            const slideX = interpolate(pop, [0, 1], [-80, 0]);
            return (
              <div
                key={idx}
                style={{
                  background: "linear-gradient(135deg, rgba(64, 22, 82, 0.94), rgba(34, 10, 44, 0.96))",
                  border: "2.2px solid #E5B95C",
                  borderRadius: 24,
                  padding: "24px 22px",
                  display: "flex",
                  alignItems: "center",
                  gap: 20,
                  boxShadow: "0 18px 40px rgba(0,0,0,0.55)",
                  transform: `translateX(${slideX.toFixed(1)}px)`,
                  opacity: pop,
                }}
              >
                <div style={{ width: 68, height: 68, borderRadius: "50%", background: "linear-gradient(135deg, #FDE047, #EAB308)", color: "#1A0812", fontWeight: 900, fontSize: 34, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  {idx + 1}
                </div>
                <span style={{ fontSize: 48, lineHeight: 1, flexShrink: 0 }}>{HASTHA_STEP_ICONS[idx % HASTHA_STEP_ICONS.length]}</span>
                <div style={{ fontFamily: sinhalaFontStack, fontSize: 34, fontWeight: 800, color: "#FFFFFF", lineHeight: 1.25 }}>
                  {stepText}
                </div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    );
  }

  if (segment.layout_style === "hastha_price_rays") {
    const offers = (segment.sub_items && segment.sub_items.length > 0)
      ? segment.sub_items
      : ["මූලික විග්‍රහය | රු. 500/-", "සම්පූර්ණ විග්‍රහය | රු. 990/-"];
    return (
      <AbsoluteFill style={{ opacity: crossIn }}>
        <HasthaBackdrop segment={segment} durationFrames={durationFrames} withRays />
        <AnimatedSticker stickerType={segment.sticker_type || "sparkle"} textOffsetFrames={textOffsetFrames} textDurationFrames={textDurationFrames} />
        {textVisible && (
          <div style={{ position: "absolute", top: 180, width: "100%", textAlign: "center", padding: "0 44px", zIndex: 4 }}>
            <div style={{ fontFamily: sinhalaFontStack, fontSize: 82 * (segment.font_scale ?? 1.0), fontWeight: 900, color: "#FACC15", textShadow: "0 12px 32px rgba(0,0,0,0.9)", transform: `scale(${enterSpring.toFixed(3)})` }}>
              {segment.text}
            </div>
          </div>
        )}
        <div
          style={{
            position: "absolute",
            top: "56%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            width: "88%",
            display: "flex",
            justifyContent: "center",
            gap: 24,
            flexWrap: "wrap",
            zIndex: 4,
          }}
        >
          {offers.slice(0, 2).map((offer, idx) => {
            const parts = offer.split("|").map((p) => p.trim());
            const title = parts[0] || offer;
            const price = parts[1] || "";
            const pop = spring({ frame: Math.max(0, frame - (textOffsetFrames + idx * 6)), fps, config: { damping: 10, stiffness: 240 } });
            return (
              <div
                key={idx}
                style={{
                  flex: "1 1 320px",
                  maxWidth: 400,
                  background: "linear-gradient(155deg, rgba(64, 22, 82, 0.94), rgba(28, 8, 36, 0.96))",
                  border: "3px solid #E5B95C",
                  borderRadius: 28,
                  padding: "36px 22px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 18,
                  textAlign: "center",
                  boxShadow: "0 24px 60px rgba(0,0,0,0.65)",
                  transform: `scale(${pop.toFixed(3)})`,
                  opacity: pop,
                }}
              >
                <span style={{ fontSize: 64 }}>{idx === 0 ? "✋" : "✨"}</span>
                <div style={{ fontFamily: sinhalaFontStack, fontSize: 38, fontWeight: 900, color: "#FFFFFF" }}>{title}</div>
                {price ? (
                  <div style={{ padding: "12px 28px", borderRadius: 16, background: "linear-gradient(135deg, #FDE047, #EAB308)", color: "#1A0812", fontFamily: sinhalaFontStack, fontSize: 40, fontWeight: 900 }}>
                    {price}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    );
  }

  if (segment.layout_style === "hastha_kinetic_gold") {
    return (
      <AbsoluteFill style={{ opacity: crossIn }}>
        <HasthaBackdrop segment={segment} durationFrames={durationFrames} />
        <AnimatedSticker stickerType={segment.sticker_type} textOffsetFrames={textOffsetFrames} textDurationFrames={textDurationFrames} />
        {segment.bg_image_url && textVisible && (
          <div style={{ position: "absolute", right: 44, top: 165, width: 255, height: 315, borderRadius: 26, overflow: "hidden", border: "2.5px solid #E5B95C", boxShadow: "0 22px 55px rgba(0,0,0,0.72)", transform: `scale(${enterSpring}) rotate(3deg)`, zIndex: 3 }}>
            <Img src={segment.bg_image_url} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </div>
        )}
        {textVisible && (
          <div
            style={{
              position: "absolute",
              left: `${segment.text_x ?? 50}%`,
              top: `${segment.text_y ?? 58}%`,
              transform: "translate(-50%, -50%)",
              width: "92%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              zIndex: 4,
            }}
          >
            <AnimatedOverlayIcon iconType={segment.icon_type} textOffsetFrames={textOffsetFrames} textDurationFrames={textDurationFrames} />
            <Sequence from={textOffsetFrames} durationInFrames={Math.max(1, textDurationFrames)} layout="none">
              <KineticWords
                segment={{ ...segment, highlight_hex: segment.highlight_hex || "#FACC15" }}
                textDurationFrames={textDurationFrames}
                fontFamily={sinhalaFontStack}
                fontSize={68}
              />
            </Sequence>
          </div>
        )}
      </AbsoluteFill>
    );
  }

  if (segment.layout_style === "gold_blur_stack") {
    const words = segment.words || [];
    const topWord = words.length >= 3 ? words[0]?.word : "";
    const midWord =
      words.find((w) => w.highlight)?.word ||
      (words.length >= 2 ? words[Math.floor(words.length / 2)]?.word : segment.text);
    const botWords = words
      .filter((w) => w.word !== topWord && w.word !== midWord)
      .map((w) => w.word)
      .join(" ");
    const sizeMult = segment.font_scale ?? 1.0;

    return (
      <AbsoluteFill style={{ opacity: crossIn }}>
        <FaceMotionVideo
          segment={{ ...segment, blur_pulse: segment.blur_pulse ?? true }}
          durationFrames={durationFrames}
          isIntro={isIntro}
        />
        <AnimatedSticker
          stickerType={segment.sticker_type}
          textOffsetFrames={textOffsetFrames}
          textDurationFrames={textDurationFrames}
        />
        {textVisible && (
          <div
            style={{
              position: "absolute",
              left: `${segment.text_x ?? 50}%`,
              top: `${segment.text_y ?? 52}%`,
              transform: `translate(-50%, -50%) scale(${enterSpring.toFixed(3)})`,
              width: "90%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              zIndex: 4,
              pointerEvents: "none",
            }}
          >
            {topWord ? (
              <div
                style={{
                  fontFamily: sinhalaFontStack,
                  fontSize: 66 * sizeMult,
                  fontWeight: 800,
                  color: segment.text_hex || "#FFFFFF",
                  transform: "rotate(-6deg) translateX(-90px)",
                  marginBottom: -12,
                  textShadow: "0 8px 24px rgba(0,0,0,0.9)",
                }}
              >
                {topWord}
              </div>
            ) : null}
            <div
              style={{
                fontFamily: sinhalaFontStack,
                fontSize: (midWord.length > 10 ? 105 : 138) * sizeMult,
                fontWeight: 900,
                lineHeight: 1.05,
                color: segment.highlight_hex || "#FACC15",
                textShadow: "0 12px 34px rgba(0,0,0,0.92), 0 0 38px rgba(250,204,21,0.55)",
              }}
            >
              {midWord}
            </div>
            {botWords ? (
              <div
                style={{
                  fontFamily: sinhalaFontStack,
                  fontSize: 58 * sizeMult,
                  fontWeight: 800,
                  color: segment.text_hex || "#FFFFFF",
                  marginTop: 4,
                  textShadow: "0 8px 22px rgba(0,0,0,0.95)",
                }}
              >
                {botWords}
              </div>
            ) : null}
          </div>
        )}
      </AbsoluteFill>
    );
  }

  if (segment.layout_style === "paper_editorial") {
    const imgZoom = interpolate(frame, [0, Math.max(1, durationFrames)], [1.0, 1.08]);
    const redAccent = segment.highlight_hex || "#D91E2A";
    return (
      <AbsoluteFill
        style={{
          opacity: crossIn,
          background: "radial-gradient(circle at 50% 45%, #F4F3EE 0%, #E3E1DA 100%)",
          color: "#141414",
        }}
      >
        {/* Editorial HUD: Barcode top-right & + + + markers */}
        <div style={{ position: "absolute", top: 96, right: 64, display: "flex", gap: 4, opacity: 0.78 }}>
          {[6, 2, 4, 2, 7, 3, 2, 5, 2, 6].map((w, i) => (
            <div key={i} style={{ width: w, height: 34, background: "#141414" }} />
          ))}
        </div>
        <div style={{ position: "absolute", top: 100, left: 64, fontFamily: DISPLAY_STACK, fontSize: 28, fontWeight: 800, letterSpacing: 12, color: "#141414", opacity: 0.65 }}>
          + + +
        </div>
        <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: 0.2 }} viewBox="0 0 1080 1920">
          <path d="M 80 350 Q 540 200 1020 540" stroke="#141414" strokeWidth="3" fill="none" />
          <path d="M 60 1540 Q 560 1320 1040 1620" stroke="#141414" strokeWidth="3" fill="none" />
        </svg>

        {segment.bg_image_url && (
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "52%",
              transform: `translate(-50%, -50%) scale(${imgZoom.toFixed(3)})`,
              width: "76%",
              height: "44%",
              borderRadius: 28,
              overflow: "hidden",
              boxShadow: "0 24px 60px rgba(0,0,0,0.22)",
              border: "3px solid rgba(20,20,20,0.12)",
            }}
          >
            <Img src={segment.bg_image_url} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </div>
        )}

        <AnimatedSticker
          stickerType={segment.sticker_type}
          textOffsetFrames={textOffsetFrames}
          textDurationFrames={textDurationFrames}
        />

        {textVisible && (
          <div
            style={{
              position: "absolute",
              left: `${segment.text_x ?? 50}%`,
              top: `${segment.text_y ?? (segment.bg_image_url ? 23 : 50)}%`,
              transform: `translate(-50%, -50%) scale(${enterSpring.toFixed(3)})`,
              width: "88%",
              textAlign: "center",
              zIndex: 4,
            }}
          >
            <div style={{ fontFamily: sinhalaFontStack, fontSize: 82 * (segment.font_scale ?? 1.0), fontWeight: 900, lineHeight: 1.15 }}>
              {segment.words.map((w, i) => (
                <span
                  key={i}
                  style={{
                    color: w.highlight ? redAccent : (segment.text_hex || "#141414"),
                    marginRight: 16,
                    display: "inline-block",
                  }}
                >
                  {w.word}
                </span>
              ))}
            </div>
          </div>
        )}
      </AbsoluteFill>
    );
  }

  if (segment.layout_style === "noir_spotlight") {
    const lensX = interpolate(frame, [0, Math.max(1, durationFrames)], [32, 68]);
    const lensY = 48 + Math.sin((frame / fps) * 3) * 6;
    return (
      <AbsoluteFill style={{ opacity: crossIn, backgroundColor: "#08090C" }}>
        {/* Corner reticle marks */}
        <div style={{ position: "absolute", top: 96, left: 64, width: 48, height: 48, borderTop: "3px solid rgba(255,255,255,0.5)", borderLeft: "3px solid rgba(255,255,255,0.5)" }} />
        <div style={{ position: "absolute", bottom: 110, right: 64, width: 48, height: 48, borderBottom: "3px solid rgba(255,255,255,0.5)", borderRight: "3px solid rgba(255,255,255,0.5)" }} />

        {/* Magnifying spotlight VFX ring */}
        <div
          style={{
            position: "absolute",
            left: `${lensX}%`,
            top: `${lensY}%`,
            transform: "translate(-50%, -50%)",
            width: 390,
            height: 390,
            borderRadius: "50%",
            border: "5px solid rgba(255,255,255,0.65)",
            background: "radial-gradient(circle, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.03) 65%, transparent 100%)",
            boxShadow: "0 0 80px rgba(255,255,255,0.15)",
            pointerEvents: "none",
          }}
        />

        {textVisible && (
          <div
            style={{
              position: "absolute",
              left: `${segment.text_x ?? 50}%`,
              top: `${segment.text_y ?? 50}%`,
              transform: "translate(-50%, -50%)",
              width: "90%",
              zIndex: 4,
            }}
          >
            <Sequence from={textOffsetFrames} durationInFrames={Math.max(1, textDurationFrames)} layout="none">
              <KineticWords
                segment={{ ...segment, highlight_hex: segment.highlight_hex || "#FFFFFF" }}
                textDurationFrames={textDurationFrames}
                fontFamily={sinhalaFontStack}
                fontSize={74}
              />
            </Sequence>
          </div>
        )}
      </AbsoluteFill>
    );
  }

  if (segment.layout_style === "collage_stickers") {
    const waveFloat = Math.sin((frame / fps) * 4) * 10;
    return (
      <AbsoluteFill
        style={{
          opacity: crossIn,
          background: "linear-gradient(135deg, #5A5C60 0%, #232529 55%, #0D0E12 100%)",
        }}
      >
        {segment.bg_image_url ? (
          <AbsoluteFill style={{ overflow: "hidden" }}>
            <Img
              src={segment.bg_image_url}
              style={{ width: "100%", height: "100%", objectFit: "cover", filter: "brightness(0.58) contrast(1.12)" }}
            />
          </AbsoluteFill>
        ) : (
          <FaceMotionVideo segment={segment} durationFrames={durationFrames} isIntro={isIntro} />
        )}

        {/* Floating Spotify-style waveform bars */}
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            style={{
              position: "absolute",
              top: 220 + idx * 115,
              left: idx % 2 === 0 ? 70 : undefined,
              right: idx % 2 === 1 ? 70 : undefined,
              padding: "12px 22px",
              borderRadius: 18,
              background: "rgba(18,18,22,0.88)",
              border: "1.5px solid rgba(255,255,255,0.28)",
              display: "flex",
              alignItems: "center",
              gap: 6,
              transform: `rotate(${idx % 2 === 0 ? -8 : 7}deg) translateY(${(waveFloat * (idx + 1) * 0.4).toFixed(1)}px)`,
              boxShadow: "0 16px 36px rgba(0,0,0,0.45)",
              zIndex: 3,
            }}
          >
            <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#1DB954" }} />
            {[12, 24, 16, 30, 14, 26, 18, 10, 22].map((h, bi) => (
              <div
                key={bi}
                style={{
                  width: 5,
                  height: h + Math.sin((frame / fps) * 12 + bi) * 5,
                  borderRadius: 4,
                  background: "#FFFFFF",
                }}
              />
            ))}
          </div>
        ))}

        {textVisible && (
          <div
            style={{
              position: "absolute",
              left: `${segment.text_x ?? 50}%`,
              top: `${segment.text_y ?? 70}%`,
              transform: "translate(-50%, -50%)",
              width: "90%",
              zIndex: 4,
            }}
          >
            <Sequence from={textOffsetFrames} durationInFrames={Math.max(1, textDurationFrames)} layout="none">
              <KineticWords
                segment={{ ...segment, highlight_hex: segment.highlight_hex || "#D91E2A" }}
                textDurationFrames={textDurationFrames}
                fontFamily={sinhalaFontStack}
                fontSize={64}
              />
            </Sequence>
          </div>
        )}
      </AbsoluteFill>
    );
  }

  if (segment.layout_style === "paper_outro") {
    return (
      <AbsoluteFill
        style={{
          opacity: crossIn,
          background: "radial-gradient(circle at 50% 45%, #F6F5F0 0%, #E7E5DE 100%)",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        {textVisible && (
          <div
            style={{
              position: "absolute",
              left: `${segment.text_x ?? 50}%`,
              top: `${segment.text_y ?? 50}%`,
              transform: `translate(-50%, -50%) scale(${enterSpring.toFixed(3)})`,
              width: "84%",
              textAlign: "center",
            }}
          >
            <div style={{ fontFamily: sinhalaFontStack, fontSize: 58 * (segment.font_scale ?? 1.0), fontWeight: 800, color: segment.text_hex || "#141414", lineHeight: 1.35 }}>
              {segment.text}
            </div>
          </div>
        )}
      </AbsoluteFill>
    );
  }

  if (segment.layout_style === "motion_card") {
    const orbShift = interpolate(frame, [0, Math.max(1, durationFrames)], [-45, 45]);
    const bgZoom = interpolate(frame, [0, Math.max(1, durationFrames)], [1.02, 1.14]);
    const useVideoBg = segment.bg_theme === "video_bg";
    const theme = BG_THEMES[segment.bg_theme || "emerald"] || BG_THEMES.emerald;

    return (
      <AbsoluteFill
        style={{
          opacity: crossIn,
          background: theme.bg,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        {useVideoBg ? (
          <FaceMotionVideo
            segment={segment}
            durationFrames={durationFrames}
            isIntro={isIntro}
          />
        ) : segment.bg_image_url ? (
          <AbsoluteFill style={{ overflow: "hidden" }}>
            <Img
              src={segment.bg_image_url}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                transform: `scale(${bgZoom.toFixed(3)})`,
                filter: "brightness(0.42) contrast(1.1)",
              }}
            />
          </AbsoluteFill>
        ) : (
          <div
            style={{
              position: "absolute",
              width: 760,
              height: 760,
              borderRadius: "50%",
              background: `radial-gradient(circle, ${theme.orb}30 0%, transparent 68%)`,
              transform: `translateY(${orbShift}px)`,
            }}
          />
        )}
        {textVisible && (
          <div
            style={{
              position: "absolute",
              left: `${segment.text_x ?? 50}%`,
              top: `${segment.text_y ?? 50}%`,
              transform: `translate(-50%, -50%) scale(${interpolate(enterSpring, [0, 1], [0.86, 1])})`,
              zIndex: 2,
              textAlign: "center",
              padding: "0 48px",
              width: "100%",
              opacity: enterSpring,
            }}
          >
            <Sequence from={textOffsetFrames} durationInFrames={Math.max(1, textDurationFrames)} layout="none">
              <AnimatedOverlayIcon
                iconType={segment.icon_type}
                textOffsetFrames={textOffsetFrames}
                textDurationFrames={textDurationFrames}
              />
              <KineticWords
                segment={segment}
                textDurationFrames={textDurationFrames}
                fontFamily={sinhalaFontStack}
                fontSize={70}
              />
            </Sequence>
          </div>
        )}
      </AbsoluteFill>
    );
  }

  if (segment.layout_style === "broll_float") {
    const cardScale = interpolate(enterSpring, [0, 1], [0.86, 1]);
    const floatY = Math.sin((frame / fps) * 2.5) * 10;
    const bgZoom = interpolate(frame, [0, Math.max(1, durationFrames)], [1.0, 1.1]);
    const theme = BG_THEMES[segment.bg_theme || "teal_ocean"] || BG_THEMES.teal_ocean;
    return (
      <AbsoluteFill
        style={{
          opacity: crossIn,
          background: theme.bg,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <div
          style={{
            width: "82%",
            height: "68%",
            borderRadius: 40,
            overflow: "hidden",
            boxShadow: "0 35px 90px rgba(0,0,0,0.55)",
            border: "2.5px solid rgba(255,255,255,0.28)",
            transform: `scale(${cardScale.toFixed(3)}) translateY(${floatY.toFixed(1)}px)`,
            position: "relative",
          }}
        >
          {segment.bg_image_url ? (
            <Img
              src={segment.bg_image_url}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                transform: `scale(${bgZoom.toFixed(3)})`,
              }}
            />
          ) : (
            <FaceMotionVideo
              segment={segment}
              durationFrames={durationFrames}
              isCard
              isIntro={isIntro}
            />
          )}
          {textVisible && (
            <AbsoluteFill
              style={{
                justifyContent: "flex-end",
                paddingBottom: 70,
                background:
                  "linear-gradient(180deg, transparent 50%, rgba(0,0,0,0.72) 100%)",
              }}
            >
              <Sequence from={textOffsetFrames} durationInFrames={Math.max(1, textDurationFrames)} layout="none">
                <KineticWords
                  segment={segment}
                  textDurationFrames={textDurationFrames}
                  fontFamily={sinhalaFontStack}
                  fontSize={52}
                />
              </Sequence>
            </AbsoluteFill>
          )}
        </div>
      </AbsoluteFill>
    );
  }

  if (segment.layout_style === "top_header") {
    const headerTitle = segment.header_text || segment.emphasis_words?.[0] || "";
    const headerScale = interpolate(enterSpring, [0, 1], [0.78, 1]);
    return (
      <AbsoluteFill style={{ opacity: crossIn }}>
        <FaceMotionVideo
          segment={segment}
          durationFrames={durationFrames}
          isIntro={isIntro}
        />
        <AnimatedSticker
          stickerType={segment.sticker_type}
          textOffsetFrames={textOffsetFrames}
          textDurationFrames={textDurationFrames}
        />
        {headerTitle && textVisible && (
          <AbsoluteFill
            style={{
              justifyContent: "flex-start",
              alignItems: "center",
              paddingTop: 120,
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                fontFamily: DISPLAY_STACK,
                fontSize: headerTitle.length <= 8 ? 118 : 84,
                fontWeight: 900,
                color: accent,
                letterSpacing: -2,
                textTransform: "uppercase",
                textAlign: "center",
                maxWidth: "88%",
                lineHeight: 0.96,
                transform: `scale(${headerScale.toFixed(3)})`,
                textShadow: `0 14px 40px rgba(0,0,0,0.85), 0 0 36px ${accent}55`,
              }}
            >
              {headerTitle}
            </div>
          </AbsoluteFill>
        )}
        {segment.bg_image_url && textVisible && (
          <div
            style={{
              position: "absolute",
              right: 54,
              bottom: 430,
              width: 240,
              height: 310,
              borderRadius: 24,
              overflow: "hidden",
              border: "2px solid rgba(255,255,255,0.38)",
              boxShadow: "0 20px 50px rgba(0,0,0,0.65)",
              transform: `scale(${enterSpring}) rotate(3deg)`,
            }}
          >
            <Img
              src={segment.bg_image_url}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </div>
        )}
        {textVisible && (
          <div
            style={{
              position: "absolute",
              left: `${segment.text_x ?? 50}%`,
              top: `${segment.text_y ?? 78}%`,
              transform: "translate(-50%, -50%)",
              width: "92%",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              alignItems: "center",
              zIndex: 4,
            }}
          >
            <AnimatedOverlayIcon
              iconType={segment.icon_type}
              textOffsetFrames={textOffsetFrames}
              textDurationFrames={textDurationFrames}
            />
            <Sequence from={textOffsetFrames} durationInFrames={Math.max(1, textDurationFrames)} layout="none">
              <KineticWords
                segment={segment}
                textDurationFrames={textDurationFrames}
                fontFamily={sinhalaFontStack}
                fontSize={58}
              />
            </Sequence>
          </div>
        )}
      </AbsoluteFill>
    );
  }

  if (segment.layout_style === "hero_behind") {
    const heroScale = interpolate(enterSpring, [0, 1], [0.55, 1]);
    return (
      <AbsoluteFill style={{ opacity: crossIn }}>
        <FaceMotionVideo
          segment={segment}
          durationFrames={durationFrames}
          isIntro={isIntro}
        />
        {textVisible && (
          <AbsoluteFill
            style={{
              justifyContent: "flex-start",
              alignItems: "center",
              paddingTop: 150,
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                fontFamily: DISPLAY_STACK,
                fontSize: (segment.text.length <= 4 ? 190 : segment.text.length <= 12 ? 105 : 74) * (segment.font_scale ?? 1.0),
                fontWeight: 900,
                color: accent,
                letterSpacing: -3,
                textTransform: "uppercase",
                textAlign: "center",
                lineHeight: 0.98,
                maxWidth: "86%",
                overflowWrap: "break-word",
                padding: "0 32px",
                transform: `scale(${heroScale.toFixed(3)}) rotate(-3deg)`,
                textShadow: `0 18px 48px rgba(0,0,0,0.8), 0 0 40px ${accent}55`,
                opacity: 0.96,
              }}
            >
              {segment.text}
            </div>
          </AbsoluteFill>
        )}
      </AbsoluteFill>
    );
  }

  // Default: kinetic_pop (Clean two-tone Sinhala+English kinetic text, NO boxes)
  const posX = segment.text_x ?? 50;
  const posY = segment.text_y ?? 78;
  const isFullBgImg = segment.bg_image_url && segment.image_placement === "background";
  const imgZoom = interpolate(frame, [0, Math.max(1, durationFrames)], [1.02, 1.14]);

  return (
    <AbsoluteFill style={{ opacity: crossIn }}>
      {isFullBgImg ? (
        <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "#0a0a0a" }}>
          <Img
            src={segment.bg_image_url!}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              transform: `scale(${imgZoom.toFixed(3)})`,
              filter: "brightness(0.68) contrast(1.08)",
            }}
          />
          <AbsoluteFill
            style={{
              background:
                "linear-gradient(180deg, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.15) 45%, rgba(0,0,0,0.78) 100%)",
            }}
          />
        </AbsoluteFill>
      ) : (
        <FaceMotionVideo
          segment={segment}
          durationFrames={durationFrames}
          isIntro={isIntro}
        />
      )}
      <AnimatedSticker
        stickerType={segment.sticker_type}
        textOffsetFrames={textOffsetFrames}
        textDurationFrames={textDurationFrames}
      />
      {segment.bg_image_url && !isFullBgImg && textVisible && (
        <div
          style={{
            position: "absolute",
            right: 44,
            top: 165,
            width: 265,
            height: 325,
            borderRadius: 28,
            overflow: "hidden",
            border: "2.5px solid rgba(255,255,255,0.45)",
            boxShadow: "0 22px 55px rgba(0,0,0,0.72)",
            transform: `scale(${enterSpring}) rotate(3deg)`,
            zIndex: 3,
          }}
        >
          <Img
            src={segment.bg_image_url}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        </div>
      )}
      {textVisible && (
        <div
          style={{
            position: "absolute",
            left: `${posX}%`,
            top: `${posY}%`,
            transform: "translate(-50%, -50%)",
            width: "92%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 4,
            pointerEvents: "none",
          }}
        >
          <AnimatedOverlayIcon
            iconType={segment.icon_type}
            textOffsetFrames={textOffsetFrames}
            textDurationFrames={textDurationFrames}
          />
          <Sequence from={textOffsetFrames} durationInFrames={Math.max(1, textDurationFrames)} layout="none">
            <KineticWords
              segment={segment}
              textDurationFrames={textDurationFrames}
              fontFamily={sinhalaFontStack}
              fontSize={62}
              tiltDeg={segment.id % 3 === 0 ? -3 : segment.id % 3 === 1 ? 2 : 0}
            />
          </Sequence>
        </div>
      )}
    </AbsoluteFill>
  );
};

export const AutoReelComposition: React.FC<Record<string, unknown>> = (rawProps) => {
  const timeline = rawProps as unknown as TimelineData;
  const { fps } = useVideoConfig();
  const segments = timeline.segments || [];
  const sinhalaFontStack =
    SINHALA_FONT_MAP[timeline.sinhala_font || "gemunu"] || SINHALA_FONT_MAP.gemunu;

  return (
    <AbsoluteFill style={{ backgroundColor: "#0a0a0a" }}>
      <LocalFontFaces />
      {timeline.audio_url ? <Audio src={timeline.audio_url} /> : null}

      {segments.map((seg, idx) => {
        const sceneStartSec = idx === 0 ? 0 : seg.start;
        const nextSeg = segments[idx + 1];
        const sceneEndSec = nextSeg ? nextSeg.start : timeline.duration_sec;

        const from = Math.max(0, Math.round(sceneStartSec * fps));
        const endFrame = Math.max(from + 1, Math.round(sceneEndSec * fps));
        const durationInFrames = endFrame - from;

        const textStartFrame = Math.max(from, Math.round(seg.start * fps));
        const textEndFrame = Math.max(textStartFrame + 1, Math.round(seg.end * fps));
        const textOffsetFrames = textStartFrame - from;
        const textDurationFrames = textEndFrame - textStartFrame;

        return (
          <Sequence
            key={`${seg.id}-${idx}`}
            from={from}
            durationInFrames={durationInFrames}
          >
            <SegmentScene
              segment={seg}
              durationFrames={durationInFrames}
              textOffsetFrames={textOffsetFrames}
              textDurationFrames={textDurationFrames}
              isIntro={idx === 0}
              sinhalaFontStack={sinhalaFontStack}
            />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
