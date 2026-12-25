"""Environment-driven configuration for the DocuFlow backend service.

AWS credentials are intentionally never read from app config or hardcoded.
In production on EC2, boto3 automatically resolves temporary credentials
from the attached IAM instance profile.
"""

from __future__ import annotations

import os
from pydantic import BaseModel, Field


class Settings(BaseModel):
    """Runtime settings loaded from environment variables."""

    s3_bucket_name: str = Field(default="")
    dynamodb_table: str = Field(default="")
    aws_region: str = Field(default="us-east-1")
    cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:3000"])
    max_upload_size_mb: int = Field(default=25, ge=1, le=100)

    @property
    def max_upload_size_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024


def _parse_cors_origins(raw: str) -> list[str]:
    origins = [origin.strip() for origin in raw.split(",") if origin.strip()]
    return origins or ["http://localhost:3000"]


def get_settings() -> Settings:
    """Read fresh settings from process environment variables."""
    raw_max_mb = os.getenv("MAX_UPLOAD_SIZE_MB", "25").strip()
    try:
        max_upload_size_mb = int(raw_max_mb)
    except ValueError:
        max_upload_size_mb = 25

    return Settings(
        s3_bucket_name=os.getenv("S3_BUCKET_NAME", "").strip(),
        dynamodb_table=os.getenv("DYNAMODB_TABLE", "").strip(),
        aws_region=os.getenv("AWS_REGION", "us-east-1").strip() or "us-east-1",
        cors_origins=_parse_cors_origins(os.getenv("CORS_ORIGINS", "http://localhost:3000")),
        max_upload_size_mb=max_upload_size_mb,
    )
