import type { JobRecord, UploadResponse } from "./types";

const UPLOAD_TIMEOUT_MS = 30_000;
const STATUS_TIMEOUT_MS = 15_000;

function isLocalhost(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  // Allow local backend fallback only during local development.
  if (isLocalhost() || process.env.NODE_ENV === "development") {
    return "http://localhost:8000";
  }

  throw new Error(
    "The extraction service is not configured yet (missing NEXT_PUBLIC_API_URL). Please set the API URL in your deployment settings and redeploy."
  );
}

async function parseErrorDetail(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as {
      detail?: unknown;
      message?: unknown;
    };
    if (typeof payload.detail === "string" && payload.detail.trim()) {
      return payload.detail;
    }
    if (Array.isArray(payload.detail) && payload.detail.length > 0) {
      const first = payload.detail[0] as { msg?: unknown };
      if (typeof first?.msg === "string" && first.msg.trim()) {
        return first.msg;
      }
    }
    if (typeof payload.message === "string" && payload.message.trim()) {
      return payload.message;
    }
  } catch {
    // Response body was not JSON; fall through to friendly status text.
  }

  if (response.status === 413) {
    return "This PDF is too large to upload. Please choose a smaller file (under 25 MB).";
  }
  if (response.status === 404) {
    return "We could not find that document job. Please upload the PDF again.";
  }
  if (response.status === 502 || response.status === 503 || response.status === 504) {
    return "The extraction service is temporarily unavailable. Please try again in a moment.";
  }
  return `The service returned an unexpected error (HTTP ${response.status}). Please try again.`;
}

function formatNetworkError(err: unknown, actionLabel: string): Error {
  if (err instanceof Error && err.name === "AbortError") {
    return new Error(
      `The request timed out while ${actionLabel}. Please check your connection and try again.`
    );
  }
  if (err instanceof TypeError) {
    return new Error(
      "Unable to reach the document extraction service. Please check your internet connection or confirm the API URL is reachable and allows requests from this site."
    );
  }
  if (err instanceof Error) {
    return err;
  }
  return new Error(`Something went wrong while ${actionLabel}. Please try again.`);
}

export async function uploadPdfDocument(file: File): Promise<UploadResponse> {
  const baseUrl = getApiBaseUrl();
  const formData = new FormData();
  formData.append("file", file, file.name);

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS);

  try {
    const response = await fetch(`${baseUrl}/upload`, {
      method: "POST",
      body: formData,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(await parseErrorDetail(response));
    }

    const data = (await response.json()) as Partial<UploadResponse>;
    if (!data.job_id || typeof data.job_id !== "string") {
      throw new Error(
        "The extraction service returned an invalid response. Please try uploading again."
      );
    }

    return {
      job_id: data.job_id,
      status: "PROCESSING",
    };
  } catch (err) {
    throw formatNetworkError(err, "uploading your PDF");
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

export async function checkServiceHealth(signal?: AbortSignal): Promise<boolean> {
  let baseUrl: string;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    return false;
  }

  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) return false;
    signal.addEventListener("abort", onExternalAbort, { once: true });
  }
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 6000);

  try {
    const response = await fetch(`${baseUrl}/health`, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    globalThis.clearTimeout(timeoutId);
    signal?.removeEventListener("abort", onExternalAbort);
  }
}

export async function fetchJobStatus(
  jobId: string,
  externalSignal?: AbortSignal
): Promise<JobRecord> {
  const baseUrl = getApiBaseUrl();
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timeoutId = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, STATUS_TIMEOUT_MS);

  try {
    const response = await fetch(`${baseUrl}/jobs/${encodeURIComponent(jobId)}`, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(await parseErrorDetail(response));
    }

    return (await response.json()) as JobRecord;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError" && !timedOut) {
      throw err; // Caller canceled polling intentionally.
    }
    throw formatNetworkError(err, "checking extraction progress");
  } finally {
    globalThis.clearTimeout(timeoutId);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}
