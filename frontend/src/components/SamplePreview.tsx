"use client";

import { useState } from "react";
import { SAMPLE_PREVIEWS } from "@/lib/samples";
import { ExtractionResult } from "./ExtractionResult";

export function SamplePreview() {
  const [activeId, setActiveId] = useState<(typeof SAMPLE_PREVIEWS)[number]["id"]>("offer");
  const activeSample =
    SAMPLE_PREVIEWS.find((sample) => sample.id === activeId) ?? SAMPLE_PREVIEWS[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap rounded-lg border p-0.5"
          role="group"
          aria-label="Sample audit previews"
          style={{
            backgroundColor: "var(--surface-subtle)",
            borderColor: "var(--border)",
          }}
        >
          {SAMPLE_PREVIEWS.map((sample) => {
            const active = sample.id === activeId;
            return (
              <button
                key={sample.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveId(sample.id)}
                className="min-h-[1.875rem] whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors"
                style={{
                  backgroundColor: active ? "var(--surface-inset)" : "transparent",
                  color: active ? "var(--text)" : "var(--text-muted)",
                }}
              >
                {sample.label}
              </button>
            );
          })}
        </div>

        <span
          className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
          style={{
            backgroundColor: "var(--surface-subtle)",
            borderColor: "var(--border)",
            color: "var(--text-soft)",
          }}
        >
          Sample Audit
        </span>
      </div>

      <div
        className="rounded-xl border p-5"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
        }}
      >
        <ExtractionResult
          key={activeSample.id}
          data={activeSample.data}
          filename={activeSample.filename}
          isSample
        />
      </div>
    </div>
  );
}
