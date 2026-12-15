"use client";

import type { Contact } from "@/lib/api";
import { FieldError } from "./QuestionField";
import { TextField } from "./TextField";

interface Props {
  contact: Contact;
  errors: Record<string, string>;
  onChange: <K extends keyof Contact>(key: K, value: Contact[K]) => void;
}

/** Contact Details step: the anonymity choice and, when not anonymous, the contact fields. */
export function ContactStep({ contact, errors, onChange }: Props) {
  return (
    <>
      <fieldset aria-describedby={errors.anonymous ? "anonymous-error" : undefined}>
        <legend className="text-base font-semibold text-navy-900">Request Anonymously</legend>
        <p className="mt-1 text-sm text-ink-soft">
          Choose Yes to leave out your contact details. Choose No if you want to be reachable about this request.
        </p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {[
            { label: "No", value: false, body: "Include my contact details" },
            { label: "Yes", value: true, body: "Do not include my details" },
          ].map((option) => {
            const checked = contact.anonymous === option.value;
            return (
              <label
                key={option.label}
                className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 ${checked ? "border-civic-600 bg-civic-50 ring-1 ring-civic-600" : "border-[#8794a3] bg-white hover:border-civic-600"}`}
              >
                <input
                  type="radio"
                  name="anonymous"
                  className="mt-1 h-4 w-4 accent-civic-600"
                  checked={checked}
                  onChange={() => onChange("anonymous", option.value)}
                />
                <span>
                  <span className="block font-semibold">{option.label}</span>
                  <span className="text-sm text-ink-soft">{option.body}</span>
                </span>
              </label>
            );
          })}
        </div>
        <FieldError id="anonymous-error">{errors.anonymous}</FieldError>
      </fieldset>

      {contact.anonymous === false && (
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField id="firstName" label="First Name" autoComplete="given-name" maxLength={80} value={contact.firstName} onChange={(v) => onChange("firstName", v)} error={errors.firstName} />
          <TextField id="lastName" label="Last Name" autoComplete="family-name" maxLength={80} value={contact.lastName} onChange={(v) => onChange("lastName", v)} error={errors.lastName} />
          <div className="sm:col-span-2">
            <TextField id="email" label="Email" type="email" autoComplete="email" maxLength={200} value={contact.email} onChange={(v) => onChange("email", v)} error={errors.email} />
          </div>
          <TextField id="phone" label="Phone Number" optional type="tel" autoComplete="tel" maxLength={30} value={contact.phone} onChange={(v) => onChange("phone", v)} error={errors.phone} />
          <TextField id="extension" label="Extension" optional maxLength={10} value={contact.extension} onChange={(v) => onChange("extension", v)} error={errors.extension} />
        </div>
      )}
    </>
  );
}
