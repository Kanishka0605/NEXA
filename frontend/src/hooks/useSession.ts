"use client";

import { useCallback, useMemo, useState } from "react";

import {
  clarifyField,
  generateReport,
  saveSession,
  transcribeAudio,
} from "@/lib/api";
import {
  Domain,
  ExtractionMap,
  FINANCE_FIELDS,
  HEALTHCARE_FIELDS,
  ReportOutputFormat,
  ReportPayload,
  SessionPayload,
  isEmptyValue,
} from "@/lib/types";

interface ProcessOptions {
  blob: Blob;
  domain: Domain;
  language: string;
  userId?: string;
}

const ARRAY_FIELDS = new Set(["symptoms", "current_medications", "risk_indicators"]);

function emptyValueForField(field: string): unknown {
  return ARRAY_FIELDS.has(field) ? [] : "";
}

function createEmptyExtraction(domain: Domain): ExtractionMap {
  const fields = domain === "healthcare" ? HEALTHCARE_FIELDS : FINANCE_FIELDS;
  return fields.reduce<ExtractionMap>((acc, field) => {
    acc[field] = {
      value: emptyValueForField(field),
      confidence: 0,
    };
    return acc;
  }, {});
}

function isManualLikeSession(payload: SessionPayload): boolean {
  return (
    !payload.raw_transcript.trim() &&
    !payload.english_transcript.trim() &&
    !payload.audio_url &&
    (payload.speakers?.length ?? 0) === 0
  );
}

function createManualSession(domain: Domain, language = "manual"): SessionPayload {
  const extraction = createEmptyExtraction(domain);
  const fields = Object.keys(extraction);

  return {
    session_id: globalThis.crypto?.randomUUID?.() ?? `manual-${Date.now()}`,
    raw_transcript: "",
    english_transcript: "",
    detected_language: language || "manual",
    domain,
    audio_url: "",
    speakers: [],
    extraction,
    missing_fields: fields,
    next_question: fields.length > 0 ? `Could you confirm the ${fields[0].replaceAll("_", " ")}?` : "",
    status: "draft",
  };
}

export function useSession() {
  const [session, setSession] = useState<SessionPayload | null>(null);
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealSeed, setRevealSeed] = useState(0);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const processRecording = useCallback(async (options: ProcessOptions) => {
    setLoading(true);
    setError(null);

    try {
      const created = await transcribeAudio({
        audioBlob: options.blob,
        domain: options.domain,
        language: options.language,
        userId: options.userId,
      });

      setSession(created);
      setReport(null);
      setRevealSeed((prev) => prev + 1);
      setHasUnsavedChanges(true);
      return created;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to process recording");
      throw caught;
    } finally {
      setLoading(false);
    }
  }, []);

  const updateFieldValue = useCallback((field: string, value: unknown, domain: Domain, language?: string) => {
    setHasUnsavedChanges(true);
    setSession((current) => {
      let working = current ?? createManualSession(domain, language || "manual");

      if (current && current.domain !== domain && isManualLikeSession(current)) {
        working = {
          ...createManualSession(domain, language || "manual"),
          session_id: current.session_id,
        };
      }

      const currentField = working.extraction[field] ?? { confidence: 0, value: emptyValueForField(field) };
      const nextExtraction: ExtractionMap = {
        ...working.extraction,
        [field]: {
          value,
          confidence: Math.max(currentField.confidence, isEmptyValue(value) ? 0 : 0.9),
        },
      };

      const missing = working.missing_fields.filter((name) => name !== field);
      if (isEmptyValue(value) && !missing.includes(field)) {
        missing.push(field);
      }

      return {
        ...working,
        domain,
        detected_language: working.detected_language || language || "manual",
        extraction: nextExtraction,
        missing_fields: missing,
        next_question:
          missing.length > 0
            ? `Could you confirm the ${missing[0].replaceAll("_", " ")}?`
            : "",
      };
    });
  }, []);

  const startManualSession = useCallback((domain: Domain, language = "manual") => {
    setError(null);
    setReport(null);
    setRevealSeed((prev) => prev + 1);
    setHasUnsavedChanges(true);

    setSession((current) => {
      if (current && !isManualLikeSession(current)) return current;
      if (current && current.domain === domain && isManualLikeSession(current)) return current;

      const manual = createManualSession(domain, language);
      if (current) {
        return {
          ...manual,
          session_id: current.session_id,
        };
      }
      return manual;
    });
  }, []);

  const clarifyMissingField = useCallback(
    async (field: string, answer: string, userId?: string) => {
      if (!session) return;

      setLoading(true);
      setError(null);

      try {
        const result = await clarifyField({
          session_id: session.session_id,
          field,
          user_answer: answer,
          current_extraction: session.extraction,
          domain: session.domain,
          userId,
        });

        setHasUnsavedChanges(true);
        setSession((current) => {
          if (!current) return current;

          const missing = current.missing_fields.filter((name) => name !== field);
          if (isEmptyValue(result.value) && !missing.includes(field)) {
            missing.push(field);
          }

          return {
            ...current,
            extraction: {
              ...current.extraction,
              [field]: {
                value: result.value,
                confidence: result.confidence,
              },
            },
            missing_fields: missing,
            next_question:
              missing.length > 0
                ? `Could you confirm the ${missing[0].replaceAll("_", " ")}?`
                : "",
          };
        });
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Unable to clarify field");
        throw caught;
      } finally {
        setLoading(false);
      }
    },
    [session],
  );

  const persistSession = useCallback(async (userId?: string) => {
    if (!session) return;

    setLoading(true);
    setError(null);

    try {
      const saved = await saveSession({ ...session, status: "reviewed" }, userId);
      setSession((current) =>
        current
          ? {
              ...current,
              status: saved.status,
            }
          : current,
      );
      setHasUnsavedChanges(false);
      return saved;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save session");
      throw caught;
    } finally {
      setLoading(false);
    }
  }, [session]);

  const createReport = useCallback(async (userId?: string, outputFormat: ReportOutputFormat = "json") => {
    if (!session) return null;

    setLoading(true);
    setError(null);

    try {
      const generated = await generateReport({
        session_id: session.session_id,
        domain: session.domain,
        extraction: session.extraction,
        outputFormat,
        userId,
      });
      setReport(generated);
      return generated;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to generate report");
      throw caught;
    } finally {
      setLoading(false);
    }
  }, [session]);

  const clearSession = useCallback(() => {
    setSession(null);
    setReport(null);
    setError(null);
    setHasUnsavedChanges(false);
  }, []);

  const completionScore = useMemo(() => {
    if (!session) return 0;

    const total = Object.keys(session.extraction).length || 1;
    const complete = Object.values(session.extraction).filter((field) => !isEmptyValue(field.value)).length;
    return Math.round((complete / total) * 100);
  }, [session]);

  return {
    session,
    report,
    loading,
    error,
    revealSeed,
    hasUnsavedChanges,
    completionScore,
    processRecording,
    updateFieldValue,
    clarifyMissingField,
    persistSession,
    createReport,
    clearSession,
    startManualSession,
    setError,
  };
}
