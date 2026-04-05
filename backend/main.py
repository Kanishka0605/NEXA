from __future__ import annotations

import csv
import io
import logging
import os
from datetime import datetime, timezone
from typing import Any, Dict, List
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from models.schemas import (
    ClarifyRequest,
    ClarifyResponse,
    DomainType,
    GenerateReportRequest,
    GenerateReportResponse,
    HistoryItem,
    SaveSessionRequest,
    SaveSessionResponse,
    TranscribeResponse,
)
from services.db import mongo_service
from services.groq_service import GroqService, GroqServiceError
from services.sarvam import SarvamService, SarvamServiceError

BASE_DIR = os.path.dirname(__file__)
load_dotenv(os.path.join(BASE_DIR, ".env"))

app = FastAPI(title="Nexa API", version="1.0.0")

allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "*")
allowed_origins = [origin.strip() for origin in allowed_origins_env.split(",") if origin.strip()]
if not allowed_origins:
    allowed_origins = ["*"]
allowed_origin_regex = os.getenv(
    "ALLOWED_ORIGIN_REGEX",
    r"https?://(localhost|127\.0\.0\.1)(:\d+)?$",
)

allow_credentials = "*" not in allowed_origins

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=None if "*" in allowed_origins else allowed_origin_regex,
    allow_credentials=allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
)

sarvam_service = SarvamService()
groq_service = GroqService()
logger = logging.getLogger("nexa.main")


@app.on_event("startup")
async def startup_event() -> None:
    await mongo_service.ensure_indexes()


def _user_id_from_request(request: Request, fallback: str | None = None) -> str:
    resolved = (
        request.headers.get("x-user-id")
        or request.query_params.get("user_id")
        or fallback
        or "demo-user"
    )
    resolved = resolved.strip()
    return resolved or "demo-user"


def _subject_name(domain: str, extraction: Dict[str, Dict[str, Any]]) -> str | None:
    key = "patient_name" if domain == "healthcare" else "client_name"
    value = extraction.get(key, {}).get("value")
    if value is None:
        return None
    if isinstance(value, str):
        return value.strip() or None
    return str(value).strip() or None


def _is_empty(value: Any) -> bool:
    if value is None:
        return True
    if isinstance(value, str) and not value.strip():
        return True
    if isinstance(value, (list, dict)) and not value:
        return True
    return False


def _normalize_extraction_for_report(
    extraction: Dict[str, Any],
) -> Dict[str, Dict[str, Any]]:
    normalized: Dict[str, Dict[str, Any]] = {}

    for field, payload in extraction.items():
        item = payload
        if hasattr(item, "model_dump"):
            item = item.model_dump()

        if isinstance(item, dict):
            value = item.get("value")
            confidence_raw = item.get("confidence", 0.0)
        else:
            value = item
            confidence_raw = 0.0

        try:
            confidence = float(confidence_raw)
        except (TypeError, ValueError):
            confidence = 0.0

        normalized[field] = {
            "value": value,
            "confidence": max(0.0, min(1.0, confidence)),
        }

    return normalized


def _report_value_to_text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, list):
        return ", ".join(str(item) for item in value)
    if isinstance(value, dict):
        return "; ".join(f"{k}: {v}" for k, v in value.items())
    return str(value)


def _build_report_json(
    session_id: str,
    domain: str,
    report_type: str,
    report_text: str,
    extraction: Dict[str, Dict[str, Any]],
) -> Dict[str, Any]:
    return {
        "session_id": session_id,
        "domain": domain,
        "report_type": report_type,
        "report_text": report_text,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "extraction": extraction,
    }


def _build_report_csv(extraction: Dict[str, Dict[str, Any]]) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["field", "value", "confidence"])

    for field, payload in extraction.items():
        confidence_raw = payload.get("confidence", 0.0)
        try:
            confidence = float(confidence_raw)
        except (TypeError, ValueError):
            confidence = 0.0

        writer.writerow(
            [
                field,
                _report_value_to_text(payload.get("value")),
                f"{confidence:.2f}",
            ]
        )

    return buffer.getvalue()


