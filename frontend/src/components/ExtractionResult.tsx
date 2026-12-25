"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import {
  Briefcase,
  CalendarBlank,
  Check,
  Clock,
  Code,
  Copy,
  DownloadSimple,
  FileText,
  MagnifyingGlass,
  Receipt,
  Scales,
  Sparkle,
  SquaresFour,
  Tag,
  WarningCircle,
} from "@phosphor-icons/react";
import { copyTextToClipboard, downloadCsvFile, downloadJsonFile } from "@/lib/export";
import type { ExtractedDocument } from "@/lib/types";

interface ExtractionResultProps {
  data: ExtractedDocument | Record<string, unknown>;
  filename?: string | null;
  durationMs?: number | null;
  isSample?: boolean;
}

type ViewMode = "dossier" | "json";

function readStringField(
  data: ExtractedDocument | Record<string, unknown>,
  key: string
): string | null {
  const val = (data as Record<string, unknown>)[key];
  if (typeof val === "string" && val.trim()) {
    return val.trim();
  }
  return null;
}

function readEntities(data: ExtractedDocument | Record<string, unknown>): string[] {
  const val = (data as Record<string, unknown>).entities;
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function getDocumentIcon(docType: string) {
  const lower = docType.toLowerCase();
  if (lower.includes("invoice") || lower.includes("receipt") || lower.includes("bill")) {
    return Receipt;
  }
  if (lower.includes("resume") || lower.includes("cv")) {
    return Briefcase;
  }
  if (lower.includes("contract") || lower.includes("agreement") || lower.includes("msa")) {
    return Scales;
  }
  return FileText;
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.max(1, Math.round(ms))}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function renderHighlightedJson(value: unknown, indent = 0): ReactNode {
  const pad = "  ".repeat(indent);
  const innerPad = "  ".repeat(indent + 1);

  if (value === null) {
    return <span style={{ color: "var(--json-literal)" }}>null</span>;
  }
  if (typeof value === "boolean" || typeof value === "number") {
    return <span style={{ color: "var(--json-literal)" }}>{String(value)}</span>;
  }
  if (typeof value === "string") {
    return <span style={{ color: "var(--json-string)" }}>{JSON.stringify(value)}</span>;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    return (
      <>
        {"[\n"}
        {value.map((item, idx) => (
          <span key={idx}>
            {innerPad}
            {renderHighlightedJson(item, indent + 1)}
            {idx < value.length - 1 ? "," : ""}
            {"\n"}
          </span>
        ))}
        {pad}
        {"]"}
      </>
    );
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return "{}";
    return (
      <>
        {"{\n"}
        {entries.map(([key, val], idx) => (
          <span key={key}>
            {innerPad}
            <span style={{ color: "var(--json-key)" }}>{JSON.stringify(key)}</span>
            {": "}
            {renderHighlightedJson(val, indent + 1)}
            {idx < entries.length - 1 ? "," : ""}
            {"\n"}
          </span>
        ))}
        {pad}
        {"}"}
      </>
    );
  }
  return String(value);
}

export function ExtractionResult({
  data,
  filename,
  durationMs,
  isSample = false,
}: ExtractionResultProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("dossier");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [summaryCopied, setSummaryCopied] = useState(false);
  const [copiedEntity, setCopiedEntity] = useState<string | null>(null);
  const [entityQuery, setEntityQuery] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const lastAnnouncementRef = useRef("");
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const formattedJson = useMemo(() => JSON.stringify(data, null, 2), [data]);
  const documentType = readStringField(data, "document_type") ?? "Document";
  const titleOrVendor = readStringField(data, "title_or_vendor") ?? "Untitled Document";
  const date = readStringField(data, "date");
  const totalOrMetric = readStringField(data, "total_or_key_metric");
  const summary = readStringField(data, "summary") ?? "No summary available.";
  const entities = useMemo(() => readEntities(data), [data]);

  const filteredEntities = useMemo(() => {
    const q = entityQuery.trim().toLowerCase();
    if (!q) return entities;
    return entities.filter((entity) => entity.toLowerCase().includes(q));
  }, [entities, entityQuery]);

  const TypeIcon = getDocumentIcon(documentType);

  function announce(msg: string) {
    let message = msg;
    if (message === lastAnnouncementRef.current) {
      message += "\u00A0";
    }
    lastAnnouncementRef.current = message;
    setStatusMessage(message);
  }

  async function handleCopyJson() {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    const ok = await copyTextToClipboard(formattedJson);
    setCopyState(ok ? "copied" : "failed");
    announce(ok ? "Copied JSON" : "Copy failed");
    copyTimerRef.current = setTimeout(() => {
      setCopyState("idle");
      setStatusMessage("");
    }, 2000);
  }

  async function handleCopySummary() {
    const ok = await copyTextToClipboard(summary);
    if (!ok) return;
    setSummaryCopied(true);
    announce("Copied summary");
    window.setTimeout(() => {
      setSummaryCopied(false);
      setStatusMessage("");
    }, 1800);
  }

  async function handleCopyEntity(entity: string) {
    const ok = await copyTextToClipboard(entity);
    if (!ok) return;
    setCopiedEntity(entity);
    announce(`Copied ${entity}`);
    window.setTimeout(() => {
      setCopiedEntity((current) => (current === entity ? null : current));
      setStatusMessage("");
    }, 1400);
  }

  return (
    <div className="animate-fade-up space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          className="inline-flex rounded-lg border p-0.5"
          role="group"
          aria-label="Result view mode"
          style={{
            backgroundColor: "var(--surface-subtle)",
            borderColor: "var(--border)",
          }}
        >
          <button
            type="button"
            aria-pressed={viewMode === "dossier"}
            onClick={() => setViewMode("dossier")}
            className="inline-flex min-h-[2rem] items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors"
            style={{
              backgroundColor: viewMode === "dossier" ? "var(--surface-inset)" : "transparent",
              color: viewMode === "dossier" ? "var(--text)" : "var(--text-muted)",
            }}
          >
            <SquaresFour size={14} weight={viewMode === "dossier" ? "fill" : "regular"} aria-hidden="true" />
            Summary
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "json"}
            onClick={() => setViewMode("json")}
            className="inline-flex min-h-[2rem] items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors"
            style={{
              backgroundColor: viewMode === "json" ? "var(--surface-inset)" : "transparent",
              color: viewMode === "json" ? "var(--text)" : "var(--text-muted)",
            }}
          >
            <Code size={14} weight="bold" aria-hidden="true" />
            Raw JSON
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            role="status"
            aria-live="polite"
            className="mr-1 text-xs font-medium"
            style={{
              color: copyState === "failed" ? "var(--status-failed-fg)" : "var(--accent)",
            }}
          >
            {statusMessage}
          </span>

          <button
            type="button"
            onClick={handleCopyJson}
            className="inline-flex min-h-[2rem] items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium transition-transform active:scale-[0.97]"
            style={{
              backgroundColor: "var(--surface-subtle)",
              borderColor:
                copyState === "copied"
                  ? "var(--accent-border)"
                  : copyState === "failed"
                    ? "var(--status-failed-border)"
                    : "var(--border)",
              color:
                copyState === "copied"
                  ? "var(--accent)"
                  : copyState === "failed"
                    ? "var(--status-failed-fg)"
                    : "var(--text)",
            }}
          >
            {copyState === "copied" ? (
              <Check size={13} weight="bold" aria-hidden="true" />
            ) : copyState === "failed" ? (
              <WarningCircle size={13} weight="bold" aria-hidden="true" />
            ) : (
              <Copy size={13} aria-hidden="true" />
            )}
            <span>Copy JSON</span>
          </button>

          {!isSample && (
            <>
              <button
                type="button"
                onClick={() => downloadJsonFile(data, filename)}
                className="inline-flex min-h-[2rem] items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium transition-transform active:scale-[0.97]"
                style={{
                  backgroundColor: "var(--surface-subtle)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              >
                <DownloadSimple size={13} weight="bold" aria-hidden="true" />
                <span>Download JSON</span>
              </button>
              <button
                type="button"
                onClick={() => downloadCsvFile(data, filename)}
                className="inline-flex min-h-[2rem] items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium transition-transform active:scale-[0.97]"
                style={{
                  backgroundColor: "var(--surface-subtle)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              >
                <DownloadSimple size={13} weight="bold" aria-hidden="true" />
                <span>CSV</span>
              </button>
            </>
          )}
        </div>
      </div>

      {viewMode === "dossier" ? (
        <div className="space-y-6">
          {/* Hero Summary Banner */}
          <div
            className="rounded-xl border p-5"
            style={{
              backgroundColor: "var(--surface-subtle)",
              borderColor: "var(--border)",
              backgroundImage:
                "linear-gradient(135deg, var(--accent-soft) 0%, transparent 58%)",
            }}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      borderColor: "var(--accent-border)",
                      color: "var(--accent)",
                    }}
                  >
                    <TypeIcon size={13} weight="fill" aria-hidden="true" />
                    <span>{documentType}</span>
                  </span>

                  {date && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] tabular-nums"
                      style={{
                        backgroundColor: "var(--surface)",
                        borderColor: "var(--border)",
                        color: "var(--text-muted)",
                      }}
                    >
                      <CalendarBlank size={12} aria-hidden="true" />
                      <span>{date}</span>
                    </span>
                  )}

                  {typeof durationMs === "number" && durationMs > 0 && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] tabular-nums"
                      style={{
                        backgroundColor: "var(--surface)",
                        borderColor: "var(--border)",
                        color: "var(--text-soft)",
                      }}
                    >
                      <Clock size={12} aria-hidden="true" />
                      <span>{formatDuration(durationMs)}</span>
                    </span>
                  )}
                </div>

                <h3
                  className="text-2xl font-semibold tracking-tight"
                  style={{ color: "var(--text)" }}
                >
                  {titleOrVendor}
                </h3>
              </div>

              {totalOrMetric && (
                <div
                  className="shrink-0 rounded-xl border px-4 py-3 sm:text-right"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--accent-border)",
                  }}
                >
                  <p
                    className="flex items-center gap-1 text-[11px] font-medium sm:justify-end"
                    style={{ color: "var(--accent)" }}
                  >
                    <Sparkle size={12} weight="fill" aria-hidden="true" />
                    <span>Total / Key Metric</span>
                  </p>
                  <p
                    className="mt-1 font-mono text-xl font-semibold tracking-tight tabular-nums"
                    style={{ color: "var(--text)" }}
                  >
                    {totalOrMetric}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Executive Summary */}
          <div className="border-l-2 pl-4" style={{ borderColor: "var(--accent)" }}>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold" style={{ color: "var(--text-soft)" }}>
                Executive Summary
              </h4>
              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium transition-colors"
                style={{ color: summaryCopied ? "var(--accent)" : "var(--text-soft)" }}
              >
                {summaryCopied ? (
                  <Check size={12} weight="bold" aria-hidden="true" />
                ) : (
                  <Copy size={12} aria-hidden="true" />
                )}
                <span>{summaryCopied ? "Copied" : "Copy summary"}</span>
              </button>
            </div>
            <p
              className="max-w-[72ch] text-[0.9375rem] leading-relaxed"
              style={{ color: "var(--text)" }}
            >
              {summary}
            </p>
          </div>

          {/* Key Entities */}
          <div className="border-t pt-5" style={{ borderColor: "var(--border)" }}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h4
                className="inline-flex items-center gap-1.5 text-xs font-semibold"
                style={{ color: "var(--text-soft)" }}
              >
                <Tag size={13} aria-hidden="true" />
                <span>Key Entities</span>
                <span
                  className="rounded-full px-1.5 py-0.5 font-mono text-[11px] tabular-nums"
                  style={{
                    backgroundColor: "var(--surface-inset)",
                    color: "var(--text-muted)",
                  }}
                >
                  {entities.length}
                </span>
              </h4>

              {entities.length > 4 && (
                <div className="relative">
                  <MagnifyingGlass
                    size={13}
                    className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
                    style={{ color: "var(--text-soft)" }}
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={entityQuery}
                    onChange={(e) => setEntityQuery(e.target.value)}
                    placeholder="Filter entities…"
                    aria-label="Filter extracted entities"
                    className="h-8 w-44 rounded-lg border pr-2.5 pl-8 text-xs outline-none transition-colors"
                    style={{
                      backgroundColor: "var(--surface-subtle)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                  />
                </div>
              )}
            </div>

            {filteredEntities.length > 0 ? (
              <ul className="flex flex-wrap gap-2" role="list">
                {filteredEntities.map((entity, idx) => {
                  const isCopied = copiedEntity === entity;
                  return (
                    <li key={`${entity}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => handleCopyEntity(entity)}
                        title="Click to copy"
                        className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all duration-150 hover:-translate-y-[1px] active:scale-[0.97]"
                        style={{
                          backgroundColor: isCopied
                            ? "var(--accent-soft)"
                            : "var(--surface-subtle)",
                          borderColor: isCopied ? "var(--accent-border)" : "var(--border)",
                          color: isCopied ? "var(--accent)" : "var(--text)",
                        }}
                      >
                        {isCopied && <Check size={12} weight="bold" aria-hidden="true" />}
                        <span>{entity}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : entities.length > 0 ? (
              <p className="text-xs" style={{ color: "var(--text-soft)" }}>
                No entities match &ldquo;{entityQuery}&rdquo;.
              </p>
            ) : (
              <p className="text-sm" style={{ color: "var(--text-soft)" }}>
                No key entities detected in this document.
              </p>
            )}
          </div>
        </div>
      ) : (
        <pre
          tabIndex={0}
          className="overflow-x-auto rounded-xl border p-5 font-mono text-xs leading-relaxed"
          style={{
            backgroundColor: "var(--surface-subtle)",
            borderColor: "var(--border)",
            color: "var(--text-muted)",
          }}
        >
          <code>{renderHighlightedJson(data)}</code>
        </pre>
      )}
    </div>
  );
}
