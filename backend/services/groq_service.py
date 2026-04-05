from __future__ import annotations

import json
import logging
import os
from copy import deepcopy
from typing import Any, Dict, List, Tuple

from groq import AsyncGroq

from models.schemas import FINANCE_SCHEMA_TEMPLATE, HEALTHCARE_SCHEMA_TEMPLATE


class GroqServiceError(Exception):
    pass


logger = logging.getLogger("nexa.groq")


DEFAULT_GROQ_MODELS = [
    "llama-3.1-8b-instant",
    "llama3-8b-8192",
    "llama-3.3-70b-versatile",
]


SYSTEM_PROMPT = """You are Nexa, a structured data extraction AI for Indian healthcare and finance workflows.
You receive a full conversation transcript between two speakers (Doctor/Patient or Agent/Customer).
The transcript may be in English, Hindi, Kannada, or a mix of all three.

Your job:
1. Read the ENTIRE conversation and extract all available information into the schema.
2. Assign a confidence score (0.0 to 1.0) to each extracted field based on how explicitly it was stated.
3. Identify fields that were not mentioned and list them as missing_fields.
4. Generate ONE natural follow-up question for the most critical missing field.
5. Never hallucinate - only extract what was explicitly said or clearly implied. Check for clinical relevance for sensitive fields like pregnancy_data and injury_mobility_details so you don't hallucinate these details when they aren't mentioned.
6. For short/ambiguous answers, use conversation context to infer the most likely meaning.

Confidence scoring:
- 0.9-1.0: Explicitly stated ("My name is Sushil")
- 0.7-0.89: Clearly implied ("I've had this fever for 3 days" -> symptom_duration = 3 days)
- 0.5-0.69: Inferred from context (might be wrong)
- Below 0.5: Do not include - leave the field null

Return ONLY valid JSON matching the provided schema. No markdown, no explanation.
"""


