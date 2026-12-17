import React from "react";
import { Composition } from "remotion";
import "./fonts.css";
import { AutoReelComposition } from "./AutoReelComposition";
import { TimelineData } from "./types";

const defaultTimeline: TimelineData = {
  project_id: "demo",
  width: 1080,
  height: 1920,
  fps: 30,
  duration_sec: 5,
  duration_frames: 150,
  language_detected: "si-en",
  audio_url: "",
  sfx_events: [],
  clips: [],
  segments: [],
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="AutoReel"
      component={AutoReelComposition}
      durationInFrames={150}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={defaultTimeline as unknown as Record<string, unknown>}
      calculateMetadata={({ props }) => {
        const tl = (props as unknown as TimelineData) || defaultTimeline;
        return {
          durationInFrames: Math.max(1, tl.duration_frames || 150),
          fps: tl.fps || 30,
          width: tl.width || 1080,
          height: tl.height || 1920,
        };
      }}
    />
  );
};
