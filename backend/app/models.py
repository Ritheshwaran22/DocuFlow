"""Pydantic request/response schemas for the DocuFlow backend API."""

from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

JobStatus = Literal["PROCESSING", "COMPLETED", "FAILED"]


class HealthResponse(BaseModel):
    """Health check response including configured AWS resource names."""

    status: Literal["ok"] = "ok"
    s3_bucket_name: str
    dynamodb_table: str
    aws_region: str


class UploadResponse(BaseModel):
    """Response returned immediately after queuing a PDF extraction job."""

    job_id: str
    status: Literal["PROCESSING"] = "PROCESSING"


class JobResponse(BaseModel):
    """Current job record fetched from Amazon DynamoDB."""

    job_id: str
    status: JobStatus
    filename: Optional[str] = None
    s3_bucket: Optional[str] = None
    s3_key: Optional[str] = None
    extracted_data: Optional[dict[str, Any]] = None
    error_msg: Optional[str] = None
    model_used: Optional[str] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None
    extra_metadata: Optional[dict[str, Any]] = Field(default=None, exclude=True)
