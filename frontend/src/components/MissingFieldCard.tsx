"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

import { toTitleCase } from "@/lib/types";

interface MissingFieldCardProps {
  missingFields: string[];
  nextQuestion: string;
  loading?: boolean;
  isSynthesizing?: boolean;
  isPlaying?: boolean;
  onReplayAudio?: () => void;
  onSubmit: (field: string, answer: string) => Promise<void> | void;
}

export function MissingFieldCard({
  missingFields,
  nextQuestion,
  loading,
  isSynthesizing,
  isPlaying,
  onReplayAudio,
  onSubmit,
}: MissingFieldCardProps) {
  const [selectedField, setSelectedField] = useState("");
  const [answer, setAnswer] = useState("");

  useEffect(() => {
    setSelectedField((current) => {
      if (current && missingFields.includes(current)) return current;
      return missingFields[0] ?? "";
    });
  }, [missingFields]);

  const disabled = !selectedField || !answer.trim() || !!loading;

  const questionText = useMemo(() => {
    if (nextQuestion.trim()) return nextQuestion;
    if (selectedField) return `Could you confirm the ${toTitleCase(selectedField)}?`;
    return "All key fields are available.";
  }, [nextQuestion, selectedField]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled) return;
    await onSubmit(selectedField, answer.trim());
    setAnswer("");
  };

  return (
    <section className="nexa-card p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Missing Information</h3>
        {nextQuestion && onReplayAudio && (
           <button 
             onClick={onReplayAudio}
             disabled={isSynthesizing}
             className="text-xs text-teal hover:underline disabled:opacity-50"
           >
             {isSynthesizing ? "Generating Audio..." : isPlaying ? "Playing..." : "Replay Audio"}
           </button>
        )}
      </div>
      <p className="mt-2 text-sm text-slate-700">{questionText}</p>

      <div className="mt-3 flex flex-wrap gap-2">
        {missingFields.length === 0 ? (
          <span className="rounded-full bg-teal-light px-3 py-1 text-xs font-medium text-teal">
            No missing fields
          </span>
        ) : (
          missingFields.map((field) => (
            <span
              key={field}
              className="rounded-full bg-danger-light px-3 py-1 text-xs font-medium text-danger"
            >
              {toTitleCase(field)}
            </span>
          ))
        )}
      </div>

      {missingFields.length > 0 && (
        <form className="mt-4 space-y-2" onSubmit={handleSubmit}>
          <select
            value={selectedField}
            onChange={(event) => setSelectedField(event.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal"
          >
            {missingFields.map((field) => (
              <option key={field} value={field}>
                {toTitleCase(field)}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <input
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              placeholder="Type doctor clarification..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal"
            />
            <button
              type="submit"
              disabled={disabled}
              className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1b2a39] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Updating" : "Apply"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
