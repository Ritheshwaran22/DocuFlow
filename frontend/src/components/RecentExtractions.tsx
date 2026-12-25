"use client";

import { ClockCounterClockwise, Trash } from "@phosphor-icons/react";
import type { HistoryItem } from "@/lib/types";

interface RecentExtractionsProps {
  items: HistoryItem[];
  activeJobId?: string;
  onSelect: (item: HistoryItem) => void;
  onRemove: (jobId: string) => void;
  onClearAll: () => void;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function RecentExtractions({
  items,
  activeJobId,
  onSelect,
  onRemove,
  onClearAll,
}: RecentExtractionsProps) {
  if (items.length === 0) return null;

  return (
    <section
      aria-labelledby="recent-heading"
      className="mt-8 space-y-3"
    >
      <div className="flex items-center justify-between gap-4">
        <h2
          id="recent-heading"
          className="inline-flex items-center gap-2 text-sm font-semibold"
          style={{ color: "var(--text)" }}
        >
          <ClockCounterClockwise size={16} style={{ color: "var(--text-soft)" }} aria-hidden="true" />
          <span>Recent Extractions</span>
          <span
            className="rounded-full px-1.5 py-0.5 font-mono text-[11px] tabular-nums"
            style={{
              backgroundColor: "var(--surface-inset)",
              color: "var(--text-muted)",
            }}
          >
            {items.length}
          </span>
        </h2>

        <button
          type="button"
          onClick={onClearAll}
          className="text-xs font-medium underline-offset-4 hover:underline"
          style={{ color: "var(--text-soft)" }}
        >
          Clear history
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const isActive = item.job_id === activeJobId;
          return (
            <div
              key={item.job_id}
              className="group flex items-start justify-between gap-2 rounded-xl border p-4 transition-colors"
              style={{
                backgroundColor: isActive ? "var(--surface-subtle)" : "var(--surface)",
                borderColor: isActive ? "var(--accent-border)" : "var(--border)",
              }}
            >
              <button
                type="button"
                onClick={() => onSelect(item)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="rounded-md border px-1.5 py-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor: isActive ? "var(--accent-soft)" : "var(--surface-subtle)",
                      borderColor: isActive ? "var(--accent-border)" : "var(--border)",
                      color: isActive ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    {item.document_type}
                  </span>
                  <span className="font-mono text-[11px]" style={{ color: "var(--text-soft)" }}>
                    {formatRelativeTime(item.completed_at)}
                  </span>
                </div>
                <p
                  className="mt-2 truncate text-sm font-semibold"
                  style={{ color: "var(--text)" }}
                >
                  {item.title_or_vendor}
                </p>
                <p
                  className="mt-0.5 truncate text-xs"
                  style={{ color: "var(--text-soft)" }}
                >
                  {item.total_or_key_metric ? `${item.total_or_key_metric} · ` : ""}
                  {item.filename}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onRemove(item.job_id)}
                aria-label={`Remove ${item.title_or_vendor} from history`}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md opacity-70 transition-opacity hover:opacity-100"
                style={{ color: "var(--text-soft)" }}
              >
                <Trash size={14} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
