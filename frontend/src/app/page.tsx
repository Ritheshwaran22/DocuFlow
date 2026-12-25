"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowClockwise, FileText, WarningCircle } from "@phosphor-icons/react";
import { ExtractionResult } from "@/components/ExtractionResult";
import { JobStatusBadge } from "@/components/JobStatusBadge";
import { LegalModal, type LegalDocKind } from "@/components/LegalModal";
import { PdfPreviewPane } from "@/components/PdfPreviewPane";
import { ProcessingTracker } from "@/components/ProcessingTracker";
import { RecentDocumentsMenu, RecentExtractions } from "@/components/RecentExtractions";
import { SamplePreview } from "@/components/SamplePreview";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UploadDropzone } from "@/components/UploadDropzone";
import { checkServiceHealth, fetchJobStatus, uploadPdfDocument } from "@/lib/api";
import { createSamplePdfFile, type SamplePdfId } from "@/lib/samplePdfs";
import type { HistoryItem, JobRecord } from "@/lib/types";

const POLL_INTERVAL_MS = 2000;
const MAX_CONSECUTIVE_POLL_ERRORS = 3;
const HISTORY_STORAGE_KEY = "docuflow.recent_extractions.v1";
const MAX_HISTORY_ITEMS = 9;

function buildHistoryItem(record: JobRecord, durationMs: number | null): HistoryItem | null {
  if (record.status !== "COMPLETED" || !record.extracted_data) return null;
  const data = record.extracted_data as Record<string, unknown>;
  const docType =
    typeof data.document_type === "string" && data.document_type.trim()
      ? data.document_type.trim()
      : "Document";
  const title =
    typeof data.title_or_vendor === "string" && data.title_or_vendor.trim()
      ? data.title_or_vendor.trim()
      : record.filename ?? "Untitled";
  const metric =
    typeof data.total_or_key_metric === "string" && data.total_or_key_metric.trim()
      ? data.total_or_key_metric.trim()
      : null;

  return {
    job_id: record.job_id,
    filename: record.filename ?? "document.pdf",
    document_type: docType,
    title_or_vendor: title,
    total_or_key_metric: metric,
    duration_ms: durationMs,
    completed_at: record.updated_at ?? new Date().toISOString(),
    record: { ...record, duration_ms: durationMs },
  };
}

