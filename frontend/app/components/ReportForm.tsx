"use client";

import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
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
import { useFormProgress } from "@/lib/useFormProgress";
import { ContactStep } from "./ContactStep";
import { LocationField } from "./LocationField";
import { QuestionField } from "./QuestionField";
import { ResumeDialog } from "./ResumeDialog";
import { Stepper } from "./Stepper";

/** Step names as the original form config uses them. */
const TYPE = "Request Type";
const CONTACT = "Contact Details";
const DETAILS = "Request Details";
const SIMILAR = "Review Similar Request";
const REVIEW = "Review & Submit";
const FALLBACK_STEPS = [TYPE, CONTACT, DETAILS, SIMILAR, REVIEW];
/** The steps a visitor moves through; these are the ones that appear in the URL. */
const WIZARD_STEPS = [CONTACT, DETAILS, SIMILAR, REVIEW];

const EMPTY_CONTACT: Contact = { anonymous: null, firstName: "", lastName: "", email: "", phone: "", extension: "" };
const CONTACT_FIELDS = ["anonymous", "firstName", "lastName", "email", "phone", "extension"];

const primaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-civic-600 px-5 py-2.5 text-base font-semibold text-white hover:bg-civic-700 disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-civic-600 bg-white px-5 py-2.5 text-base font-semibold text-civic-700 hover:bg-civic-50 disabled:cursor-not-allowed disabled:opacity-60";
const linkButton = "text-sm font-semibold text-civic-700 underline underline-offset-2 hover:text-navy-900";
const card = "rounded-lg border border-sand-200 bg-white shadow-sm";

function isEmpty(value: Answer | undefined): boolean {
  return value === undefined || value.length === 0;
}

function ReviewCard({ title, onEdit, children }: { title: string; onEdit?: () => void; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-sand-200">
      <div className="flex items-center justify-between gap-3 border-b border-sand-200 bg-sand-100 px-4 py-2.5">
        <h3 className="text-base font-bold text-navy-900">{title}</h3>
        {onEdit && (
          <button type="button" className={linkButton} onClick={onEdit}>
            Edit<span className="sr-only"> {title}</span>
          </button>
        )}
      </div>
      <dl className="grid gap-x-6 gap-y-3 px-4 py-4 text-sm sm:grid-cols-2">{children}</dl>
    </section>
  );
}

