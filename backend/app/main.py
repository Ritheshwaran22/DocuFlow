"""FastAPI ingestion and status API for DocuFlow AWS."""

from __future__ import annotations

import logging
import re
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware

from .aws_clients import get_dynamodb_resource, get_s3_client
from .config import Settings, get_settings
from .models import HealthResponse, JobResponse, UploadResponse

logger = logging.getLogger("docuflow.backend")
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s - %(message)s",
)

ALLOWED_CONTENT_TYPES = {
    "",
    "application/pdf",
    "application/x-pdf",
    "application/octet-stream",
}
_UNSAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]+")
_MULTI_UNDERSCORE_RE = re.compile(r"_+")


def _normalize_dynamodb_value(value: Any) -> Any:
    """Recursively convert DynamoDB Decimal numbers into JSON-native int/float."""
    if isinstance(value, Decimal):
        if value == value.to_integral_value():
            return int(value)
        return float(value)
    if isinstance(value, list):
        return [_normalize_dynamodb_value(item) for item in value]
    if isinstance(value, dict):
        return {key: _normalize_dynamodb_value(val) for key, val in value.items()}
    return value


def sanitize_filename(raw_filename: str | None) -> str:
    """Extract a safe basename for S3 object keys and validate PDF extension."""
    if not raw_filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file must have a valid filename ending in .pdf.",
        )

    # Strip both POSIX and Windows directory components
    basename = raw_filename.replace("\\", "/").split("/")[-1].strip()
    if not basename or not basename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files (.pdf) are supported.",
        )

    stem = basename[:-4]
    cleaned_stem = _UNSAFE_FILENAME_RE.sub("_", stem)
    cleaned_stem = _MULTI_UNDERSCORE_RE.sub("_", cleaned_stem).strip("._-")
    if not cleaned_stem:
        cleaned_stem = "document"

    return f"{cleaned_stem[:120]}.pdf"


def _validate_aws_config(settings: Settings) -> None:
    missing: list[str] = []
    if not settings.s3_bucket_name:
        missing.append("S3_BUCKET_NAME")
    if not settings.dynamodb_table:
        missing.append("DYNAMODB_TABLE")
    if missing:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Missing required environment configuration: {', '.join(missing)}",
        )


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def create_app() -> FastAPI:
    """Application factory for the DocuFlow AWS FastAPI backend."""
    bootstrap_settings = get_settings()

    application = FastAPI(
        title="DocuFlow AWS API",
        description="Event-driven PDF ingestion and extraction status API backed by Amazon S3 and DynamoDB.",
        version="1.0.0",
    )

    allow_all = "*" in bootstrap_settings.cors_origins
    application.add_middleware(
        CORSMiddleware,
        allow_origins=["*"] if allow_all else bootstrap_settings.cors_origins,
        allow_credentials=not allow_all,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    @application.get("/health", response_model=HealthResponse, tags=["system"])
    def health(settings: Settings = Depends(get_settings)) -> HealthResponse:
        """Return service health and configured AWS resource identifiers."""
        return HealthResponse(
            status="ok",
            s3_bucket_name=settings.s3_bucket_name,
            dynamodb_table=settings.dynamodb_table,
            aws_region=settings.aws_region,
        )

    @application.post(
        "/upload",
        response_model=UploadResponse,
        status_code=status.HTTP_202_ACCEPTED,
        tags=["jobs"],
    )
    async def upload_document(
        file: UploadFile = File(...),
        settings: Settings = Depends(get_settings),
        s3_client: Any = Depends(get_s3_client),
        dynamodb_resource: Any = Depends(get_dynamodb_resource),
    ) -> UploadResponse:
        """Persist a PROCESSING job record in DynamoDB and upload the PDF to S3."""
        _validate_aws_config(settings)

        safe_filename = sanitize_filename(file.filename)
        content_type = (file.content_type or "").split(";")[0].strip().lower()
        if content_type not in ALLOWED_CONTENT_TYPES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid content type. Only application/pdf uploads are accepted.",
            )

        # Read up to max_bytes + 1 so oversized payloads are rejected cleanly without unbounded buffering
        pdf_bytes = await file.read(settings.max_upload_size_bytes + 1)
        if not pdf_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded PDF file is empty.",
            )
        if len(pdf_bytes) > settings.max_upload_size_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=f"PDF exceeds maximum allowed size of {settings.max_upload_size_mb} MB.",
            )
        if not pdf_bytes[:1024].lstrip().startswith(b"%PDF-"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is not a valid PDF document.",
            )

        job_id = str(uuid.uuid4())
        s3_key = f"incoming/{job_id}/{safe_filename}"
        now = _utc_now_iso()

        table = dynamodb_resource.Table(settings.dynamodb_table)
        job_item = {
            "job_id": job_id,
            "status": "PROCESSING",
            "filename": safe_filename,
            "s3_bucket": settings.s3_bucket_name,
            "s3_key": s3_key,
            "created_at": now,
            "updated_at": now,
        }

        try:
            table.put_item(Item=job_item)
        except (ClientError, BotoCoreError) as exc:
            logger.exception("Failed to write initial DynamoDB item for job_id=%s", job_id)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to create extraction job record in DynamoDB.",
            ) from exc

        try:
            s3_client.put_object(
                Bucket=settings.s3_bucket_name,
                Key=s3_key,
                Body=pdf_bytes,
                ContentType="application/pdf",
                Metadata={"job-id": job_id},
            )
        except (ClientError, BotoCoreError) as exc:
            logger.exception("Failed to upload PDF to s3://%s/%s", settings.s3_bucket_name, s3_key)
            # Best-effort transition so the job does not remain stuck in PROCESSING
            try:
                table.update_item(
                    Key={"job_id": job_id},
                    UpdateExpression="SET #s = :failed, error_msg = :err, updated_at = :now",
                    ExpressionAttributeNames={"#s": "status"},
                    ExpressionAttributeValues={
                        ":failed": "FAILED",
                        ":err": "Failed to upload PDF to S3.",
                        ":now": _utc_now_iso(),
                    },
                )
            except (ClientError, BotoCoreError):
                logger.exception("Failed to mark job_id=%s as FAILED after S3 error", job_id)

            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to upload PDF file to S3.",
            ) from exc

        logger.info("Queued extraction job_id=%s at s3://%s/%s", job_id, settings.s3_bucket_name, s3_key)
        return UploadResponse(job_id=job_id, status="PROCESSING")

    @application.get("/jobs/{job_id}", response_model=JobResponse, tags=["jobs"])
    def get_job(
        job_id: str,
        settings: Settings = Depends(get_settings),
        dynamodb_resource: Any = Depends(get_dynamodb_resource),
    ) -> JobResponse:
        """Fetch job status and extracted JSON payload from DynamoDB."""
        _validate_aws_config(settings)

        cleaned_job_id = job_id.strip()
        if not cleaned_job_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="job_id must not be empty.",
            )

        table = dynamodb_resource.Table(settings.dynamodb_table)
        try:
            response = table.get_item(Key={"job_id": cleaned_job_id})
        except (ClientError, BotoCoreError) as exc:
            logger.exception("Failed to fetch DynamoDB item for job_id=%s", cleaned_job_id)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to retrieve job status from DynamoDB.",
            ) from exc

        raw_item = response.get("Item")
        if not raw_item:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Job '{cleaned_job_id}' not found.",
            )

        normalized = _normalize_dynamodb_value(raw_item)
        return JobResponse(**normalized)

    return application


app = create_app()
