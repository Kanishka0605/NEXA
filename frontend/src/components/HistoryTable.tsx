"use client";

import { useMemo, useState } from "react";

import { HistoryItem, isEmptyValue } from "@/lib/types";

interface HistoryTableProps {
  sessions: HistoryItem[];
  selectedIds: string[];
  onToggleSelect: (sessionId: string) => void;
  onOpenSession?: (sessionId: string) => void;
  onGenerateReport?: (session: HistoryItem) => void;
  generatingSessionId?: string | null;
}

function completionPercent(item: HistoryItem): number {
  const fields = Object.values(item.extraction || {});
  if (fields.length === 0) return 0;
  const complete = fields.filter((field) => !isEmptyValue(field.value)).length;
  return Math.round((complete / fields.length) * 100);
}

export function HistoryTable({
  sessions,
  selectedIds,
  onToggleSelect,
  onOpenSession,
  onGenerateReport,
  generatingSessionId,
}: HistoryTableProps) {
  const [query, setQuery] = useState("");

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

  return (
    <section className="nexa-card p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-navy">Session History</h2>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by session, domain, language..."
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal md:w-72"
        />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="px-2 py-2">Compare</th>
              <th className="px-2 py-2">Session ID</th>
              <th className="px-2 py-2">Domain</th>
              <th className="px-2 py-2">Language</th>
              <th className="px-2 py-2">Status</th>
              <th className="px-2 py-2">Completion</th>
              <th className="px-2 py-2">Created</th>
              <th className="px-2 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => {
              const selected = selectedIds.includes(item.session_id);
              return (
                <tr
                  key={item.session_id}
                  className="border-b border-slate-100 text-slate-700 hover:bg-slate-50"
                >
                  <td className="px-2 py-2">
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => onToggleSelect(item.session_id)}
                    />
                  </td>
                  <td className="px-2 py-2 font-mono text-xs">
                    <button
                      type="button"
                      className="text-left text-teal hover:underline"
                      onClick={() => onOpenSession?.(item.session_id)}
                    >
                      {item.session_id}
                    </button>
                  </td>
                  <td className="px-2 py-2 capitalize">{item.domain}</td>
                  <td className="px-2 py-2">{item.detected_language || "-"}</td>
                  <td className="px-2 py-2 capitalize">{item.status}</td>
                  <td className="px-2 py-2">
                    <div className="flex items-center gap-2">
                      <span className="text-mono text-xs">{completionPercent(item)}%</span>
                      <div className="h-1.5 w-20 rounded bg-slate-100">
                        <div
                          className="h-full rounded bg-teal"
                          style={{ width: `${completionPercent(item)}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-2 text-xs text-slate-500">
                    {item.created_at ? new Date(item.created_at).toLocaleString() : "-"}
                  </td>
                  <td className="px-2 py-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenSession?.(item.session_id)}
                        className="rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => onGenerateReport?.(item)}
                        disabled={generatingSessionId === item.session_id}
                        className="rounded border border-navy px-2 py-1 text-xs font-medium text-navy transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {generatingSessionId === item.session_id ? "Generating..." : "Generate report"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
