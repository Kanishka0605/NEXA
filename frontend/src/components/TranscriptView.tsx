"use client";

import { SpeakerTurn } from "@/lib/types";

interface TranscriptViewProps {
  speakers: SpeakerTurn[];
}

function isProfessionalLabel(label: string): boolean {
  const normalized = label.toLowerCase();
  return normalized.includes("doctor") || normalized.includes("agent");
}

function languageTag(language?: string): string {
  if (!language) return "EN";
  const cleaned = language.split("-")[0].trim();
  return cleaned.slice(0, 2).toUpperCase() || "EN";
}

function toTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const minutes = String(Math.floor(clamped / 60)).padStart(2, "0");
  const sec = String(Math.floor(clamped % 60)).padStart(2, "0");
  return `${minutes}:${sec}`;
}

export function TranscriptView({ speakers }: TranscriptViewProps) {
  return (
    <section className="nexa-card h-[390px] overflow-y-auto p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Transcript</h2>
        <span className="text-xs text-slate-400">Speaker diarization</span>
      </div>

      {speakers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">
          Transcript will appear here after recording stops and processing finishes.
        </div>
      ) : (
        <div className="space-y-3">
          {speakers.map((turn, index) => {
            const professional = isProfessionalLabel(turn.speaker);

            return (
              <article
                key={`${turn.speaker}-${turn.start}-${index}`}
                className={`flex ${professional ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3 py-2 text-sm shadow-sm md:max-w-[78%] ${
                    professional
                      ? "bg-navy text-white"
                      : "border border-border bg-white text-navy"
                  } ${professional ? "" : "border-l-4 border-l-teal"}`}
                >
                  <div className="mb-1 flex items-center gap-2 text-[11px] font-medium opacity-85">
                    <span>{turn.speaker}</span>
                    <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px]">
                      {languageTag(turn.language)}
                    </span>
                    <span className="text-mono">
                      {toTime(turn.start)} - {toTime(turn.end)}
                    </span>
                  </div>
                  <p className="leading-relaxed">{turn.text}</p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
