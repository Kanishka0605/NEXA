# NEXA (MongoDB Edition)

Nexa is a post-recording conversational intelligence app for healthcare and finance workflows.

Flow:

1. Record audio in browser
2. Stop recording
3. Upload file to backend
4. Sarvam STT + translation
5. Groq extraction
6. Animated field reveal
7. Human review + clarify
8. Save session + generate report

## Stack

- Backend: FastAPI, Sarvam API, Groq API, MongoDB (GridFS for audio)
- Frontend: Next.js 14 (App Router), TypeScript, Tailwind CSS, Framer Motion, Recharts

## Project Structure

- backend
  - main.py
  - models/schemas.py
  - services/sarvam.py
  - services/groq_service.py
  - services/db.py
- frontend
  - src/app
  - src/components
  - src/hooks
  - src/lib

## Environment Variables

Create backend/.env from backend/.env.example:

- SARVAM_API_KEY
- GROQ_API_KEY
- MONGODB_URI
- MONGODB_DB_NAME
- MONGODB_AUDIO_BUCKET
- BACKEND_BASE_URL
- ALLOWED_ORIGINS

Create frontend/.env.local from frontend/.env.local.example:

- NEXT_PUBLIC_API_URL
- NEXT_PUBLIC_USER_ID

## Run

Backend:

```bash
cd backend
python -m venv .venv
# Windows
.\.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Frontend:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000.

## Notes

- Audio is stored in MongoDB GridFS and streamed from /api/audio/{file_id}.
- The login page is local demo auth (localStorage) for hackathon speed.
- If your IDE still shows Python import warnings, select the same Python interpreter used for pip install.
- STT prefers Sarvam batch jobs for diarization (`SARVAM_USE_BATCH_JOB=true`) and automatically falls back to direct STT if batch is unavailable.
