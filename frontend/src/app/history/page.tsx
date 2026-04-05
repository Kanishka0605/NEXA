"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { HistoryTable } from "@/components/HistoryTable";
import { ReportModal } from "@/components/ReportModal";
import { TranscriptView } from "@/components/TranscriptView";
import { fetchHistory, fetchSession, generateReport } from "@/lib/api";
import {
  HistoryItem,
  ReportOutputFormat,
  ReportPayload,
  SessionPayload,
  isEmptyValue,
  toTitleCase,
} from "@/lib/types";
import { loadUserFromStorage } from "@/lib/user";

function renderValue(value: unknown): string {
  if (Array.isArray(value)) return value.join(", ") || "-";
  if (value === null || value === undefined) return "-";
  if (typeof value === "string") return value || "-";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export default function HistoryPage() {
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedSessions, setSelectedSessions] = useState<SessionPayload[]>([]);
  const [activeSession, setActiveSession] = useState<SessionPayload | null>(null);
  const [activeSessionLoading, setActiveSessionLoading] = useState(false);
  const [reportFormat, setReportFormat] = useState<ReportOutputFormat>("json");
  const [reportOpen, setReportOpen] = useState(false);
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [generatingSessionId, setGeneratingSessionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState("demo-user");

  useEffect(() => {
    const user = loadUserFromStorage();
    setUserId(user.id);
  }, []);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const sessions = await fetchHistory(userId, 200, true);
        setHistory(sessions);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Unable to load history");
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, [userId]);

  useEffect(() => {
    const run = async () => {
      if (selectedIds.length === 0) {
        setSelectedSessions([]);
        return;
      }

      const details = await Promise.all(selectedIds.map((sessionId) => fetchSession(sessionId, userId)));
      setSelectedSessions(details);
    };

    void run();
  }, [selectedIds, userId]);

  const chartData = useMemo(() => {
    const grouped = new Map<string, number>();

    history.forEach((item) => {
      const date = item.created_at ? new Date(item.created_at).toLocaleDateString() : "Unknown";
      grouped.set(date, (grouped.get(date) ?? 0) + 1);
    });

    return Array.from(grouped.entries()).map(([date, sessions]) => ({ date, sessions }));
  }, [history]);

  const toggleSelect = (sessionId: string) => {
    setSelectedIds((current) => {
      if (current.includes(sessionId)) {
        return current.filter((id) => id !== sessionId);
      }
      if (current.length === 2) {
        return [current[1], sessionId];
      }
      return [...current, sessionId];
    });
  };

  const openSessionReplay = async (sessionId: string) => {
    setError(null);
    setActiveSessionLoading(true);
    try {
      const session = await fetchSession(sessionId, userId);
      setActiveSession(session);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to open session");
    } finally {
      setActiveSessionLoading(false);
    }
  };

  const generateSessionReport = async (item: HistoryItem) => {
    setError(null);
    setGeneratingSessionId(item.session_id);

    try {
      const generated = await generateReport({
        session_id: item.session_id,
        domain: item.domain,
        outputFormat: reportFormat,
      });
      setReport(generated);
      setReportOpen(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to generate report for this session");
    } finally {
      setGeneratingSessionId(null);
    }
  };

  const comparisonRows = useMemo(() => {
    if (selectedSessions.length < 2) return [];

    const [left, right] = selectedSessions;
    const fields = Array.from(
      new Set([...Object.keys(left.extraction || {}), ...Object.keys(right.extraction || {})]),
    );

    return fields.map((field) => {
      const leftField = left.extraction[field] ?? { value: null, confidence: 0 };
      const rightField = right.extraction[field] ?? { value: null, confidence: 0 };
      return {
        field,
        leftValue: renderValue(leftField.value),
        leftConfidence: Math.round((leftField.confidence ?? 0) * 100),
        rightValue: renderValue(rightField.value),
        rightConfidence: Math.round((rightField.confidence ?? 0) * 100),
        changed:
          !isEmptyValue(leftField.value) || !isEmptyValue(rightField.value)
            ? renderValue(leftField.value) !== renderValue(rightField.value)
            : false,
      };
    });
  }, [selectedSessions]);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-5 md:px-8 md:py-8">
      {error && (
        <div className="rounded-xl border border-danger bg-danger-light px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      <section className="nexa-card p-4 md:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-semibold text-navy">Longitudinal Session Analytics</h1>
          <div className="flex flex-wrap items-center gap-3">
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
            <Link href="/conversations" className="text-sm font-medium text-teal hover:underline">
              Open dedicated conversation history
            </Link>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="4 4" stroke="#e2e8f0" />
              <XAxis dataKey="date" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip cursor={{ fill: "rgba(29, 158, 117, 0.08)" }} />
              <Bar dataKey="sessions" fill="#1d9e75" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {loading ? (
        <section className="nexa-card p-4 text-sm text-slate-600">Loading sessions...</section>
      ) : (
        <HistoryTable
          sessions={history}
          selectedIds={selectedIds}
          onToggleSelect={toggleSelect}
          onOpenSession={openSessionReplay}
          onGenerateReport={generateSessionReport}
          generatingSessionId={generatingSessionId}
        />
      )}

      <section className="nexa-card p-4 md:p-5">
        <h2 className="mb-1 text-base font-semibold text-navy">Session Replay</h2>
        <p className="mb-4 text-sm text-slate-500">
          Use View or click session ID to reopen old conversations, then generate report directly from the table.
        </p>

        {activeSessionLoading ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            Loading transcript...
          </div>
        ) : !activeSession ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
            No session selected yet.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="rounded-full bg-slate-100 px-2 py-1 text-mono text-slate-700">{activeSession.session_id}</span>
              <span className="rounded-full bg-slate-100 px-2 py-1 capitalize">{activeSession.domain}</span>
              <span className="rounded-full bg-slate-100 px-2 py-1">{activeSession.detected_language || "unknown"}</span>
            </div>

            <TranscriptView speakers={activeSession.speakers ?? []} />

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Raw Transcript</p>
                <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">{activeSession.raw_transcript || "-"}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">English Transcript</p>
                <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">{activeSession.english_transcript || "-"}</p>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="nexa-card p-4 md:p-5">
        <h2 className="mb-1 text-base font-semibold text-navy">Session Comparison</h2>
        <p className="mb-4 text-sm text-slate-500">
          Select any two sessions to compare changes across visits.
        </p>

        {selectedSessions.length < 2 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
            Select two sessions using checkboxes in the table above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-2 py-2">Field</th>
                  <th className="px-2 py-2">Visit A</th>
                  <th className="px-2 py-2">Confidence</th>
                  <th className="px-2 py-2">Visit B</th>
                  <th className="px-2 py-2">Confidence</th>
                </tr>
              </thead>
              <tbody>
                {comparisonRows.map((row) => (
                  <tr
                    key={row.field}
                    className={`border-b border-slate-100 ${row.changed ? "bg-amber-light/40" : ""}`}
                  >
                    <td className="px-2 py-2 font-medium text-slate-700">{toTitleCase(row.field)}</td>
                    <td className="px-2 py-2 text-slate-700">{row.leftValue}</td>
                    <td className="px-2 py-2 text-mono text-xs text-slate-500">{row.leftConfidence}%</td>
                    <td className="px-2 py-2 text-slate-700">{row.rightValue}</td>
                    <td className="px-2 py-2 text-mono text-xs text-slate-500">{row.rightConfidence}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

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
