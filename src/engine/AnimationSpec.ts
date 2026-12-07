import type { MotionAspect, MotionScene, MotionStyle } from "../motion-ai/types";

export type AnimationAsset = {
  id: string;
  name: string;
  type: "image" | "video" | "logo" | "data" | "reference";
  source: string;
};

export type AnimationSpec = {
  projectId: string;
  title: string;
  duration: number;
  fps: 24 | 30 | 60;
  width: number;
  height: number;
  aspectRatio: MotionAspect;
  style: MotionStyle;
  scenes: MotionScene[];
  assets: AnimationAsset[];
  transitions: Array<{ fromSceneId: string; toSceneId: string; type: string; duration: number }>;
  camera: { movement: string; speed: number; depth: number; easing: string };
  effects: string[];
  audio: { enabled: boolean; source?: string };
  outputSettings: { resolution: "720p" | "1080p" | "4K"; format: "mp4"; quality: "draft" | "high" };
};
