"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";
import {
  type AddressCandidate,
  type Answer,
  type Answers,
  ApiError,
  type Contact,
  type FormDefinition,
  type SimilarRequests,
  getForm,
  getSimilarRequests,
  searchAddresses,
  submitReport,
  visibleQuestions,
} from "@/lib/api";
import { QuestionField, inputClass } from "./QuestionField";

/** Step names as the original form config uses them. */
const TYPE = "Request Type";
const CONTACT = "Contact Details";
const DETAILS = "Request Details";
const SIMILAR = "Review Similar Request";
const REVIEW = "Review & Submit";
const FALLBACK_STEPS = [TYPE, CONTACT, DETAILS, SIMILAR, REVIEW];
const EMPTY_CONTACT: Contact = { anonymous: null, firstName: "", lastName: "", email: "", phone: "", extension: "" };
const CONTACT_FIELDS = ["anonymous", "firstName", "lastName", "email", "phone", "extension"];

const primaryButton =
  "rounded-md bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60";
const secondaryButton =
  "rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-60";

function isEmpty(value: Answer | undefined): boolean {
  return value === undefined || value.length === 0;
}

function ErrorText({ children }: { children?: string }) {
  return children ? <span className="mt-1 block text-sm font-normal text-red-600">{children}</span> : null;
}

