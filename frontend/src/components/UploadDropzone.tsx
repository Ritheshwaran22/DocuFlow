"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent, type MouseEvent } from "react";
import { ArrowRight, FilePdf, Trash, UploadSimple, WarningCircle } from "@phosphor-icons/react";

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;

interface UploadDropzoneProps {
  isUploading: boolean;
  uploadError: string | null;
  resetSignal: number;
  onUpload: (file: File) => Promise<void>;
  onFileSelected?: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isPdfFile(file: File): boolean {
  const lowerName = file.name.toLowerCase();
  return lowerName.endsWith(".pdf") || file.type === "application/pdf";
}

export function UploadDropzone({
  isUploading,
  uploadError,
  resetSignal,
  onUpload,
  onFileSelected,
}: UploadDropzoneProps) {
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedFile(null);
    setValidationError(null);
    setIsDragging(false);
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

  function validateAndSelect(file: File | undefined) {
    if (!file) return;
    if (!isPdfFile(file)) {
      setSelectedFile(null);
      setValidationError("Please choose a valid PDF file (.pdf).");
      return;
    }
    if (file.size === 0) {
      setSelectedFile(null);
      setValidationError("The selected PDF file appears to be empty.");
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setSelectedFile(null);
      setValidationError("This file exceeds the 25 MB upload limit.");
      return;
    }
    setValidationError(null);
    setSelectedFile(file);
    onFileSelected?.();
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    validateAndSelect(file);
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
    validateAndSelect(event.dataTransfer.files?.[0]);
  }

  function handleClear() {
    setSelectedFile(null);
    setValidationError(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }

  async function handleSubmit() {
    if (!selectedFile || isUploading) return;
    setValidationError(null);
    await onUpload(selectedFile);
  }

  const displayedError = validationError ?? uploadError;

  return (
    <section
      aria-labelledby={`${inputId}-heading`}
      className="flex h-full flex-col justify-between p-6 sm:p-8"
    >
      <div>
        <div className="mb-6">
          <h2
            id={`${inputId}-heading`}
            className="text-base font-semibold tracking-tight"
            style={{ color: "var(--text)" }}
          >
            Source Document
          </h2>
          <p id={hintId} className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
            Drop a PDF anywhere below or browse from disk. Up to 25 MB.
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
                {isDragging ? "Release PDF to stage" : "Drop your PDF here"}
              </p>
              <p className="text-xs" style={{ color: "var(--text-soft)" }}>
                Invoices · Receipts · Resumes · Contracts · Reports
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

        {selectedFile && (
          <div
            className="animate-fade-up mt-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3"
            style={{
              backgroundColor: "var(--surface-subtle)",
              borderColor: "var(--border)",
            }}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  borderColor: "var(--accent-border)",
                  color: "var(--accent)",
                }}
              >
                <FilePdf size={20} weight="fill" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p
                  className="truncate text-sm font-medium"
                  style={{ color: "var(--text)" }}
                  title={selectedFile.name}
                >
                  {selectedFile.name}
                </p>
                <p className="font-mono text-xs tabular-nums" style={{ color: "var(--text-soft)" }}>
                  {formatFileSize(selectedFile.size)} · Ready
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClear}
              disabled={isUploading}
              aria-label={`Remove ${selectedFile.name}`}
              className="inline-flex min-h-[2.125rem] min-w-[2.125rem] shrink-0 items-center justify-center rounded-lg border transition-transform active:scale-[0.97] disabled:opacity-50"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--text-muted)",
              }}
            >
              <Trash size={15} aria-hidden="true" />
            </button>
          </div>
        )}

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

      <div className="mt-6 space-y-4">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!selectedFile || isUploading}
          className="btn-primary inline-flex min-h-[2.875rem] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>{isUploading ? "Uploading document…" : "Extract Document"}</span>
          {!isUploading && <ArrowRight size={16} weight="bold" aria-hidden="true" />}
        </button>

        <ol
          className="grid grid-cols-3 gap-2 border-t pt-4 text-xs"
          style={{ borderColor: "var(--border)", color: "var(--text-soft)" }}
          aria-label="Extraction steps"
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
            <span>AI Extraction</span>
          </li>
          <li className="flex flex-col gap-0.5">
            <span className="font-mono font-semibold" style={{ color: "var(--text)" }}>
              03
            </span>
            <span>Copy &amp; Export</span>
          </li>
        </ol>
      </div>
    </section>
  );
}