function ReviewRow({ term, detail }: { term: string; detail: string }) {
  return (
    <div>
      <dt className="text-ink-soft">{term}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap break-words font-semibold">{detail}</dd>
    </div>
  );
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
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    getForm()
      .then(setForm)
      .catch((error: unknown) => setLoadError(error instanceof ApiError ? error.message : "Could not load the form."));
  }, []);

  // Move focus to the step heading whenever the step changes, so keyboard and
  // screen-reader users land at the top of the new step.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step, reportId]);

  // Step in the URL, saved progress in the browser, and the resume prompt.
  const progress = useFormProgress({
    form,
    steps: WIZARD_STEPS,
    detailsStep: DETAILS,
    step,
    setStep,
    data: { contact, addressQuery, candidates, location, answers, similarSkipped },
    emptyContact: EMPTY_CONTACT,
    done: reportId !== null,
    // The lookup result is not saved, so after a restore this step has nothing
    // to show; the visitor lands on Request Details and Next runs it again.
    isBlocked: (name) => name === SIMILAR && (!similar || similarSkipped),
    restore: (draft) => {
      setContact(draft.contact);
      setAddressQuery(draft.addressQuery);
      setCandidates(draft.candidates);
      setLocation(draft.location);
      setAnswers(draft.answers);
      setSimilarSkipped(draft.similarSkipped);
    },
  });

  const shown = useMemo(
    () => (form ? visibleQuestions(form, answers).filter((q) => !q.hidden) : []),
    [form, answers],
  );

  function setContactField<K extends keyof Contact>(key: K, value: Contact[K]) {
    setContact((current) => ({ ...current, [key]: value }));
  }

  function reset() {
    progress.clear();
    setContact(EMPTY_CONTACT);
    setAnswers({});
    setAddressQuery("");
    setCandidates(null);
    setLocation(null);
    setErrors({});
    setFormError(null);
    setSimilar(null);
    setSimilarSkipped(false);
    setReportId(null);
    setStep(CONTACT);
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
        if (!contact.firstName.trim()) found.firstName = "Enter your first name.";
        if (!contact.lastName.trim()) found.lastName = "Enter your last name.";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email.trim())) found.email = "Enter a valid email address.";
      }
    }
    if (step === DETAILS) {
      if (!location) found.address = "Verify the address and choose a match.";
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
      <div role="alert" className={`${card} border-l-4 border-l-flag-red p-6`}>
        <h2 className="text-lg font-bold text-navy-900">The form could not be loaded</h2>
        <p className="mt-2 text-ink-soft">
          {loadError} The questions are loaded live, so the form cannot be shown right now.
        </p>
        <button type="button" className={`${secondaryButton} mt-4`} onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    );
  }

  if (!form || !progress.ready) {
    return (
      <div className={`${card} p-6`} aria-busy="true">
        <p className="sr-only" role="status">
          Loading form…
        </p>
        <div className="flex animate-pulse flex-col gap-4" aria-hidden="true">
          <div className="h-8 rounded bg-sand-100" />
          <div className="h-5 w-2/3 rounded bg-sand-100" />
          <div className="h-11 rounded bg-sand-100" />
          <div className="h-11 rounded bg-sand-100" />
        </div>
      </div>
    );
  }

  // All five steps show at first; the similar-request step disappears once it is skipped.
  const steps = (form.allSteps.length > 0 ? form.allSteps : FALLBACK_STEPS).filter(
    (label) => !(label === SIMILAR && similarSkipped),
  );
  const errorCount = Object.values(errors).filter(Boolean).length;

  if (reportId !== null) {
    return (
      <div className={`${card} overflow-hidden`}>
        <div className="h-1.5 bg-flag-green" />
        <div className="p-6 sm:p-8">
          <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-flag-green text-2xl text-white">
            ✓
          </span>
          <h2 ref={headingRef} tabIndex={-1} className="mt-4 text-2xl font-extrabold text-navy-900 outline-none">
            Report saved
          </h2>
          <p className="mt-2 text-ink-soft">
            Your reference number is <strong className="text-ink">#{reportId}</strong>.
          </p>
          <p className="mt-4 rounded-md border border-civic-100 bg-civic-50 p-3 text-sm">
            This is a practice demo. The report was stored in the demo&apos;s own database and was{" "}
            <strong>not sent to the City</strong>.
          </p>
          <button type="button" className={`${secondaryButton} mt-6`} onClick={reset}>
            Start another report
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className={`${card} overflow-hidden`}>
      {progress.pending && (
        <ResumeDialog
          savedAt={progress.pending.savedAt}
          step={progress.pending.step}
          onContinue={progress.resume}
          onStartOver={progress.startOver}
          onDismiss={progress.dismiss}
        />
      )}
      <div className="border-b border-sand-200 bg-sand-100 px-5 py-5 sm:px-8">
        <Stepper steps={steps} current={step} />
      </div>

      <div className="flex flex-col gap-6 px-5 py-6 sm:px-8 sm:py-8">
        <div>
          <p className="text-sm font-semibold text-civic-700">{form.caseType}</p>
          <h2 ref={headingRef} tabIndex={-1} className="mt-1 text-2xl font-extrabold text-navy-900 outline-none">
            {step}
          </h2>
          {step === CONTACT && form.description && <p className="mt-2 text-ink-soft">{form.description}</p>}
        </div>

        {errorCount > 0 && (
          <div role="alert" className="rounded-md border border-flag-red bg-red-50 px-4 py-3 text-sm font-medium text-flag-red">
            {errorCount === 1 ? "There is 1 field to fix below." : `There are ${errorCount} fields to fix below.`}
          </div>
        )}

        {step === CONTACT && <ContactStep contact={contact} errors={errors} onChange={setContactField} />}

        {step === DETAILS && (
          <>
            <LocationField
              query={addressQuery}
              onQueryChange={setAddressQuery}
              candidates={candidates}
              selected={location}
              onSelect={setLocation}
              searching={searching}
              error={errors.address}
              onSearch={onSearchAddress}
            />

            {/* As in the original, the questions appear only after an address is verified. */}
            {location ? (
              <div className="flex flex-col gap-6 border-t border-sand-200 pt-6">
                {shown.map((q) => (
                  <QuestionField
                    key={q.id}
                    question={q}
                    value={answers[q.id]}
                    error={errors[q.id]}
                    onChange={(value) => setAnswers((current) => ({ ...current, [q.id]: value }))}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-md border border-dashed border-sand-200 bg-sand-50 p-4 text-sm text-ink-soft">
                The rest of the questions appear once the address is verified.
              </p>
            )}
          </>
        )}

        {step === SIMILAR && similar && (
          <div>
            <p className="font-semibold">
              {similar.count === 1
                ? "1 similar open request was found near this location."
                : `${similar.count} similar open requests were found near this location.`}
            </p>
            <p className="mt-1 text-sm text-ink-soft">
              Check whether your issue has already been reported before you continue.
            </p>
            <ul className="mt-4 flex flex-col gap-3">
              {similar.requests.map((request, index) => (
                <li key={index} className="rounded-md border border-sand-200 bg-sand-50 p-3">
                  <pre className="overflow-x-auto whitespace-pre-wrap break-words text-xs">
                    {JSON.stringify(request, null, 2)}
                  </pre>
                </li>
              ))}
            </ul>
          </div>
        )}

        {step === REVIEW && (
          <div className="flex flex-col gap-4">
            <p className="text-ink-soft">Check your answers before you submit.</p>
            <ReviewCard title="Request Type">
              <ReviewRow term="Type" detail={form.caseType} />
              {form.category && <ReviewRow term="Category" detail={form.category} />}
            </ReviewCard>
            <ReviewCard title="Request Details" onEdit={() => setStep(DETAILS)}>
              <ReviewRow term="Location Of Issue" detail={location?.address ?? "—"} />
              {shown.map((q) => {
                const value = answers[q.id];
                return (
                  <ReviewRow
                    key={q.id}
                    term={q.label}
                    detail={isEmpty(value) ? "N/A" : Array.isArray(value) ? value.join(", ") : value}
                  />
                );
              })}
            </ReviewCard>
            <ReviewCard title="Contact Details" onEdit={() => setStep(CONTACT)}>
              {contact.anonymous ? (
                <ReviewRow term="Request Anonymously" detail="Yes" />
              ) : (
                <>
                  <ReviewRow term="First Name" detail={contact.firstName} />
                  <ReviewRow term="Last Name" detail={contact.lastName} />
                  <ReviewRow term="Email" detail={contact.email} />
                  <ReviewRow
                    term="Phone Number"
                    detail={[contact.phone, contact.extension && `ext. ${contact.extension}`].filter(Boolean).join(" ") || "N/A"}
                  />
                </>
              )}
            </ReviewCard>
          </div>
        )}

        {formError && (
          <p role="alert" className="rounded-md border border-flag-red bg-red-50 px-4 py-3 text-sm font-medium text-flag-red">
            {formError}
          </p>
        )}
      </div>

      <div className="flex flex-col-reverse gap-3 border-t border-sand-200 bg-sand-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex flex-col-reverse gap-3 sm:flex-row">
          {step !== CONTACT && (
            <button
              type="button"
              className={secondaryButton}
              onClick={() => setStep(steps[Math.max(steps.indexOf(step) - 1, steps.indexOf(CONTACT))])}
            >
              Back
            </button>
          )}
          {step === REVIEW && (
            <button
              type="button"
              className={`${linkButton} min-h-11 px-2`}
              onClick={() => {
                if (window.confirm("Cancel this request? Your answers will be cleared.")) reset();
              }}
            >
              Cancel
            </button>
          )}
        </div>
        <button type="submit" disabled={submitting || checkingSimilar} className={primaryButton}>
          {checkingSimilar
            ? "Checking similar requests…"
            : step !== REVIEW
              ? "Next"
              : submitting
                ? "Submitting…"
                : "Submit request"}
        </button>
      </div>
    </form>
  );
}
