export type MotionAspect = '16:9' | '9:16' | '1:1' | '4:5';
export type MotionSceneType = 'title' | 'statement' | 'metric' | 'image' | 'split' | 'logo' | 'cta' | 'map' | 'zoom' | 'chart' | 'product';
export type MotionIntent = 'auto' | 'map' | 'camera' | 'typography' | 'data' | 'product' | 'logo' | 'explainer';
export type MotionStyle = 'editorial' | 'minimal' | 'energetic' | 'cinematic' | 'playful' | 'technical';

export type MotionScene = {
  id: string;
  type: MotionSceneType;
  text: string;
  subtitle: string;
  startFrame: number;
  endFrame: number;
  background: string;
  accent: string;
  motion: 'push' | 'pan' | 'wipe' | 'scale' | 'slide' | 'reveal' | 'zoom';
  emphasis: number;
  geoPoints?: Array<{ name: string; latitude: number; longitude: number; country: string; state: string }>;
};

export type MotionProject = {
  id: string;
  title: string;
  summary: string;
  duration: number;
  fps: 24 | 30 | 60;
  aspectRatio: MotionAspect;
  style: MotionStyle;
  scenes: MotionScene[];
  generatedVideoUrl?: string;
};

export type MotionReference = {
  id: string;
  name: string;
  kind: 'image' | 'video' | 'svg' | 'csv';
  localUrl: string;
  modelFrames: string[];
};

export type MotionMessage = { id: string; role: 'user' | 'assistant'; text: string };
