export type JobStatus = "PROCESSING" | "COMPLETED" | "FAILED";

export interface ExtractedDocument {
  document_type: string;
  title_or_vendor: string;
  date: string | null;
  total_or_key_metric: string | null;
  summary: string;
  entities: string[];
}

export interface UploadResponse {
  job_id: string;
  status: "PROCESSING";
}

export interface JobRecord {
  job_id: string;
  status: JobStatus;
  filename?: string | null;
  s3_bucket?: string | null;
  s3_key?: string | null;
  extracted_data?: ExtractedDocument | Record<string, unknown> | null;
  error_msg?: string | null;
  model_used?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  duration_ms?: number | null;
}

export interface HistoryItem {
  job_id: string;
  filename: string;
  document_type: string;
  title_or_vendor: string;
  total_or_key_metric: string | null;
  duration_ms: number | null;
  completed_at: string;
  record: JobRecord;
}
