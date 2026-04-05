export type Domain = "healthcare" | "finance";

export interface SpeakerTurn {
  speaker: string;
  text: string;
  start: number;
  end: number;
  language?: string;
}

export interface FieldWithConfidence {
  value: unknown;
  confidence: number;
}

export type ExtractionMap = Record<string, FieldWithConfidence>;

export interface SessionPayload {
  session_id: string;
  raw_transcript: string;
  english_transcript: string;
  detected_language: string;
  domain: Domain;
  audio_url: string;
  speakers: SpeakerTurn[];
  extraction: ExtractionMap;
  missing_fields: string[];
  next_question: string;
  status?: string;
}

export interface ClarifyResponse {
  field: string;
  value: unknown;
  confidence: number;
}

export type ReportOutputFormat = "json" | "csv";

export interface ReportPayload {
  report_type: string;
  report_text: string;
  output_format?: ReportOutputFormat;
  report_json?: Record<string, unknown> | null;
  report_csv?: string | null;
}

export interface HistoryItem {
  session_id: string;
  domain: Domain;
  detected_language?: string;
  status: string;
  missing_fields: string[];
  created_at?: string;
  extraction: ExtractionMap;
}

export const HEALTHCARE_FIELDS = [
  "patient_name",
  "age",
  "sex",
  "symptoms",
  "symptom_duration",
  "past_history",
  "current_medications",
  "clinical_observations",
  "diagnosis",
  "treatment_advice",
  "risk_indicators",
  "immunization_data",
  "follow_up_date",
  "pregnancy_data",
  "injury_mobility_details",
  "ent_findings",
] as const;

export const FINANCE_FIELDS = [
  "client_name",
  "customer_id",
  "account_number",
  "payment_status",
  "amount_paid",
  "payment_date",
  "payment_mode",
  "payer_name",
  "reason_for_payment",
  "verification_status",
  "executive_interaction_details",
] as const;

export function toTitleCase(input: string): string {
  return input
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") return Object.keys(value as Record<string, unknown>).length === 0;
  return false;
}
