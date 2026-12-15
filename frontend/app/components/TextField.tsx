"use client";

import { FieldError, OptionalTag } from "./QuestionField";

export function TextField(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  optional?: boolean;
  type?: string;
  autoComplete?: string;
  maxLength?: number;
  hint?: string;
}) {
  const errorId = `${props.id}-error`;
  const hintId = `${props.id}-hint`;
  return (
    <div>
      <label htmlFor={props.id} className="block text-base font-semibold text-navy-900">
        {props.label}
        {props.optional && <OptionalTag />}
      </label>
      {props.hint && (
        <p id={hintId} className="mt-1 text-sm text-ink-soft">
          {props.hint}
        </p>
      )}
      <input
        id={props.id}
        className="field-input mt-2"
        type={props.type ?? "text"}
        autoComplete={props.autoComplete}
        maxLength={props.maxLength}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={[props.hint && hintId, props.error && errorId].filter(Boolean).join(" ") || undefined}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      />
      <FieldError id={errorId}>{props.error}</FieldError>
    </div>
  );
}
