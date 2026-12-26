"use client";

import { useEffect, useState } from "react";
import { Check } from "@phosphor-icons/react";

interface ProcessingTrackerProps {
  filename?: string | null;
}

const STAGES = [
  { label: "Agreement uploaded", detail: "Queued for private audit" },
  { label: "Scanning clauses", detail: "Parsing terms, dates, and definitions" },
  { label: "Scoring red flags", detail: "Evaluating traps and negotiation tips" },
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
    <div className="animate-fade-up space-y-6">
      <div className="space-y-3">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <label
              htmlFor="job-progress"
              className="block truncate text-sm font-semibold"
              style={{ color: "var(--text)" }}
            >
              Auditing {filename ?? "your agreement"}…
            </label>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
              Risk score, red flags, and negotiation tips appear automatically when ready.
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

        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3" aria-label="Audit progress stages">
          {STAGES.map((stage, idx) => {
            const isDone = idx < activeStageIndex;
            const isCurrent = idx === activeStageIndex;
            return (
              <li
                key={stage.label}
                className="flex items-start gap-2.5 rounded-xl border px-3 py-2.5"
                style={{
                  backgroundColor: isCurrent ? "var(--surface-subtle)" : "transparent",
                  borderColor: isCurrent ? "var(--border-strong)" : "var(--border)",
                }}
              >
                <span
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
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
                    <Check size={10} weight="bold" />
                  ) : isCurrent ? (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: "var(--accent)" }}
                    />
                  ) : null}
                </span>
                <p
                  className="truncate text-xs font-medium"
                  style={{ color: isDone || isCurrent ? "var(--text)" : "var(--text-soft)" }}
                >
                  {stage.label}
                </p>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Audit Report Skeleton */}
      <div
        aria-hidden="true"
        className="space-y-5 rounded-xl border p-5"
        style={{
          borderColor: "var(--border)",
          backgroundColor: "var(--surface-subtle)",
        }}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex-1 space-y-2.5">
            <div className="skeleton-block h-5 w-36 rounded-full" />
            <div className="skeleton-block h-4 w-3/4" />
            <div className="skeleton-block h-3 w-1/2" />
          </div>
          <div className="skeleton-block h-20 w-28 shrink-0 rounded-xl" />
        </div>

        <div className="space-y-2 border-l-2 pl-4" style={{ borderColor: "var(--border-strong)" }}>
          <div className="skeleton-block h-3 w-28" />
          <div className="skeleton-block h-4 w-full" />
          <div className="skeleton-block h-4 w-5/6" />
        </div>

        <div className="space-y-3 border-t pt-4" style={{ borderColor: "var(--border)" }}>
          <div className="skeleton-block h-28 w-full rounded-xl" />
          <div className="skeleton-block h-24 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
