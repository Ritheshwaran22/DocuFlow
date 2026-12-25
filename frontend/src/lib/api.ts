import type { JobRecord, UploadResponse } from "./types";

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!configured) {
    return "http://localhost:8000";
  }
  return configured.replace(/\/+$/, "");
}

async function parseErrorDetail(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { detail?: unknown; message?: unknown };
    if (typeof payload.detail === "string" && payload.detail.trim()) {
      return payload.detail;
    }
    if (typeof payload.message === "string" && payload.message.trim()) {
      return payload.message;
    }
  } catch {
    // Response body was not JSON; fall through to status message.
  }
  return `Request failed with status ${response.status} ${response.statusText}`.trim();
}

export async function uploadPdfDocument(file: File): Promise<UploadResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${getApiBaseUrl()}/upload`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }

  return (await response.json()) as UploadResponse;
}

export async function fetchJobStatus(
  jobId: string,
  signal?: AbortSignal
): Promise<JobRecord> {
  const response = await fetch(
    `${getApiBaseUrl()}/jobs/${encodeURIComponent(jobId)}`,
    {
      method: "GET",
      cache: "no-store",
      signal,
    }
  );

  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }

  return (await response.json()) as JobRecord;
}