class GroqService:
    def __init__(self, api_key: str | None = None, model: str | None = None) -> None:
        self.api_key = (api_key or os.getenv("GROQ_API_KEY", "")).strip()
        configured_model = (model or os.getenv("GROQ_MODEL") or "llama-3.1-8b-instant").strip()
        fallback_env = os.getenv("GROQ_FALLBACK_MODELS", "")
        fallback_models = [item.strip() for item in fallback_env.split(",") if item.strip()]

        candidates = [configured_model, *fallback_models, *DEFAULT_GROQ_MODELS]
        self.models: List[str] = []
        for candidate in candidates:
            if candidate and candidate not in self.models:
                self.models.append(candidate)

        self.client = AsyncGroq(api_key=self.api_key) if self.api_key else None

    @staticmethod
    def _is_model_permission_error(exc: Exception) -> bool:
        text = str(exc).lower()
        return (
            "model_permission" in text
            or "permissions_error" in text
            or "blocked at the project level" in text
        )

    async def _chat_completion(self, **kwargs: Any) -> Any:
        if not self.client:
            raise GroqServiceError("GROQ_API_KEY is missing.")

        last_exc: Exception | None = None

        for model_name in self.models:
            try:
                return await self.client.chat.completions.create(model=model_name, **kwargs)
            except Exception as exc:  # pragma: no cover - external API behaviors vary
                last_exc = exc
                if self._is_model_permission_error(exc):
                    continue
                raise

        if last_exc:
            raise last_exc
        raise GroqServiceError("No Groq model is configured.")

    @staticmethod
    def _schema_for_domain(domain: str) -> Dict[str, Any]:
        return (
            deepcopy(HEALTHCARE_SCHEMA_TEMPLATE)
            if domain == "healthcare"
            else deepcopy(FINANCE_SCHEMA_TEMPLATE)
        )

    @staticmethod
    def _field_names(domain: str) -> List[str]:
        schema = GroqService._schema_for_domain(domain)
        return [k for k in schema.keys() if k not in {"missing_fields", "next_question"}]

    @staticmethod
    def _parse_json(payload: str) -> Dict[str, Any]:
        payload = payload.strip()
        if not payload:
            return {}

        try:
            return json.loads(payload)
        except json.JSONDecodeError:
            first = payload.find("{")
            last = payload.rfind("}")
            if first >= 0 and last > first:
                return json.loads(payload[first : last + 1])
            raise

    @staticmethod
    def _is_empty(value: Any) -> bool:
        if value is None:
            return True
        if isinstance(value, str) and not value.strip():
            return True
        if isinstance(value, (list, dict)) and not value:
            return True
        return False

    @staticmethod
    def _confidence(raw: Any) -> float:
        try:
            number = float(raw)
        except (TypeError, ValueError):
            return 0.0
        return max(0.0, min(1.0, number))

    @staticmethod
    def _render_value(value: Any) -> str:
        if value is None:
            return "Not mentioned"
        if isinstance(value, str):
            return value.strip() or "Not mentioned"
        if isinstance(value, list):
            cleaned = [str(item).strip() for item in value if str(item).strip()]
            return ", ".join(cleaned) if cleaned else "Not mentioned"
        if isinstance(value, dict):
            return json.dumps(value, ensure_ascii=True)
        return str(value)

    def _normalize_report_extraction(self, extraction: Dict[str, Any]) -> Dict[str, Dict[str, Any]]:
        normalized: Dict[str, Dict[str, Any]] = {}
        for key, value in extraction.items():
            if key in {"missing_fields", "next_question"}:
                continue

            candidate: Dict[str, Any]
            if hasattr(value, "model_dump"):
                dumped = value.model_dump()  # pydantic v2 model
                candidate = dumped if isinstance(dumped, dict) else {"value": dumped, "confidence": 0.0}
            elif isinstance(value, dict):
                candidate = value
            else:
                candidate = {"value": value, "confidence": 0.0}

            normalized[key] = {
                "value": candidate.get("value"),
                "confidence": round(self._confidence(candidate.get("confidence", 0.0)), 2),
            }
        return normalized

    def _fallback_report(self, domain: str, extraction: Dict[str, Any]) -> Dict[str, str]:
        report_type = "SOAP Note" if domain == "healthcare" else "Financial Summary"

        if domain == "healthcare":
            subjective = self._render_value(extraction.get("symptoms", {}).get("value"))
            duration = self._render_value(extraction.get("symptom_duration", {}).get("value"))
            objective = self._render_value(extraction.get("clinical_observations", {}).get("value"))
            assessment = self._render_value(extraction.get("diagnosis", {}).get("value"))
            medications = self._render_value(extraction.get("current_medications", {}).get("value"))
            plan = self._render_value(extraction.get("treatment_advice", {}).get("value"))
            follow_up = self._render_value(extraction.get("follow_up_date", {}).get("value"))

            report_text = (
                "S: Subjective\n"
                f"- Symptoms: {subjective}\n"
                f"- Duration: {duration}\n\n"
                "O: Objective\n"
                f"- Clinical observations: {objective}\n"
                f"- Current medications: {medications}\n\n"
                "A: Assessment\n"
                f"- Diagnosis: {assessment}\n\n"
                "P: Plan\n"
                f"- Treatment advice: {plan}\n"
                f"- Follow-up date: {follow_up}"
            )
            return {"report_type": report_type, "report_text": report_text}

        report_text = (
            "Financial Session Summary\n"
            f"- Client name: {self._render_value(extraction.get('client_name', {}).get('value'))}\n"
            f"- Customer ID: {self._render_value(extraction.get('customer_id', {}).get('value'))}\n"
            f"- Payment status: {self._render_value(extraction.get('payment_status', {}).get('value'))}\n"
            f"- Amount paid: {self._render_value(extraction.get('amount_paid', {}).get('value'))}\n"
            f"- Payment date: {self._render_value(extraction.get('payment_date', {}).get('value'))}\n"
            f"- Payment mode: {self._render_value(extraction.get('payment_mode', {}).get('value'))}\n"
            f"- Reason: {self._render_value(extraction.get('reason_for_payment', {}).get('value'))}\n"
            f"- Verification status: {self._render_value(extraction.get('verification_status', {}).get('value'))}"
        )
        return {"report_type": report_type, "report_text": report_text}

    @staticmethod
    def _role_labels(domain: str) -> Tuple[str, str]:
        if domain == "finance":
            return "Agent", "Customer"
        return "Doctor", "Patient"

    async def relabel_speakers_by_context(
        self,
        *,
        domain: str,
        detected_language: str,
        raw_transcript: str,
        speakers: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        if not speakers or not raw_transcript.strip() or not self.client:
            return speakers

        professional, consumer = self._role_labels(domain)
        compact_turns = [
            {
                "index": index,
                "speaker": turn.get("speaker", ""),
                "text": str(turn.get("text", "")),
            }
            for index, turn in enumerate(speakers)
        ]

        system_prompt = (
            "You classify each transcript turn into one of exactly two roles. "
            f"Allowed speaker labels are: {professional} and {consumer}. "
            "Use full conversation context and medical/finance intent to infer role. "
            "Return JSON only."
        )
        user_prompt = (
            f"Domain: {domain}\n"
            f"Detected language: {detected_language}\n"
            "Full transcript:\n"
            f"{raw_transcript}\n\n"
            "Current turns (JSON array):\n"
            f"{json.dumps(compact_turns, ensure_ascii=True)}\n\n"
            "Task: Return JSON with key 'labels' where value is an array of objects like "
            "{'index': 0, 'speaker': '<label>'}. Use only allowed labels and include one entry per turn index."
        )

        try:
            completion = await self._chat_completion(
                response_format={"type": "json_object"},
                temperature=0.0,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
            )
            payload = self._parse_json(completion.choices[0].message.content or "{}")
            labels = payload.get("labels", [])
            if not isinstance(labels, list):
                return speakers

            by_index: Dict[int, str] = {}
            for item in labels:
                if not isinstance(item, dict):
                    continue
                idx = item.get("index")
                speaker = str(item.get("speaker", "")).strip()
                if not isinstance(idx, int):
                    continue
                if speaker not in {professional, consumer}:
                    continue
                by_index[idx] = speaker

            if len(by_index) < len(speakers):
                return speakers

            relabeled: List[Dict[str, Any]] = []
            for index, turn in enumerate(speakers):
                relabeled.append({
                    **turn,
                    "speaker": by_index.get(index, turn.get("speaker", consumer)),
                })
            return relabeled
        except Exception as exc:
            logger.warning("Speaker relabeling skipped due to model error: %s", exc)
            return speakers

    def _normalize_extraction(
        self,
        domain: str,
        payload: Dict[str, Any],
    ) -> Tuple[Dict[str, Dict[str, Any]], List[str], str]:
        schema = self._schema_for_domain(domain)
        field_names = [k for k in schema.keys() if k not in {"missing_fields", "next_question"}]

        source_fields: Dict[str, Any] = payload.get("extraction", payload)
        extraction: Dict[str, Dict[str, Any]] = {}

        for field in field_names:
            default_value = schema[field]["value"]
            candidate = source_fields.get(field, {})

            value: Any = default_value
            confidence = 0.0

            if isinstance(candidate, dict):
                value = candidate.get("value", default_value)
                confidence = self._confidence(candidate.get("confidence", 0.0))
            elif candidate is not None:
                value = candidate
                confidence = 0.7

            if confidence < 0.5:
                value = default_value
                confidence = 0.0

            extraction[field] = {
                "value": value,
                "confidence": round(confidence, 2),
            }

        raw_missing = payload.get("missing_fields", [])
        if isinstance(raw_missing, list):
            missing_fields = [f for f in raw_missing if f in field_names]
        else:
            missing_fields = []

        if not missing_fields:
            missing_fields = [
                field
                for field, field_data in extraction.items()
                if self._is_empty(field_data.get("value"))
            ]

        next_question = str(payload.get("next_question", "")).strip()
        if not next_question and missing_fields:
            readable = missing_fields[0].replace("_", " ")
            next_question = f"Could you confirm the {readable}?"

        return extraction, missing_fields, next_question

    async def extract_structured_data(
        self,
        domain: str,
        raw_transcript: str,
        english_transcript: str,
        detected_language: str,
    ) -> Tuple[Dict[str, Dict[str, Any]], List[str], str]:
        schema = self._schema_for_domain(domain)
        original_text = (raw_transcript or "").strip()
        english_text = (english_transcript or "").strip()

        if not original_text and not english_text:
            fallback = {
                **schema,
                "missing_fields": self._field_names(domain),
                "next_question": "Could you provide the most important missing detail?",
            }
            return self._normalize_extraction(domain, fallback)

        if not self.client:
            fallback = {
                **schema,
                "missing_fields": self._field_names(domain),
                "next_question": "Could you provide the most important missing detail?",
            }
            return self._normalize_extraction(domain, fallback)

        transcript_block = (
            "Primary transcript for extraction (original multilingual text):\n"
            f"{original_text or english_text}\n\n"
            "English translation (best-effort):\n"
            f"{english_text or original_text}"
        )

        user_message = (
            f"Domain: {domain}\n"
            f"Detected language: {detected_language or 'unknown'}\n"
            "Important: The conversation may be mixed English/Hindi/Kannada in the same sentence. "
            "Use whichever transcript section is clearer for each field and do not drop details because of code-mixing.\n\n"
            f"{transcript_block}\n\n"
            f"Extract into this schema: {json.dumps(schema, ensure_ascii=True)}"
        )

        try:
            completion = await self._chat_completion(
                response_format={"type": "json_object"},
                temperature=0.1,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": user_message},
                ],
            )
            content = completion.choices[0].message.content or "{}"
            payload = self._parse_json(content)
            return self._normalize_extraction(domain, payload)
        except Exception as exc:
            raise GroqServiceError(f"Groq extraction failed: {exc}") from exc

    async def clarify_field(
        self,
        domain: str,
        field: str,
        user_answer: str,
        current_extraction: Dict[str, Any],
        transcript: str,
    ) -> Dict[str, Any]:
        if not self.client:
            return {
                "value": user_answer.strip(),
                "confidence": 0.92 if user_answer.strip() else 0.0,
            }

        prompt = (
            "You are updating one field in a structured extraction. Return JSON only with keys "
            "value and confidence.\n"
            f"Domain: {domain}\n"
            f"Field to update: {field}\n"
            f"Current extraction: {json.dumps(current_extraction, ensure_ascii=True)}\n"
            f"Conversation transcript: {transcript}\n"
            f"New user answer: {user_answer}"
        )

        try:
            completion = await self._chat_completion(
                response_format={"type": "json_object"},
                temperature=0.1,
                messages=[
                    {
                        "role": "system",
                        "content": "Return strict JSON with value and confidence only.",
                    },
                    {"role": "user", "content": prompt},
                ],
            )
            payload = self._parse_json(completion.choices[0].message.content or "{}")
            value = payload.get("value", user_answer.strip())
            confidence = self._confidence(payload.get("confidence", 0.8))
            if confidence < 0.5 and user_answer.strip():
                confidence = 0.75
            return {"value": value, "confidence": round(confidence, 2)}
        except Exception as exc:
            raise GroqServiceError(f"Groq clarify failed: {exc}") from exc

    async def generate_report(self, domain: str, extraction: Dict[str, Any]) -> Dict[str, str]:
        extraction = self._normalize_report_extraction(extraction)
        report_type = "SOAP Note" if domain == "healthcare" else "Financial Summary"

        if not self.client:
            return self._fallback_report(domain, extraction)

        instructions = (
            f"Generate a concise {report_type} for an Indian {domain} workflow. "
            "Use clear headings and short bullets. Do not invent details."
        )
        payload = json.dumps(extraction, ensure_ascii=True)

        try:
            completion = await self._chat_completion(
                temperature=0.2,
                messages=[
                    {"role": "system", "content": instructions},
                    {
                        "role": "user",
                        "content": f"Structured extraction JSON:\n{payload}",
                    },
                ],
            )
            report_text = (completion.choices[0].message.content or "").strip()
            if not report_text:
                return self._fallback_report(domain, extraction)
            return {"report_type": report_type, "report_text": report_text}
        except Exception as exc:
            logger.warning("Groq report generation failed, using fallback report: %s", exc)
            return self._fallback_report(domain, extraction)
