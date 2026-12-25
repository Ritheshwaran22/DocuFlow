"use client";

import { useRef, useState } from "react";
import { Check, Code, Copy, SquaresFour, WarningCircle } from "@phosphor-icons/react";
import type { ExtractedDocument } from "@/lib/types";

interface ExtractionResultProps {
  data: ExtractedDocument | Record<string, unknown>;
}

type ViewMode = "cards" | "json";

function legacyCopy(text: string): boolean {
  const previousFocus = document.activeElement as HTMLElement | null;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

function readStringField(
  data: ExtractedDocument | Record<string, unknown>,
  key: string
): string | null {
  const val = (data as Record<string, unknown>)[key];
  if (typeof val === "string" && val.trim()) {
    return val;
  }
  return null;
}

function readEntities(
  data: ExtractedDocument | Record<string, unknown>
): string[] {
  const val = (data as Record<string, unknown>).entities;
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export function ExtractionResult({ data }: ExtractionResultProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [statusMessage, setStatusMessage] = useState("");
  const lastAnnouncementRef = useRef("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const formattedJson = JSON.stringify(data, null, 2);
  const documentType = readStringField(data, "document_type") ?? "Not specified";
  const titleOrVendor = readStringField(data, "title_or_vendor") ?? "Not specified";
  const date = readStringField(data, "date");
  const totalOrMetric = readStringField(data, "total_or_key_metric");
  const summary = readStringField(data, "summary") ?? "No summary extracted.";
  const entities = readEntities(data);

  function announce(msg: string) {
    let message = msg;
    if (message === lastAnnouncementRef.current) {
      message += "\u00A0";
    }
    lastAnnouncementRef.current = message;
    setStatusMessage(message);
  }

  async function handleCopyJson() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(formattedJson);
      } else if (!legacyCopy(formattedJson)) {
        throw new Error("Copy failed");
      }
      setCopyState("copied");
      announce("Copied extracted JSON");
    } catch {
      if (legacyCopy(formattedJson)) {
        setCopyState("copied");
        announce("Copied extracted JSON");
      } else {
        setCopyState("failed");
        announce("Could not copy JSON");
      }
    }

    timerRef.current = setTimeout(() => {
      setCopyState("idle");
      setStatusMessage("");
    }, 2200);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-lg border p-0.5"
          role="group"
          aria-label="Result view mode"
          style={{
            backgroundColor: "var(--surface-muted)",
            borderColor: "var(--border)",
          }}
        >
          <button
            type="button"
            aria-pressed={viewMode === "cards"}
            onClick={() => setViewMode("cards")}
            className="inline-flex min-h-[2rem] items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: viewMode === "cards" ? "var(--surface)" : "transparent",
              color: viewMode === "cards" ? "var(--text)" : "var(--text-muted)",
            }}
          >
            <SquaresFour size={14} aria-hidden="true" />
            Cards
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "json"}
            onClick={() => setViewMode("json")}
            className="inline-flex min-h-[2rem] items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: viewMode === "json" ? "var(--surface)" : "transparent",
              color: viewMode === "json" ? "var(--text)" : "var(--text-muted)",
            }}
          >
            <Code size={14} aria-hidden="true" />
            Raw JSON
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span
            role="status"
            aria-live="polite"
            className="text-xs font-medium"
            style={{
              color:
                copyState === "failed"
                  ? "var(--status-failed-fg)"
                  : "var(--text-muted)",
            }}
          >
            {statusMessage}
          </span>
          <button
            type="button"
            onClick={handleCopyJson}
            className="inline-flex min-h-[2rem] min-w-[2rem] items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-semibold transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: "var(--surface)",
              borderColor:
                copyState === "copied"
                  ? "var(--status-completed-border)"
                  : copyState === "failed"
                    ? "var(--status-failed-border)"
                    : "var(--border-strong)",
              color:
                copyState === "copied"
                  ? "var(--status-completed-fg)"
                  : copyState === "failed"
                    ? "var(--status-failed-fg)"
                    : "var(--text)",
            }}
          >
            {copyState === "copied" ? (
              <Check size={14} weight="bold" aria-hidden="true" />
            ) : copyState === "failed" ? (
              <WarningCircle size={14} weight="bold" aria-hidden="true" />
            ) : (
              <Copy size={14} aria-hidden="true" />
            )}
            <span>Copy JSON</span>
          </button>
        </div>
      </div>

      {viewMode === "cards" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <article
              className="rounded-lg border p-3.5"
              style={{
                backgroundColor: "var(--surface-muted)",
                borderColor: "var(--border)",
              }}
            >
              <h3
                className="font-mono text-xs font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                document_type
              </h3>
              <p className="mt-1 text-sm font-semibold" style={{ color: "var(--text)" }}>
                {documentType}
              </p>
            </article>

            <article
              className="rounded-lg border p-3.5"
              style={{
                backgroundColor: "var(--surface-muted)",
                borderColor: "var(--border)",
              }}
            >
              <h3
                className="font-mono text-xs font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                title_or_vendor
              </h3>
              <p className="mt-1 text-sm font-semibold" style={{ color: "var(--text)" }}>
                {titleOrVendor}
              </p>
            </article>

            <article
              className="rounded-lg border p-3.5"
              style={{
                backgroundColor: "var(--surface-muted)",
                borderColor: "var(--border)",
              }}
            >
              <h3
                className="font-mono text-xs font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                date
              </h3>
              <p
                className="mt-1 font-mono text-sm font-semibold"
                style={{ color: date ? "var(--text)" : "var(--text-muted)" }}
              >
                {date ?? "Not present"}
              </p>
            </article>

            <article
              className="rounded-lg border p-3.5"
              style={{
                backgroundColor: "var(--surface-muted)",
                borderColor: "var(--border)",
              }}
            >
              <h3
                className="font-mono text-xs font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                total_or_key_metric
              </h3>
              <p
                className="mt-1 font-mono text-sm font-semibold"
                style={{ color: totalOrMetric ? "var(--text)" : "var(--text-muted)" }}
              >
                {totalOrMetric ?? "Not present"}
              </p>
            </article>
          </div>

          <article
            className="rounded-lg border p-4"
            style={{
              backgroundColor: "var(--surface-muted)",
              borderColor: "var(--border)",
            }}
          >
            <h3
              className="font-mono text-xs font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              summary
            </h3>
            <p
              className="mt-1.5 max-w-[65ch] text-sm leading-relaxed"
              style={{ color: "var(--text)" }}
            >
              {summary}
            </p>
          </article>

          <article
            className="rounded-lg border p-4"
            style={{
              backgroundColor: "var(--surface-muted)",
              borderColor: "var(--border)",
            }}
          >
            <h3
              className="font-mono text-xs font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              entities ({entities.length})
            </h3>
            {entities.length > 0 ? (
              <ul className="mt-2 flex flex-wrap gap-2" role="list">
                {entities.map((entity, idx) => (
                  <li
                    key={`${entity}-${idx}`}
                    className="rounded-md border px-2.5 py-1 text-xs font-medium"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                  >
                    {entity}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-sm" style={{ color: "var(--text-muted)" }}>
                No named entities extracted.
              </p>
            )}
          </article>
        </div>
      ) : (
        <pre
          tabIndex={0}
          className="overflow-x-auto rounded-lg border p-4 font-mono text-xs leading-relaxed"
          style={{
            backgroundColor: "var(--surface-muted)",
            borderColor: "var(--border)",
            color: "var(--text)",
          }}
        >
          <code>{formattedJson}</code>
        </pre>
      )}
    </div>
  );
}
