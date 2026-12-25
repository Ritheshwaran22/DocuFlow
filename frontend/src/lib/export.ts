import type { ExtractedDocument } from "./types";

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

function sanitizeBaseName(filename?: string | null): string {
  const raw = (filename ?? "docuflow-extract").replace(/\.pdf$/i, "");
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
  return cleaned || "docuflow-extract";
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
  data: ExtractedDocument | Record<string, unknown>,
  sourceFilename?: string | null
): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  triggerDownload(blob, `${sanitizeBaseName(sourceFilename)}.json`);
}

function csvCell(value: unknown): string {
  const text =
    value === null || value === undefined
      ? ""
      : Array.isArray(value)
        ? value.join("; ")
        : typeof value === "object"
          ? JSON.stringify(value)
          : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function downloadCsvFile(
  data: ExtractedDocument | Record<string, unknown>,
  sourceFilename?: string | null
): void {
  const rows: string[] = ["field,value"];
  for (const [key, value] of Object.entries(data)) {
    rows.push(`${csvCell(key)},${csvCell(value)}`);
  }
  const blob = new Blob([rows.join("\r\n")], {
    type: "text/csv;charset=utf-8",
  });
  triggerDownload(blob, `${sanitizeBaseName(sourceFilename)}.csv`);
}
