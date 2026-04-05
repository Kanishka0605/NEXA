from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from bson import ObjectId
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorGridFSBucket
from pymongo import DESCENDING

BASE_DIR = os.path.dirname(os.path.dirname(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"))


class MongoService:
    def __init__(self) -> None:
        self.uri = os.getenv("MONGODB_URI", "mongodb://localhost:27017")
        self.db_name = os.getenv("MONGODB_DB_NAME", "nexa")
        self.audio_bucket = os.getenv("MONGODB_AUDIO_BUCKET", "audio_recordings")

        self.client = AsyncIOMotorClient(self.uri)
        self.db = self.client[self.db_name]
        self.fs = AsyncIOMotorGridFSBucket(self.db, bucket_name=self.audio_bucket)

    async def ensure_indexes(self) -> None:
        await self.db.sessions.create_index("session_id", unique=True)
        await self.db.sessions.create_index([("user_id", DESCENDING), ("created_at", DESCENDING)])
        await self.db.profiles.create_index("email", unique=True)
        await self.db.subjects.create_index(
            [("user_id", DESCENDING), ("name", DESCENDING), ("domain", DESCENDING)],
            unique=True,
        )
        await self.db.session_reports.create_index([("session_id", DESCENDING), ("created_at", DESCENDING)])

    async def upsert_subject(self, user_id: str, domain: str, name: Optional[str]) -> Optional[str]:
        if not name or not name.strip():
            return None

        clean_name = name.strip()
        now = datetime.now(timezone.utc)

        existing = await self.db.subjects.find_one(
            {
                "user_id": user_id,
                "domain": domain,
                "name": clean_name,
            }
        )
        if existing:
            return str(existing["_id"])

        result = await self.db.subjects.insert_one(
            {
                "user_id": user_id,
                "domain": domain,
                "name": clean_name,
                "created_at": now,
            }
        )
        return str(result.inserted_id)

    async def save_audio(
        self,
        session_id: str,
        filename: str,
        content_type: str,
        audio_bytes: bytes,
    ) -> Dict[str, str]:
        file_id = await self.fs.upload_from_stream(
            filename,
            audio_bytes,
            metadata={
                "session_id": session_id,
                "content_type": content_type,
                "created_at": datetime.now(timezone.utc).isoformat(),
            },
        )
        return {"audio_file_id": str(file_id), "audio_url": f"/api/audio/{file_id}"}

    async def download_audio(self, file_id: str) -> Tuple[bytes, str, str]:
        stream = await self.fs.open_download_stream(ObjectId(file_id))
        payload = await stream.read()
        metadata = stream.metadata or {}
        content_type = metadata.get("content_type", "audio/webm")
        return payload, stream.filename or "audio.webm", content_type

    async def upsert_session(self, session_doc: Dict[str, Any]) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)

        payload = dict(session_doc)
        payload.pop("_id", None)
        payload.pop("created_at", None)
        payload["updated_at"] = now

        await self.db.sessions.update_one(
            {"session_id": payload["session_id"]},
            {
                "$set": payload,
                "$setOnInsert": {"created_at": now},
            },
            upsert=True,
        )

        saved = await self.db.sessions.find_one({"session_id": payload["session_id"]})
        return self.serialize(saved)

    async def get_session(self, session_id: str) -> Optional[Dict[str, Any]]:
        doc = await self.db.sessions.find_one({"session_id": session_id})
        return self.serialize(doc) if doc else None

    async def list_history(
        self,
        user_id: Optional[str],
        limit: int = 50,
        include_drafts: bool = False,
    ) -> List[Dict[str, Any]]:
        query: Dict[str, Any] = {}
        if user_id:
            query["user_id"] = user_id
        if not include_drafts:
            query["status"] = {"$ne": "draft"}

        cursor = self.db.sessions.find(query).sort("created_at", DESCENDING).limit(limit)
        records: List[Dict[str, Any]] = []
        async for doc in cursor:
            records.append(self.serialize(doc))
        return records

    async def save_report(self, session_id: str, report_type: str, report_text: str) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        record = {
            "session_id": session_id,
            "report_type": report_type,
            "report_text": report_text,
            "created_at": now,
        }
        result = await self.db.session_reports.insert_one(record)
        record["_id"] = str(result.inserted_id)
        record["created_at"] = now.isoformat()
        return record

    @staticmethod
    def serialize(document: Optional[Dict[str, Any]]) -> Dict[str, Any]:
        if document is None:
            return {}

        def convert(value: Any) -> Any:
            if isinstance(value, ObjectId):
                return str(value)
            if isinstance(value, datetime):
                return value.isoformat()
            if isinstance(value, list):
                return [convert(item) for item in value]
            if isinstance(value, dict):
                return {k: convert(v) for k, v in value.items()}
            return value

        return convert(document)


mongo_service = MongoService()