@app.get("/health")
async def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.post("/api/transcribe", response_model=TranscribeResponse)
async def transcribe(
    request: Request,
    audio: UploadFile = File(...),
    domain: DomainType = Form(...),
    language: str = Form("unknown"),
    user_id: str | None = Form(default=None),
) -> TranscribeResponse:
    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")

    user_id = _user_id_from_request(request, fallback=user_id)
    session_id = str(uuid4())

    audio_meta = await mongo_service.save_audio(
        session_id=session_id,
        filename=audio.filename or "audio.webm",
        content_type=audio.content_type or "audio/webm",
        audio_bytes=audio_bytes,
    )

    try:
        stt_payload = await sarvam_service.transcribe_audio(
            audio_bytes=audio_bytes,
            language=language,
            content_type=audio.content_type,
            filename=audio.filename,
        )
        raw_transcript = str(stt_payload.get("transcript") or stt_payload.get("text") or "").strip()
        detected_language = str(stt_payload.get("language_code") or language or "unknown")

        diarized_entries = stt_payload.get("diarized_entries") or (
            stt_payload.get("diarized_transcript", {}).get("entries")
            if isinstance(stt_payload.get("diarized_transcript"), dict)
            else []
        )

        if diarized_entries:
            speakers = sarvam_service.build_speaker_turns_from_entries(
                entries=diarized_entries,
                domain=domain,
                language_code=detected_language,
                fallback_transcript=raw_transcript,
            )
        else:
            words = stt_payload.get("words") or stt_payload.get("word_timestamps") or []
            speakers = sarvam_service.build_speaker_turns(
                words=words,
                domain=domain,
                language_code=detected_language,
                fallback_transcript=raw_transcript,
            )

        speakers = await groq_service.relabel_speakers_by_context(
            domain=domain,
            detected_language=detected_language,
            raw_transcript=raw_transcript,
            speakers=speakers,
        )

        english_transcript = raw_transcript
        if raw_transcript:
            try:
                english_transcript = await sarvam_service.translate_to_english(
                    raw_transcript,
                    detected_language,
                )
            except SarvamServiceError as exc:
                # Keep the pipeline deterministic even if translation fails.
                logger.warning(
                    "Translation failed for session %s, continuing with original transcript: %s",
                    session_id,
                    exc,
                )
                english_transcript = raw_transcript

        extraction, missing_fields, next_question = await groq_service.extract_structured_data(
            domain=domain,
            raw_transcript=raw_transcript,
            english_transcript=english_transcript,
            detected_language=detected_language,
        )

        subject_id = await mongo_service.upsert_subject(
            user_id=user_id,
            domain=domain,
            name=_subject_name(domain, extraction),
        )

        session_doc = {
            "session_id": session_id,
            "user_id": user_id,
            "subject_id": subject_id,
            "domain": domain,
            "detected_language": detected_language,
            "audio_url": audio_meta["audio_url"],
            "audio_file_id": audio_meta["audio_file_id"],
            "raw_transcript": raw_transcript,
            "english_transcript": english_transcript,
            "speakers": speakers,
            "extraction": extraction,
            "missing_fields": missing_fields,
            "next_question": next_question,
            "status": "draft",
        }
        await mongo_service.upsert_session(session_doc)

        return TranscribeResponse(
            session_id=session_id,
            raw_transcript=raw_transcript,
            english_transcript=english_transcript,
            detected_language=detected_language,
            domain=domain,
            audio_url=audio_meta["audio_url"],
            speakers=speakers,
            extraction=extraction,
            missing_fields=missing_fields,
            next_question=next_question,
        )
    except SarvamServiceError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except GroqServiceError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@app.post("/api/clarify", response_model=ClarifyResponse)
