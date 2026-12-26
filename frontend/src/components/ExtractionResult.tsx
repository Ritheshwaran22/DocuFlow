"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import {
  CalendarBlank,
  Check,
  CheckSquare,
  Clock,
  Code,
  Copy,
  DownloadSimple,
  Lightbulb,
  Square,
  UsersThree,
  WarningCircle,
  ClipboardText,
} from "@phosphor-icons/react";
import {
  copyTextToClipboard,
  downloadJsonFile,
  formatAuditReportMarkdown,
} from "@/lib/export";
import type { ContractAuditReport, RedFlag, RiskLevel } from "@/lib/types";
import { getRiskPalette, RiskScoreGauge } from "./RiskScoreGauge";

interface ExtractionResultProps {
  data: ContractAuditReport | Record<string, unknown>;
  filename?: string | null;
  durationMs?: number | null;
  isSample?: boolean;
}

type ViewMode = "audit" | "json";
type SeverityFilter = "ALL" | RiskLevel;

function asRiskLevel(value: unknown): RiskLevel {
  if (value === "HIGH" || value === "MEDIUM" || value === "LOW") return value;
  return "LOW";
}

function readString(data: Record<string, unknown>, key: string, fallback: string): string {
  const val = data[key];
  return typeof val === "string" && val.trim() ? val.trim() : fallback;
}

