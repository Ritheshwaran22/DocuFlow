"""Strict Pydantic schema for AI contract and offer-letter red-flag auditing."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

RiskLevel = Literal["LOW", "MEDIUM", "HIGH"]


class RedFlag(BaseModel):
    """A single risky or imbalanced clause identified in a contract or offer letter."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    clause_title: str = Field(
        ...,
        min_length=1,
        description="Short descriptive name of the flagged clause (e.g., 'Overbroad Non-Compete').",
    )
    severity: RiskLevel = Field(
        ...,
        description="Risk severity level for the signer: LOW, MEDIUM, or HIGH.",
    )
    explanation: str = Field(
        ...,
        min_length=1,
        description="Plain-language explanation of why this clause creates legal or financial risk.",
    )
    negotiation_tip: str = Field(
        ...,
        min_length=1,
        description="Concrete, actionable redline or negotiation suggestion to reduce the risk.",
    )


class ExtractedDocument(BaseModel):
    """Structured contract-audit intelligence extracted from a PDF document."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    document_type: str = Field(
        ...,
        min_length=1,
        description=(
            "Category of agreement, e.g. 'Employment Offer Letter', 'Freelance NDA', "
            "'Service Agreement', 'Vendor Contract', or 'Consulting Agreement'."
        ),
    )
    parties_involved: list[str] = Field(
        default_factory=list,
        description="Named legal entities or individuals entering into the agreement.",
    )
    effective_date_or_duration: str = Field(
        ...,
        min_length=1,
        description=(
            "Effective date, start date, term length, or renewal period "
            "(use 'Not specified' if absent)."
        ),
    )
    risk_level: RiskLevel = Field(
        ...,
        description="Overall risk rating for the reviewing party: LOW, MEDIUM, or HIGH.",
    )
    risk_score: int = Field(
        ...,
        ge=0,
        le=100,
        description=(
            "Overall numeric risk score from 0 (balanced, low risk) to 100 "
            "(severely one-sided, high risk). Guide: 0-34 LOW, 35-69 MEDIUM, 70-100 HIGH."
        ),
    )
    executive_summary: str = Field(
        ...,
        min_length=1,
        description="Concise 2-3 sentence legal-ops summary highlighting main terms and risk posture.",
    )
    red_flags: list[RedFlag] = Field(
        default_factory=list,
        description=(
            "Risky or imbalanced clauses found in the document (e.g., non-compete traps, "
            "IP overreach, notice-period imbalances, clawbacks, or hidden penalties)."
        ),
    )
    key_obligations: list[str] = Field(
        default_factory=list,
        description="Specific actionable duties, deadlines, restrictions, or deliverables required.",
    )
