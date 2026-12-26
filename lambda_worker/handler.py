"""AWS Lambda handler triggered by Amazon S3 ObjectCreated events.

Pipeline per record:
1. Parse bucket, URL-decoded key, and job_id from incoming/{job_id}/{filename}.
2. Download the raw PDF from Amazon S3.
3. Extract text across all pages using pypdf.
4. Run a legal-ops contract & offer-letter red-flag audit via the Google GenAI
   Interactions API (google-genai >= 3.8.0) using a strict Pydantic schema
   (ExtractedDocument).
   NOTE: gemini-2.5-flash is deprecated as of December 1, 2026 (no longer selectable in
   Google AI Studio; API traffic routes to gemini-3.5-flash-lite). This worker defaults
   to ``gemini-helium`` per current Gemini API guidance; override via GEMINI_MODEL.
5. Update the DynamoDB job item to COMPLETED with extracted_data, or FAILED with error_msg.
"""

from __future__ import annotations

import io
import logging
import os
from datetime import datetime, timezone
from typing import Any
from urllib.parse import unquote_plus

import boto3
from botocore.config import Config
from pypdf import PdfReader

try:
    from .schema import ExtractedDocument
except ImportError:  # pragma: no cover - flat /var/task layout inside AWS Lambda
    from schema import ExtractedDocument

logger = logging.getLogger("docuflow.lambda_worker")
logger.setLevel(logging.INFO)

DEFAULT_GEMINI_MODEL = "gemini-helium"
DEFAULT_MAX_TEXT_CHARS = 120_000
MAX_ERROR_MSG_CHARS = 2_000

SYSTEM_INSTRUCTION = (
    "You are a sharp senior legal-ops contract auditor reviewing agreements and "
    "offer letters on behalf of the signing employee, freelancer, or customer. "
    "Audit the provided PDF text carefully for non-compete and non-solicitation traps, "
    "IP assignment overreach (including off-hours/side-project capture and portfolio bans), "
    "notice-period imbalances and unilateral termination rights, signing-bonus clawbacks, "
    "hidden penalties or liquidated damages, auto-renewal traps, uncapped liability, "
    "one-sided indemnification, payment-term skew, and restrictive governing-law venues. "
    "Return strictly valid JSON matching the requested schema. Cite only facts and "
    "clauses supported by the document text. Score risk fairly from 0 to 100 "
    "(0-34 LOW, 35-69 MEDIUM, 70-100 HIGH) and write concrete, practical negotiation "
    "tips for every red flag."
)

_BOTO_CONFIG = Config(
    retries={"max_attempts": 3, "mode": "standard"},
    connect_timeout=5,
    read_timeout=30,
)


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _get_max_text_chars() -> int:
    raw = os.getenv("MAX_TEXT_CHARS", str(DEFAULT_MAX_TEXT_CHARS)).strip()
    try:
        parsed = int(raw)
        return parsed if parsed > 0 else DEFAULT_MAX_TEXT_CHARS
    except ValueError:
        return DEFAULT_MAX_TEXT_CHARS


def parse_s3_event(record: dict[str, Any]) -> tuple[str, str, str]:
    """Parse (bucket, key, job_id) from a single S3 ObjectCreated event record.

    Expected key format: ``incoming/{job_id}/{filename}``.
    """
    try:
        s3_info = record["s3"]
        bucket = s3_info["bucket"]["name"]
        raw_key = s3_info["object"]["key"]
    except (KeyError, TypeError) as exc:
        raise ValueError("Invalid S3 event record: missing s3.bucket.name or s3.object.key.") from exc

    if not isinstance(bucket, str) or not bucket.strip():
        raise ValueError("Invalid S3 event record: bucket name is empty.")
    if not isinstance(raw_key, str) or not raw_key.strip():
        raise ValueError("Invalid S3 event record: object key is empty.")

    key = unquote_plus(raw_key)
    parts = key.split("/")
    if len(parts) < 3 or parts[0] != "incoming" or not parts[1].strip() or not parts[-1].strip():
        raise ValueError(
            f"Unexpected S3 object key format '{key}'. Expected 'incoming/{{job_id}}/{{filename}}'."
        )

    job_id = parts[1].strip()
    return bucket.strip(), key, job_id


def extract_text_from_pdf(pdf_bytes: bytes) -> str:
    """Extract concatenated text from raw PDF bytes using pypdf."""
    if not pdf_bytes:
        raise ValueError("Downloaded PDF object is empty.")

    reader = PdfReader(io.BytesIO(pdf_bytes))
    if reader.is_encrypted:
        raise ValueError("PDF is encrypted and cannot be extracted without a password.")

    page_texts: list[str] = []
    for page in reader.pages:
        page_text = page.extract_text() or ""
        if page_text.strip():
            page_texts.append(page_text.strip())

    combined = "\n\n".join(page_texts).strip()
    if not combined:
        raise ValueError(
            "PDF contains no extractable text (it may be scanned or image-only)."
        )
    return combined


