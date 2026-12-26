"""Tests for the AWS Lambda contract-auditor worker, Pydantic schema, and full job lifecycle."""

from __future__ import annotations

import json
import uuid
from types import SimpleNamespace
from typing import Any
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from lambda_worker.handler import (
    DEFAULT_GEMINI_MODEL,
    call_gemini_extraction,
    extract_text_from_pdf,
    lambda_handler,
    parse_s3_event,
)
from lambda_worker.schema import ExtractedDocument, RedFlag
from tests.conftest import TEST_BUCKET, build_minimal_pdf, build_s3_event


SAMPLE_AUDIT_DICT: dict[str, Any] = {
    "document_type": "Employment Offer Letter",
    "parties_involved": ["Northstar Robotics Inc.", "Priya Nair"],
    "effective_date_or_duration": "Effective 2027-01-11, at-will employment",
    "risk_level": "HIGH",
    "risk_score": 78,
    "executive_summary": (
        "This startup offer letter includes strong base equity terms, but shifts excessive risk "
        "onto the employee through an overbroad 12-month non-compete, off-hours IP capture, and "
        "an asymmetric 90-day resignation notice period."
    ),
    "red_flags": [
        {
            "clause_title": "12-Month Industry Non-Compete",
            "severity": "HIGH",
            "explanation": (
                "Prevents working for any competing software or AI company globally for 12 months "
                "after departure without garden-leave pay."
            ),
            "negotiation_tip": (
                "Request removal or narrow to direct named competitors for 6 months with full paid garden leave."
            ),
        },
        {
            "clause_title": "Off-Hours IP Assignment Overreach",
            "severity": "MEDIUM",
            "explanation": (
                "Assigns all inventions created during employment even if built on personal time and equipment."
            ),
            "negotiation_tip": (
                "Attach a prior-inventions schedule and carve out unrelated personal projects built off-hours."
            ),
        },
    ],
    "key_obligations": [
        "Provide 90 days written notice before voluntary resignation.",
        "Repay 100% of signing bonus if departing within 24 months.",
        "Comply with confidentiality obligations post-termination.",
    ],
}


def test_parse_s3_event_decodes_url_encoded_key_and_extracts_job_id() -> None:
    job_id = str(uuid.uuid4())
    record = build_s3_event(TEST_BUCKET, f"incoming/{job_id}/Offer+Letter+%26+NDA.pdf")["Records"][0]

    bucket, key, parsed_job_id = parse_s3_event(record)

    assert bucket == TEST_BUCKET
    assert key == f"incoming/{job_id}/Offer Letter & NDA.pdf"
    assert parsed_job_id == job_id


@pytest.mark.parametrize(
    "bad_record",
    [
        {},
        {"s3": {"bucket": {"name": ""}, "object": {"key": "incoming/abc/doc.pdf"}}},
        {"s3": {"bucket": {"name": "b"}, "object": {"key": "uploads/abc/doc.pdf"}}},
        {"s3": {"bucket": {"name": "b"}, "object": {"key": "incoming/only-two"}}},
        {"s3": {"bucket": {"name": "b"}, "object": {"key": "incoming//doc.pdf"}}},
        {"s3": {"bucket": {"name": "b"}, "object": {"key": "incoming/job-1/"}}},
    ],
)
def test_parse_s3_event_rejects_invalid_records(bad_record: dict[str, Any]) -> None:
    with pytest.raises(ValueError):
        parse_s3_event(bad_record)


def test_extracted_document_schema_validation() -> None:
    valid = ExtractedDocument.model_validate(SAMPLE_AUDIT_DICT)
    assert valid.document_type == "Employment Offer Letter"
    assert valid.risk_level == "HIGH"
    assert valid.risk_score == 78
    assert len(valid.red_flags) == 2

    low_risk = ExtractedDocument.model_validate(
        {
            "document_type": "Freelance NDA",
            "parties_involved": ["Alpha Studio", "Jordan Lee"],
            "effective_date_or_duration": "2-year mutual term",
            "risk_level": "LOW",
            "risk_score": 18,
            "executive_summary": "Balanced mutual confidentiality agreement.",
            "red_flags": [],
            "key_obligations": ["Return confidential files upon request."],
        }
    )
    assert low_risk.risk_score == 18
    assert low_risk.red_flags == []

    # Invalid risk_score bounds
    with pytest.raises(ValidationError):
        ExtractedDocument.model_validate({**SAMPLE_AUDIT_DICT, "risk_score": 101})
    with pytest.raises(ValidationError):
        ExtractedDocument.model_validate({**SAMPLE_AUDIT_DICT, "risk_score": -1})

    # Invalid risk_level literal
    with pytest.raises(ValidationError):
        ExtractedDocument.model_validate({**SAMPLE_AUDIT_DICT, "risk_level": "CRITICAL"})

    # Extra unapproved field on root model must fail strict validation
    with pytest.raises(ValidationError):
        ExtractedDocument.model_validate({**SAMPLE_AUDIT_DICT, "unexpected": "nope"})

    # Extra unapproved field on nested RedFlag must fail strict validation
    with pytest.raises(ValidationError):
        RedFlag.model_validate(
            {**SAMPLE_AUDIT_DICT["red_flags"][0], "extra_field": "disallowed"}
        )

    # Missing required field must fail validation
    missing_summary = {k: v for k, v in SAMPLE_AUDIT_DICT.items() if k != "executive_summary"}
    with pytest.raises(ValidationError):
        ExtractedDocument.model_validate(missing_summary)


