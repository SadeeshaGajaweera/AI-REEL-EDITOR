export type LayoutStyle =
  | "hero_behind"
  | "top_header"
  | "kinetic_pop"
  | "glass_pill"
  | "motion_card"
  | "broll_float"
  | "gold_blur_stack"
  | "paper_editorial"
  | "noir_spotlight"
  | "collage_stickers"
  | "paper_outro"
  | "hastha_palm_reveal"
  | "hastha_feature_cards"
  | "hastha_steps"
  | "hastha_price_rays"
  | "hastha_kinetic_gold"
  | "purple_animated_cards";

export type MotionType =
  | "face_zoom_in"
  | "face_zoom_out"
  | "face_pan"
  | "broll_float"
  | "dynamic_tilt";

export type SpeedEffect = "normal" | "slow_mo" | "speed_up" | "speed_ramp";

export interface WordTiming {
  word: string;
  start: number;
  end: number;
  highlight: boolean;
}

export interface TimelineSegment {
  id: number;
  start: number;
  end: number;
  text: string;
  header_text?: string;
  sub_items?: string[];
  image_prompt?: string;
  image_placement?: "background" | "floating_card";
  bg_image_url?: string;
  badge?: string;
  emphasis_words?: string[];
  accent_color: "orange" | "green" | "red" | "gold";
  text_hex?: string;
  highlight_hex?: string;
  text_x?: number;
  text_y?: number;
  font_scale?: number;
  bg_theme?: string;
  icon_type?: string;
  sticker_type?: string;
  blur_pulse?: boolean;
  layout_style: LayoutStyle;
  sfx: string;
  visual_cue: string;
  words: WordTiming[];
  clip_index: number;
  clip_filename: string;
  clip_url: string;
  trim_start: number;
  trim_end: number;
  motion_type: MotionType;
  speed_effect?: SpeedEffect;
  playback_rate?: number;
  has_face: boolean;
  face_center: { x: number; y: number };
  reason?: string;
}

export interface ClipInfo {
  clip_index: number;
  filename: string;
  url: string;
  duration: number;
  has_face: boolean;
  avg_face_center: { x: number; y: number };
  sharpness_score: number;
}

export interface TimelineData {
  project_id: string;
  project_name?: string;
  updated_at?: number;
  width: number;
  height: number;
  fps: number;
  duration_sec: number;
  duration_frames: number;
  language_detected: string;
  sinhala_font?: string;
  audio_url: string;
  sfx_events: Array<{ time: number; sfx: string; volume: number }>;
  clips: ClipInfo[];
  segments: TimelineSegment[];
}
