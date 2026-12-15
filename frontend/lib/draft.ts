/**
 * Saved progress for the report form, and the step <-> URL slug mapping.
 *
 * The draft lives in localStorage (not a cookie) so it survives closing the
 * tab without the visitor's details being sent to the server on every request.
 * Only the step name ever goes in the URL; everything else stays in storage.
 *
 * Everything here except the three storage helpers at the bottom is pure, so
 * it can be unit-tested with plain Node (see draft.test.mjs). Keep the imports
 * type-only for the same reason.
 */
import type { AddressCandidate, Answer, Answers, Contact } from "./api";

export const DRAFT_VERSION = 1;
/** One key, versioned, so a future shape change simply ignores old drafts. */
export const DRAFT_KEY = `report-form-draft:v${DRAFT_VERSION}`;
export const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
/** A saved-at time this far in the future means a broken clock, not a fresh draft. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;

export const STEP_PARAM = "step";

/** The part of the form state worth keeping. Errors, loading flags and lookups are not. */
export interface DraftData {
  contact: Contact;
  addressQuery: string;
  candidates: AddressCandidate[] | null;
  location: AddressCandidate | null;
  answers: Answers;
  similarSkipped: boolean;
}

export interface Draft extends DraftData {
  version: number;
  savedAt: number;
  caseType: string;
  /** Step the visitor was looking at. */
  step: string;
  /** Furthest step they had legitimately reached; deep links are clamped to it. */
  furthest: string;
}

