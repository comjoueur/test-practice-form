interface Props {
  steps: string[];
  current: string;
}

/** Numbered progress indicator; completed steps show a check mark. */
export function Stepper({ steps, current }: Props) {
  const currentIndex = steps.indexOf(current);
  return (
    <nav aria-label="Progress">
      <p className="text-sm font-semibold text-civic-700 sm:hidden">
        Step {currentIndex + 1} of {steps.length}: <span className="text-navy-900">{current}</span>
      </p>
      <ol className="hidden items-start sm:flex">
        {steps.map((label, index) => {
          const done = index < currentIndex;
          const active = index === currentIndex;
          return (
            <li key={label} aria-current={active ? "step" : undefined} className="relative flex flex-1 flex-col items-center text-center">
              {index > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2 ${index <= currentIndex ? "bg-civic-600" : "bg-sand-200"}`}
                />
              )}
              <span
                className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-bold ${
                  done
                    ? "border-civic-600 bg-civic-600 text-white"
                    : active
                      ? "border-civic-600 bg-white text-civic-700 ring-4 ring-civic-100"
                      : "border-sand-200 bg-white text-ink-soft"
                }`}
              >
                {done ? "✓" : index + 1}
              </span>
              <span className={`mt-2 px-1 text-xs leading-4 ${active ? "font-bold text-navy-900" : "text-ink-soft"}`}>
                {label}
                {done && <span className="sr-only"> (completed)</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
