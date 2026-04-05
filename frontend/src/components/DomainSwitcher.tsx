"use client";

import { Domain } from "@/lib/types";

interface DomainSwitcherProps {
  domain: Domain;
  onChange: (domain: Domain) => void;
}

export function DomainSwitcher({ domain, onChange }: DomainSwitcherProps) {
  const options: Domain[] = ["healthcare", "finance"];

  return (
    <div className="nexa-card inline-flex p-1">
      {options.map((option) => {
        const active = domain === option;

        return (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            className={`rounded-xl px-4 py-2 text-sm font-medium capitalize transition ${
              active
                ? "bg-teal text-white shadow"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