function readStringList(data: Record<string, unknown>, key: string): string[] {
  const val = data[key];
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function readRedFlags(data: Record<string, unknown>): RedFlag[] {
  const val = data.red_flags;
  if (!Array.isArray(val)) return [];
  return val
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
    .map((entry) => ({
      clause_title: readString(entry, "clause_title", "Flagged Clause"),
      severity: asRiskLevel(entry.severity),
      explanation: readString(entry, "explanation", "Review this clause carefully before signing."),
      negotiation_tip: readString(
        entry,
        "negotiation_tip",
        "Request balanced mutual language with legal review."
      ),
    }));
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
  const raw = data as Record<string, unknown>;
  const documentType = readString(raw, "document_type", "Agreement");
  const parties = useMemo(() => readStringList(raw, "parties_involved"), [raw]);
  const effectiveDuration = readString(raw, "effective_date_or_duration", "Not specified");
  const riskLevel = asRiskLevel(raw.risk_level);
  const riskScore =
    typeof raw.risk_score === "number" && Number.isFinite(raw.risk_score)
      ? raw.risk_score
      : riskLevel === "HIGH"
        ? 80
        : riskLevel === "MEDIUM"
          ? 50
          : 20;
  const executiveSummary = readString(raw, "executive_summary", "No summary provided.");
  const redFlags = useMemo(() => readRedFlags(raw), [raw]);
  const obligations = useMemo(() => readStringList(raw, "key_obligations"), [raw]);

  const [viewMode, setViewMode] = useState<ViewMode>("audit");
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("ALL");
  const [checkedObligations, setCheckedObligations] = useState<Record<number, boolean>>({});
  const [copyKind, setCopyKind] = useState<"idle" | "report" | "json" | "failed">("idle");
  const [copiedTipIdx, setCopiedTipIdx] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState("");

  const lastAnnouncementRef = useRef("");
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const formattedJson = useMemo(() => JSON.stringify(data, null, 2), [data]);
  const heroPalette = getRiskPalette(riskLevel);

  const filteredFlags = useMemo(() => {
    if (severityFilter === "ALL") return redFlags;
    return redFlags.filter((flag) => flag.severity === severityFilter);
  }, [redFlags, severityFilter]);

  function announce(msg: string) {
    let message = msg;
    if (message === lastAnnouncementRef.current) {
      message += "\u00A0";
    }
    lastAnnouncementRef.current = message;
    setStatusMessage(message);
  }

  async function handleCopyReport() {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    const md = formatAuditReportMarkdown(data, filename);
    const ok = await copyTextToClipboard(md);
    setCopyKind(ok ? "report" : "failed");
    announce(ok ? "Copied audit report" : "Copy failed");
    copyTimerRef.current = setTimeout(() => {
      setCopyKind("idle");
      setStatusMessage("");
    }, 2200);
  }

  async function handleCopyJson() {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    const ok = await copyTextToClipboard(formattedJson);
    setCopyKind(ok ? "json" : "failed");
    announce(ok ? "Copied JSON" : "Copy failed");
    copyTimerRef.current = setTimeout(() => {
      setCopyKind("idle");
      setStatusMessage("");
    }, 2200);
  }

  async function handleCopyTip(tip: string, idx: number) {
    const ok = await copyTextToClipboard(tip);
    if (!ok) return;
    setCopiedTipIdx(idx);
    announce("Copied negotiation tip");
    window.setTimeout(() => {
      setCopiedTipIdx((curr) => (curr === idx ? null : curr));
      setStatusMessage("");
    }, 1500);
  }

  function toggleObligation(idx: number) {
    setCheckedObligations((prev) => ({ ...prev, [idx]: !prev[idx] }));
  }

  return (
    <div className="animate-fade-up space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          className="inline-flex rounded-lg border p-0.5"
          role="group"
          aria-label="Audit output view mode"
          style={{
            backgroundColor: "var(--surface-subtle)",
            borderColor: "var(--border)",
          }}
        >
          <button
            type="button"
            aria-pressed={viewMode === "audit"}
            onClick={() => setViewMode("audit")}
            className="inline-flex min-h-[2rem] items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors"
            style={{
              backgroundColor: viewMode === "audit" ? "var(--surface-inset)" : "transparent",
              color: viewMode === "audit" ? "var(--text)" : "var(--text-muted)",
            }}
          >
            <ClipboardText size={14} aria-hidden="true" />
            Audit Report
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
              color: copyKind === "failed" ? "var(--status-failed-fg)" : "var(--accent)",
            }}
          >
            {statusMessage}
          </span>

          <button
            type="button"
            onClick={viewMode === "json" ? handleCopyJson : handleCopyReport}
            className="inline-flex min-h-[2rem] items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium transition-transform active:scale-[0.97]"
            style={{
              backgroundColor: "var(--surface-subtle)",
              borderColor:
                copyKind === "report" || copyKind === "json"
                  ? "var(--accent-border)"
                  : copyKind === "failed"
                    ? "var(--status-failed-border)"
                    : "var(--border)",
              color:
                copyKind === "report" || copyKind === "json"
                  ? "var(--accent)"
                  : copyKind === "failed"
                    ? "var(--status-failed-fg)"
                    : "var(--text)",
            }}
          >
            {copyKind === "report" || copyKind === "json" ? (
              <Check size={13} weight="bold" aria-hidden="true" />
            ) : copyKind === "failed" ? (
              <WarningCircle size={13} weight="bold" aria-hidden="true" />
            ) : (
              <Copy size={13} aria-hidden="true" />
            )}
            <span>{viewMode === "json" ? "Copy JSON" : "Copy Audit Report"}</span>
          </button>

          {!isSample && (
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
              <span>JSON</span>
            </button>
          )}
        </div>
      </div>

      {viewMode === "audit" ? (
        <div className="space-y-6">
          {/* Risk Score Gauge + Metadata Banner */}
          <div
            className="rounded-xl border p-5"
            style={{
              backgroundColor: "var(--surface-subtle)",
              borderColor: heroPalette.border,
              backgroundImage: `linear-gradient(135deg, ${heroPalette.bg} 0%, transparent 62%)`,
            }}
          >
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border-strong)",
                      color: "var(--text)",
                    }}
                  >
                    {documentType}
                  </span>
                  {typeof durationMs === "number" && durationMs > 0 && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] tabular-nums"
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

                {parties.length > 0 && (
                  <p
                    className="flex items-start gap-1.5 text-sm font-medium"
                    style={{ color: "var(--text)" }}
                  >
                    <UsersThree
                      size={16}
                      className="mt-0.5 shrink-0"
                      style={{ color: "var(--text-soft)" }}
                      aria-hidden="true"
                    />
                    <span>{parties.join(" · ")}</span>
                  </p>
                )}

                <p
                  className="flex items-center gap-1.5 text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  <CalendarBlank size={13} aria-hidden="true" />
                  <span>{effectiveDuration}</span>
                </p>
              </div>

              <RiskScoreGauge score={riskScore} level={riskLevel} />
            </div>
          </div>

          {/* Executive Summary */}
          <div className="border-l-2 pl-4" style={{ borderColor: heroPalette.stroke }}>
            <h4 className="mb-1 text-xs font-semibold" style={{ color: "var(--text-soft)" }}>
              Executive Summary
            </h4>
            <p className="max-w-[72ch] text-sm leading-relaxed" style={{ color: "var(--text)" }}>
              {executiveSummary}
            </p>
          </div>

          {/* Color-Coded Red-Flag Cards */}
          <div className="space-y-3 border-t pt-5" style={{ borderColor: "var(--border)" }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold" style={{ color: "var(--text-soft)" }}>
                Flagged Clauses ({redFlags.length})
              </h4>

              {redFlags.length > 1 && (
                <div className="flex flex-wrap gap-1" role="group" aria-label="Filter red flags by severity">
                  {(["ALL", "HIGH", "MEDIUM", "LOW"] as SeverityFilter[]).map((level) => {
                    const active = severityFilter === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSeverityFilter(level)}
                        className="rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors"
                        style={{
                          backgroundColor: active ? "var(--surface-inset)" : "transparent",
                          borderColor: active ? "var(--border-strong)" : "var(--border)",
                          color: active ? "var(--text)" : "var(--text-soft)",
                        }}
                      >
                        {level === "ALL" ? "All" : level}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {filteredFlags.length === 0 ? (
              <p
                className="rounded-xl border px-4 py-3 text-sm"
                style={{
                  backgroundColor: "var(--surface-subtle)",
                  borderColor: "var(--border)",
                  color: "var(--text-muted)",
                }}
              >
                {redFlags.length === 0
                  ? "No material red-flag clauses detected in this document."
                  : `No ${severityFilter} severity flags found.`}
              </p>
            ) : (
              <ul className="space-y-3" role="list">
                {filteredFlags.map((flag, idx) => {
                  const palette = getRiskPalette(flag.severity);
                  const { Icon } = palette;
                  const tipCopied = copiedTipIdx === idx;

                  return (
                    <li
                      key={`${flag.clause_title}-${idx}`}
                      className="rounded-xl border p-4 space-y-3"
                      style={{
                        backgroundColor: "var(--surface-subtle)",
                        borderColor: palette.border,
                      }}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h5
                          className="text-sm font-semibold tracking-tight"
                          style={{ color: "var(--text)" }}
                        >
                          {flag.clause_title}
                        </h5>
                        <span
                          className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide"
                          style={{
                            backgroundColor: palette.bg,
                            borderColor: palette.border,
                            color: palette.fg,
                          }}
                        >
                          <Icon size={11} weight="fill" aria-hidden="true" />
                          <span>{flag.severity}</span>
                        </span>
                      </div>

                      <p className="text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                        {flag.explanation}
                      </p>

                      <div
                        className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-start sm:justify-between"
                        style={{
                          backgroundColor: "var(--surface)",
                          borderColor: "var(--border)",
                        }}
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <Lightbulb
                            size={15}
                            weight="fill"
                            className="mt-0.5 shrink-0"
                            style={{ color: "var(--accent)" }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p
                              className="text-[11px] font-semibold"
                              style={{ color: "var(--accent)" }}
                            >
                              Negotiation Tip
                            </p>
                            <p
                              className="mt-0.5 text-xs leading-relaxed"
                              style={{ color: "var(--text)" }}
                            >
                              {flag.negotiation_tip}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleCopyTip(flag.negotiation_tip, idx)}
                          className="inline-flex shrink-0 items-center gap-1 self-end rounded-md border px-2 py-1 text-[11px] font-medium sm:self-start"
                          style={{
                            backgroundColor: "var(--surface-subtle)",
                            borderColor: tipCopied ? "var(--accent-border)" : "var(--border)",
                            color: tipCopied ? "var(--accent)" : "var(--text-muted)",
                          }}
                        >
                          {tipCopied ? (
                            <Check size={11} weight="bold" aria-hidden="true" />
                          ) : (
                            <Copy size={11} aria-hidden="true" />
                          )}
                          <span>{tipCopied ? "Copied" : "Copy"}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Key Obligations Checklist */}
          <div className="space-y-2.5 border-t pt-5" style={{ borderColor: "var(--border)" }}>
            <h4 className="text-xs font-semibold" style={{ color: "var(--text-soft)" }}>
              Key Obligations Checklist ({obligations.length})
            </h4>

            {obligations.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--text-soft)" }}>
                No specific obligations listed.
              </p>
            ) : (
              <ul className="space-y-2" role="list">
                {obligations.map((item, idx) => {
                  const checked = Boolean(checkedObligations[idx]);
                  return (
                    <li key={`${item}-${idx}`}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        onClick={() => toggleObligation(idx)}
                        className="flex w-full items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors"
                        style={{
                          backgroundColor: checked ? "var(--accent-soft)" : "var(--surface-subtle)",
                          borderColor: checked ? "var(--accent-border)" : "var(--border)",
                          color: checked ? "var(--text-muted)" : "var(--text)",
                        }}
                      >
                        {checked ? (
                          <CheckSquare
                            size={17}
                            weight="fill"
                            className="mt-0.5 shrink-0"
                            style={{ color: "var(--accent)" }}
                            aria-hidden="true"
                          />
                        ) : (
                          <Square
                            size={17}
                            className="mt-0.5 shrink-0"
                            style={{ color: "var(--text-soft)" }}
                            aria-hidden="true"
                          />
                        )}
                        <span className={checked ? "line-through" : ""}>{item}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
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
