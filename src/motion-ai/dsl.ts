import type { MotionProject, MotionScene } from './types';

export type MotionKeyframe = { frame: number; value: number; easing: 'linear' | 'easeOut' | 'easeInOut' | 'expoOut' };
export type MotionLayerTrack = { id: string; sceneId: string; property: 'opacity' | 'scale' | 'x' | 'y'; keyframes: MotionKeyframe[] };
export type CameraKeyframe = { frame: number; zoom: number; x: number; y: number; easing: MotionKeyframe['easing']; target?: string };
export type MotionDsl = { version: 2; durationFrames: number; fps: number; camera: CameraKeyframe[]; tracks: MotionLayerTrack[] };
export type MotionValidation = { score: number; errors: string[]; warnings: string[] };

const motionTrack = (scene: MotionScene): MotionLayerTrack[] => {
  const enterEnd = Math.min(scene.endFrame, scene.startFrame + 14);
  const exitStart = Math.max(scene.startFrame, scene.endFrame - 8);
  const axis = scene.motion === 'pan' || scene.motion === 'slide' ? 'x' : 'y';
  return [
    { id: `${scene.id}-opacity`, sceneId: scene.id, property: 'opacity', keyframes: [{ frame: scene.startFrame, value: 0, easing: 'easeOut' }, { frame: enterEnd, value: 1, easing: 'easeOut' }, { frame: exitStart, value: 1, easing: 'linear' }, { frame: scene.endFrame, value: 0, easing: 'easeInOut' }] },
    { id: `${scene.id}-scale`, sceneId: scene.id, property: 'scale', keyframes: [{ frame: scene.startFrame, value: scene.motion === 'scale' || scene.motion === 'push' ? .72 : 1, easing: 'expoOut' }, { frame: enterEnd, value: 1, easing: 'expoOut' }] },
    { id: `${scene.id}-${axis}`, sceneId: scene.id, property: axis, keyframes: [{ frame: scene.startFrame, value: scene.motion === 'pan' || scene.motion === 'slide' ? .3 : .08, easing: 'easeOut' }, { frame: enterEnd, value: 0, easing: 'easeOut' }] },
  ];
};

export function compileMotionDsl(project: MotionProject): MotionDsl {
  const camera: CameraKeyframe[] = project.scenes.flatMap((scene) => {
    const target = scene.geoPoints?.[scene.geoPoints.length - 1];
    const zoom = scene.type === 'zoom' ? 4.8 : scene.motion === 'push' ? 1.18 : 1;
    return [{ frame: scene.startFrame, zoom: 1, x: 0, y: 0, easing: 'easeInOut' as const, target: target?.name }, { frame: scene.endFrame, zoom, x: scene.motion === 'pan' ? -.12 : 0, y: 0, easing: scene.type === 'zoom' ? 'expoOut' as const : 'easeInOut' as const, target: target?.name }];
  });
  return { version: 2, durationFrames: Math.round(project.duration * project.fps), fps: project.fps, camera, tracks: project.scenes.flatMap(motionTrack) };
}

export function validateMotionProject(project: MotionProject): MotionValidation {
  const errors: string[] = []; const warnings: string[] = []; const total = Math.round(project.duration * project.fps);
  if (!project.scenes.length) errors.push('Project has no scenes.');
  if (project.scenes[0]?.startFrame !== 0) errors.push('Timeline does not start at frame 0.');
  if (project.scenes[project.scenes.length - 1]?.endFrame !== total - 1) errors.push('Timeline does not end on the final frame.');
  project.scenes.forEach((scene, index) => {
    if (index && scene.startFrame !== project.scenes[index - 1].endFrame + 1) errors.push(`Scene ${index + 1} has a timeline gap or overlap.`);
    if (scene.endFrame - scene.startFrame + 1 < Math.round(project.fps * .65)) warnings.push(`Scene ${index + 1} may be too short to read.`);
    if (!scene.text.trim() && scene.type !== 'logo') errors.push(`Scene ${index + 1} has no headline.`);
    if (scene.text.length > 42) warnings.push(`Scene ${index + 1} headline may overflow.`);
    if ((scene.type === 'map' || scene.type === 'zoom') && !scene.geoPoints?.length) warnings.push(`Scene ${index + 1} has no resolved geographic target.`);
  });
  return { score: Math.max(0, 100 - errors.length * 25 - warnings.length * 6), errors, warnings };
}
