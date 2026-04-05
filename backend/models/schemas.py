from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

DomainType = Literal["healthcare", "finance"]

HEALTHCARE_SCHEMA_TEMPLATE: Dict[str, Any] = {
    "patient_name": {"value": None, "confidence": 0.0},
    "age": {"value": None, "confidence": 0.0},
    "sex": {"value": None, "confidence": 0.0},
    "symptoms": {"value": [], "confidence": 0.0},
    "symptom_duration": {"value": None, "confidence": 0.0},
    "past_history": {"value": None, "confidence": 0.0},
    "current_medications": {"value": [], "confidence": 0.0},
    "clinical_observations": {"value": None, "confidence": 0.0},
    "diagnosis": {"value": None, "confidence": 0.0},
    "treatment_advice": {"value": None, "confidence": 0.0},
    "risk_indicators": {"value": [], "confidence": 0.0},
    "immunization_data": {"value": None, "confidence": 0.0},
    "follow_up_date": {"value": None, "confidence": 0.0},
    "pregnancy_data": {"value": None, "confidence": 0.0},
    "injury_mobility_details": {"value": None, "confidence": 0.0},
    "ent_findings": {"value": None, "confidence": 0.0},
    "missing_fields": [],
    "next_question": "",
}

FINANCE_SCHEMA_TEMPLATE: Dict[str, Any] = {
    "client_name": {"value": None, "confidence": 0.0},
    "customer_id": {"value": None, "confidence": 0.0},
    "account_number": {"value": None, "confidence": 0.0},
    "payment_status": {"value": None, "confidence": 0.0},
    "amount_paid": {"value": None, "confidence": 0.0},
    "payment_date": {"value": None, "confidence": 0.0},
    "payment_mode": {"value": None, "confidence": 0.0},
    "payer_name": {"value": None, "confidence": 0.0},
    "reason_for_payment": {"value": None, "confidence": 0.0},
    "verification_status": {"value": None, "confidence": 0.0},
    "executive_interaction_details": {"value": None, "confidence": 0.0},
    "missing_fields": [],
    "next_question": "",
}


def base_schema_for_domain(domain: DomainType) -> Dict[str, Any]:
    return (
        HEALTHCARE_SCHEMA_TEMPLATE.copy()
        if domain == "healthcare"
        else FINANCE_SCHEMA_TEMPLATE.copy()
    )


def extraction_field_order(domain: DomainType) -> List[str]:
    schema = base_schema_for_domain(domain)
    return [key for key in schema.keys() if key not in {"missing_fields", "next_question"}]


class FieldWithConfidence(BaseModel):
    model_config = ConfigDict(extra="ignore")

    value: Any = None
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)


class SpeakerTurn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    speaker: str
    text: str
    start: float = 0.0
    end: float = 0.0
    language: Optional[str] = None


class TranscribeResponse(BaseModel):
    session_id: str
    raw_transcript: str
    english_transcript: str
    detected_language: str
    domain: DomainType
    audio_url: str
    speakers: List[SpeakerTurn]
    extraction: Dict[str, FieldWithConfidence]
    missing_fields: List[str] = Field(default_factory=list)
    next_question: str = ""


class ClarifyRequest(BaseModel):
    session_id: str
    field: str
    user_answer: str
    current_extraction: Dict[str, FieldWithConfidence] = Field(default_factory=dict)
    domain: Optional[DomainType] = None


class ClarifyResponse(BaseModel):
    field: str
    value: Any = None
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)


class SaveSessionRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    session_id: str
    user_id: Optional[str] = None
    subject_id: Optional[str] = None
    domain: DomainType
    detected_language: Optional[str] = None
    audio_url: Optional[str] = None
    raw_transcript: str = ""
    english_transcript: str = ""
    speakers: List[SpeakerTurn] = Field(default_factory=list)
    extraction: Dict[str, FieldWithConfidence] = Field(default_factory=dict)
    missing_fields: List[str] = Field(default_factory=list)
    next_question: str = ""
    status: str = "draft"


class SaveSessionResponse(BaseModel):
    session_id: str
    status: str


class GenerateReportRequest(BaseModel):
    session_id: str
    domain: DomainType
    extraction: Dict[str, FieldWithConfidence] = Field(default_factory=dict)
    output_format: Literal["json", "csv"] = "json"


class GenerateReportResponse(BaseModel):
    report_type: str
    report_text: str
    output_format: Literal["json", "csv"] = "json"
    report_json: Optional[Dict[str, Any]] = None
    report_csv: Optional[str] = None


class HistoryItem(BaseModel):
    session_id: str
    domain: DomainType
    detected_language: Optional[str] = None
    status: str = "draft"
    missing_fields: List[str] = Field(default_factory=list)
    created_at: Optional[datetime] = None
    extraction: Dict[str, FieldWithConfidence] = Field(default_factory=dict)


class SessionDocument(BaseModel):
    model_config = ConfigDict(extra="allow")

    session_id: str
    user_id: str
    domain: DomainType
    detected_language: Optional[str] = None
    audio_url: Optional[str] = None
    raw_transcript: str = ""
    english_transcript: str = ""
    speakers: List[SpeakerTurn] = Field(default_factory=list)
    extraction: Dict[str, FieldWithConfidence] = Field(default_factory=dict)
    missing_fields: List[str] = Field(default_factory=list)
    next_question: str = ""
    status: str = "draft"
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