async def clarify(payload: ClarifyRequest) -> ClarifyResponse:
    session = await mongo_service.get_session(payload.session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")

    domain = payload.domain or session.get("domain")
    if domain not in {"healthcare", "finance"}:
        raise HTTPException(status_code=400, detail="Unable to determine session domain.")

    extraction = payload.current_extraction or session.get("extraction", {})

    try:
        english_transcript = str(session.get("english_transcript", "") or "")
        raw_transcript = str(session.get("raw_transcript", "") or "")
        transcript_context = english_transcript
        if raw_transcript and raw_transcript != english_transcript:
            transcript_context = (
                "Original multilingual transcript:\n"
                f"{raw_transcript}\n\n"
                "English translation:\n"
                f"{english_transcript}"
            )

        field_result = await groq_service.clarify_field(
            domain=domain,
            field=payload.field,
            user_answer=payload.user_answer,
            current_extraction=extraction,
            transcript=transcript_context,
        )
    except GroqServiceError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    extraction[payload.field] = {
        "value": field_result.get("value"),
        "confidence": field_result.get("confidence", 0.0),
    }

    missing_fields = [field for field in session.get("missing_fields", []) if field != payload.field]
    if _is_empty(field_result.get("value")):
        missing_fields = sorted(set([*missing_fields, payload.field]))

    next_question = session.get("next_question", "")
    if payload.field in missing_fields:
        next_question = f"Could you confirm the {payload.field.replace('_', ' ')}?"
    elif missing_fields:
        next_question = f"Could you confirm the {missing_fields[0].replace('_', ' ')}?"

    await mongo_service.upsert_session(
        {
            **session,
            "domain": domain,
            "extraction": extraction,
            "missing_fields": missing_fields,
            "next_question": next_question,
            "status": "reviewed",
        }
    )

    return ClarifyResponse(
        field=payload.field,
        value=field_result.get("value"),
        confidence=field_result.get("confidence", 0.0),
    )


@app.post("/api/save-session", response_model=SaveSessionResponse)
async def save_session(request: Request, payload: SaveSessionRequest) -> SaveSessionResponse:
    user_id = payload.user_id or _user_id_from_request(request)

    data = payload.model_dump()
    data["user_id"] = user_id

    if not data.get("subject_id"):
        data["subject_id"] = await mongo_service.upsert_subject(
            user_id=user_id,
            domain=payload.domain,
            name=_subject_name(payload.domain, data.get("extraction", {})),
        )

    saved = await mongo_service.upsert_session(data)
    return SaveSessionResponse(session_id=saved["session_id"], status=saved.get("status", "draft"))


@app.post("/api/generate-report", response_model=GenerateReportResponse)
async def generate_report(payload: GenerateReportRequest) -> GenerateReportResponse:
    extraction = payload.extraction
    if not extraction:
        session = await mongo_service.get_session(payload.session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found.")
        extraction = session.get("extraction", {})

    try:
        report = await groq_service.generate_report(payload.domain, extraction)
    except GroqServiceError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    normalized_extraction = _normalize_extraction_for_report(extraction)
    report_json_payload = _build_report_json(
        session_id=payload.session_id,
        domain=payload.domain,
        report_type=report["report_type"],
        report_text=report["report_text"],
        extraction=normalized_extraction,
    )
    report_csv_payload = _build_report_csv(normalized_extraction)

    await mongo_service.save_report(
        session_id=payload.session_id,
        report_type=report["report_type"],
        report_text=report["report_text"],
    )

    session = await mongo_service.get_session(payload.session_id)
    if session:
        await mongo_service.upsert_session(
            {
                "session_id": payload.session_id,
                "status": "completed",
            }
        )

    return GenerateReportResponse(
        report_type=report["report_type"],
        report_text=report["report_text"],
        output_format=payload.output_format,
        report_json=report_json_payload if payload.output_format == "json" else None,
        report_csv=report_csv_payload if payload.output_format == "csv" else None,
    )


@app.get("/api/history", response_model=List[HistoryItem])
async def history(
    request: Request,
    limit: int = Query(default=50, ge=1, le=200),
    user_id: str | None = Query(default=None),
    include_drafts: bool = Query(default=False),
) -> List[HistoryItem]:
    user_id = _user_id_from_request(request, fallback=user_id)
    records = await mongo_service.list_history(
        user_id=user_id,
        limit=limit,
        include_drafts=include_drafts,
    )

    return [
        HistoryItem(
            session_id=doc["session_id"],
            domain=doc["domain"],
            detected_language=doc.get("detected_language"),
            status=doc.get("status", "draft"),
            missing_fields=doc.get("missing_fields", []),
            created_at=doc.get("created_at"),
            extraction=doc.get("extraction", {}),
        )
        for doc in records
    ]


@app.get("/api/session/{session_id}")
async def get_session(session_id: str) -> Dict[str, Any]:
    session = await mongo_service.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")
    return session


@app.get("/api/audio/{file_id}")
async def stream_audio(file_id: str) -> Response:
    try:
        payload, filename, content_type = await mongo_service.download_audio(file_id)
    except Exception as exc:
        raise HTTPException(status_code=404, detail=f"Audio not found: {exc}") from exc

    headers = {"Content-Disposition": f'inline; filename="{filename}"'}
    return Response(content=payload, media_type=content_type, headers=headers)
