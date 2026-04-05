"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FileEdit, FileText, Save, Sparkles } from "lucide-react";

import { DomainSwitcher } from "@/components/DomainSwitcher";
import { ExtractionForm } from "@/components/ExtractionForm";
import { MissingFieldCard } from "@/components/MissingFieldCard";
import { RecordButton } from "@/components/RecordButton";
import { ReportModal } from "@/components/ReportModal";
import { TranscriptView } from "@/components/TranscriptView";
import { useRecorder } from "@/hooks/useRecorder";
import { useSession } from "@/hooks/useSession";
import { useTTS } from "@/hooks/useTTS";
import { fetchHistory } from "@/lib/api";
import { Domain, HistoryItem, ReportOutputFormat } from "@/lib/types";
import { AppUser, loadUserFromStorage } from "@/lib/user";

const LANGUAGE_OPTIONS = [
  { value: "unknown", label: "Auto Detect" },
  { value: "en-IN", label: "English" },
  { value: "hi-IN", label: "Hindi" },
  { value: "kn-IN", label: "Kannada" },
  { value: "ta-IN", label: "Tamil" },
  { value: "te-IN", label: "Telugu" },
  { value: "ml-IN", label: "Malayalam" },
  { value: "mr-IN", label: "Marathi" },
  { value: "bn-IN", label: "Bengali" },
  { value: "gu-IN", label: "Gujarati" },
  { value: "pa-IN", label: "Punjabi" },
];

