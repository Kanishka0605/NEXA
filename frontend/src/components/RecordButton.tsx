"use client";

import { Loader2, Mic, Square } from "lucide-react";
import { motion } from "framer-motion";

interface RecordButtonProps {
  isRecording: boolean;
  isProcessing: boolean;
  elapsedLabel: string;
  levels: number[];
  onStart: () => void | Promise<void>;
  onStop: () => void | Promise<void>;
  disabled?: boolean;
}

export function RecordButton({
  isRecording,
  isProcessing,
  elapsedLabel,
  levels,
  onStart,
  onStop,
  disabled,
}: RecordButtonProps) {
  const clickable = !isProcessing && !disabled;

  return (
    <section className="nexa-card p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-navy">Conversation Recorder</h2>
          <p className="text-sm text-slate-500">
            Press record, have the conversation, then stop for AI extraction.
          </p>
        </div>

        <span className="text-mono rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
          {isRecording ? elapsedLabel : "Ready"}
        </span>
      </div>

      <div className="flex flex-col items-center gap-6">
        <div className="relative flex h-28 w-28 items-center justify-center">
          {!isProcessing && (
            <motion.span
              className={`absolute h-full w-full rounded-full ${
                isRecording ? "bg-danger/30" : "bg-teal/25"
              }`}
              animate={{ scale: isRecording ? [1, 1.2, 1] : [1, 1.12, 1] }}
              transition={{ duration: isRecording ? 0.9 : 1.4, repeat: Infinity, ease: "easeInOut" }}
            />
          )}

          <button
            type="button"
            disabled={!clickable}
            onClick={isRecording ? onStop : onStart}
            className={`relative z-10 flex h-20 w-20 items-center justify-center rounded-full border-2 text-white transition ${
              isProcessing
                ? "cursor-not-allowed border-navy bg-navy"
                : isRecording
                  ? "border-danger bg-danger hover:bg-[#cd3c3b]"
                  : "border-teal bg-teal hover:bg-[#168664]"
            }`}
            aria-label={isRecording ? "Stop recording" : "Start recording"}
          >
            {isProcessing ? (
              <Loader2 className="h-8 w-8 animate-spin" />
            ) : isRecording ? (
              <Square className="h-7 w-7 fill-white" />
            ) : (
              <Mic className="h-8 w-8" />
            )}
          </button>
        </div>

        <div className="h-14 w-full rounded-2xl bg-slate-50 px-3 py-2">
          <div className="flex h-full items-end gap-1">
            {levels.map((level, index) => {
              const pct = Math.max(8, Math.round(level * 100));
              const warm = isRecording && index > levels.length / 2;

              return (
                <span
                  key={`${index}-${pct}`}
                  className={`flex-1 rounded-sm transition-all duration-100 ${
                    warm ? "bg-gradient-to-t from-amber to-teal" : "bg-teal/80"
                  }`}
                  style={{ height: `${pct}%` }}
                />
              );
            })}
          </div>
        </div>

        <p className="text-sm font-medium text-slate-600">
          {isProcessing
            ? "Processing recording..."
            : isRecording
              ? "Recording in progress"
              : "Tap to start recording"}
        </p>
      </div>
    </section>
  );
}