export default function HomePage() {
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewFilename, setPreviewFilename] = useState<string | null>(null);
  const [previewSizeBytes, setPreviewSizeBytes] = useState<number | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [activeJob, setActiveJob] = useState<JobRecord | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [pollPaused, setPollPaused] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [activeLegalDoc, setActiveLegalDoc] = useState<LegalDocKind | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [serviceStatus, setServiceStatus] = useState<"checking" | "online" | "offline">("checking");

  useEffect(() => {
    const controller = new AbortController();
    void checkServiceHealth(controller.signal).then((healthy) => {
      if (!controller.signal.aborted) {
        setServiceStatus(healthy ? "online" : "offline");
      }
    });
    return () => controller.abort();
  }, []);

  const pollErrorsRef = useRef(0);
  const uploadStartRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  // Keep a ref synced for safe cleanup without recreating object URLs.
  useEffect(() => {
    previewUrlRef.current = previewUrl;
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const clearPreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
    setPreviewFilename(null);
    setPreviewSizeBytes(null);
    setStagedFile(null);
  }, []);

  const attachPreviewFile = useCallback((file: File) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    previewUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
    setPreviewFilename(file.name);
    setPreviewSizeBytes(file.size);
    setStagedFile(file);
  }, []);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        setHistory(parsed.slice(0, MAX_HISTORY_ITEMS) as HistoryItem[]);
      }
    } catch {
      // Ignore unavailable or malformed localStorage data.
    }
  }, []);

  const persistHistory = useCallback((next: HistoryItem[]) => {
    setHistory(next);
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors.
    }
  }, []);

  const saveCompletedToHistory = useCallback((record: JobRecord, durationMs: number | null) => {
    const item = buildHistoryItem(record, durationMs);
    if (!item) return;
    setHistory((prev) => {
      const deduped = [item, ...prev.filter((entry) => entry.job_id !== item.job_id)].slice(
        0,
        MAX_HISTORY_ITEMS
      );
      try {
        window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(deduped));
      } catch {
        // Ignore storage quota errors.
      }
      return deduped;
    });
  }, []);

  const stopPolling = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
  }, []);

  const pollOnce = useCallback(
    async (jobId: string) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const record = await fetchJobStatus(jobId, controller.signal);
        pollErrorsRef.current = 0;
        setPollPaused(false);
        setPollError(null);

        let computedDuration: number | null = null;
        if (record.status === "COMPLETED" && uploadStartRef.current !== null) {
          computedDuration = Date.now() - uploadStartRef.current;
          uploadStartRef.current = null;
        } else if (record.status === "FAILED") {
          uploadStartRef.current = null;
        }

        const enrichedRecord: JobRecord =
          computedDuration !== null ? { ...record, duration_ms: computedDuration } : record;

        setActiveJob((prev) => {
          if (prev?.status !== record.status) {
            if (record.status === "COMPLETED") {
              setLiveAnnouncement("Extraction complete. Your structured details are ready.");
            } else if (record.status === "FAILED") {
              setLiveAnnouncement("Extraction could not be completed for this document.");
            }
          }
          return enrichedRecord;
        });

        if (record.status === "COMPLETED") {
          saveCompletedToHistory(enrichedRecord, computedDuration ?? record.duration_ms ?? null);
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") {
          return;
        }
        pollErrorsRef.current += 1;
        const message =
          err instanceof Error
            ? err.message
            : "Unable to check extraction progress. Please try again.";
        setPollError(message);
        if (pollErrorsRef.current >= MAX_CONSECUTIVE_POLL_ERRORS) {
          setPollPaused(true);
          setLiveAnnouncement("Automatic status updates paused after connection errors.");
        }
      }
    },
    [saveCompletedToHistory]
  );

  useEffect(() => {
    if (!activeJob || activeJob.status !== "PROCESSING" || pollPaused) {
      return;
    }

    const jobId = activeJob.job_id;
    const intervalId = window.setInterval(() => {
      void pollOnce(jobId);
    }, POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
      stopPolling();
    };
  }, [activeJob?.job_id, activeJob?.status, pollPaused, pollOnce, stopPolling]);

  useEffect(() => () => stopPolling(), [stopPolling]);

  async function runUpload(file: File) {
    stopPolling();
    pollErrorsRef.current = 0;
    uploadStartRef.current = Date.now();
    setPollPaused(false);
    setUploadError(null);
    setPollError(null);
    setIsUploading(true);
    setLiveAnnouncement(`Uploading ${file.name}.`);

    try {
      const queued = await uploadPdfDocument(file);
      const initialRecord: JobRecord = {
        job_id: queued.job_id,
        status: queued.status,
        filename: file.name,
        created_at: new Date().toISOString(),
      };
      setStagedFile(null);
      setActiveJob(initialRecord);
      setLiveAnnouncement("Upload complete. Extracting key details from your document.");
    } catch (err) {
      uploadStartRef.current = null;
      const message =
        err instanceof Error
          ? err.message
          : "Unable to upload your PDF. Please check your connection and try again.";
      setUploadError(message);
      setLiveAnnouncement(`Upload failed: ${message}`);
    } finally {
      setIsUploading(false);
    }
  }

  function handleFileStage(file: File) {
    stopPolling();
    setUploadError(null);
    setPollError(null);
    setActiveJob(null);
    attachPreviewFile(file);
    setLiveAnnouncement(`Selected ${file.name}. Click Extract Document to begin.`);
  }

  async function handleTrySample(id: SamplePdfId) {
    const sampleFile = createSamplePdfFile(id);
    attachPreviewFile(sampleFile);
    await runUpload(sampleFile);
  }

  async function handleExtractStaged() {
    if (!stagedFile) return;
    await runUpload(stagedFile);
  }

  function handleReset() {
    stopPolling();
    clearPreview();
    pollErrorsRef.current = 0;
    uploadStartRef.current = null;
    setIsUploading(false);
    setActiveJob(null);
    setUploadError(null);
    setPollError(null);
    setPollPaused(false);
    setResetSignal((count) => count + 1);
    setLiveAnnouncement("Ready for a new PDF upload.");
  }

  function handleResumePolling() {
    if (!activeJob) return;
    pollErrorsRef.current = 0;
    setPollPaused(false);
    setPollError(null);
    void pollOnce(activeJob.job_id);
  }

  function handleSelectHistory(item: HistoryItem) {
    stopPolling();
    clearPreview();
    uploadStartRef.current = null;
    setPollError(null);
    setUploadError(null);
    setPollPaused(false);
    setActiveJob({
      ...item.record,
      duration_ms: item.duration_ms ?? item.record.duration_ms ?? null,
    });
    setLiveAnnouncement(`Loaded extraction for ${item.title_or_vendor}.`);
  }

  const hasPreview = Boolean(previewUrl && previewFilename);
  const canExtractStaged = Boolean(stagedFile && (!activeJob || activeJob.status === "FAILED"));

  return (
    <div className="app-canvas min-h-[100dvh] flex flex-col">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header
        className="sticky top-0 z-20 border-b backdrop-blur-md"
        style={{
          backgroundColor: "color-mix(in oklab, var(--bg) 82%, transparent)",
          borderColor: "var(--border)",
        }}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-6 py-3.5 lg:px-10">
          <button
            type="button"
            onClick={handleReset}
            aria-label="DocuFlow home"
            className="flex min-w-0 items-center gap-2.5 rounded-lg text-left transition-opacity hover:opacity-85"
          >
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
              style={{
                backgroundColor: "var(--primary-bg)",
                color: "var(--primary-fg)",
              }}
              aria-hidden="true"
            >
              <FileText size={17} weight="bold" />
            </div>
            <span className="truncate text-[0.95rem] font-semibold tracking-tight">
              DocuFlow
            </span>
          </button>

          <div className="flex items-center gap-2">
            <RecentDocumentsMenu
              items={history}
              activeJobId={activeJob?.job_id}
              onSelect={handleSelectHistory}
              onClearAll={() => persistHistory([])}
            />
            <span
              title={
                serviceStatus === "online"
                  ? "Extraction service is reachable and ready"
                  : serviceStatus === "offline"
                    ? "Extraction service could not be reached"
                    : "Checking extraction service status"
              }
              className="hidden min-h-[2.25rem] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium sm:inline-flex"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                color:
                  serviceStatus === "online"
                    ? "var(--text-muted)"
                    : serviceStatus === "offline"
                      ? "var(--status-failed-fg)"
                      : "var(--text-soft)",
              }}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  serviceStatus === "checking" ? "status-dot-pulse" : ""
                }`}
                style={{
                  backgroundColor:
                    serviceStatus === "online"
                      ? "var(--accent)"
                      : serviceStatus === "offline"
                        ? "var(--status-failed-fg)"
                        : "var(--text-soft)",
                }}
              />
              <span>
                {serviceStatus === "online"
                  ? "Online"
                  : serviceStatus === "offline"
                    ? "Offline"
                    : "Checking…"}
              </span>
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-7xl flex-1 px-6 pt-9 pb-14 lg:px-10 lg:pt-11"
      >
        <div role="status" aria-live="polite" className="visually-hidden">
          {liveAnnouncement}
        </div>

        <div className="mb-7 max-w-2xl">
          <h1 className="text-3xl font-semibold leading-[1.12] tracking-tight sm:text-5xl">
            Turn any PDF into{" "}
            <span className="italic font-normal" style={{ color: "var(--accent)" }}>
              structured
            </span>{" "}
            data.
          </h1>
          <p
            className="mt-3 max-w-[56ch] text-base leading-relaxed"
            style={{ color: "var(--text-muted)" }}
          >
            Upload an invoice, resume, or contract—or test a live sample PDF in one click—to
            inspect pages side by side with extracted insights.
          </p>
        </div>

        {/* Unified split-screen workbench */}
        <div className="workbench-frame overflow-hidden rounded-2xl">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div
              className={`border-b lg:border-r lg:border-b-0 ${
                hasPreview ? "lg:col-span-6" : "lg:col-span-5"
              }`}
              style={{ borderColor: "var(--border)" }}
            >
              {hasPreview ? (
                <PdfPreviewPane
                  previewUrl={previewUrl!}
                  filename={previewFilename!}
                  fileSizeBytes={previewSizeBytes}
                  canExtract={canExtractStaged}
                  isUploading={isUploading}
                  uploadError={uploadError}
                  onExtract={handleExtractStaged}
                  onReplace={handleReset}
                />
              ) : (
                <UploadDropzone
                  isUploading={isUploading}
                  uploadError={uploadError}
                  resetSignal={resetSignal}
                  onFileStage={handleFileStage}
                  onTrySample={handleTrySample}
                  compact={Boolean(activeJob)}
                />
              )}
            </div>

            <section
              aria-labelledby="result-heading"
              className={`flex flex-col p-6 sm:p-8 ${
                hasPreview ? "lg:col-span-6" : "lg:col-span-7"
              }`}
            >
              <div
                className="flex flex-wrap items-center justify-between gap-3 border-b pb-4"
                style={{ borderColor: "var(--border)" }}
              >
                <div className="min-w-0">
                  <h2
                    id="result-heading"
                    className="text-base font-semibold tracking-tight"
                    style={{ color: "var(--text)" }}
                  >
                    {activeJob
                      ? "Extraction Dashboard"
                      : stagedFile
                        ? "Ready to Extract"
                        : "What DocuFlow Extracts"}
                  </h2>
                  {activeJob ? (
                    <p
                      className="mt-1 truncate text-xs"
                      style={{ color: "var(--text-soft)" }}
                    >
                      {activeJob.filename ? `${activeJob.filename} · ` : ""}
                      Ref <span className="font-mono">{activeJob.job_id.slice(0, 8)}</span>
                    </p>
                  ) : stagedFile ? (
                    <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
                      Preview your PDF on the left, then click Extract Document.
                    </p>
                  ) : (
                    <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
                      Explore sample outputs or launch a live sample PDF from the left panel.
                    </p>
                  )}
                </div>

                {activeJob && <JobStatusBadge status={activeJob.status} />}
              </div>

              {pollError && (
                <div
                  role="alert"
                  className="animate-fade-up mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm"
                  style={{
                    backgroundColor: "var(--status-failed-bg)",
                    borderColor: "var(--status-failed-border)",
                    color: "var(--status-failed-fg)",
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    <WarningCircle
                      size={18}
                      weight="fill"
                      className="mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{pollError}</span>
                  </div>
                  {pollPaused && activeJob?.status === "PROCESSING" && (
                    <button
                      type="button"
                      onClick={handleResumePolling}
                      className="inline-flex min-h-[2rem] items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1 text-xs font-semibold"
                      style={{
                        backgroundColor: "var(--surface)",
                        borderColor: "var(--status-failed-border)",
                        color: "var(--status-failed-fg)",
                      }}
                    >
                      <ArrowClockwise size={13} weight="bold" aria-hidden="true" />
                      Check Again
                    </button>
                  )}
                </div>
              )}

              <div className="mt-6 flex-1">
                {activeJob?.status === "PROCESSING" || isUploading ? (
                  <ProcessingTracker filename={activeJob?.filename ?? previewFilename} />
                ) : activeJob?.status === "FAILED" ? (
                  <div
                    className="rounded-xl border p-5"
                    style={{
                      backgroundColor: "var(--status-failed-bg)",
                      borderColor: "var(--status-failed-border)",
                      color: "var(--status-failed-fg)",
                    }}
                  >
                    <p className="text-sm font-semibold">We could not extract this document</p>
                    <p className="mt-1.5 text-sm leading-relaxed">
                      {activeJob.error_msg ??
                        "Please make sure the PDF contains readable text (not a blank or locked file) and try again."}
                    </p>
                  </div>
                ) : activeJob?.extracted_data ? (
                  <ExtractionResult
                    data={activeJob.extracted_data}
                    filename={activeJob.filename}
                    durationMs={activeJob.duration_ms}
                  />
                ) : (
                  <SamplePreview />
                )}
              </div>
            </section>
          </div>
        </div>

        <RecentExtractions
          items={history}
          activeJobId={activeJob?.job_id}
          onSelect={handleSelectHistory}
          onRemove={(jobId) =>
            persistHistory(history.filter((entry) => entry.job_id !== jobId))
          }
          onClearAll={() => persistHistory([])}
        />
      </main>

      <footer
        className="border-t"
        style={{
          backgroundColor: "color-mix(in oklab, var(--bg) 82%, transparent)",
          borderColor: "var(--border)",
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-6 py-5 text-sm sm:flex-row lg:px-10">
          <p style={{ color: "var(--text-soft)" }}>
            © 2026 DocuFlow. All rights reserved.
          </p>
          <nav aria-label="Legal" className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveLegalDoc("privacy")}
              className="min-h-[2rem] font-medium underline-offset-4 transition-colors hover:underline"
              style={{ color: "var(--text-muted)" }}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setActiveLegalDoc("terms")}
              className="min-h-[2rem] font-medium underline-offset-4 transition-colors hover:underline"
              style={{ color: "var(--text-muted)" }}
            >
              Terms of Service
            </button>
          </nav>
        </div>
      </footer>

      <LegalModal kind={activeLegalDoc} onClose={() => setActiveLegalDoc(null)} />
    </div>
  );
}
