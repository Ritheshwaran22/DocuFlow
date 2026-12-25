"""Strict Pydantic schema for Gemini structured document extraction."""

from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, ConfigDict, Field


class ExtractedDocument(BaseModel):
    """Structured fields extracted from an uploaded PDF document."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    document_type: str = Field(
        ...,
        min_length=1,
        description=(
            "Category of the document, such as Invoice, Receipt, Contract, "
            "Resume, Bank Statement, Purchase Order, Report, or Memo."
        ),
    )
    title_or_vendor: str = Field(
        ...,
        min_length=1,
        description="Primary document title or issuing vendor/organization name.",
    )
    date: Optional[str] = Field(
        default=None,
        description="Primary document date (prefer ISO 8601 YYYY-MM-DD) or null if not present.",
    )
    total_or_key_metric: Optional[str] = Field(
        default=None,
        description=(
            "Grand total amount (with currency) or headline quantitative metric "
            "reported in the document, or null if not present."
        ),
    )
    summary: str = Field(
        ...,
        min_length=1,
        description="Concise 1-3 sentence summary of the document's purpose and key takeaways.",
    )
    entities: list[str] = Field(
        default_factory=list,
        description=(
            "Key named entities mentioned in the document "
            "(people, organizations, invoice/account numbers, locations, products)."
        ),
    )