export function ReportForm() {
  const [form, setForm] = useState<FormDefinition | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState(CONTACT);
  const [similarSkipped, setSimilarSkipped] = useState(false);
  const [checkingSimilar, setCheckingSimilar] = useState(false);
  const [contact, setContact] = useState<Contact>(EMPTY_CONTACT);
  const [addressQuery, setAddressQuery] = useState("");
  const [candidates, setCandidates] = useState<AddressCandidate[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [location, setLocation] = useState<AddressCandidate | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [similar, setSimilar] = useState<SimilarRequests | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reportId, setReportId] = useState<number | null>(null);

  useEffect(() => {
    getForm()
      .then(setForm)
      .catch((error: unknown) => setLoadError(error instanceof ApiError ? error.message : "Could not load the form."));
  }, []);

  const shown = useMemo(
    () => (form ? visibleQuestions(form, answers).filter((q) => !q.hidden) : []),
    [form, answers],
  );

  function setContactField<K extends keyof Contact>(key: K, value: Contact[K]) {
    setContact((current) => ({ ...current, [key]: value }));
  }

  async function onSearchAddress() {
    setErrors((current) => ({ ...current, address: "" }));
    setSearching(true);
    setCandidates(null);
    setLocation(null);
    try {
      const found = await searchAddresses(addressQuery.trim());
      setCandidates(found);
      if (found.length === 1) setLocation(found[0]);
    } catch (error) {
      setErrors((current) => ({
        ...current,
        address: error instanceof ApiError ? (error.fields.address ?? error.message) : "Address search failed.",
      }));
    } finally {
      setSearching(false);
    }
  }

  function validateStep(): Record<string, string> {
    const found: Record<string, string> = {};
    if (step === CONTACT) {
      if (contact.anonymous === null) found.anonymous = "Choose Yes or No.";
      if (contact.anonymous === false) {
        if (!contact.firstName.trim()) found.firstName = "First name is required.";
        if (!contact.lastName.trim()) found.lastName = "Last name is required.";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email.trim())) found.email = "Enter a valid email address.";
      }
    }
    if (step === DETAILS) {
      if (!location) found.address = "Search for the address and choose a match.";
      for (const q of shown) {
        const value = answers[q.id];
        if (isEmpty(value)) {
          if (q.required) found[q.id] = "This question is required.";
        } else if (q.type === "number") {
          const n = Number(value);
          const min = q.min ?? 1;
          const max = q.max ?? Number.MAX_SAFE_INTEGER;
          if (!Number.isInteger(n) || n < min || n > max) found[q.id] = `Enter a whole number from ${min} to ${max}.`;
        }
      }
    }
    return found;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (step === CONTACT) {
      const found = validateStep();
      setErrors(found);
      if (Object.keys(found).length === 0) setStep(DETAILS);
      return;
    }
    if (step === DETAILS) {
      const found = validateStep();
      setErrors(found);
      if (Object.keys(found).length > 0 || !location) return;
      // Like the original: look for nearby duplicates after Request Details.
      // When the lookup fails or finds nothing, the step is dropped from the wizard.
      setCheckingSimilar(true);
      let result: SimilarRequests;
      try {
        result = await getSimilarRequests(location.latitude, location.longitude);
      } catch {
        result = { available: false, count: 0, requests: [] };
      }
      setCheckingSimilar(false);
      setSimilar(result);
      const skip = !result.available || result.count === 0;
      setSimilarSkipped(skip);
      setStep(skip ? REVIEW : SIMILAR);
      return;
    }
    if (step === SIMILAR) {
      setStep(REVIEW);
      return;
    }

    if (!location) return;
    setSubmitting(true);
    try {
      const report = await submitReport({
        contact,
        location: { address: location.address, latitude: location.latitude, longitude: location.longitude },
        answers,
      });
      setReportId(report.id);
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
        setErrors(error.fields);
        const fields = Object.keys(error.fields);
        if (fields.length > 0) setStep(fields.some((f) => CONTACT_FIELDS.includes(f)) ? CONTACT : DETAILS);
      } else {
        setFormError("Could not submit the report. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loadError) {
    return (
      <p role="alert" className="rounded-lg border border-red-200 bg-white p-6 text-sm text-red-700">
        {loadError} The questions are loaded live, so the form cannot be shown right now.
      </p>
    );
  }
  if (!form) return <p className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading form…</p>;

  // All five steps show at first; the similar-request step disappears once it is skipped.
  const steps = (form.allSteps.length > 0 ? form.allSteps : FALLBACK_STEPS).filter(
    (label) => !(label === SIMILAR && similarSkipped),
  );

  if (reportId !== null) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold">Report saved</h2>
        <p className="mt-2 text-sm text-slate-700">
          Reference <strong>#{reportId}</strong>. It was stored in this demo&apos;s own database and was not sent to the
          city.
        </p>
        <button
          type="button"
          className={`${secondaryButton} mt-4`}
          onClick={() => {
            setContact(EMPTY_CONTACT);
            setAnswers({});
            setAddressQuery("");
            setCandidates(null);
            setLocation(null);
            setErrors({});
            setSimilar(null);
            setSimilarSkipped(false);
            setStep(CONTACT);
            setReportId(null);
          }}
        >
          Start another report
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5 rounded-lg border border-slate-200 bg-white p-6">
      <div>
        <p className="text-sm font-semibold">{form.caseType}</p>
        {form.description && <p className="mt-1 text-sm text-slate-600">{form.description}</p>}
      </div>

      <ol className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {steps.map((label, index) => (
          <li
            key={label}
            aria-current={label === step ? "step" : undefined}
            className={label === step ? "font-semibold text-orange-700" : "text-slate-500"}
          >
            {index + 1}. {label}
            {index < steps.indexOf(step) && " ✓"}
          </li>
        ))}
      </ol>

      {step === CONTACT && (
        <>
          <label className="block text-sm font-medium">
            Request Anonymously
            <select
              className={inputClass}
              value={contact.anonymous === null ? "" : contact.anonymous ? "Yes" : "No"}
              onChange={(e) => setContactField("anonymous", e.target.value === "" ? null : e.target.value === "Yes")}
            >
              <option value="">Select…</option>
              <option>Yes</option>
              <option>No</option>
            </select>
            <ErrorText>{errors.anonymous}</ErrorText>
          </label>
          {contact.anonymous === false && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                First Name
                <input className={inputClass} maxLength={80} value={contact.firstName} onChange={(e) => setContactField("firstName", e.target.value)} />
                <ErrorText>{errors.firstName}</ErrorText>
              </label>
              <label className="block text-sm font-medium">
                Last Name
                <input className={inputClass} maxLength={80} value={contact.lastName} onChange={(e) => setContactField("lastName", e.target.value)} />
                <ErrorText>{errors.lastName}</ErrorText>
              </label>
              <label className="block text-sm font-medium sm:col-span-2">
                Email
                <input className={inputClass} type="email" maxLength={200} value={contact.email} onChange={(e) => setContactField("email", e.target.value)} />
                <ErrorText>{errors.email}</ErrorText>
              </label>
              <label className="block text-sm font-medium">
                Phone Number <span className="font-normal text-slate-500">(optional)</span>
                <input className={inputClass} type="tel" maxLength={30} value={contact.phone} onChange={(e) => setContactField("phone", e.target.value)} />
                <ErrorText>{errors.phone}</ErrorText>
              </label>
              <label className="block text-sm font-medium">
                Extension <span className="font-normal text-slate-500">(optional)</span>
                <input className={inputClass} maxLength={10} value={contact.extension} onChange={(e) => setContactField("extension", e.target.value)} />
                <ErrorText>{errors.extension}</ErrorText>
              </label>
            </div>
          )}
        </>
      )}

      {step === DETAILS && (
        <>
          <div className="text-sm">
            <label className="block font-medium" htmlFor="address">
              Location Of Issue
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="address"
                className={`${inputClass} mt-0`}
                maxLength={200}
                placeholder="Street address"
                value={addressQuery}
                onChange={(e) => setAddressQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (addressQuery.trim().length >= 3) void onSearchAddress();
                  }
                }}
              />
              <button
                type="button"
                className={secondaryButton}
                disabled={searching || addressQuery.trim().length < 3}
                onClick={onSearchAddress}
              >
                {searching ? "Searching…" : "Verify"}
              </button>
            </div>
            <ErrorText>{errors.address}</ErrorText>
            {candidates?.length === 0 && <p className="mt-2 text-slate-600">No matching address was found.</p>}
            {candidates && candidates.length > 0 && (
              <ul className="mt-2 flex flex-col gap-1">
                {candidates.map((candidate) => (
                  <li key={`${candidate.address}-${candidate.latitude}-${candidate.longitude}`}>
                    <label className="flex items-start gap-2">
                      <input
                        type="radio"
                        name="candidate"
                        className="mt-0.5"
                        checked={location === candidate}
                        onChange={() => setLocation(candidate)}
                      />
                      {candidate.address}
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* As in the original, the questions appear only after an address is verified. */}
          {location ? (
            shown.map((q) => (
              <QuestionField
                key={q.id}
                question={q}
                value={answers[q.id]}
                error={errors[q.id]}
                onChange={(value) => setAnswers((current) => ({ ...current, [q.id]: value }))}
              />
            ))
          ) : (
            <p className="text-sm text-slate-500">The questions appear after the address is verified.</p>
          )}
        </>
      )}

      {step === SIMILAR && similar && (
        <div className="text-sm">
          <p className="font-medium">{similar.count} similar open request(s) were found near this location.</p>
          <p className="mt-1 text-slate-600">Check whether your issue is already reported before continuing.</p>
          <ul className="mt-3 flex flex-col gap-2">
            {similar.requests.map((request, index) => (
              <li key={index} className="overflow-x-auto rounded-md border border-slate-200 p-3">
                <pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(request, null, 2)}</pre>
              </li>
            ))}
          </ul>
        </div>
      )}

      {step === REVIEW && (
        <>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            {[
              ["Contact", contact.anonymous ? "Anonymous" : `${contact.firstName} ${contact.lastName}`],
              ...(contact.anonymous
                ? []
                : [
                    ["Email", contact.email],
                    ["Phone Number", [contact.phone, contact.extension && `ext. ${contact.extension}`].filter(Boolean).join(" ") || "—"],
                  ]),
              ["Location Of Issue", location?.address ?? "—"],
              ...shown.map((q) => {
                const value = answers[q.id];
                return [q.label, isEmpty(value) ? "—" : Array.isArray(value) ? value.join(", ") : value];
              }),
            ].map(([term, detail]) => (
              <div key={term}>
                <dt className="text-slate-500">{term}</dt>
                <dd className="whitespace-pre-wrap break-words font-medium">{detail}</dd>
              </div>
            ))}
          </dl>
        </>
      )}

      {formError && (
        <p role="alert" className="text-sm text-red-600">
          {formError}
        </p>
      )}

      <div className="flex justify-between gap-3">
        {step !== CONTACT ? (
          <button
            type="button"
            className={secondaryButton}
            onClick={() => setStep(steps[Math.max(steps.indexOf(step) - 1, steps.indexOf(CONTACT))])}
          >
            Back
          </button>
        ) : (
          <span />
        )}
        <button type="submit" disabled={submitting || checkingSimilar} className={primaryButton}>
          {checkingSimilar ? "Checking similar requests…" : step !== REVIEW ? "Next" : submitting ? "Submitting…" : "Submit"}
        </button>
      </div>
    </form>
  );
}
