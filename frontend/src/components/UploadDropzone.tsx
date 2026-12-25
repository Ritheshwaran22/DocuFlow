"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent, type MouseEvent } from "react";
import { FilePdf, Trash, UploadSimple, WarningCircle } from "@phosphor-icons/react";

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

  // Prevent dropping a PDF slightly outside the dropzone from opening it in the browser tab.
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
    // Reset input value immediately so selecting the same file again still triggers onChange.
    event.target.value = "";
    validateAndSelect(file);
  }

  function handleDropzoneClick(event: MouseEvent<HTMLDivElement>) {
    if (isUploading) return;
    const target = event.target as HTMLElement;
    // Native <label>, <input>, and <button> handle their own clicks without double-opening the picker.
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
    const droppedFile = event.dataTransfer.files?.[0];
    validateAndSelect(droppedFile);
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
      className="rounded-xl border p-6"
      style={{
        backgroundColor: "var(--surface)",
        borderColor: "var(--border)",
      }}
    >
      <div className="mb-4">
        <h2
          id={`${inputId}-heading`}
          className="text-lg font-semibold tracking-tight"
          style={{ color: "var(--text)" }}
        >
          Upload PDF
        </h2>
        <p id={hintId} className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
          Drag and drop a PDF anywhere in the box below, or click to choose a file (up to 25 MB).
        </p>
      </div>

      <div
        onClick={handleDropzoneClick}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          isUploading ? "cursor-not-allowed opacity-70" : "cursor-pointer"
        }`}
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
          aria-describedby={displayedError ? `${hintId} ${errorId}` : hintId}
        />

        <div className="flex flex-col items-center gap-3">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-xl border"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: isDragging ? "var(--accent)" : "var(--border)",
              color: isDragging ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            <UploadSimple size={24} weight="bold" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium" style={{ color: "var(--text)" }}>
              {isDragging ? "Drop your PDF to select it" : "Drag and drop your PDF here"}
            </p>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              or
            </p>
            <label
              htmlFor={inputId}
              className="inline-flex min-h-[2.5rem] cursor-pointer items-center justify-center rounded-lg border px-4 py-2 text-sm font-semibold transition-transform active:scale-[0.98]"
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
          className="mt-4 flex items-center justify-between gap-3 rounded-lg border px-4 py-3"
          style={{
            backgroundColor: "var(--surface-muted)",
            borderColor: "var(--border)",
          }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <FilePdf
              size={24}
              weight="duotone"
              className="shrink-0"
              style={{ color: "var(--accent)" }}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p
                className="truncate text-sm font-semibold"
                style={{ color: "var(--text)" }}
                title={selectedFile.name}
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
            className="inline-flex min-h-[2.25rem] min-w-[2.25rem] shrink-0 items-center justify-center rounded-lg border transition-transform active:scale-[0.98] disabled:opacity-50"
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

      {displayedError && (
        <div
          id={errorId}
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm"
          style={{
            backgroundColor: "var(--status-failed-bg)",
            borderColor: "var(--status-failed-border)",
            color: "var(--status-failed-fg)",
          }}
        >
          <WarningCircle size={18} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="leading-relaxed">{displayedError}</span>
        </div>
      )}

      <div className="mt-5">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!selectedFile || isUploading}
          className="inline-flex min-h-[2.875rem] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-semibold transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-fg)",
          }}
        >
          {isUploading ? "Uploading document…" : "Extract Document"}
        </button>
      </div>
    </section>
  );
}
