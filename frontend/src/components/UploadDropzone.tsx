"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent, type MouseEvent } from "react";
import { FileText, ShieldWarning, Signature, UploadSimple, WarningCircle } from "@phosphor-icons/react";
import { SAMPLE_PDF_SPECS, type SamplePdfId } from "@/lib/samplePdfs";

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;

interface UploadDropzoneProps {
  isUploading: boolean;
  uploadError: string | null;
  resetSignal: number;
  onFileStage: (file: File) => void;
  onTrySample: (id: SamplePdfId) => Promise<void>;
  compact?: boolean;
}

function isPdfFile(file: File): boolean {
  const lowerName = file.name.toLowerCase();
  return lowerName.endsWith(".pdf") || file.type === "application/pdf";
}

function getSampleIcon(id: SamplePdfId) {
  if (id === "offer") return FileText;
  if (id === "nda") return ShieldWarning;
  return Signature;
}

export function UploadDropzone({
  isUploading,
  uploadError,
  resetSignal,
  onFileStage,
  onTrySample,
  compact = false,
}: UploadDropzoneProps) {
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);

  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [loadingSampleId, setLoadingSampleId] = useState<SamplePdfId | null>(null);

  useEffect(() => {
    setValidationError(null);
    setIsDragging(false);
    setLoadingSampleId(null);
    dragDepthRef.current = 0;
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }, [resetSignal]);

  useEffect(() => {
    const preventWindowDrop = (event: globalThis.DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) {
        event.preventDefault();
      }
    };
    window.addEventListener("dragover", preventWindowDrop);
    window.addEventListener("drop", preventWindowDrop);
    return () => {
      window.removeEventListener("dragover", preventWindowDrop);
      window.removeEventListener("drop", preventWindowDrop);
    };
  }, []);

  function validateAndStage(file: File | undefined) {
    if (!file) return;
    if (!isPdfFile(file)) {
      setValidationError("Please choose a valid PDF file (.pdf).");
      return;
    }
    if (file.size === 0) {
      setValidationError("The selected PDF file appears to be empty.");
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setValidationError("This file exceeds the 25 MB upload limit.");
      return;
    }
    setValidationError(null);
    onFileStage(file);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    validateAndStage(file);
  }

  function handleDropzoneClick(event: MouseEvent<HTMLDivElement>) {
    if (isUploading) return;
    const target = event.target as HTMLElement;
    if (target.closest("label, input, button")) {
      return;
    }
    inputRef.current?.click();
  }

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (isUploading) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = isUploading ? "none" : "copy";
    }
    if (!isUploading && !isDragging) {
      setIsDragging(true);
    }
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (isUploading) return;
    validateAndStage(event.dataTransfer.files?.[0]);
  }

  async function handleSampleClick(id: SamplePdfId) {
    if (isUploading) return;
    setValidationError(null);
    setLoadingSampleId(id);
    try {
      await onTrySample(id);
    } finally {
      setLoadingSampleId(null);
    }
  }

  const displayedError = validationError ?? uploadError;

  return (
    <section
      aria-labelledby={`${inputId}-heading`}
      className="flex h-full flex-col justify-between p-6 sm:p-8"
    >
      <div>
        <div className="mb-5">
          <h2
            id={`${inputId}-heading`}
            className="text-base font-semibold tracking-tight"
            style={{ color: "var(--text)" }}
          >
            {compact ? "Audit Another Agreement" : "Upload Contract or Offer Letter"}
          </h2>
          <p id={hintId} className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
            Drop a PDF anywhere below to preview pages alongside flagged clauses (up to 25 MB).
          </p>
        </div>

        <div
          onClick={handleDropzoneClick}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`group rounded-2xl border border-dashed px-6 py-12 text-center transition-all duration-150 ${
            isUploading ? "cursor-not-allowed opacity-65" : "cursor-pointer"
          }`}
          style={{
            borderColor: isDragging ? "var(--accent)" : "var(--border-strong)",
            backgroundColor: isDragging ? "var(--accent-soft)" : "var(--surface-subtle)",
            boxShadow: isDragging ? "0 0 0 4px var(--accent-glow)" : "none",
          }}
        >
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept=".pdf,application/pdf"
            className="visually-hidden"
            onChange={handleFileChange}
            disabled={isUploading}
            aria-describedby={displayedError ? `${hintId} ${errorId}` : hintId}
          />

          <div className="flex flex-col items-center gap-4">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-xl border transition-transform duration-150 group-hover:-translate-y-0.5"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: isDragging ? "var(--accent-border)" : "var(--border)",
                color: isDragging ? "var(--accent)" : "var(--text)",
              }}
            >
              <UploadSimple size={22} weight="bold" aria-hidden="true" />
            </div>

            <div className="space-y-1.5">
              <p className="text-sm font-medium" style={{ color: "var(--text)" }}>
                {isDragging ? "Release PDF to preview & audit" : "Drop your agreement PDF here"}
              </p>
              <p className="text-xs" style={{ color: "var(--text-soft)" }}>
                Offer Letters · NDAs · Freelance &amp; Vendor Contracts
              </p>
            </div>

            <label
              htmlFor={inputId}
              className="inline-flex min-h-[2.375rem] cursor-pointer items-center justify-center rounded-lg border px-4 py-1.5 text-sm font-medium transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border-strong)",
                color: "var(--text)",
              }}
            >
              Browse files
            </label>
          </div>
        </div>

        {/* One-Click Live Sample Agreements */}
        <div className="mt-5">
          <p className="mb-2.5 text-xs font-medium" style={{ color: "var(--text-soft)" }}>
            Test live with a sample PDF
          </p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PDF_SPECS.map((sample) => {
              const Icon = getSampleIcon(sample.id);
              const isBusy = loadingSampleId === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => void handleSampleClick(sample.id)}
                  disabled={isUploading}
                  className="inline-flex min-h-[2rem] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all duration-150 hover:-translate-y-[1px] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
                  style={{
                    backgroundColor: isBusy ? "var(--accent-soft)" : "var(--surface-subtle)",
                    borderColor: isBusy ? "var(--accent-border)" : "var(--border)",
                    color: isBusy ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  <Icon size={13} weight="fill" aria-hidden="true" />
                  <span>{isBusy ? "Uploading…" : sample.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {displayedError && (
          <div
            id={errorId}
            role="alert"
            className="animate-fade-up mt-4 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm"
            style={{
              backgroundColor: "var(--status-failed-bg)",
              borderColor: "var(--status-failed-border)",
              color: "var(--status-failed-fg)",
            }}
          >
            <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
            <span className="leading-relaxed">{displayedError}</span>
          </div>
        )}
      </div>

      <ol
        className="mt-8 grid grid-cols-3 gap-2 border-t pt-4 text-xs"
        style={{ borderColor: "var(--border)", color: "var(--text-soft)" }}
        aria-label="Audit steps"
      >
        <li className="flex flex-col gap-0.5">
          <span className="font-mono font-semibold" style={{ color: "var(--text)" }}>
            01
          </span>
          <span>Upload PDF</span>
        </li>
        <li className="flex flex-col gap-0.5">
          <span className="font-mono font-semibold" style={{ color: "var(--text)" }}>
            02
          </span>
          <span>Flag Risk Traps</span>
        </li>
        <li className="flex flex-col gap-0.5">
          <span className="font-mono font-semibold" style={{ color: "var(--text)" }}>
            03
          </span>
          <span>Negotiate Better</span>
        </li>
      </ol>
    </section>
  );
}
