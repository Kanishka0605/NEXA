"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";

interface ReportModalProps {
  open: boolean;
  reportType: string;
  reportText: string;
  outputFormat?: "json" | "csv";
  reportJson?: Record<string, unknown> | null;
  reportCsv?: string | null;
  onClose: () => void;
}

export function ReportModal({
  open,
  reportType,
  reportText,
  outputFormat = "json",
  reportJson,
  reportCsv,
  onClose,
}: ReportModalProps) {
  const [copied, setCopied] = useState(false);

  const formattedPayload =
    outputFormat === "csv"
      ? reportCsv || ""
      : JSON.stringify(reportJson || { report_type: reportType, report_text: reportText }, null, 2);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(formattedPayload || reportText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const handleDownload = () => {
    const extension = outputFormat === "csv" ? "csv" : "json";
    const contentType = outputFormat === "csv" ? "text/csv;charset=utf-8" : "application/json;charset=utf-8";
    const content = formattedPayload || reportText;

    const blob = new Blob([content], { type: contentType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `report.${extension}`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 px-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="nexa-card w-full max-w-2xl p-5"
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.18 }}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-navy">{reportType}</h3>
                <p className="text-sm text-slate-500">AI generated summary for this session</p>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="rounded-md p-1 text-slate-500 transition hover:bg-slate-100"
                aria-label="Close report modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[30vh] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">
              {reportText || "No report generated."}
            </div>

            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Structured output ({outputFormat.toUpperCase()})
              </p>
              <pre className="max-h-[28vh] overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                {formattedPayload || "No structured payload available."}
              </pre>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={handleDownload}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                Download {outputFormat.toUpperCase()}
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                {copied ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1b2a39]"
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
