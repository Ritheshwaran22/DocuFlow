"use client";

import { useEffect, useRef, useState } from "react";
import { CaretDown, ClockCounterClockwise, Trash } from "@phosphor-icons/react";
import type { HistoryItem } from "@/lib/types";
import { getRiskPalette } from "./RiskScoreGauge";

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

export function RecentDocumentsMenu({
  items,
  activeJobId,
  onSelect,
  onClearAll,
}: Omit<RecentExtractionsProps, "onRemove">) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex min-h-[2.25rem] items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-transform active:scale-[0.97]"
        style={{
          backgroundColor: open ? "var(--surface-inset)" : "var(--surface)",
          borderColor: "var(--border)",
          color: "var(--text)",
        }}
      >
        <ClockCounterClockwise size={14} aria-hidden="true" />
        <span>Recent</span>
        {items.length > 0 && (
          <span
            className="rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums"
            style={{
              backgroundColor: "var(--surface-inset)",
              color: "var(--text-muted)",
            }}
          >
            {items.length}
          </span>
        )}
        <CaretDown size={12} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className="animate-fade-up absolute right-0 z-30 mt-2 w-80 overflow-hidden rounded-xl border"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-frame)",
          }}
        >
          <div
            className="flex items-center justify-between border-b px-3.5 py-2.5"
            style={{ borderColor: "var(--border)" }}
          >
            <span className="text-xs font-semibold" style={{ color: "var(--text)" }}>
              Recent Audits
            </span>
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setOpen(false);
                }}
                className="text-[11px] font-medium hover:underline"
                style={{ color: "var(--text-soft)" }}
              >
                Clear all
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs leading-relaxed" style={{ color: "var(--text-soft)" }}>
              No audits yet. Upload a contract or run a sample PDF to save session history.
            </p>
          ) : (
            <ul className="max-h-72 overflow-y-auto py-1">
              {items.map((item) => {
                const isActive = item.job_id === activeJobId;
                const palette = getRiskPalette(item.risk_level);
                return (
                  <li key={item.job_id}>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelect(item);
                        setOpen(false);
                      }}
                      className="flex w-full items-start justify-between gap-2 px-3.5 py-2.5 text-left transition-colors"
                      style={{
                        backgroundColor: isActive ? "var(--accent-soft)" : "transparent",
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold" style={{ color: "var(--text)" }}>
                          {item.document_type}
                        </p>
                        <p className="mt-0.5 truncate text-[11px]" style={{ color: "var(--text-soft)" }}>
                          {item.parties_summary || item.filename}
                        </p>
                      </div>
                      <span
                        className="shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums"
                        style={{
                          backgroundColor: palette.bg,
                          borderColor: palette.border,
                          color: palette.fg,
                        }}
                      >
                        {item.risk_score}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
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
    <section aria-labelledby="recent-heading" className="mt-8 space-y-3">
      <div className="flex items-center justify-between gap-4">
        <h2
          id="recent-heading"
          className="inline-flex items-center gap-2 text-sm font-semibold"
          style={{ color: "var(--text)" }}
        >
          <ClockCounterClockwise size={16} style={{ color: "var(--text-soft)" }} aria-hidden="true" />
          <span>Recent Audits</span>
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
          const palette = getRiskPalette(item.risk_level);
          return (
            <div
              key={item.job_id}
              className="group flex items-start justify-between gap-2 rounded-xl border p-4 transition-colors"
              style={{
                backgroundColor: isActive ? "var(--surface-subtle)" : "var(--surface)",
                borderColor: isActive ? palette.border : "var(--border)",
              }}
            >
              <button
                type="button"
                onClick={() => onSelect(item)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums"
                    style={{
                      backgroundColor: palette.bg,
                      borderColor: palette.border,
                      color: palette.fg,
                    }}
                  >
                    {item.risk_level} · {item.risk_score}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums" style={{ color: "var(--text-soft)" }}>
                    {typeof item.duration_ms === "number"
                      ? `${(item.duration_ms / 1000).toFixed(1)}s`
                      : formatRelativeTime(item.completed_at)}
                  </span>
                </div>
                <p className="mt-2 truncate text-sm font-semibold" style={{ color: "var(--text)" }}>
                  {item.document_type}
                </p>
                <p className="mt-0.5 truncate text-xs" style={{ color: "var(--text-soft)" }}>
                  {item.red_flag_count} {item.red_flag_count === 1 ? "flag" : "flags"} ·{" "}
                  {item.parties_summary || item.filename}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onRemove(item.job_id)}
                aria-label={`Remove ${item.filename} from history`}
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
