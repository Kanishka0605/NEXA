"use client";

import { ChangeEvent } from "react";
import { useMemo } from "react";
import { motion } from "framer-motion";

import { ConfidenceBadge } from "@/components/ConfidenceBadge";
import {
  Domain,
  ExtractionMap,
  FINANCE_FIELDS,
  HEALTHCARE_FIELDS,
  isEmptyValue,
  toTitleCase,
} from "@/lib/types";

const fieldVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: (index: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: index * 0.15, duration: 0.3, ease: "easeOut" },
  }),
};

const LONG_TEXT_FIELDS = new Set([
  "past_history",
  "clinical_observations",
  "treatment_advice",
  "reason_for_payment",
]);

const ARRAY_FIELDS = new Set([
  "symptoms",
  "current_medications",
  "risk_indicators",
]);

interface ExtractionFormProps {
  domain: Domain;
  extraction: ExtractionMap;
  revealSeed: number;
  onFieldChange: (field: string, value: unknown) => void;
}

function styleByConfidence(confidence: number, empty: boolean): {
  border: string;
  flashColor: string;
  baseBgClass: string;
  shouldFadeToWhite: boolean;
} {
  if (empty) {
    return {
      border: "border-danger border-dashed animate-lowConfidence",
      flashColor: "#FEF2F2",
      baseBgClass: "bg-danger-light/60",
      shouldFadeToWhite: false,
    };
  }

  if (confidence > 0.85) {
    return {
      border: "border-teal",
      flashColor: "#E1F5EE",
      baseBgClass: "bg-white",
      shouldFadeToWhite: true,
    };
  }

  if (confidence >= 0.6) {
    return {
      border: "border-amber",
      flashColor: "#FEF3C7",
      baseBgClass: "bg-amber-light/60",
      shouldFadeToWhite: false,
    };
  }

  return {
    border: "border-danger animate-lowConfidence",
    flashColor: "#FEF2F2",
    baseBgClass: "bg-danger-light/55",
    shouldFadeToWhite: false,
  };
}

function toInputString(value: unknown): string {
  if (Array.isArray(value)) return value.join(", ");
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  return String(value);
}

export function ExtractionForm({
  domain,
  extraction,
  revealSeed,
  onFieldChange,
}: ExtractionFormProps) {
  const fields = domain === "healthcare" ? HEALTHCARE_FIELDS : FINANCE_FIELDS;
  const orderedFields = useMemo(() => {
    return [...fields].sort((left, right) => {
      const leftMissing = isEmptyValue(extraction[left]?.value);
      const rightMissing = isEmptyValue(extraction[right]?.value);
      if (leftMissing === rightMissing) return 0;
      return leftMissing ? 1 : -1;
    });
  }, [fields, extraction]);

  const handleInput = (field: string, event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const raw = event.target.value;
    if (ARRAY_FIELDS.has(field)) {
      const values = raw
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      onFieldChange(field, values);
      return;
    }
    onFieldChange(field, raw);
  };

  return (
    <section className="nexa-card p-4 md:p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold text-navy">Structured Extraction</h2>
        <span className="text-xs text-slate-500">Human editable (missing fields listed last)</span>
      </div>

      <div className="space-y-3">
        {orderedFields.map((field, index) => {
          const item = extraction[field] ?? { value: null, confidence: 0 };
          const confidence = Math.max(0, Math.min(1, item.confidence ?? 0));
          const empty = isEmptyValue(item.value);
          const styles = styleByConfidence(confidence, empty);
          const fieldValue = toInputString(item.value);
          const placeholder = empty
            ? confidence < 0.6
              ? "Needs review"
              : "Not mentioned"
            : "";

          return (
            <motion.article
              key={`${field}-${revealSeed}`}
              custom={index}
              variants={fieldVariants}
              initial="hidden"
              animate="visible"
            >
              <motion.div
                initial={{ backgroundColor: styles.flashColor }}
                animate={{ backgroundColor: styles.shouldFadeToWhite ? "#FFFFFF" : styles.flashColor }}
                transition={{ delay: index * 0.15, duration: 0.6 }}
                className={`rounded-xl border p-3 ${styles.border} ${styles.baseBgClass}`}
              >
                <div className="mb-2 flex items-center justify-between gap-3">
                  <label className="text-sm font-medium text-slate-700" htmlFor={field}>
                    {toTitleCase(field)}
                  </label>
                  <ConfidenceBadge confidence={confidence} />
                </div>

                {LONG_TEXT_FIELDS.has(field) ? (
                  <textarea
                    id={field}
                    rows={3}
                    value={fieldValue}
                    onChange={(event) => handleInput(field, event)}
                    placeholder={placeholder}
                    className={`w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-teal focus:ring-2 focus:ring-teal/20 ${
                      confidence < 0.6 && !empty ? "bg-danger-light/35" : ""
                    }`}
                  />
                ) : (
                  <input
                    id={field}
                    value={fieldValue}
                    onChange={(event) => handleInput(field, event)}
                    placeholder={placeholder}
                    className={`w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-teal focus:ring-2 focus:ring-teal/20 ${
                      confidence < 0.6 && !empty ? "bg-danger-light/35" : ""
                    }`}
                  />
                )}
              </motion.div>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}