def test_extract_text_from_pdf_reads_real_pdf() -> None:
    pdf_bytes = build_minimal_pdf("Employment Offer Letter. 12-month non-compete clause.")

    text = extract_text_from_pdf(pdf_bytes)

    assert "Employment Offer Letter." in text
    assert "non-compete" in text


def test_extract_text_from_pdf_rejects_blank_pdf() -> None:
    blank_pdf = build_minimal_pdf(text=None)

    with pytest.raises(ValueError, match="no extractable text"):
        extract_text_from_pdf(blank_pdf)


def test_call_gemini_extraction_uses_interactions_api_and_strict_schema() -> None:
    fake_client = MagicMock()
    fake_client.interactions.create.return_value = SimpleNamespace(
        output_text=json.dumps(SAMPLE_AUDIT_DICT)
    )

    extracted, model_used = call_gemini_extraction(
        "Offer letter containing 12-month non-compete and IP assignment clause.",
        client=fake_client,
    )

    assert model_used == DEFAULT_GEMINI_MODEL
    assert extracted.model_dump() == SAMPLE_AUDIT_DICT

    kwargs = fake_client.interactions.create.call_args.kwargs
    assert kwargs["model"] == DEFAULT_GEMINI_MODEL
    assert kwargs["store"] is False
    assert "non-compete" in kwargs["system_instruction"].lower()
    assert "ip assignment" in kwargs["system_instruction"].lower()
    assert kwargs["response_format"]["type"] == "text"
    assert kwargs["response_format"]["mime_type"] == "application/json"
    assert kwargs["response_format"]["schema"] == ExtractedDocument.model_json_schema()


def test_call_gemini_extraction_rejects_invalid_json_output() -> None:
    fake_client = MagicMock()
    fake_client.interactions.create.return_value = SimpleNamespace(output_text="{not-json")

    with pytest.raises(ValidationError):
        call_gemini_extraction("Some offer letter text", client=fake_client)


def test_call_gemini_extraction_requires_api_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    with pytest.raises(RuntimeError, match="GEMINI_API_KEY"):
        call_gemini_extraction("Some text")


def test_lambda_handler_completes_job_in_dynamodb(aws_resources: dict[str, Any]) -> None:
    job_id = str(uuid.uuid4())
    s3_key = f"incoming/{job_id}/startup_offer.pdf"
    pdf_bytes = build_minimal_pdf("Northstar Robotics Offer Letter with non-compete and IP clause.")

    aws_resources["table"].put_item(
        Item={"job_id": job_id, "status": "PROCESSING", "filename": "startup_offer.pdf", "s3_key": s3_key}
    )
    aws_resources["s3"].put_object(Bucket=TEST_BUCKET, Key=s3_key, Body=pdf_bytes)

    fake_client = MagicMock()
    fake_client.interactions.create.return_value = SimpleNamespace(
        output_text=json.dumps(SAMPLE_AUDIT_DICT)
    )

    with patch("google.genai.Client", return_value=fake_client):
        result = lambda_handler(build_s3_event(TEST_BUCKET, s3_key), None)

    assert result["processed"] == 1
    assert result["succeeded"] == 1
    assert result["failed"] == 0

    item = aws_resources["table"].get_item(Key={"job_id": job_id})["Item"]
    assert item["status"] == "COMPLETED"
    assert item["model_used"] == DEFAULT_GEMINI_MODEL
    assert item["extracted_data"] == SAMPLE_AUDIT_DICT
    assert "error_msg" not in item


