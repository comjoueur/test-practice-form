import { useCallback, useEffect, useRef, useState } from "react";
import type { Contact, FormDefinition } from "./api";
import {
  type Draft,
  type DraftData,
  STEP_PARAM,
  buildDraft,
  clearStoredDraft,
  dataKey,
  hasProgress,
  parseDraft,
  readStoredDraft,
  resolveStep,
  slugToStep,
  stepToSlug,
  writeStoredDraft,
} from "./draft";

const SAVE_DELAY_MS = 400;

interface Options {
  form: FormDefinition | null;
  /** Navigable steps, in order. */
  steps: readonly string[];
  /** The step that collects the location and the answers. */
  detailsStep: string;
  step: string;
  setStep: (step: string) => void;
  data: DraftData;
  emptyContact: Contact;
  /** A report was submitted; there is nothing left to save. */
  done: boolean;
  /** Steps that cannot be shown right now (e.g. a lookup result is missing). */
  isBlocked: (step: string) => boolean;
  /** Put a saved draft's data back into the form. The hook sets the step. */
  restore: (draft: Draft) => void;
}

function currentSlug(): string | null {
  return new URL(window.location.href).searchParams.get(STEP_PARAM);
}

/** Only ever writes the step: no answers or contact details go in the URL. */
function writeUrl(slug: string | null, mode: "push" | "replace") {
  const url = new URL(window.location.href);
  if (slug) url.searchParams.set(STEP_PARAM, slug);
  else url.searchParams.delete(STEP_PARAM);
  const target = `${url.pathname}${url.search}${url.hash}`;
  if (mode === "push") window.history.pushState(null, "", target);
  else window.history.replaceState(null, "", target);
}

/**
 * Keeps the form's progress in two places: the current step in the URL (so
 * Back and Forward move between steps) and a draft of the answers in
 * localStorage (so a returning visitor can be offered to continue).
 *
 * It watches `step` rather than wrapping `setStep`, so the form keeps moving
 * between steps exactly as before. Storage and the URL are only read in
 * effects, never during render, so server and client markup match.
 */
export function useFormProgress(options: Options) {
  const { form, steps, step, setStep, done } = options;
  // "loading" until storage has been checked, "prompt" while the visitor decides.
  const [status, setStatus] = useState<"loading" | "prompt" | "ready">("loading");
  const [pending, setPending] = useState<Draft | null>(null);

  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  // Furthest step legitimately reached. Deep links and Forward stop here.
  const furthest = useRef(steps[0]);
  // False while a draft we did not write or load is still in storage (the
  // visitor closed the prompt without deciding), so we do not delete it.
  const owned = useRef(false);
  const urlWritten = useRef(false);
  const restoredKey = useRef<string | null>(null);
  const saveNow = useRef<(() => void) | null>(null);

  const key = dataKey(options.data);

  // Look for a draft once the form (request type and question ids) is known.
  useEffect(() => {
    if (!form) return;
    const raw = readStoredDraft();
    const draft = parseDraft(raw, {
      now: Date.now(),
      caseType: form.caseType,
      questionIds: form.questions.map((q) => q.id),
      steps: latest.current.steps,
      detailsStep: latest.current.detailsStep,
    });
    if (draft && hasProgress(draft, latest.current.emptyContact)) {
      setPending(draft);
      setStatus("prompt");
      return;
    }
    if (raw !== null) clearStoredDraft();
    owned.current = true;
    setStatus("ready");
  }, [form]);

  // Editing a step means the later ones must be reached through Next again, so
  // Forward (or a typed URL) cannot skip that step's validation.
  useEffect(() => {
    if (key === restoredKey.current) return;
    restoredKey.current = null;
    furthest.current = latest.current.step;
  }, [key]);

  // Step -> URL. The first write replaces the entry; later ones add history.
  useEffect(() => {
    if (status !== "ready") return;
    if (done) {
      if (currentSlug() !== null) writeUrl(null, "replace");
      return;
    }
    const current = latest.current;
    const shown = resolveStep(step, current.steps[current.steps.length - 1], current.steps, current.isBlocked);
    if (shown !== step) {
      setStep(shown);
      return;
    }
    if (current.steps.indexOf(step) > current.steps.indexOf(furthest.current)) furthest.current = step;
    const slug = stepToSlug(step);
    if (currentSlug() !== slug) writeUrl(slug, urlWritten.current ? "push" : "replace");
    urlWritten.current = true;
  }, [step, status, done, setStep]);

  // URL -> step, for Back and Forward.
  useEffect(() => {
    if (status !== "ready") return;
    function onPopState() {
      const current = latest.current;
      if (current.done) {
        if (currentSlug() !== null) writeUrl(null, "replace");
        return;
      }
      const wanted = slugToStep(currentSlug(), current.steps);
      const shown = resolveStep(wanted, furthest.current, current.steps, current.isBlocked);
      if (shown !== wanted) writeUrl(stepToSlug(shown), "replace");
      current.setStep(shown);
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [status]);

  // Save, debounced. An untouched form is never written.
  useEffect(() => {
    if (status !== "ready" || done || !form) return;
    const save = () => {
      const current = latest.current;
      if (hasProgress(current.data, current.emptyContact)) {
        writeStoredDraft(
          buildDraft(current.data, {
            caseType: form.caseType,
            step: current.step,
            furthest: furthest.current,
            now: Date.now(),
          }),
        );
        owned.current = true;
      } else if (owned.current) {
        clearStoredDraft();
      }
      saveNow.current = null;
    };
    saveNow.current = save;
    const timer = window.setTimeout(save, SAVE_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      saveNow.current = null;
    };
  }, [key, step, status, done, form]);

  // Do not lose the last few keystrokes when the tab is closed mid-debounce.
  useEffect(() => {
    const flush = () => saveNow.current?.();
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  // A submitted report leaves nothing to resume.
  useEffect(() => {
    if (!done) return;
    clearStoredDraft();
    owned.current = true;
  }, [done]);

  /** "Continue where I left off". */
  const resume = useCallback(() => {
    if (!pending) return;
    const current = latest.current;
    restoredKey.current = dataKey(pending);
    furthest.current = pending.furthest;
    current.restore(pending);
    // An explicit step in the URL wins if the draft had reached it.
    const wanted = slugToStep(currentSlug(), current.steps) ?? pending.step;
    current.setStep(resolveStep(wanted, pending.furthest, current.steps, current.isBlocked));
    owned.current = true;
    setPending(null);
    setStatus("ready");
  }, [pending]);

  /** "Start over": the draft is gone for good. */
  const startOver = useCallback(() => {
    clearStoredDraft();
    owned.current = true;
    setPending(null);
    setStatus("ready");
  }, []);

  /**
   * Closed without choosing (Escape): decide later. The draft stays in storage
   * and is only replaced once the visitor enters something new.
   */
  const dismiss = useCallback(() => {
    setPending(null);
    setStatus("ready");
  }, []);

  /** For Cancel and "Start another report". */
  const clear = useCallback(() => {
    saveNow.current = null;
    clearStoredDraft();
    owned.current = true;
  }, []);

  return { ready: status !== "loading", pending, resume, startOver, dismiss, clear };
}
