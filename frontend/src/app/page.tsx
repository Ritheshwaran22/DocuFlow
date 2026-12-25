"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowClockwise, FileText, Plus, WarningCircle } from "@phosphor-icons/react";
import { ExtractionResult } from "@/components/ExtractionResult";
import { JobStatusBadge } from "@/components/JobStatusBadge";
import { LegalModal, type LegalDocKind } from "@/components/LegalModal";
import { UploadDropzone } from "@/components/UploadDropzone";
import { fetchJobStatus, uploadPdfDocument } from "@/lib/api";
import type { JobRecord } from "@/lib/types";

const POLL_INTERVAL_MS = 2000;
const MAX_CONSECUTIVE_POLL_ERRORS = 3;

export default function HomePage() {
  const [isUploading, setIsUploading] = useState(false);
  const [activeJob, setActiveJob] = useState<JobRecord | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [pollPaused, setPollPaused] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [activeLegalDoc, setActiveLegalDoc] = useState<LegalDocKind | null>(null);

  const pollErrorsRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const stopPolling = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
  }, []);

  const pollOnce = useCallback(async (jobId: string) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const record = await fetchJobStatus(jobId, controller.signal);
      pollErrorsRef.current = 0;
      setPollPaused(false);
      setPollError(null);
      setActiveJob((prev) => {
        if (prev?.status !== record.status) {
          if (record.status === "COMPLETED") {
            setLiveAnnouncement("Extraction complete. Your structured details are ready.");
          } else if (record.status === "FAILED") {
            setLiveAnnouncement("Extraction could not be completed for this document.");
          }
        }
        return record;
      });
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
  }, []);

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

  async function handleUpload(file: File) {
    stopPolling();
    pollErrorsRef.current = 0;
    setPollPaused(false);
    setUploadError(null);
    setPollError(null);
    setIsUploading(true);
    setLiveAnnouncement("Uploading your PDF.");

    try {
      const queued = await uploadPdfDocument(file);
      const initialRecord: JobRecord = {
        job_id: queued.job_id,
        status: queued.status,
        filename: file.name,
        created_at: new Date().toISOString(),
      };
      setActiveJob(initialRecord);
      setLiveAnnouncement("Upload complete. Extracting key details from your document.");
    } catch (err) {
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

  function handleReset() {
    stopPolling();
    pollErrorsRef.current = 0;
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

  return (
    <div className="min-h-[100dvh] flex flex-col">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header
        className="border-b"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
        }}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-4 lg:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
              aria-hidden="true"
            >
              <FileText size={22} weight="bold" />
            </div>
            <span className="truncate text-lg font-semibold tracking-tight">DocuFlow</span>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[2.375rem] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 py-1.5 text-sm font-semibold transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border-strong)",
              color: "var(--text)",
            }}
          >
            <Plus size={16} weight="bold" aria-hidden="true" />
            <span>New Upload</span>
          </button>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-7xl flex-1 px-6 py-8 lg:px-10 lg:py-10"
      >
        <div role="status" aria-live="polite" className="visually-hidden">
          {liveAnnouncement}
        </div>

        <div className="mb-8 max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Smart PDF Document Extractor
          </h1>
          <p className="mt-2.5 text-base leading-relaxed" style={{ color: "var(--text-muted)" }}>
            Upload any invoice, receipt, resume, or report to automatically extract key details in
            seconds.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
          <div className="space-y-6 lg:col-span-5">
            <UploadDropzone
              isUploading={isUploading}
              uploadError={uploadError}
              resetSignal={resetSignal}
              onUpload={handleUpload}
              onFileSelected={() => setUploadError(null)}
            />

            <aside
              aria-label="How it works"
              className="rounded-xl border p-6"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
              }}
            >
              <h2 className="text-sm font-semibold" style={{ color: "var(--text)" }}>
                How it works
              </h2>
              <ol className="mt-4 space-y-3 text-sm" style={{ color: "var(--text-muted)" }}>
                <li className="flex gap-3">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    1
                  </span>
                  <span>
                    <strong style={{ color: "var(--text)" }}>Upload PDF</strong> — Select or drag
                    any invoice, receipt, resume, or report.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    2
                  </span>
                  <span>
                    <strong style={{ color: "var(--text)" }}>Automatic AI Extraction</strong> —
                    DocuFlow reads your document and identifies key information automatically.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    3
                  </span>
                  <span>
                    <strong style={{ color: "var(--text)" }}>View &amp; Copy Structured Data</strong>{" "}
                    — Review clean summary cards or copy formatted JSON in one click.
                  </span>
                </li>
              </ol>
            </aside>
          </div>

          <section
            aria-labelledby="result-heading"
            className="flex flex-col rounded-xl border p-6 lg:col-span-7"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <div
              className="flex flex-wrap items-center justify-between gap-3 border-b pb-4"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="min-w-0">
                <h2
                  id="result-heading"
                  className="text-lg font-semibold tracking-tight"
                  style={{ color: "var(--text)" }}
                >
                  Extraction Output
                </h2>
                {activeJob ? (
                  <p
                    className="mt-1 truncate text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {activeJob.filename ? `${activeJob.filename} · ` : ""}
                    Reference: <span className="font-mono">{activeJob.job_id.slice(0, 8)}</span>
                  </p>
                ) : (
                  <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
                    Your extracted summary and structured fields will appear here automatically.
                  </p>
                )}
              </div>

              {activeJob && <JobStatusBadge status={activeJob.status} />}
            </div>

            {pollError && (
              <div
                role="alert"
                className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm"
                style={{
                  backgroundColor: "var(--status-failed-bg)",
                  borderColor: "var(--status-failed-border)",
                  color: "var(--status-failed-fg)",
                }}
              >
                <div className="flex items-start gap-2.5">
                  <WarningCircle
                    size={18}
                    weight="bold"
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{pollError}</span>
                </div>
                {pollPaused && activeJob?.status === "PROCESSING" && (
                  <button
                    type="button"
                    onClick={handleResumePolling}
                    className="inline-flex min-h-[2.125rem] items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1 text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--status-failed-border)",
                      color: "var(--status-failed-fg)",
                    }}
                  >
                    <ArrowClockwise size={14} weight="bold" aria-hidden="true" />
                    Check Again
                  </button>
                )}
              </div>
            )}

            <div className="mt-5 flex-1">
              {!activeJob ? (
                <div
                  className="flex h-full min-h-[20rem] flex-col items-center justify-center rounded-xl border border-dashed px-6 py-16 text-center"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--surface-muted)",
                  }}
                >
                  <FileText
                    size={36}
                    weight="duotone"
                    style={{ color: "var(--text-muted)" }}
                    aria-hidden="true"
                  />
                  <p className="mt-3 text-base font-medium" style={{ color: "var(--text)" }}>
                    Ready when you are
                  </p>
                  <p
                    className="mt-1.5 max-w-sm text-sm leading-relaxed"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Upload a PDF document on the left to see its type, vendor or title, date, key
                    totals, summary, and entities extracted automatically.
                  </p>
                </div>
              ) : activeJob.status === "PROCESSING" ? (
                <div className="space-y-4 py-10">
                  <div>
                    <label
                      htmlFor="job-progress"
                      className="text-sm font-semibold"
                      style={{ color: "var(--text)" }}
                    >
                      Extracting key details from {activeJob.filename ?? "your document"}…
                    </label>
                    <progress id="job-progress" className="extraction-progress mt-3" />
                  </div>
                  <p className="max-w-[60ch] text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                    This usually takes just a few seconds. Keep this tab open and your structured
                    results will appear here automatically.
                  </p>
                </div>
              ) : activeJob.status === "FAILED" ? (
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
              ) : activeJob.extracted_data ? (
                <ExtractionResult data={activeJob.extracted_data} />
              ) : (
                <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                  Processing finished, but no details could be extracted from this PDF.
                </p>
              )}
            </div>
          </section>
        </div>
      </main>

      <footer
        className="border-t"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-6 py-5 text-sm sm:flex-row lg:px-10">
          <p style={{ color: "var(--text-muted)" }}>
            © 2026 DocuFlow. All rights reserved.
          </p>
          <nav aria-label="Legal" className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveLegalDoc("privacy")}
              className="min-h-[2rem] font-medium underline-offset-4 hover:underline"
              style={{ color: "var(--text-muted)" }}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setActiveLegalDoc("terms")}
              className="min-h-[2rem] font-medium underline-offset-4 hover:underline"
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
