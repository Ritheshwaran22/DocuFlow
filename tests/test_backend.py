"""Tests for the FastAPI backend service using moto-mocked S3 and DynamoDB."""

from __future__ import annotations

import uuid
from decimal import Decimal
from typing import Any

import pytest
from botocore.exceptions import ClientError
from fastapi.testclient import TestClient

from backend.app.aws_clients import get_s3_client
from backend.app.main import create_app
from tests.conftest import TEST_BUCKET, TEST_REGION, TEST_TABLE, build_minimal_pdf


def test_health_returns_configured_resources(api_client: TestClient) -> None:
    response = api_client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "s3_bucket_name": TEST_BUCKET,
        "dynamodb_table": TEST_TABLE,
        "aws_region": TEST_REGION,
    }


def test_upload_valid_pdf_writes_dynamodb_and_s3(
    api_client: TestClient,
    aws_resources: dict[str, Any],
) -> None:
    pdf_bytes = build_minimal_pdf("Invoice #INV-42 from Northwind Labs. Total: $499.00.")

    response = api_client.post(
        "/upload",
        files={"file": ("invoice.pdf", pdf_bytes, "application/pdf")},
    )

    assert response.status_code == 202
    payload = response.json()
    assert payload["status"] == "PROCESSING"
    job_id = payload["job_id"]
    uuid.UUID(job_id)  # Validate UUID format

    # Verify DynamoDB record was initialized
    item = aws_resources["table"].get_item(Key={"job_id": job_id})["Item"]
    assert item["status"] == "PROCESSING"
    assert item["filename"] == "invoice.pdf"
    assert item["s3_bucket"] == TEST_BUCKET
    assert item["s3_key"] == f"incoming/{job_id}/invoice.pdf"

    # Verify raw PDF was uploaded to S3 with metadata
    s3_obj = aws_resources["s3"].get_object(Bucket=TEST_BUCKET, Key=f"incoming/{job_id}/invoice.pdf")
    assert s3_obj["Body"].read() == pdf_bytes
    assert s3_obj["ContentType"] == "application/pdf"
    assert s3_obj["Metadata"]["job-id"] == job_id


def test_upload_sanitizes_path_traversal_filename(
    api_client: TestClient,
    aws_resources: dict[str, Any],
) -> None:
    pdf_bytes = build_minimal_pdf("Quarterly summary report.")

    response = api_client.post(
        "/upload",
        files={"file": ("../../secrets/Q4 report (final)!.pdf", pdf_bytes, "application/pdf")},
    )

    assert response.status_code == 202
    job_id = response.json()["job_id"]
    item = aws_resources["table"].get_item(Key={"job_id": job_id})["Item"]
    assert item["filename"] == "Q4_report_final.pdf"
    assert item["s3_key"] == f"incoming/{job_id}/Q4_report_final.pdf"


def test_upload_rejects_non_pdf_extension(api_client: TestClient) -> None:
    response = api_client.post(
        "/upload",
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )

    assert response.status_code == 400
    assert "pdf" in response.json()["detail"].lower()


def test_upload_rejects_invalid_pdf_magic_bytes(api_client: TestClient) -> None:
    response = api_client.post(
        "/upload",
        files={"file": ("fake.pdf", b"not actually a pdf", "application/pdf")},
    )

    assert response.status_code == 400
    assert "valid pdf" in response.json()["detail"].lower()


def test_upload_rejects_empty_file(api_client: TestClient) -> None:
    response = api_client.post(
        "/upload",
        files={"file": ("empty.pdf", b"", "application/pdf")},
    )

    assert response.status_code == 400
    assert "empty" in response.json()["detail"].lower()


def test_upload_rejects_oversized_file(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("MAX_UPLOAD_SIZE_MB", "1")
    oversized = b"%PDF-1.4\n" + (b"0" * (1024 * 1024 + 10))

    response = api_client.post(
        "/upload",
        files={"file": ("large.pdf", oversized, "application/pdf")},
    )

    assert response.status_code == 413
    assert "exceeds" in response.json()["detail"].lower()


def test_upload_marks_job_failed_when_s3_put_fails(aws_resources: dict[str, Any]) -> None:
    class FailingS3:
        def put_object(self, **kwargs: Any) -> None:
            raise ClientError(
                {"Error": {"Code": "InternalError", "Message": "Simulated S3 outage"}},
                "PutObject",
            )

    app = create_app()
    app.dependency_overrides[get_s3_client] = lambda: FailingS3()

    with TestClient(app) as client:
        response = client.post(
            "/upload",
            files={"file": ("outage.pdf", build_minimal_pdf(), "application/pdf")},
        )

    assert response.status_code == 502
    items = aws_resources["table"].scan()["Items"]
    assert len(items) == 1
    assert items[0]["status"] == "FAILED"
    assert "S3" in items[0]["error_msg"]


def test_get_job_returns_completed_payload_and_normalizes_decimals(
    api_client: TestClient,
    aws_resources: dict[str, Any],
) -> None:
    job_id = str(uuid.uuid4())
    aws_resources["table"].put_item(
        Item={
            "job_id": job_id,
            "status": "COMPLETED",
            "filename": "offer_letter.pdf",
            "s3_bucket": TEST_BUCKET,
            "s3_key": f"incoming/{job_id}/offer_letter.pdf",
            "model_used": "gemini-helium",
            "extracted_data": {
                "document_type": "Employment Offer Letter",
                "parties_involved": ["Nebula AI Inc.", "Alex Rivera"],
                "effective_date_or_duration": "Starts 2027-01-15 (At-will)",
                "risk_level": "HIGH",
                "risk_score": Decimal("78"),
                "executive_summary": "Offer letter includes broad IP assignment and a 12-month non-compete.",
                "red_flags": [
                    {
                        "clause_title": "Broad IP Assignment",
                        "severity": "HIGH",
                        "explanation": "Claims ownership over personal off-hours projects.",
                        "negotiation_tip": "Carve out prior inventions and unrelated off-hours work.",
                    }
                ],
                "key_obligations": ["90-day resignation notice", "Confidentiality covenant"],
            },
        }
    )

    response = api_client.get(f"/jobs/{job_id}")

    assert response.status_code == 200
    body = response.json()
    assert body["job_id"] == job_id
    assert body["status"] == "COMPLETED"
    assert body["extracted_data"]["document_type"] == "Employment Offer Letter"
    assert body["extracted_data"]["risk_level"] == "HIGH"
    assert body["extracted_data"]["risk_score"] == 78
    assert isinstance(body["extracted_data"]["risk_score"], int)
    assert body["extracted_data"]["red_flags"][0]["severity"] == "HIGH"


def test_get_job_not_found_returns_404(api_client: TestClient) -> None:
    response = api_client.get("/jobs/nonexistent-job-id")

    assert response.status_code == 404
    assert "not found" in response.json()["detail"].lower()


def test_upload_returns_503_when_aws_env_missing(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("S3_BUCKET_NAME")

    response = api_client.post(
        "/upload",
        files={"file": ("doc.pdf", build_minimal_pdf(), "application/pdf")},
    )

    assert response.status_code == 503
    assert "S3_BUCKET_NAME" in response.json()["detail"]


def test_cors_preflight_allows_configured_origin(api_client: TestClient) -> None:
    response = api_client.options(
        "/upload",
        headers={
            "Origin": "https://docuflow.vercel.app",
            "Access-Control-Request-Method": "POST",
        },
    )

    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "https://docuflow.vercel.app"
