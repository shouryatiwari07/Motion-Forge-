import { useEffect, useState } from "react";
import type { GenerationStage } from "./types";

const stages: Array<{ id: GenerationStage; label: string; detail: string }> = [
  {
    id: "understanding",
    label: "Understanding your direction",
    detail: "Reading the subject, pacing, format, and constraints.",
  },
  {
    id: "recipe",
    label: "Planning the sequence",
    detail: "Choosing camera moves, transitions, and motion recipes.",
  },
  {
    id: "assets",
    label: "Preparing the visual language",
    detail: "Resolving composition, typography, color, and references.",
  },
  {
    id: "scenes",
    label: "Building scenes",
    detail: "Creating timed, editable animation specifications.",
  },
  {
    id: "rendering",
    label: "Rendering your preview",
    detail: "Checking timing and preparing the playable version.",
  },
];

export function GenerationProgress({
  stage,
  onCancel,
}: {
  stage: GenerationStage;
  onCancel: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const activeIndex = Math.max(
    0,
    stages.findIndex((item) => item.id === stage),
  );

  useEffect(() => {
    const timer = window.setInterval(
      () => setSeconds((value) => value + 1),
      1_000,
    );
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section className="ai-thinking" aria-live="polite">
      <div className="ai-thinking-mark">
        <img src="/logos/motionforge-mark.png" alt="MotionForge" />
      </div>
      <div className="ai-thinking-body">
        <div className="ai-thinking-title">
          <strong>
            {stage === "rendering"
              ? "Gemini is generating"
              : "Gemini is thinking"}
          </strong>
          <span>{seconds}s</span>
        </div>
        <p>{stages[activeIndex].label}</p>
        <div className="ai-thinking-actions">
          <button
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? "Hide Gemini thinking" : "Show Gemini thinking"}
          </button>
          <button onClick={onCancel}>Stop</button>
        </div>
        {expanded && (
          <div className="ai-thinking-details">
            {stages.map((item, index) => (
              <div
                className={
                  index < activeIndex
                    ? "complete"
                    : index === activeIndex
                      ? "active"
                      : "pending"
                }
                key={item.id}
              >
                <i>
                  {index < activeIndex
                    ? "OK"
                    : String(index + 1).padStart(2, "0")}
                </i>
                <span>
                  <strong>{item.label}</strong>
                  <small>{item.detail}</small>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
