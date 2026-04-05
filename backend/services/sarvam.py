from __future__ import annotations

import asyncio
import importlib
import json
import logging
import os
import tempfile
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx


class SarvamServiceError(Exception):
    pass


logger = logging.getLogger("nexa.sarvam")


class SarvamService:
    SUPPORTED_LANGUAGE_CODES = {
        "unknown",
        "hi-IN",
        "bn-IN",
        "kn-IN",
        "ml-IN",
        "mr-IN",
        "od-IN",
        "pa-IN",
        "ta-IN",
        "te-IN",
        "en-IN",
        "gu-IN",
        "as-IN",
        "ur-IN",
        "ne-IN",
        "kok-IN",
        "ks-IN",
        "sd-IN",
        "sa-IN",
        "sat-IN",
        "mni-IN",
        "brx-IN",
        "mai-IN",
        "doi-IN",
    }

    def __init__(self, api_key: Optional[str] = None) -> None:
        self.api_key = (api_key or os.getenv("SARVAM_API_KEY", "")).strip()
        self.stt_url = "https://api.sarvam.ai/speech-to-text"
        self.translate_url = "https://api.sarvam.ai/translate"
        self.use_batch_jobs = os.getenv("SARVAM_USE_BATCH_JOB", "true").strip().lower() in {
            "1",
            "true",
            "yes",
            "on",
        }
        self.batch_num_speakers = int(os.getenv("SARVAM_BATCH_NUM_SPEAKERS", "2"))
        self.batch_upload_timeout = int(os.getenv("SARVAM_BATCH_UPLOAD_TIMEOUT", "300"))

    def _normalize_language_code(self, language: str) -> str:
        value = (language or "unknown").strip()
        if not value:
            return "unknown"
        if value in {"auto", "auto-detect"}:
            return "unknown"
        if value not in self.SUPPORTED_LANGUAGE_CODES:
            return "unknown"
        return value

    @staticmethod
    def _normalize_content_type(content_type: str | None) -> str:
        # Sarvam accepts base MIME types, not parameterized values like audio/webm;codecs=opus.
        value = (content_type or "audio/webm").strip()
        if not value:
            return "audio/webm"
        return value.split(";", 1)[0].strip().lower() or "audio/webm"

    @staticmethod
    def _extract_error_message(response: httpx.Response) -> str:
        try:
            body = response.json()
            if isinstance(body, dict):
                if isinstance(body.get("error"), dict):
                    message = body["error"].get("message")
                    code = body["error"].get("code")
                    if message and code:
                        return f"{message} ({code})"
                    if message:
                        return str(message)
                detail = body.get("detail")
                if detail:
                    return str(detail)
        except Exception:
            pass
        return response.text.strip() or response.reason_phrase or "request failed"

    @staticmethod
    def _is_diarization_unsupported(message: str) -> bool:
        text = (message or "").lower()
        return "diarization" in text and "not supported" in text and "real-time api" in text

    @staticmethod
    def _normalize_filename(filename: str | None, content_type: str) -> str:
        incoming = (filename or "audio").strip() or "audio"
        name = Path(incoming).name
        if Path(name).suffix:
            return name

        by_mime = {
            "audio/webm": ".webm",
            "video/webm": ".webm",
            "audio/wav": ".wav",
            "audio/x-wav": ".wav",
            "audio/wave": ".wav",
            "audio/mpeg": ".mp3",
            "audio/mp3": ".mp3",
            "audio/ogg": ".ogg",
            "audio/opus": ".opus",
            "audio/mp4": ".m4a",
            "audio/x-m4a": ".m4a",
            "audio/flac": ".flac",
            "audio/x-flac": ".flac",
        }
        suffix = by_mime.get(content_type, ".webm")
        return f"{name}{suffix}"

    @staticmethod
    def _extract_batch_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
        transcript = str(payload.get("transcript") or payload.get("text") or "").strip()
        language_code = str(payload.get("language_code") or payload.get("detected_language") or "unknown")
        words = payload.get("words") or payload.get("word_timestamps") or []
        diarized_entries = payload.get("diarized_transcript", {}).get("entries") or payload.get("entries") or []

        if not transcript and isinstance(diarized_entries, list) and diarized_entries:
            lines: List[str] = []
            for entry in diarized_entries:
                if not isinstance(entry, dict):
                    continue
                speaker = str(entry.get("speaker_id") or entry.get("speaker") or "SPEAKER_00")
                text = str(entry.get("transcript") or entry.get("text") or "").strip()
                if text:
                    lines.append(f"{speaker}: {text}")
            transcript = "\n".join(lines)

        return {
            "transcript": transcript,
            "language_code": language_code,
            "words": words if isinstance(words, list) else [],
            "diarized_entries": diarized_entries if isinstance(diarized_entries, list) else [],
        }

    def _batch_transcribe_sync(
        self,
        *,
        audio_bytes: bytes,
        normalized_language: str,
        safe_filename: str,
    ) -> Dict[str, Any]:
        try:
            sarvamai_module = importlib.import_module("sarvamai")
            SarvamAI = getattr(sarvamai_module, "SarvamAI")
        except Exception as exc:
            raise SarvamServiceError(
                "sarvamai SDK is required for batch diarization mode. Install it with: pip install sarvamai"
            ) from exc

        with tempfile.TemporaryDirectory(prefix="nexa_sarvam_batch_") as tmp_dir:
            tmp_dir_path = Path(tmp_dir)
            input_file = tmp_dir_path / safe_filename
            input_file.write_bytes(audio_bytes)

            client = SarvamAI(api_subscription_key=self.api_key)
            job_root = getattr(client, "speech_to_text_job", None) or getattr(
                client, "speech_to_text_translate_job", None
            )
            if job_root is None:
                raise SarvamServiceError(
                    "Sarvam SDK does not expose speech_to_text_job/speech_to_text_translate_job."
                )

            job = job_root.create_job(
                model="saaras:v3",
                mode="transcribe",
                language_code=normalized_language,
                with_diarization=True,
                num_speakers=self.batch_num_speakers,
            )

            try:
                job.upload_files(
                    file_paths=[str(input_file)],
                    timeout=self.batch_upload_timeout,
                )
            except TypeError:
                job.upload_files(file_paths=[str(input_file)])

            job.start()
            job.wait_until_complete()

            results: Dict[str, Any] = {}
            if hasattr(job, "get_file_results"):
                results = job.get_file_results() or {}
                failed = results.get("failed") or []
                if failed:
                    first = failed[0] if isinstance(failed[0], dict) else {}
                    message = first.get("error_message") or "Unknown batch transcription error"
                    raise SarvamServiceError(f"Sarvam batch STT failed: {message}")

            output_dir = tmp_dir_path / "output"
            output_dir.mkdir(parents=True, exist_ok=True)
            job.download_outputs(output_dir=str(output_dir))
            json_files = sorted(output_dir.rglob("*.json"))
            if not json_files:
                raise SarvamServiceError("Sarvam batch STT returned no JSON output files.")

            for json_path in json_files:
                payload = json.loads(json_path.read_text(encoding="utf-8"))
                normalized = self._extract_batch_payload(payload)
                if normalized.get("transcript") or normalized.get("diarized_entries"):
                    return normalized

            raise SarvamServiceError("Sarvam batch STT output did not contain transcript content.")

    async def _batch_transcribe(
        self,
        *,
        audio_bytes: bytes,
        normalized_language: str,
        safe_filename: str,
    ) -> Dict[str, Any]:
        return await asyncio.to_thread(
            self._batch_transcribe_sync,
            audio_bytes=audio_bytes,
            normalized_language=normalized_language,
            safe_filename=safe_filename,
        )

    async def _stt_request(
        self,
        *,
        files: Dict[str, Any],
        normalized_language: str,
        with_diarization: bool,
    ) -> Dict[str, Any]:
        headers = {"api-subscription-key": self.api_key}
        data = {
            "model": "saaras:v3",
            "mode": "transcribe",
            "language_code": normalized_language,
            "with_timestamps": True,
            "with_diarization": with_diarization,
        }

        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                self.stt_url,
                headers=headers,
                files=files,
                data=data,
            )
            if response.status_code >= 400:
                reason = self._extract_error_message(response)
                raise SarvamServiceError(
                    f"Sarvam STT failed ({response.status_code}): {reason}"
                )
            return response.json()

    async def transcribe_audio(
        self,
        audio_bytes: bytes,
        language: str = "unknown",
        content_type: str | None = None,
        filename: str | None = None,
    ) -> Dict[str, Any]:
        if not self.api_key:
            raise SarvamServiceError("SARVAM_API_KEY is missing.")

        normalized_language = self._normalize_language_code(language)
        safe_content_type = self._normalize_content_type(content_type)
        safe_filename = self._normalize_filename(filename, safe_content_type)

        if self.use_batch_jobs:
            try:
                return await self._batch_transcribe(
                    audio_bytes=audio_bytes,
                    normalized_language=normalized_language,
                    safe_filename=safe_filename,
                )
            except SarvamServiceError as exc:
                logger.warning(
                    "Sarvam batch STT unavailable, falling back to direct STT endpoint: %s",
                    exc,
                )

        files = {"file": (safe_filename, audio_bytes, safe_content_type)}

        try:
            try:
                return await self._stt_request(
                    files=files,
                    normalized_language=normalized_language,
                    with_diarization=True,
                )
            except SarvamServiceError as diarization_exc:
                if not self._is_diarization_unsupported(str(diarization_exc)):
                    raise

                # Fallback to non-diarized transcription when current endpoint rejects diarization.
                return await self._stt_request(
                    files=files,
                    normalized_language=normalized_language,
                    with_diarization=False,
                )
        except SarvamServiceError:
            raise
        except httpx.HTTPError as exc:
            raise SarvamServiceError(f"Sarvam STT failed: {exc}") from exc

    async def translate_to_english(self, text: str, source_lang: str) -> str:
        if not text.strip():
            return text

        normalized = (source_lang or "").strip().lower()
        if normalized.startswith("en") or normalized in {"", "unknown", "auto", "auto-detect"}:
            return text

        if not self.api_key:
            raise SarvamServiceError("SARVAM_API_KEY is missing.")

        headers = {
            "api-subscription-key": self.api_key,
            "Content-Type": "application/json",
        }
        payload = {
            "input": text,
            "source_language_code": source_lang,
            "target_language_code": "en-IN",
            "model": "mayura:v1",
            "enable_preprocessing": True,
        }

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(self.translate_url, headers=headers, json=payload)
                response.raise_for_status()
                body = response.json()
                return body.get("translated_text", text)
        except httpx.HTTPError as exc:
            raise SarvamServiceError(f"Sarvam translation failed: {exc}") from exc

    async def text_to_speech(self, text: str, language_code: str = "en-IN") -> bytes:
        if not text.strip():
            return b""

        if not self.api_key:
            raise SarvamServiceError("SARVAM_API_KEY is missing.")

        url = "https://api.sarvam.ai/text-to-speech"
        headers = {
            "api-subscription-key": self.api_key,
            "Content-Type": "application/json",
        }
        
        # Pick speaker based on language for better results
        speaker = "meera"
        if language_code == "hi-IN":
            speaker = "meera"
        elif language_code == "en-IN":
            speaker = "aravind"
        
        payload = {
            "inputs": [text[:500]], # Ensure it doesn't exceed lengths
            "target_language_code": language_code,
            "speaker": speaker,
            "pitch": 0,
            "pace": 1.0,
            "loudness": 1.5,
            "speech_sample_rate": 16000,
            "enable_preprocessing": True,
            "model": "bulbul:v1"
        }

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(url, headers=headers, json=payload)
                response.raise_for_status()
                body = response.json()
                
                audios = body.get("audios", [])
                if not audios:
                    raise SarvamServiceError("No audio returned from Sarvam TTS")
                
                import base64
                return base64.b64decode(audios[0])
        except httpx.HTTPError as exc:
            raise SarvamServiceError(f"Sarvam TTS failed: {exc}") from exc

    @staticmethod
    def build_speaker_turns_from_entries(
        entries: List[Dict[str, Any]],
        domain: str,
        language_code: str,
        fallback_transcript: str = "",
    ) -> List[Dict[str, Any]]:
        turns: List[Dict[str, Any]] = []

        def to_number(value: Any, default: float = 0.0) -> float:
            try:
                return float(value)
            except (TypeError, ValueError):
                return default

        for entry in entries:
            if not isinstance(entry, dict):
                continue

            speaker_id = str(entry.get("speaker_id") or entry.get("speaker") or "SPEAKER_00")
            text = str(entry.get("transcript") or entry.get("text") or "").strip()
            if not text:
                continue

            start = to_number(
                entry.get("start_time_seconds", entry.get("start", 0.0)),
                0.0,
            )
            end = to_number(
                entry.get("end_time_seconds", entry.get("end", start)),
                start,
            )
            if end < start:
                end = start

            turns.append(
                {
                    "speaker": SarvamService._label_speaker(speaker_id, domain),
                    "text": text,
                    "start": start,
                    "end": end,
                    "language": language_code,
                }
            )

        if turns:
            return turns

        if fallback_transcript.strip():
            return [
                {
                    "speaker": SarvamService._label_speaker("SPEAKER_00", domain),
                    "text": fallback_transcript.strip(),
                    "start": 0.0,
                    "end": 0.0,
                    "language": language_code,
                }
            ]

        return []

    @staticmethod
    def build_speaker_turns(
        words: List[Dict[str, Any]],
        domain: str,
        language_code: str,
        fallback_transcript: str = "",
    ) -> List[Dict[str, Any]]:
        if not words:
            if not fallback_transcript.strip():
                return []
            return [
                {
                    "speaker": SarvamService._label_speaker("SPEAKER_00", domain),
                    "text": fallback_transcript.strip(),
                    "start": 0.0,
                    "end": 0.0,
                    "language": language_code,
                }
            ]

        turns: List[Dict[str, Any]] = []
        current_speaker: Optional[str] = None
        current_text: List[str] = []
        current_start: float = 0.0
        previous_end: float = 0.0

        for token in words:
            speaker = token.get("speaker", "SPEAKER_00")
            word = str(token.get("word") or token.get("text") or "").strip()
            start = float(token.get("start", previous_end))
            end = float(token.get("end", start))
            previous_end = end

            if not word:
                continue

            if speaker != current_speaker and current_text:
                turns.append(
                    {
                        "speaker": SarvamService._label_speaker(current_speaker or "SPEAKER_00", domain),
                        "text": " ".join(current_text).strip(),
                        "start": current_start,
                        "end": start,
                        "language": language_code,
                    }
                )
                current_text = []

            if speaker != current_speaker:
                current_speaker = speaker
                current_start = start

            current_text.append(word)

        if current_text:
            turns.append(
                {
                    "speaker": SarvamService._label_speaker(current_speaker or "SPEAKER_00", domain),
                    "text": " ".join(current_text).strip(),
                    "start": current_start,
                    "end": previous_end,
                    "language": language_code,
                }
            )

        return turns

    @staticmethod
    def _label_speaker(speaker_id: str, domain: str) -> str:
        labels = {
            "healthcare": ["Doctor", "Patient"],
            "finance": ["Agent", "Customer"],
        }
        domain_labels = labels.get(domain, ["Speaker A", "Speaker B"])
        return domain_labels[0] if speaker_id == "SPEAKER_00" else domain_labels[1]
