"use client";

import { useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { FilePdf, Trash, UploadSimple, WarningCircle } from "@phosphor-icons/react";

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;

interface UploadDropzoneProps {
  isUploading: boolean;
  onUpload: (file: File) => Promise<void>;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadDropzone({ isUploading, onUpload }: UploadDropzoneProps) {
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  function validateAndSelect(file: File | undefined) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setSelectedFile(null);
      setValidationError("Please choose a valid PDF file ending in .pdf.");
      return;
    }
    if (file.size === 0) {
      setSelectedFile(null);
      setValidationError("The selected PDF file is empty.");
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setSelectedFile(null);
      setValidationError("File exceeds the 25 MB upload limit.");
      return;
    }
    setValidationError(null);
    setSelectedFile(file);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    validateAndSelect(event.target.files?.[0]);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!isUploading) {
      setIsDragging(true);
    }
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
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

  return (
    <section
      aria-labelledby={`${inputId}-heading`}
      className="rounded-xl border p-5 sm:p-6"
      style={{
        backgroundColor: "var(--surface)",
        borderColor: "var(--border)",
      }}
    >
      <div className="mb-4">
        <h2
          id={`${inputId}-heading`}
          className="text-base font-semibold tracking-tight"
          style={{ color: "var(--text)" }}
        >
          Upload PDF
        </h2>
        <p id={hintId} className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
          Drop a PDF document below or browse from disk (max 25 MB).
        </p>
      </div>

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="rounded-lg border-2 border-dashed p-6 text-center transition-colors"
        style={{
          borderColor: isDragging ? "var(--accent)" : "var(--border-strong)",
          backgroundColor: isDragging ? "var(--accent-soft)" : "var(--surface-muted)",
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
          aria-describedby={validationError ? `${hintId} ${errorId}` : hintId}
        />

        <div className="flex flex-col items-center gap-3">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-lg border"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: isDragging ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            <UploadSimple size={22} weight="bold" aria-hidden="true" />
          </div>

          <div className="space-y-1">
            <p className="text-sm font-medium" style={{ color: "var(--text)" }}>
              {isDragging ? "Release PDF to stage upload" : "Drag and drop your PDF here"}
            </p>
            <label
              htmlFor={inputId}
              className="inline-flex min-h-[2.25rem] cursor-pointer items-center justify-center rounded-lg border px-3.5 py-1.5 text-sm font-medium transition-transform active:scale-[0.98]"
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
      </div>

      {selectedFile && (
        <div
          className="mt-4 flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5"
          style={{
            backgroundColor: "var(--surface-muted)",
            borderColor: "var(--border)",
          }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <FilePdf
              size={22}
              weight="duotone"
              className="shrink-0"
              style={{ color: "var(--accent)" }}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p
                className="truncate text-sm font-medium"
                style={{ color: "var(--text)" }}
              >
                {selectedFile.name}
              </p>
              <p className="font-mono text-xs" style={{ color: "var(--text-muted)" }}>
                {formatFileSize(selectedFile.size)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClear}
            disabled={isUploading}
            aria-label={`Remove ${selectedFile.name}`}
            className="inline-flex min-h-[2rem] min-w-[2rem] shrink-0 items-center justify-center rounded-lg border transition-transform active:scale-[0.98] disabled:opacity-50"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--text-muted)",
            }}
          >
            <Trash size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {validationError && (
        <div
          id={errorId}
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-sm"
          style={{
            backgroundColor: "var(--status-failed-bg)",
            borderColor: "var(--status-failed-border)",
            color: "var(--status-failed-fg)",
          }}
        >
          <WarningCircle size={18} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{validationError}</span>
        </div>
      )}

      <div className="mt-4">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!selectedFile || isUploading}
          className="inline-flex min-h-[2.75rem] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-fg)",
          }}
        >
          {isUploading ? "Uploading to S3…" : "Extract document"}
        </button>
      </div>
    </section>
  );
}
