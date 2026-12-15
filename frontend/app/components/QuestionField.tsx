"use client";

import { useState } from "react";
import type { Answer, Question } from "@/lib/api";

interface Props {
  question: Question;
  value: Answer | undefined;
  error?: string;
  onChange: (value: Answer) => void;
}

export function FieldError({ id, children }: { id?: string; children?: string }) {
  if (!children) return null;
  return (
    <p id={id} className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-flag-red">
      <span aria-hidden="true">⚠</span>
      {children}
    </p>
  );
}

export function OptionalTag() {
  return <span className="ml-1 text-sm font-normal text-ink-soft">(optional)</span>;
}

/** Renders one question from the form definition according to its type. */
export function QuestionField({ question: q, value, error, onChange }: Props) {
  const [filter, setFilter] = useState("");
  const text = typeof value === "string" ? value : "";
  const selected = Array.isArray(value) ? value : [];
  const inputId = `field-${q.id}`;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const hint = [q.helpText, q.note].filter(Boolean).join(" ");
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined;
  const labelText = (
    <>
      {q.label}
      {!q.required && <OptionalTag />}
    </>
  );
  const hintNode = hint ? (
    <p id={hintId} className="mt-1 text-sm text-ink-soft">
      {hint}
    </p>
  ) : null;

  if (q.type === "multiselect") {
    const matches = q.options.filter((option) => option.toLowerCase().includes(filter.trim().toLowerCase()));
    return (
      <fieldset aria-describedby={describedBy}>
        <legend className="text-base font-semibold text-navy-900">{labelText}</legend>
        {hintNode}
        <div className={`mt-2 rounded-md border bg-white ${error ? "border-flag-red" : "border-[#8794a3]"}`}>
          {q.options.length > 8 && (
            <div className="border-b border-sand-200 p-2">
              <label className="sr-only" htmlFor={`${inputId}-filter`}>
                Filter options for {q.label}
              </label>
              <input
                id={`${inputId}-filter`}
                type="search"
                className="field-input"
                placeholder="Type to filter…"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </div>
          )}
          <div className="grid max-h-64 gap-x-4 overflow-y-auto p-2 sm:grid-cols-2">
            {matches.map((option) => {
              const checked = selected.includes(option);
              return (
                <label
                  key={option}
                  className={`flex cursor-pointer items-start gap-2.5 rounded px-2 py-2 text-sm ${checked ? "bg-civic-50 font-semibold" : "hover:bg-sand-100"}`}
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-civic-600"
                    checked={checked}
                    onChange={(e) =>
                      onChange(e.target.checked ? [...selected, option] : selected.filter((item) => item !== option))
                    }
                  />
                  {option}
                </label>
              );
            })}
            {matches.length === 0 && <p className="px-2 py-2 text-sm text-ink-soft">No options match.</p>}
          </div>
        </div>
        <p className="mt-1.5 text-sm text-ink-soft" aria-live="polite">
          {selected.length === 0 ? "Nothing selected yet." : `${selected.length} selected: ${selected.join(", ")}`}
        </p>
        <FieldError id={errorId}>{error}</FieldError>
      </fieldset>
    );
  }

  if (q.type === "number") {
    const min = q.min ?? 1;
    const max = q.max ?? 999;
    const current = Number(text);
    const step = (delta: number) => {
      const base = Number.isInteger(current) && text !== "" ? current : min - 1;
      onChange(String(Math.min(max, Math.max(min, base + delta))));
    };
    const stepButton =
      "flex h-11 w-11 items-center justify-center border border-[#8794a3] bg-sand-100 text-xl font-bold text-navy-900 hover:bg-sand-200 disabled:opacity-40";
    return (
      <div>
        <label htmlFor={inputId} className="block text-base font-semibold text-navy-900">
          {labelText}
        </label>
        {hintNode}
        <div className="mt-2 flex">
          <button type="button" className={`${stepButton} rounded-l-md`} aria-label={`Decrease ${q.label}`} disabled={text !== "" && current <= min} onClick={() => step(-1)}>
            −
          </button>
          <input
            id={inputId}
            className="field-input w-24 rounded-none border-x-0 text-center"
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            value={text}
            onChange={(e) => onChange(e.target.value)}
          />
          <button type="button" className={`${stepButton} rounded-r-md`} aria-label={`Increase ${q.label}`} disabled={current >= max} onClick={() => step(1)}>
            +
          </button>
        </div>
        <FieldError id={errorId}>{error}</FieldError>
      </div>
    );
  }

  const shared = {
    id: inputId,
    "aria-invalid": error ? (true as const) : undefined,
    "aria-describedby": describedBy,
  };
  const long = q.type === "text" && q.maxLength !== null && q.maxLength > 100;

  return (
    <div>
      <label htmlFor={inputId} className="block text-base font-semibold text-navy-900">
        {labelText}
      </label>
      {hintNode}
      <div className="mt-2">
        {q.type === "select" ? (
          <select {...shared} className="field-input" value={text} onChange={(e) => onChange(e.target.value)}>
            <option value="">Select an option</option>
            {q.options.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        ) : long ? (
          <textarea
            {...shared}
            className="field-input"
            rows={4}
            maxLength={q.maxLength ?? undefined}
            placeholder={q.placeholder ?? undefined}
            value={text}
            onChange={(e) => onChange(e.target.value)}
          />
        ) : (
          <input
            {...shared}
            className="field-input"
            type={q.type === "phone" ? "tel" : "text"}
            autoComplete={q.type === "phone" ? "tel" : "off"}
            maxLength={q.maxLength ?? undefined}
            placeholder={q.placeholder ?? undefined}
            value={text}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
      </div>
      {long && q.maxLength !== null && (
        <p className="mt-1 text-right text-xs text-ink-soft">
          {text.length} / {q.maxLength}
        </p>
      )}
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
}