def call_gemini_extraction(
    document_text: str,
    *,
    model: str | None = None,
    api_key: str | None = None,
    client: Any | None = None,
) -> tuple[ExtractedDocument, str]:
    """Audit contract text via google-genai Interactions API and validate with Pydantic.

    Note: ``response_format`` with ``type="text"`` and ``mime_type="application/json"``
    is the current google-genai >= 3.8.0 Interactions API equivalent of legacy
    ``response_mime_type="application/json"`` + ``response_schema``.
    """
    model_name = (model or os.getenv("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL).strip()
    if not model_name:
        model_name = DEFAULT_GEMINI_MODEL

    if client is None:
        resolved_key = (api_key or os.getenv("GEMINI_API_KEY") or "").strip()
        if not resolved_key:
            raise RuntimeError("GEMINI_API_KEY environment variable is required.")
        from google import genai

        client = genai.Client(api_key=resolved_key)

    max_chars = _get_max_text_chars()
    truncated_text = document_text[:max_chars]
    prompt = (
        "Audit the following contract or offer letter and identify risk score, "
        "red-flag clauses, practical negotiation tips, parties, effective date/duration, "
        "executive summary, and key obligations.\n\n"
        "--- DOCUMENT START ---\n"
        f"{truncated_text}\n"
        "--- DOCUMENT END ---"
    )

    interaction = client.interactions.create(
        model=model_name,
        input=prompt,
        system_instruction=SYSTEM_INSTRUCTION,
        response_format={
            "type": "text",
            "mime_type": "application/json",
            "schema": ExtractedDocument.model_json_schema(),
        },
        store=False,
    )

    raw_json = getattr(interaction, "output_text", None)
    if not raw_json or not str(raw_json).strip():
        raise ValueError("Gemini API returned an empty response payload.")

    extracted = ExtractedDocument.model_validate_json(raw_json)
    return extracted, model_name


def update_job_completed(
    table: Any,
    job_id: str,
    extracted: ExtractedDocument,
    model_used: str,
) -> None:
    """Persist COMPLETED status and validated audit report JSON in DynamoDB."""
    table.update_item(
        Key={"job_id": job_id},
        UpdateExpression=(
            "SET #s = :status, extracted_data = :data, model_used = :model, "
            "updated_at = :now REMOVE error_msg"
        ),
        ExpressionAttributeNames={"#s": "status"},
        ExpressionAttributeValues={
            ":status": "COMPLETED",
            ":data": extracted.model_dump(),
            ":model": model_used,
            ":now": _utc_now_iso(),
        },
    )


def update_job_failed(table: Any, job_id: str, error_msg: str) -> None:
    """Persist FAILED status and truncated error message in DynamoDB."""
    safe_error = (error_msg or "Unknown extraction error.").strip()[:MAX_ERROR_MSG_CHARS]
    table.update_item(
        Key={"job_id": job_id},
        UpdateExpression="SET #s = :status, error_msg = :err, updated_at = :now",
        ExpressionAttributeNames={"#s": "status"},
        ExpressionAttributeValues={
            ":status": "FAILED",
            ":err": safe_error,
            ":now": _utc_now_iso(),
        },
    )


def _build_aws_resources() -> tuple[Any, Any]:
    table_name = os.getenv("DYNAMODB_TABLE", "").strip()
    if not table_name:
        raise RuntimeError("DYNAMODB_TABLE environment variable is required.")

    region = os.getenv("AWS_REGION", "").strip() or None
    s3_client = boto3.client("s3", region_name=region, config=_BOTO_CONFIG)
    dynamodb = boto3.resource("dynamodb", region_name=region, config=_BOTO_CONFIG)
    return s3_client, dynamodb.Table(table_name)


def process_record(
    record: dict[str, Any],
    *,
    s3_client: Any,
    table: Any,
    gemini_client: Any | None = None,
) -> dict[str, Any]:
    """Process a single S3 ObjectCreated record end-to-end."""
    bucket, key, job_id = parse_s3_event(record)
    logger.info("Processing job_id=%s from s3://%s/%s", job_id, bucket, key)

    try:
        s3_obj = s3_client.get_object(Bucket=bucket, Key=key)
        pdf_bytes = s3_obj["Body"].read()

        extracted_text = extract_text_from_pdf(pdf_bytes)
        extracted_doc, model_used = call_gemini_extraction(
            extracted_text,
            client=gemini_client,
        )
        update_job_completed(table, job_id, extracted_doc, model_used)

        logger.info("Completed contract audit for job_id=%s using %s", job_id, model_used)
        return {"job_id": job_id, "status": "COMPLETED", "model_used": model_used}
    except Exception as exc:
        error_msg = f"{type(exc).__name__}: {exc}"
        logger.exception("Contract audit failed for job_id=%s", job_id)
        try:
            update_job_failed(table, job_id, error_msg)
        except Exception:
            logger.exception("Failed to update FAILED status in DynamoDB for job_id=%s", job_id)
        return {"job_id": job_id, "status": "FAILED", "error_msg": error_msg}


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """AWS Lambda entrypoint for S3 ObjectCreated notifications."""
    records = event.get("Records") or []
    if not records:
        logger.warning("Received S3 event with no Records.")
        return {"processed": 0, "succeeded": 0, "failed": 0, "results": []}

    s3_client, table = _build_aws_resources()
    results: list[dict[str, Any]] = []
    succeeded = 0
    failed = 0

    for record in records:
        try:
            result = process_record(record, s3_client=s3_client, table=table)
        except ValueError as exc:
            error_msg = f"{type(exc).__name__}: {exc}"
            logger.error("Skipping invalid S3 record: %s", error_msg)
            result = {"job_id": None, "status": "FAILED", "error_msg": error_msg}

        results.append(result)
        if result["status"] == "COMPLETED":
            succeeded += 1
        else:
            failed += 1

    return {
        "processed": len(results),
        "succeeded": succeeded,
        "failed": failed,
        "results": results,
    }