export default function HomePage() {
  const [domain, setDomain] = useState<Domain>("healthcare");
  const [language, setLanguage] = useState("unknown");
  const [user, setUser] = useState<AppUser>({ id: "demo-user", name: "Demo User" });
  const [reportOpen, setReportOpen] = useState(false);
  const [reportFormat, setReportFormat] = useState<ReportOutputFormat>("json");
  const [recentHistory, setRecentHistory] = useState<HistoryItem[]>([]);
  const [isTranscribing, setIsTranscribing] = useState(false);

  const {
    isRecording,
    elapsedLabel,
    levels,
    error: recorderError,
    startRecording,
    stopRecording,
  } = useRecorder();
  
  const { playTTS, isPlaying: isTTSPlaying, isSynthesizing: isTTSSynthesizing } = useTTS();

  const {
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
  } = useSession();

  useEffect(() => {
    setUser(loadUserFromStorage());
  }, []);

  useEffect(() => {
    const loadHistory = async () => {
      try {
        const sessions = await fetchHistory(user.id, 8);
        setRecentHistory(sessions);
      } catch {
        setRecentHistory([]);
      }
    };

    void loadHistory();
  }, [user.id]);
  
  useEffect(() => {
    if (session?.next_question && !isTranscribing) {
       // Autoplay next_question when session updates and transcription is done
       playTTS(session.next_question, session.detected_language);
    }
  }, [session?.next_question, session?.detected_language, isTranscribing, playTTS]);

  const handleRecordAction = async () => {
    if (!isRecording) {
      await startRecording();
      return;
    }

    const blob = await stopRecording();
    if (!blob) return;

    setIsTranscribing(true);
    try {
      await processRecording({
        blob,
        domain,
        language,
        userId: user.id,
      });
    } catch (caught) {
      console.error("Record pipeline failed", caught);
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleSave = async () => {
    try {
      await persistSession(user.id);
      const sessions = await fetchHistory(user.id, 8);
      setRecentHistory(sessions);
    } catch (caught) {
      console.error("Save session failed", caught);
    }
  };

  const handleGenerateReport = async () => {
    try {
      const result = await createReport(user.id, reportFormat);
      if (result) setReportOpen(true);
    } catch (caught) {
      console.error("Generate report failed", caught);
    }
  };

  const handleManualEntry = () => {
    startManualSession(domain, language || "manual");
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-5 md:px-8 md:py-8">
      <section className="nexa-card flex flex-wrap items-center justify-between gap-4 px-4 py-3 md:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <DomainSwitcher domain={domain} onChange={setDomain} />

          <select
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
            className="rounded-xl border border-border bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-teal"
          >
            {LANGUAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-full bg-teal-light px-3 py-1 text-xs font-semibold text-teal">
            Completion {completionScore}%
          </div>
        </div>
      </section>

      {(error || recorderError) && (
        <div className="rounded-xl border border-danger bg-danger-light px-4 py-3 text-sm text-danger">
          {error || recorderError}
        </div>
      )}

      {session && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            hasUnsavedChanges
              ? "border-amber bg-amber-light text-slate-700"
              : "border-teal bg-teal-light text-slate-700"
          }`}
        >
          {session.raw_transcript
            ? hasUnsavedChanges
              ? "Transcript analyzed. Review and edit any field, then click Save Final Session."
              : "Session saved. You can still edit fields and save again if needed."
            : hasUnsavedChanges
              ? "Manual entry mode. Type anything in fields and click Save Final Session to store it."
              : "Manual session saved. You can continue editing and save again."}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-4">
          <RecordButton
            isRecording={isRecording}
            isProcessing={isTranscribing}
            elapsedLabel={elapsedLabel}
            levels={levels}
            onStart={handleRecordAction}
            onStop={handleRecordAction}
          />

          <TranscriptView speakers={session?.speakers ?? []} />

          <section className="nexa-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Recent Sessions</h3>
              <Link href="/history" className="text-xs font-medium text-teal hover:underline">
                View all
              </Link>
            </div>
            <div className="space-y-2">
              {recentHistory.length === 0 ? (
                <p className="text-sm text-slate-500">No sessions yet.</p>
              ) : (
                recentHistory.map((item) => (
                  <div
                    key={item.session_id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    <p className="text-mono text-xs text-slate-700">{item.session_id.slice(0, 18)}...</p>
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-xs capitalize text-slate-600">
                      {item.domain}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <ExtractionForm
            domain={domain}
            extraction={session?.extraction ?? {}}
            revealSeed={revealSeed}
            onFieldChange={(field, value) => updateFieldValue(field, value, domain, language)}
          />

          <MissingFieldCard
            missingFields={session?.missing_fields ?? []}
            nextQuestion={session?.next_question ?? ""}
            loading={loading}
            isSynthesizing={isTTSSynthesizing}
            isPlaying={isTTSPlaying}
            onReplayAudio={() => {
              if (session?.next_question) {
                playTTS(session.next_question, session.detected_language);
              }
            }}
            onSubmit={(field, answer) => clarifyMissingField(field, answer, user.id)}
          />

          <section className="nexa-card flex flex-wrap items-center gap-2 p-4">
            <button
              type="button"
              disabled={loading}
              onClick={handleManualEntry}
              className="inline-flex items-center gap-2 rounded-lg border border-teal px-4 py-2 text-sm font-medium text-teal transition hover:bg-teal-light disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileEdit className="h-4 w-4" />
              Manual Entry
            </button>

            <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700">
              Report format
              <select
                value={reportFormat}
                onChange={(event) => setReportFormat(event.target.value as ReportOutputFormat)}
                className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 outline-none focus:border-teal"
              >
                <option value="json">JSON</option>
                <option value="csv">CSV</option>
              </select>
            </label>

            <button
              type="button"
              disabled={!session || loading}
              onClick={handleSave}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              Save Final Session
            </button>

            <button
              type="button"
              disabled={!session || loading}
              onClick={handleGenerateReport}
              className="inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1b2a39] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              Generate Report
            </button>

            <button
              type="button"
              disabled={!session || loading}
              onClick={clearSession}
              className="inline-flex items-center gap-2 rounded-lg border border-danger px-4 py-2 text-sm font-medium text-danger transition hover:bg-danger-light disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileText className="h-4 w-4" />
              New Session
            </button>
          </section>
        </div>
      </div>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        reportType={report?.report_type ?? "Report"}
        reportText={report?.report_text ?? ""}
        outputFormat={report?.output_format ?? reportFormat}
        reportJson={report?.report_json ?? null}
        reportCsv={report?.report_csv ?? null}
      />
    </div>
  );
}
