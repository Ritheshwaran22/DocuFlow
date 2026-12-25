"use client";

import { useEffect, useState } from "react";
import { Check } from "@phosphor-icons/react";

interface ProcessingTrackerProps {
  filename?: string | null;
}

const STAGES = [
  { label: "Document uploaded", detail: "Stored securely for temporary processing" },
  { label: "Reading PDF pages", detail: "Extracting readable text and layout structure" },
  { label: "Identifying key fields", detail: "Generating summary, metrics, and entities" },
];

export function ProcessingTracker({ filename }: ProcessingTrackerProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    setElapsedSeconds(0);
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [filename]);

  const activeStageIndex = elapsedSeconds < 2 ? 1 : 2;
  const minutes = Math.floor(elapsedSeconds / 60);
  const seconds = String(elapsedSeconds % 60).padStart(2, "0");

  return (
    <div className="animate-fade-up space-y-6 py-4">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <label
            htmlFor="job-progress"
            className="block truncate text-base font-semibold"
            style={{ color: "var(--text)" }}
          >
            Analyzing {filename ?? "your document"}
          </label>
          <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
            Results will appear automatically the moment extraction finishes.
          </p>
        </div>
        <span
          className="shrink-0 font-mono text-xs tabular-nums"
          style={{ color: "var(--text-soft)" }}
          aria-live="off"
        >
          {minutes}:{seconds}
        </span>
      </div>

      <progress id="job-progress" className="extraction-progress" />

      <ol className="space-y-3" aria-label="Extraction progress stages">
        {STAGES.map((stage, idx) => {
          const isDone = idx < activeStageIndex;
          const isCurrent = idx === activeStageIndex;

          return (
            <li
              key={stage.label}
              className="flex items-start gap-3 rounded-xl border px-4 py-3 transition-colors"
              style={{
                backgroundColor: isCurrent ? "var(--surface-subtle)" : "transparent",
                borderColor: isCurrent ? "var(--border-strong)" : "var(--border)",
              }}
            >
              <span
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                  isCurrent ? "status-dot-pulse" : ""
                }`}
                style={{
                  backgroundColor: isDone
                    ? "var(--accent)"
                    : isCurrent
                      ? "var(--accent-soft)"
                      : "transparent",
                  borderColor: isDone || isCurrent ? "var(--accent)" : "var(--border-strong)",
                  color: isDone ? "var(--primary-fg)" : "var(--accent)",
                }}
                aria-hidden="true"
              >
                {isDone ? (
                  <Check size={11} weight="bold" />
                ) : isCurrent ? (
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                ) : null}
              </span>

              <div className="min-w-0">
                <p
                  className="text-sm font-medium"
                  style={{ color: isDone || isCurrent ? "var(--text)" : "var(--text-soft)" }}
                >
                  {stage.label}
                </p>
                <p className="text-xs" style={{ color: "var(--text-soft)" }}>
                  {stage.detail}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
