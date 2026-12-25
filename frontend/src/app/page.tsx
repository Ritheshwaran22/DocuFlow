"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowClockwise, FileText, WarningCircle } from "@phosphor-icons/react";
import { ExtractionResult } from "@/components/ExtractionResult";
import { JobStatusBadge } from "@/components/JobStatusBadge";
import { UploadDropzone } from "@/components/UploadDropzone";
import { fetchJobStatus, uploadPdfDocument } from "@/lib/api";
import type { JobRecord } from "@/lib/types";

const POLL_INTERVAL_MS = 2000;
const MAX_CONSECUTIVE_POLL_ERRORS = 3;

export default function HomePage() {
  const [isUploading, setIsUploading] = useState(false);
  const [activeJob, setActiveJob] = useState<JobRecord | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [pollPaused, setPollPaused] = useState(false);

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
      setActiveJob((prev) => {
        if (prev?.status !== record.status) {
          if (record.status === "COMPLETED") {
            setLiveAnnouncement("Extraction completed. Structured JSON is ready.");
          } else if (record.status === "FAILED") {
            setLiveAnnouncement("Extraction failed.");
          }
        }
        return record;
      });
      setErrorMessage(null);
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        return;
      }
      pollErrorsRef.current += 1;
      const message = err instanceof Error ? err.message : "Failed to fetch job status.";
      setErrorMessage(message);
      if (pollErrorsRef.current >= MAX_CONSECUTIVE_POLL_ERRORS) {
        setPollPaused(true);
        setLiveAnnouncement("Polling paused after repeated connection errors.");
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
    setErrorMessage(null);
    setIsUploading(true);
    setLiveAnnouncement("Uploading PDF to Amazon S3.");

    try {
      const queued = await uploadPdfDocument(file);
      const initialRecord: JobRecord = {
        job_id: queued.job_id,
        status: queued.status,
        filename: file.name,
        created_at: new Date().toISOString(),
      };
      setActiveJob(initialRecord);
      setLiveAnnouncement("Upload complete. Job is now processing.");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Upload failed. Check backend connectivity.";
      setErrorMessage(message);
      setLiveAnnouncement(`Upload failed: ${message}`);
    } finally {
      setIsUploading(false);
    }
  }

  function handleResumePolling() {
    if (!activeJob) return;
    pollErrorsRef.current = 0;
    setPollPaused(false);
    setErrorMessage(null);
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
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
              aria-hidden="true"
            >
              <FileText size={20} weight="bold" />
            </div>
            <div>
              <h1 className="text-lg font-semibold leading-tight tracking-tight">
                DocuFlow AWS
              </h1>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                Event-driven PDF extraction on S3, Lambda, DynamoDB, and Gemini
              </p>
            </div>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6"
      >
        <div role="status" aria-live="polite" className="visually-hidden">
          {liveAnnouncement}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <UploadDropzone isUploading={isUploading} onUpload={handleUpload} />

            <aside
              aria-label="Extraction pipeline steps"
              className="rounded-xl border p-5"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
              }}
            >
              <h2 className="text-sm font-semibold" style={{ color: "var(--text)" }}>
                How extraction runs
              </h2>
              <ol
                className="mt-3 space-y-2.5 text-sm"
                style={{ color: "var(--text-muted)" }}
              >
                <li className="flex gap-2.5">
                  <span
                    className="font-mono text-xs font-semibold"
                    style={{ color: "var(--accent)" }}
                  >
                    01
                  </span>
                  <span>
                    FastAPI records a <code className="font-mono text-xs">PROCESSING</code>{" "}
                    job in DynamoDB and uploads the PDF to S3.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span
                    className="font-mono text-xs font-semibold"
                    style={{ color: "var(--accent)" }}
                  >
                    02
                  </span>
                  <span>
                    S3 triggers the Python Lambda worker to parse text and run structured
                    Gemini extraction.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span
                    className="font-mono text-xs font-semibold"
                    style={{ color: "var(--accent)" }}
                  >
                    03
                  </span>
                  <span>
                    This page polls <code className="font-mono text-xs">/jobs/&#123;job_id&#125;</code>{" "}
                    every 2 seconds until completion.
                  </span>
                </li>
              </ol>
            </aside>
          </div>

          <section
            aria-labelledby="result-heading"
            className="rounded-xl border p-5 sm:p-6 lg:col-span-7"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4" style={{ borderColor: "var(--border)" }}>
              <div className="min-w-0">
                <h2
                  id="result-heading"
                  className="text-base font-semibold tracking-tight"
                  style={{ color: "var(--text)" }}
                >
                  Extraction output
                </h2>
                {activeJob ? (
                  <p
                    className="mt-1 truncate font-mono text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    job_id: {activeJob.job_id}
                  </p>
                ) : (
                  <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
                    Results appear here automatically after upload.
                  </p>
                )}
              </div>

              {activeJob && <JobStatusBadge status={activeJob.status} />}
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm"
                style={{
                  backgroundColor: "var(--status-failed-bg)",
                  borderColor: "var(--status-failed-border)",
                  color: "var(--status-failed-fg)",
                }}
              >
                <div className="flex items-start gap-2">
                  <WarningCircle
                    size={18}
                    weight="bold"
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{errorMessage}</span>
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
                    <ArrowClockwise size={14} weight="bold" aria-hidden="true" />
                    Resume polling
                  </button>
                )}
              </div>
            )}

            <div className="mt-5">
              {!activeJob ? (
                <div
                  className="flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-16 text-center"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--surface-muted)",
                  }}
                >
                  <FileText
                    size={32}
                    weight="duotone"
                    style={{ color: "var(--text-muted)" }}
                    aria-hidden="true"
                  />
                  <p className="mt-3 text-sm font-medium" style={{ color: "var(--text)" }}>
                    No extraction job yet
                  </p>
                  <p
                    className="mt-1 max-w-sm text-sm"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Upload an invoice, contract, receipt, or report PDF to inspect structured
                    fields and JSON output.
                  </p>
                </div>
              ) : activeJob.status === "PROCESSING" ? (
                <div className="space-y-4 py-6">
                  <div>
                    <label
                      htmlFor="job-progress"
                      className="text-sm font-medium"
                      style={{ color: "var(--text)" }}
                    >
                      Extracting fields from {activeJob.filename ?? "document"}…
                    </label>
                    <progress id="job-progress" className="extraction-progress mt-3" />
                  </div>
                  <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                    Checking DynamoDB status every 2 seconds. Large PDFs typically finish
                    within a few seconds once Lambda cold-starts.
                  </p>
                </div>
              ) : activeJob.status === "FAILED" ? (
                <div
                  className="rounded-lg border p-4"
                  style={{
                    backgroundColor: "var(--status-failed-bg)",
                    borderColor: "var(--status-failed-border)",
                    color: "var(--status-failed-fg)",
                  }}
                >
                  <p className="text-sm font-semibold">Extraction failed</p>
                  <p className="mt-1 font-mono text-xs leading-relaxed">
                    {activeJob.error_msg ?? "The Lambda worker reported an unknown error."}
                  </p>
                </div>
              ) : activeJob.extracted_data ? (
                <div className="space-y-4">
                  <div
                    className="flex flex-wrap gap-x-6 gap-y-1 text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {activeJob.filename && (
                      <span>
                        File: <strong style={{ color: "var(--text)" }}>{activeJob.filename}</strong>
                      </span>
                    )}
                    {activeJob.model_used && (
                      <span>
                        Model:{" "}
                        <code className="font-mono" style={{ color: "var(--text)" }}>
                          {activeJob.model_used}
                        </code>
                      </span>
                    )}
                  </div>
                  <ExtractionResult data={activeJob.extracted_data} />
                </div>
              ) : (
                <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                  Job completed without an extracted payload.
                </p>
              )}
            </div>
          </section>
        </div>
      </main>

      <footer
        className="border-t py-4 text-center text-xs"
        style={{
          borderColor: "var(--border)",
          color: "var(--text-muted)",
        }}
      >
        DocuFlow AWS · Ready for Vercel + EC2 + AWS Lambda
      </footer>
    </div>
  );
}
