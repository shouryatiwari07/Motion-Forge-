import { useEffect, useMemo, useRef, useState } from "react";
import { dimensions, drawMotionProject } from "../motion-ai/renderer";
import type { MotionProject } from "../motion-ai/types";

type Props = {
  project: MotionProject;
  version: number;
  onOpenStudio: () => void;
  onRegenerate: () => void;
  onAdjust: () => void;
};

export function MotionResult({
  project,
  version,
  onOpenStudio,
  onRegenerate,
  onAdjust,
}: Props) {
  const isGeminiVideo = Boolean(project.generatedVideoUrl);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef(0);
  const [playing, setPlaying] = useState(true);
  const [frame, setFrame] = useState(0);
  const dims = useMemo(
    () => dimensions(project.aspectRatio, 760),
    [project.aspectRatio],
  );
  const totalFrames = Math.max(1, Math.round(project.duration * project.fps));

  useEffect(() => {
    frameRef.current = 0;
    setFrame(0);
  }, [project.id]);
  useEffect(() => {
    if (!playing || project.generatedVideoUrl) return;
    const start = performance.now() - (frameRef.current / project.fps) * 1000;
    let requestId = 0;
    let lastUiUpdate = 0;
    const tick = (now: number) => {
      const nextFrame =
        Math.floor(((now - start) / 1000) * project.fps) % totalFrames;
      frameRef.current = nextFrame;
      const context = canvasRef.current?.getContext("2d");
      if (context) drawMotionProject(context, project, nextFrame);
      if (now - lastUiUpdate > 100) {
        lastUiUpdate = now;
        setFrame(nextFrame);
      }
      requestId = requestAnimationFrame(tick);
    };
    requestId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(requestId);
  }, [playing, project, totalFrames]);
  useEffect(() => {
    if (playing || project.generatedVideoUrl) return;
    const context = canvasRef.current?.getContext("2d");
    if (context) drawMotionProject(context, project, frame);
  }, [frame, playing, project]);

  return (
    <div className="ai-result-card">
      <div className="ai-result-title">
        <div>
          <small>
            VERSION {version} /{" "}
            {isGeminiVideo ? "GEMINI VIDEO READY" : "MOTION READY"}
          </small>
          <h2>{project.title}</h2>
          <span>
            {project.aspectRatio} /{" "}
            {isGeminiVideo
              ? "Gemini direct video / 8s"
              : `${project.duration}s / ${project.fps} FPS`}
          </span>
        </div>
        {!isGeminiVideo && (
          <button onClick={onOpenStudio}>Open in Studio</button>
        )}
      </div>
      {project.generatedVideoUrl ? (
        <div className="ai-preview ai-video-preview">
          <video
            src={project.generatedVideoUrl}
            controls
            playsInline
            autoPlay
            loop
          />
        </div>
      ) : (
        <>
          <button
            className="ai-preview"
            onClick={() => setPlaying((value) => !value)}
            aria-label={playing ? "Pause preview" : "Play preview"}
          >
            <canvas ref={canvasRef} width={dims.width} height={dims.height} />
            <i>{playing ? "II" : ">"}</i>
          </button>
          <div className="ai-timeline">
            <span>{(frame / project.fps).toFixed(1)}s</span>
            <input
              aria-label="Motion timeline"
              type="range"
              min="0"
              max={totalFrames - 1}
              value={frame}
              onChange={(event) => {
                const nextFrame = Number(event.target.value);
                frameRef.current = nextFrame;
                setPlaying(false);
                setFrame(nextFrame);
              }}
            />
            <span>{project.duration.toFixed(1)}s</span>
          </div>
        </>
      )}
      {isGeminiVideo ? (
        <div className="ai-recipe">
          <div>
            <small>GENERATION ENGINE</small>
            <strong>Generated directly by Gemini</strong>
          </div>
          <p>Prompt-to-video motion with native visual generation and audio.</p>
        </div>
      ) : (
        <div className="ai-recipe">
          <div>
            <small>MOTION RECIPE</small>
            <strong>
              {project.scenes
                .map((scene) =>
                  scene.type.replace(/^./, (letter) => letter.toUpperCase()),
                )
                .join(" + ")}
            </strong>
          </div>
          <div className="ai-scene-list">
            {project.scenes.map((scene, index) => (
              <div key={scene.id}>
                <b>{String(index + 1).padStart(2, "0")}</b>
                <span>
                  <strong>{scene.text || scene.type}</strong>
                  <small>
                    {(scene.startFrame / project.fps).toFixed(1)}s -{" "}
                    {(scene.endFrame / project.fps).toFixed(1)}s
                  </small>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="ai-result-actions">
        <button onClick={onAdjust}>Adjust prompt</button>
        <button onClick={onRegenerate}>Create next version</button>
        {project.generatedVideoUrl ? (
          <a href={project.generatedVideoUrl} download={`${project.title}.mp4`}>
            Download video
          </a>
        ) : (
          <button onClick={onOpenStudio}>Download / Export</button>
        )}
      </div>
    </div>
  );
}
