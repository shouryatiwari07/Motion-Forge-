import type {
  MotionAspect,
  MotionProject,
  MotionReference,
  MotionStyle,
} from "../motion-ai/types";

export type GenerationStage =
  "understanding" | "recipe" | "assets" | "scenes" | "rendering";
export type AIMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
};
export type AnimationSpec = {
  version: "1.0";
  title: string;
  summary: string;
  duration: number;
  fps: 30 | 60;
  aspectRatio: MotionAspect;
  style: {
    preset: MotionStyle;
    mood: string;
    background: string;
    accentColor: string;
  };
  message: string;
  scenes: Array<{
    id: string;
    recipe: string;
    startTime: number;
    endTime: number;
    text: string;
    subtitle: string;
    background: string;
    accent: string;
    motion: string;
    emphasis: number;
    assetIds: string[];
    locations: string[];
  }>;
};
export type MotionVersion = {
  id: string;
  number: number;
  project: MotionProject;
  animationSpec?: AnimationSpec;
  createdAt: number;
};
export type AIConversation = {
  id: string;
  title: string;
  messages: AIMessage[];
  versions: MotionVersion[];
  updatedAt: number;
};
export type ComposerSettings = {
  aspectRatio: MotionAspect;
  duration: number;
  style: MotionStyle;
};
export type WorkspaceReference = MotionReference;
