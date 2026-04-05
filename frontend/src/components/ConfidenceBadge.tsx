"use client";

import { useEffect, useMemo, useState } from "react";

interface ConfidenceBadgeProps {
  confidence: number;
}

function styleFor(confidence: number) {
  if (confidence > 0.85) {
    return {
      pill: "bg-teal-light text-teal",
      bar: "bg-teal",
      border: "border-teal/30",
      label: "HIGH",
    };
  }

  if (confidence >= 0.6) {
    return {
      pill: "bg-amber-light text-amber",
      bar: "bg-amber",
      border: "border-amber/40",
      label: "MED",
    };
  }

  return {
    pill: "bg-danger-light text-danger",
    bar: "bg-danger",
    border: "border-danger/50",
    label: "LOW",
  };
}

export function ConfidenceBadge({ confidence }: ConfidenceBadgeProps) {
  const clamped = Math.max(0, Math.min(1, confidence));
  const target = Math.round(clamped * 100);
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let frame: number | null = null;
    const start = performance.now();
    const duration = 420;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      setDisplay(Math.round(target * progress));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => {
      if (frame) cancelAnimationFrame(frame);
    };
  }, [target]);

  const styles = useMemo(() => styleFor(clamped), [clamped]);

  return (
    <div className={`w-[96px] rounded-xl border px-2 py-1 ${styles.border}`}>
      <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-slate-500">
        <span>{styles.label}</span>
        <span className="text-mono">{display}%</span>
      </div>

      <div className={`rounded-md px-2 py-1 text-center text-xs font-semibold ${styles.pill}`}>
        {display}%
      </div>

      <div className="mt-1.5 h-1.5 overflow-hidden rounded bg-slate-100">
        <div
          className={`h-full rounded ${styles.bar}`}
          style={{ width: `${display}%`, transition: "width 250ms ease" }}
        />
      </div>
    </div>
  );
}
