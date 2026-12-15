"use client";

import type { Answer, Question } from "@/lib/api";

export const inputClass =
  "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-200";

interface Props {
  question: Question;
  value: Answer | undefined;
  error?: string;
  onChange: (value: Answer) => void;
}

/** Renders one question from the form definition according to its type. */
export function QuestionField({ question: q, value, error, onChange }: Props) {
  const text = typeof value === "string" ? value : "";
  const selected = Array.isArray(value) ? value : [];
  const label = (
    <>
      {q.label}
      {!q.required && <span className="font-normal text-slate-500"> (optional)</span>}
    </>
  );
  const footer = (
    <>
      {q.helpText && <span className="mt-1 block text-xs font-normal text-slate-500">{q.helpText}</span>}
      {q.note && <span className="mt-1 block text-xs font-normal text-slate-500">{q.note}</span>}
      {error && <span className="mt-1 block text-sm font-normal text-red-600">{error}</span>}
    </>
  );

  if (q.type === "multiselect") {
    return (
      <fieldset className="text-sm">
        <legend className="font-medium">{label}</legend>
        <div className="mt-1 grid max-h-56 gap-x-4 gap-y-1 overflow-y-auto rounded-md border border-slate-300 bg-white p-3 sm:grid-cols-2">
          {q.options.map((option) => (
            <label key={option} className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={selected.includes(option)}
                onChange={(e) =>
                  onChange(e.target.checked ? [...selected, option] : selected.filter((item) => item !== option))
                }
              />
              {option}
            </label>
          ))}
        </div>
        {footer}
      </fieldset>
    );
  }

  return (
    <label className="block text-sm font-medium">
      {label}
      {q.type === "select" ? (
        <select className={inputClass} value={text} onChange={(e) => onChange(e.target.value)}>
          <option value="">Select…</option>
          {q.options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      ) : q.type === "number" ? (
        <input
          className={inputClass}
          type="number"
          inputMode="numeric"
          min={q.min ?? 1}
          max={q.max ?? undefined}
          value={text}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : q.maxLength !== null && q.maxLength > 100 ? (
        <textarea
          className={inputClass}
          rows={3}
          maxLength={q.maxLength}
          placeholder={q.placeholder ?? undefined}
          value={text}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          className={inputClass}
          type={q.type === "phone" ? "tel" : "text"}
          maxLength={q.maxLength ?? undefined}
          placeholder={q.placeholder ?? undefined}
          value={text}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {footer}
    </label>
  );
}
