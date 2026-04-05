import {
  ClarifyResponse,
  Domain,
  HistoryItem,
  ReportOutputFormat,
  ReportPayload,
  SessionPayload,
} from "@/lib/types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function parseResponse<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = (body as { detail?: string })?.detail ?? "Request failed";
    throw new Error(message);
  }
  return body as T;
}

async function requestApi(path: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(`${API_BASE_URL}${path}`, init);
  } catch (caught) {
    const reason = caught instanceof Error ? caught.message : "network error";
    throw new Error(
      `Unable to reach backend endpoint ${API_BASE_URL}${path}. Ensure backend is running and CORS allows this frontend origin. (${reason})`,
    );
  }
}

function authHeaders(userId?: string): HeadersInit {
  const resolved = userId || process.env.NEXT_PUBLIC_USER_ID || "demo-user";
  return {
    "x-user-id": resolved,
  };
}

function resolveUserId(userId?: string): string {
  return userId || process.env.NEXT_PUBLIC_USER_ID || "demo-user";
}

export async function transcribeAudio(params: {
  audioBlob: Blob;
  domain: Domain;
  language: string;
  userId?: string;
}): Promise<SessionPayload> {
  const formData = new FormData();
  formData.append("audio", params.audioBlob, "recording.webm");
  formData.append("domain", params.domain);
  formData.append("language", params.language);
  formData.append("user_id", resolveUserId(params.userId));

  const response = await requestApi(`/api/transcribe`, {
    method: "POST",
    body: formData,
  });

  return parseResponse<SessionPayload>(response);
}

export async function clarifyField(params: {
  session_id: string;
  field: string;
  user_answer: string;
  current_extraction: SessionPayload["extraction"];
  domain?: Domain;
  userId?: string;
}): Promise<ClarifyResponse> {
  const response = await requestApi(`/api/clarify`, {
    method: "POST",
    headers: {
      ...authHeaders(params.userId),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      session_id: params.session_id,
      field: params.field,
      user_answer: params.user_answer,
      current_extraction: params.current_extraction,
      domain: params.domain,
    }),
  });

  return parseResponse<ClarifyResponse>(response);
}

export async function saveSession(
  payload: SessionPayload,
  userId?: string,
): Promise<{ session_id: string; status: string }> {
  const response = await requestApi(`/api/save-session`, {
    method: "POST",
    headers: {
      ...authHeaders(userId),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  return parseResponse<{ session_id: string; status: string }>(response);
}

export async function generateReport(params: {
  session_id: string;
  domain: Domain;
  extraction?: SessionPayload["extraction"];
  outputFormat?: ReportOutputFormat;
  userId?: string;
}): Promise<ReportPayload> {
  const response = await requestApi(`/api/generate-report`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      session_id: params.session_id,
      domain: params.domain,
      extraction: params.extraction ?? {},
      output_format: params.outputFormat ?? "json",
    }),
  });

  return parseResponse<ReportPayload>(response);
}

export async function fetchHistory(
  userId?: string,
  limit = 50,
  includeDrafts = false,
): Promise<HistoryItem[]> {
  const response = await requestApi(
    `/api/history?limit=${limit}&user_id=${encodeURIComponent(resolveUserId(userId))}&include_drafts=${String(includeDrafts)}`,
    {
    cache: "no-store",
    },
  );

  return parseResponse<HistoryItem[]>(response);
}

export async function fetchSession(sessionId: string, userId?: string): Promise<SessionPayload> {
  const response = await requestApi(
    `/api/session/${sessionId}?user_id=${encodeURIComponent(resolveUserId(userId))}`,
    {
    cache: "no-store",
    },
  );

  return parseResponse<SessionPayload>(response);
}
