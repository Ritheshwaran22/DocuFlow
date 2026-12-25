"use client";

import { ArrowRight, ArrowSquareOut, ArrowCounterClockwise, FilePdf, WarningCircle } from "@phosphor-icons/react";

interface PdfPreviewPaneProps {
  previewUrl: string;
  filename: string;
  fileSizeBytes?: number | null;
  canExtract: boolean;
  isUploading: boolean;
  uploadError: string | null;
  onExtract: () => Promise<void>;
  onReplace: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function PdfPreviewPane({
  previewUrl,
  filename,
  fileSizeBytes,
  canExtract,
  isUploading,
  uploadError,
  onExtract,
  onReplace,
}: PdfPreviewPaneProps) {
  return (
    <section
      aria-label={`Document preview for ${filename}`}
      className="flex h-full flex-col"
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5"
        style={{
          borderColor: "var(--border)",
          backgroundColor: "var(--surface-subtle)",
        }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--accent-border)",
              color: "var(--accent)",
            }}
            aria-hidden="true"
          >
            <FilePdf size={17} weight="fill" />
          </div>
          <div className="min-w-0">
            <p
              className="truncate text-sm font-medium"
              style={{ color: "var(--text)" }}
              title={filename}
            >
              {filename}
            </p>
            <p className="font-mono text-[11px] tabular-nums" style={{ color: "var(--text-soft)" }}>
              {fileSizeBytes ? `${formatFileSize(fileSizeBytes)} · ` : ""}PDF Preview
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <a
            href={previewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[2rem] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--text-muted)",
            }}
          >
            <ArrowSquareOut size={13} aria-hidden="true" />
            <span>Open</span>
          </a>
          <button
            type="button"
            onClick={onReplace}
            disabled={isUploading}
            className="inline-flex min-h-[2rem] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-transform active:scale-[0.97] disabled:opacity-50"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border-strong)",
              color: "var(--text)",
            }}
          >
            <ArrowCounterClockwise size={13} aria-hidden="true" />
            <span>Replace</span>
          </button>
        </div>
      </div>

      <div
        className="relative flex-1 min-h-[26rem] lg:min-h-[34rem]"
        style={{ backgroundColor: "var(--surface-inset)" }}
      >
        <iframe
          src={`${previewUrl}#toolbar=1&navpanes=0`}
          title={`Embedded PDF preview: ${filename}`}
          className="h-full w-full min-h-[26rem] border-0 lg:min-h-[34rem]"
        />
      </div>

      {(canExtract || uploadError) && (
        <div
          className="space-y-3 border-t p-4 sm:px-5"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface)",
          }}
        >
          {uploadError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm"
              style={{
                backgroundColor: "var(--status-failed-bg)",
                borderColor: "var(--status-failed-border)",
                color: "var(--status-failed-fg)",
              }}
            >
              <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="leading-relaxed">{uploadError}</span>
            </div>
          )}

          {canExtract && (
            <button
              type="button"
              onClick={onExtract}
              disabled={isUploading}
              className="btn-primary inline-flex min-h-[2.75rem] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>{isUploading ? "Uploading document…" : "Extract Document"}</span>
              {!isUploading && <ArrowRight size={16} weight="bold" aria-hidden="true" />}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
