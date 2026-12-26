export type JobStatus = "PROCESSING" | "COMPLETED" | "FAILED";
export type RiskLevel = "LOW" | "MEDIUM" | "HIGH";

export interface RedFlag {
  clause_title: string;
  severity: RiskLevel;
  explanation: string;
  negotiation_tip: string;
}

export interface ContractAuditReport {
  document_type: string;
  parties_involved: string[];
  effective_date_or_duration: string;
  risk_level: RiskLevel;
  risk_score: number;
  executive_summary: string;
  red_flags: RedFlag[];
  key_obligations: string[];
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
  extracted_data?: ContractAuditReport | Record<string, unknown> | null;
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
  parties_summary: string;
  risk_level: RiskLevel;
  risk_score: number;
  red_flag_count: number;
  duration_ms: number | null;
  completed_at: string;
  record: JobRecord;
}
