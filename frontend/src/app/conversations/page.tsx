"use client";

import { useEffect, useMemo, useState } from "react";

import { ReportModal } from "@/components/ReportModal";
import { TranscriptView } from "@/components/TranscriptView";
import { fetchHistory, fetchSession, generateReport } from "@/lib/api";
import { HistoryItem, ReportOutputFormat, ReportPayload, SessionPayload } from "@/lib/types";
import { loadUserFromStorage } from "@/lib/user";

export default function ConversationsPage() {
  const [userId, setUserId] = useState("demo-user");
  const [sessions, setSessions] = useState<HistoryItem[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<SessionPayload | null>(null);
  const [activeLoading, setActiveLoading] = useState(false);
  const [reportFormat, setReportFormat] = useState<ReportOutputFormat>("json");
  const [reportOpen, setReportOpen] = useState(false);
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  useEffect(() => {
    const user = loadUserFromStorage();
    setUserId(user.id);
  }, []);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);

      try {
        const history = await fetchHistory(userId, 200, true);
        setSessions(history);

        if (history.length > 0) {
          const latest = await fetchSession(history[0].session_id, userId);
          setActiveSession(latest);
        } else {
          setActiveSession(null);
        }
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Unable to load conversation history");
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, [userId]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return sessions;

    return sessions.filter((item) => {
      return (
        item.session_id.toLowerCase().includes(needle) ||
        item.domain.toLowerCase().includes(needle) ||
        (item.detected_language || "").toLowerCase().includes(needle)
      );
    });
  }, [query, sessions]);

  const openSession = async (sessionId: string) => {
    setActiveLoading(true);
    setError(null);

    try {
      const payload = await fetchSession(sessionId, userId);
      setActiveSession(payload);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load selected session");
    } finally {
      setActiveLoading(false);
    }
  };

  const generateActiveSessionReport = async () => {
    if (!activeSession) return;

    setReportLoading(true);
    setError(null);

    try {
      const generated = await generateReport({
        session_id: activeSession.session_id,
        domain: activeSession.domain,
        outputFormat: reportFormat,
      });
      setReport(generated);
      setReportOpen(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to generate report for selected conversation");
    } finally {
      setReportLoading(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-5 md:px-8 md:py-8">
      {error && (
        <div className="rounded-xl border border-danger bg-danger-light px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      <section className="nexa-card p-4 md:p-5">
        <h1 className="mb-1 text-xl font-semibold text-navy">Conversation History</h1>
        <p className="mb-4 text-sm text-slate-500">
          Open any old session to read transcript text and generate report.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search session id, domain, language"
            className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal"
          />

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
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <section className="nexa-card p-3 md:p-4">
          <h2 className="mb-3 text-base font-semibold text-navy">Sessions</h2>

          {loading ? (
            <p className="text-sm text-slate-600">Loading sessions...</p>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-slate-600">No sessions found.</p>
          ) : (
            <div className="max-h-[70vh] space-y-2 overflow-y-auto pr-1">
              {filtered.map((item) => {
                const selected = activeSession?.session_id === item.session_id;
                return (
                  <button
                    key={item.session_id}
                    type="button"
                    onClick={() => void openSession(item.session_id)}
                    className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                      selected
                        ? "border-teal bg-teal-light"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <p className="text-mono text-xs text-slate-700">{item.session_id}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 capitalize">{item.domain}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5">{item.detected_language || "-"}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 capitalize">{item.status}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {item.created_at ? new Date(item.created_at).toLocaleString() : "-"}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="nexa-card p-4 md:p-5">
          <h2 className="mb-3 text-base font-semibold text-navy">Conversation Detail</h2>

          {activeLoading ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              Loading conversation...
            </div>
          ) : !activeSession ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
              Select a session on the left to view transcript text.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="rounded-full bg-slate-100 px-2 py-1 text-mono text-slate-700">
                  {activeSession.session_id}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-1 capitalize">{activeSession.domain}</span>
                <span className="rounded-full bg-slate-100 px-2 py-1">{activeSession.detected_language || "unknown"}</span>
                <button
                  type="button"
                  onClick={() => void generateActiveSessionReport()}
                  disabled={reportLoading}
                  className="rounded border border-navy px-2 py-1 text-xs font-medium text-navy transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {reportLoading ? "Generating report..." : "Generate report for this conversation"}
                </button>
              </div>

              <TranscriptView speakers={activeSession.speakers ?? []} />

              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Raw Transcript
                  </p>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {activeSession.raw_transcript || "-"}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    English Transcript
                  </p>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {activeSession.english_transcript || "-"}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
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
