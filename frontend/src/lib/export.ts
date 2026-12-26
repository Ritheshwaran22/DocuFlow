import type { ContractAuditReport } from "./types";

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

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return legacyCopy(text);
  } catch {
    return legacyCopy(text);
  }
}

export function formatAuditReportMarkdown(
  report: ContractAuditReport | Record<string, unknown>,
  filename?: string | null
): string {
  const data = report as Partial<ContractAuditReport>;
  const lines: string[] = [];
  lines.push(`# DocuFlow Contract Audit Report`);
  if (filename) lines.push(`File: ${filename}`);
  lines.push(`Document Type: ${data.document_type ?? "Unknown"}`);
  lines.push(
    `Risk Rating: ${data.risk_level ?? "UNKNOWN"} (${data.risk_score ?? 0}/100)`
  );
  if (Array.isArray(data.parties_involved) && data.parties_involved.length > 0) {
    lines.push(`Parties: ${data.parties_involved.join(", ")}`);
  }
  if (data.effective_date_or_duration) {
    lines.push(`Term / Effective Date: ${data.effective_date_or_duration}`);
  }
  lines.push("");
  lines.push("## Executive Summary");
  lines.push(data.executive_summary ?? "No summary available.");
  lines.push("");

  const flags = Array.isArray(data.red_flags) ? data.red_flags : [];
  lines.push(`## Red Flags (${flags.length})`);
  if (flags.length === 0) {
    lines.push("No material red-flag clauses detected.");
  } else {
    flags.forEach((flag, idx) => {
      lines.push(`${idx + 1}. [${flag.severity}] ${flag.clause_title}`);
      lines.push(`   Why it matters: ${flag.explanation}`);
      lines.push(`   Negotiation tip: ${flag.negotiation_tip}`);
    });
  }
  lines.push("");

  const obligations = Array.isArray(data.key_obligations) ? data.key_obligations : [];
  lines.push(`## Key Obligations (${obligations.length})`);
  if (obligations.length === 0) {
    lines.push("No specific obligations listed.");
  } else {
    obligations.forEach((item) => lines.push(`- [ ] ${item}`));
  }
  return lines.join("\n");
}

function sanitizeBaseName(filename?: string | null): string {
  const raw = (filename ?? "docuflow-audit").replace(/\.pdf$/i, "");
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
  return cleaned || "docuflow-audit";
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadJsonFile(
  data: ContractAuditReport | Record<string, unknown>,
  sourceFilename?: string | null
): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  triggerDownload(blob, `${sanitizeBaseName(sourceFilename)}-audit.json`);
}
