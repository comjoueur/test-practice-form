"use client";

import { useEffect, useId, useRef, useState } from "react";
import { describeAge } from "@/lib/draft";

interface Props {
  savedAt: number;
  step: string;
  onContinue: () => void;
  onStartOver: () => void;
  /** Closed without choosing (Escape). The saved progress must be kept. */
  onDismiss: () => void;
}

const primaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-civic-600 px-5 py-2.5 text-base font-semibold text-white hover:bg-civic-700";
const secondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-civic-600 bg-white px-5 py-2.5 text-base font-semibold text-civic-700 hover:bg-civic-50";

/**
 * Asks a returning visitor whether to continue their saved request. A native
 * modal <dialog>, so the browser traps focus and makes the form behind inert.
 */
export function ResumeDialog({ savedAt, step, onContinue, onStartOver, onDismiss }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  // Worked out once, on the client: this component only mounts after hydration.
  const [age] = useState(() => describeAge(savedAt, Date.now()));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    continueRef.current?.focus();
    // No close() on cleanup: it would fire a close event, which reads as
    // "decide later". Unmounting removes the dialog anyway.
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      // Escape closes the dialog; that means "decide later", never "discard".
      onClose={onDismiss}
      className="m-auto w-[calc(100%-2rem)] max-w-md overflow-hidden rounded-lg border border-sand-200 bg-white p-0 text-ink shadow-xl backdrop:bg-navy-950/60"
    >
      <div className="flag-stripe" />
      <div className="p-6">
        <h2 id={titleId} className="text-xl font-extrabold text-navy-900">
          It looks like you had a request in progress
        </h2>
        <p id={descriptionId} className="mt-2 text-ink-soft">
          Last saved {age}, on the <strong className="text-ink">{step}</strong> step.
        </p>
        <p className="mt-2 text-sm text-ink-soft">Your progress is kept on this device only, for 24 hours.</p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse sm:justify-start">
          <button ref={continueRef} type="button" className={primaryButton} onClick={onContinue}>
            Continue where I left off
          </button>
          <button type="button" className={secondaryButton} onClick={onStartOver}>
            Start over
          </button>
        </div>
      </div>
    </dialog>
  );
}