/** "Review & Submit" -> "review-submit". */
export function stepToSlug(step: string): string {
  return step
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function slugToStep(slug: string | null | undefined, steps: readonly string[]): string | null {
  if (!slug) return null;
  return steps.find((step) => stepToSlug(step) === slug) ?? null;
}

/**
 * The step to actually show when `wanted` is asked for: never past `furthest`,
 * and never a step that cannot be rendered right now (`isBlocked`), in which
 * case we fall back to the nearest earlier one.
 */
export function resolveStep(
  wanted: string | null,
  furthest: string,
  steps: readonly string[],
  isBlocked: (step: string) => boolean = () => false,
): string {
  const limit = Math.max(steps.indexOf(furthest), 0);
  let index = Math.min(Math.max(wanted === null ? 0 : steps.indexOf(wanted), 0), limit);
  while (index > 0 && isBlocked(steps[index])) index -= 1;
  return steps[index];
}

function pick(data: DraftData): DraftData {
  return {
    contact: data.contact,
    addressQuery: data.addressQuery,
    candidates: data.candidates,
    location: data.location,
    answers: data.answers,
    similarSkipped: data.similarSkipped,
  };
}

/** Stable string for "has the saved part of the form changed?". */
export function dataKey(data: DraftData): string {
  return JSON.stringify(pick(data));
}

/**
 * Whether the visitor has typed or chosen anything. Compared against the
 * form's own empty contact so a pre-selected default does not count, and
 * merely clicking Next does not either.
 */
export function hasProgress(data: DraftData, emptyContact: Contact): boolean {
  const contact = data.contact as unknown as Record<string, unknown>;
  const empty = emptyContact as unknown as Record<string, unknown>;
  if (Object.keys(empty).some((key) => contact[key] !== empty[key])) return true;
  if (data.addressQuery.trim() !== "" || data.location !== null) return true;
  return Object.values(data.answers).some((answer) => answer.length > 0);
}

export function buildDraft(data: DraftData, meta: { caseType: string; step: string; furthest: string; now: number }): Draft {
  return {
    version: DRAFT_VERSION,
    savedAt: meta.now,
    caseType: meta.caseType,
    step: meta.step,
    furthest: meta.furthest,
    ...pick(data),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseCandidate(value: unknown): AddressCandidate | null {
  if (!isRecord(value)) return null;
  const { address, latitude, longitude, score } = value;
  if (typeof address !== "string" || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return {
    address,
    latitude: latitude as number,
    longitude: longitude as number,
    score: Number.isFinite(score) ? (score as number) : 0,
    inCity: value.inCity,
    councilDistrict: value.councilDistrict,
  };
}

function parseContact(value: unknown): Contact | null {
  if (!isRecord(value)) return null;
  const { anonymous, firstName, lastName, email, phone, extension } = value;
  if (anonymous !== null && typeof anonymous !== "boolean") return null;
  const texts = [firstName, lastName, email, phone, extension];
  if (!texts.every((text) => typeof text === "string")) return null;
  const [first, last, mail, tel, ext] = texts as string[];
  return { anonymous, firstName: first, lastName: last, email: mail, phone: tel, extension: ext };
}

function isAnswer(value: unknown): value is Answer {
  return typeof value === "string" || (Array.isArray(value) && value.every((item) => typeof item === "string"));
}

export interface DraftContext {
  now: number;
  caseType: string;
  /** Ids of the questions in the form as it is served today. */
  questionIds: Iterable<string>;
  /** Navigable steps, in order. */
  steps: readonly string[];
  /** The step that collects the location and the answers. */
  detailsStep: string;
}

/**
 * Turn whatever was in storage back into a draft, or null when it must be
 * thrown away: unparsable, another version, expired, another request type, or
 * not the shape we wrote. Answers to questions that no longer exist are
 * dropped, and the visitor is sent back to the details step to re-check them.
 */
export function parseDraft(raw: string | null, context: DraftContext): Draft | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(value) || value.version !== DRAFT_VERSION) return null;

  const { savedAt, caseType, step, furthest } = value;
  if (typeof savedAt !== "number" || !Number.isFinite(savedAt)) return null;
  if (context.now - savedAt >= DRAFT_TTL_MS || savedAt - context.now > CLOCK_SKEW_MS) return null;
  if (caseType !== context.caseType) return null;
  if (typeof step !== "string" || !context.steps.includes(step)) return null;

  const contact = parseContact(value.contact);
  if (!contact || typeof value.addressQuery !== "string" || typeof value.similarSkipped !== "boolean") return null;
  if (!isRecord(value.answers)) return null;

  let location: AddressCandidate | null = null;
  if (value.location !== null && value.location !== undefined) {
    location = parseCandidate(value.location);
    if (!location) return null;
  }
  let candidates: AddressCandidate[] | null = null;
  if (Array.isArray(value.candidates)) {
    candidates = value.candidates.map(parseCandidate).filter((c): c is AddressCandidate => c !== null);
  }

  // The address picker marks the chosen match by identity, so the restored
  // location has to be the very object that sits in the candidate list.
  if (location && candidates) {
    const chosen = location;
    location =
      candidates.find(
        (c) => c.address === chosen.address && c.latitude === chosen.latitude && c.longitude === chosen.longitude,
      ) ?? location;
  }

  const known = new Set(context.questionIds);
  const answers: Answers = {};
  let dropped = false;
  for (const [id, answer] of Object.entries(value.answers)) {
    if (known.has(id) && isAnswer(answer)) answers[id] = answer;
    else dropped = true;
  }

  // Without a location, or with answers we had to drop, nothing past the
  // details step can be trusted.
  const reached = typeof furthest === "string" && context.steps.includes(furthest) ? furthest : step;
  const limit = dropped || !location ? context.detailsStep : reached;
  const safeFurthest = resolveStep(reached, limit, context.steps);

  return {
    version: DRAFT_VERSION,
    savedAt,
    caseType,
    step: resolveStep(step, safeFurthest, context.steps),
    furthest: safeFurthest,
    contact,
    addressQuery: value.addressQuery,
    candidates,
    location,
    answers,
    similarSkipped: value.similarSkipped,
  };
}

/** "5 minutes ago", for the resume prompt. */
export function describeAge(savedAt: number, now: number): string {
  const minutes = Math.floor((now - savedAt) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
}

// Storage can be missing or throw (private mode, blocked site data, quota), and
// the form must keep working without it, so every access is guarded.

export function readStoredDraft(): string | null {
  try {
    return window.localStorage.getItem(DRAFT_KEY);
  } catch {
    return null;
  }
}

export function writeStoredDraft(draft: Draft): void {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Not saved; the form still works.
  }
}

export function clearStoredDraft(): void {
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to clear.
  }
}