def test_lambda_handler_marks_job_failed_on_gemini_error(aws_resources: dict[str, Any]) -> None:
    job_id = str(uuid.uuid4())
    s3_key = f"incoming/{job_id}/nda.pdf"
    aws_resources["table"].put_item(Item={"job_id": job_id, "status": "PROCESSING"})
    aws_resources["s3"].put_object(
        Bucket=TEST_BUCKET, Key=s3_key, Body=build_minimal_pdf("Sample NDA text")
    )

    fake_client = MagicMock()
    fake_client.interactions.create.side_effect = RuntimeError("Upstream quota exceeded")

    with patch("google.genai.Client", return_value=fake_client):
        result = lambda_handler(build_s3_event(TEST_BUCKET, s3_key), None)

    assert result["failed"] == 1
    item = aws_resources["table"].get_item(Key={"job_id": job_id})["Item"]
    assert item["status"] == "FAILED"
    assert "Upstream quota exceeded" in item["error_msg"]


def test_lambda_handler_marks_job_failed_on_missing_s3_object(aws_resources: dict[str, Any]) -> None:
    job_id = str(uuid.uuid4())
    s3_key = f"incoming/{job_id}/missing.pdf"
    aws_resources["table"].put_item(Item={"job_id": job_id, "status": "PROCESSING"})

    result = lambda_handler(build_s3_event(TEST_BUCKET, s3_key), None)

    assert result["failed"] == 1
    item = aws_resources["table"].get_item(Key={"job_id": job_id})["Item"]
    assert item["status"] == "FAILED"
    assert "NoSuchKey" in item["error_msg"]


def test_lambda_handler_marks_job_failed_on_blank_pdf(aws_resources: dict[str, Any]) -> None:
    job_id = str(uuid.uuid4())
    s3_key = f"incoming/{job_id}/scanned.pdf"
    aws_resources["table"].put_item(Item={"job_id": job_id, "status": "PROCESSING"})
    aws_resources["s3"].put_object(
        Bucket=TEST_BUCKET, Key=s3_key, Body=build_minimal_pdf(text=None)
    )

    result = lambda_handler(build_s3_event(TEST_BUCKET, s3_key), None)

    assert result["failed"] == 1
    item = aws_resources["table"].get_item(Key={"job_id": job_id})["Item"]
    assert item["status"] == "FAILED"
    assert "no extractable text" in item["error_msg"].lower()


def test_lambda_handler_continues_batch_after_malformed_record(
    aws_resources: dict[str, Any],
) -> None:
    job_id = str(uuid.uuid4())
    good_key = f"incoming/{job_id}/good.pdf"
    aws_resources["table"].put_item(Item={"job_id": job_id, "status": "PROCESSING"})
    aws_resources["s3"].put_object(
        Bucket=TEST_BUCKET, Key=good_key, Body=build_minimal_pdf("Valid contract text")
    )

    event = {
        "Records": [
            {"s3": {"bucket": {"name": TEST_BUCKET}, "object": {"key": "bad/prefix/file.pdf"}}},
            build_s3_event(TEST_BUCKET, good_key)["Records"][0],
        ]
    }
    fake_client = MagicMock()
    fake_client.interactions.create.return_value = SimpleNamespace(
        output_text=json.dumps(SAMPLE_AUDIT_DICT)
    )

    with patch("google.genai.Client", return_value=fake_client):
        result = lambda_handler(event, None)

    assert result["processed"] == 2
    assert result["succeeded"] == 1
    assert result["failed"] == 1
    assert aws_resources["table"].get_item(Key={"job_id": job_id})["Item"]["status"] == "COMPLETED"


def test_end_to_end_upload_worker_and_status_poll(
    api_client: TestClient,
    aws_resources: dict[str, Any],
) -> None:
    pdf_bytes = build_minimal_pdf("Northstar Robotics Offer Letter with non-compete clause.")

    upload_resp = api_client.post(
        "/upload",
        files={"file": ("offer.pdf", pdf_bytes, "application/pdf")},
    )
    assert upload_resp.status_code == 202
    job_id = upload_resp.json()["job_id"]

    # Confirm initial status via API
    initial_resp = api_client.get(f"/jobs/{job_id}")
    assert initial_resp.status_code == 200
    assert initial_resp.json()["status"] == "PROCESSING"

    # Trigger Lambda worker with matching S3 event
    fake_client = MagicMock()
    fake_client.interactions.create.return_value = SimpleNamespace(
        output_text=json.dumps(SAMPLE_AUDIT_DICT)
    )
    with patch("google.genai.Client", return_value=fake_client):
        worker_resp = lambda_handler(
            build_s3_event(TEST_BUCKET, f"incoming/{job_id}/offer.pdf"),
            None,
        )
    assert worker_resp["succeeded"] == 1

    # Poll final status via API
    final_resp = api_client.get(f"/jobs/{job_id}")
    assert final_resp.status_code == 200
    final_body = final_resp.json()
    assert final_body["status"] == "COMPLETED"
    assert final_body["extracted_data"] == SAMPLE_AUDIT_DICT
    assert final_body["extracted_data"]["risk_score"] == 78
