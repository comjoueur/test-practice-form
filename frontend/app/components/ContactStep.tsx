"use client";

import { useEffect, useRef } from "react";
import type { Contact } from "@/lib/api";
import { FieldError } from "./QuestionField";
import { TextField } from "./TextField";

interface Props {
  contact: Contact;
  errors: Record<string, string>;
  onChange: <K extends keyof Contact>(key: K, value: Contact[K]) => void;
}

const DETAILS_ID = "contact-details-fields";

const CHOICES = [
  { label: "Yes", value: true, body: "Submit without my name or contact details." },
  { label: "No", value: false, body: "Add my name and email so the City can reach me about this request." },
];

/**
 * Contact Details step. The request is anonymous unless the user says otherwise, so the
 * contact fields start hidden; answering "No" to Request Anonymously reveals them.
 */
export function ContactStep({ contact, errors, onChange }: Props) {
  const showDetails = contact.anonymous === false;
  // Set only when the user picks "No" here, so returning to this step from Review
  // with the fields already open does not steal focus.
  const focusOnReveal = useRef(false);

  useEffect(() => {
    if (!showDetails || !focusOnReveal.current) return;
    focusOnReveal.current = false;
    document.getElementById("firstName")?.focus();
  }, [showDetails]);

  function choose(anonymous: boolean) {
    focusOnReveal.current = !anonymous;
    // Typed values stay in state so switching to Yes and back does not lose them;
    // ReportForm leaves them out of an anonymous submission.
    onChange("anonymous", anonymous);
  }

  return (
    <>
      <fieldset aria-describedby={["anonymous-hint", errors.anonymous && "anonymous-error"].filter(Boolean).join(" ")}>
        <legend className="text-base font-semibold text-navy-900">Request Anonymously</legend>
        <p id="anonymous-hint" className="mt-1 text-sm text-ink-soft">
          Your request is anonymous unless you choose No. Choose No to enter your contact details.
        </p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {CHOICES.map((option) => {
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
                  // Native radio semantics carry the state (aria-expanded is not allowed on radios);
                  // "No" also points at the region it reveals.
                  aria-controls={option.value ? undefined : DETAILS_ID}
                  onChange={() => choose(option.value)}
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

      {/* Always in the DOM so aria-controls has a target; `hidden` keeps the fields out of the tab order. */}
      <div id={DETAILS_ID} role="group" aria-labelledby={`${DETAILS_ID}-title`} hidden={!showDetails}>
        <h3 id={`${DETAILS_ID}-title`} className="text-base font-semibold text-navy-900">
          Your contact details
        </h3>
        <p className="mt-1 text-sm text-ink-soft">
          First name, last name and email are required. To stay anonymous instead, choose Yes above; what you typed is
          kept but not sent.
        </p>
        {showDetails && (
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <TextField id="firstName" label="First Name" autoComplete="given-name" maxLength={80} value={contact.firstName} onChange={(v) => onChange("firstName", v)} error={errors.firstName} />
            <TextField id="lastName" label="Last Name" autoComplete="family-name" maxLength={80} value={contact.lastName} onChange={(v) => onChange("lastName", v)} error={errors.lastName} />
            <div className="sm:col-span-2">
              <TextField id="email" label="Email" type="email" autoComplete="email" maxLength={200} value={contact.email} onChange={(v) => onChange("email", v)} error={errors.email} />
            </div>
            <TextField id="phone" label="Phone Number" optional type="tel" autoComplete="tel" maxLength={30} value={contact.phone} onChange={(v) => onChange("phone", v)} error={errors.phone} />
            <TextField id="extension" label="Extension" optional maxLength={10} value={contact.extension} onChange={(v) => onChange("extension", v)} error={errors.extension} />
          </div>
        )}
      </div>
    </>
  );
}
