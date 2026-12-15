/**
 * Typed client for our backend Worker. The browser only ever calls this API;
 * the backend makes any calls to the upstream service on the form's behalf.
 */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787").replace(/\/$/, "");

export type QuestionType = "select" | "multiselect" | "text" | "phone" | "number";

export interface Question {
  id: string;
  order: number;
  label: string;
  type: QuestionType;
  required: boolean;
  hidden: boolean;
  defaultValue: string | null;
  always: boolean;
  parent: { id: string; answers: string[] } | null;
  options: string[];
  min: number | null;
  max: number | null;
  maxLength: number | null;
  helpText: string | null;
  placeholder: string | null;
  note: string | null;
}

export interface FormDefinition {
  caseType: string;
  description: string | null;
  category: string | null;
  allSteps: string[];
  steps: string[];
  questions: Question[];
}

export type Answer = string | string[];
export type Answers = Record<string, Answer>;

export interface AddressCandidate {
  address: string;
  latitude: number;
  longitude: number;
  score: number;
  inCity: unknown;
  councilDistrict: unknown;
}

export interface SimilarRequests {
  available: boolean;
  count: number;
  requests: unknown[];
}

export interface Contact {
  anonymous: boolean | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  extension: string;
}

export interface ReportInput {
  contact: Contact;
  location: { address: string; latitude: number | null; longitude: number | null };
  answers: Answers;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new ApiError("Could not reach the server. Please try again.");
  }
  const body = (await res.json().catch(() => ({}))) as { data?: T; error?: string; fields?: Record<string, string> };
  if (!res.ok || body.data === undefined) throw new ApiError(body.error ?? "Something went wrong.", body.fields);
  return body.data;
}

export function getForm(): Promise<FormDefinition> {
  return request("/api/form");
}

/**
 * Address matches from our backend; an empty list means nothing matched.
 * Failures are told apart so the field can say what went wrong, and an
 * aborted call rejects with the AbortError so stale searches can be ignored.
 */
export async function searchAddresses(query: string, signal?: AbortSignal): Promise<AddressCandidate[]> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/addresses?q=${encodeURIComponent(query)}`, { signal });
  } catch (error) {
    if (isAbort(error)) throw error;
    throw new ApiError("Could not reach the address service. Check your connection and try again.");
  }
  const body = (await res.json().catch(() => ({}))) as {
    data?: AddressCandidate[];
    error?: string;
    fields?: Record<string, string>;
  };
  if (res.status === 422) throw new ApiError(body.fields?.address ?? "Enter a longer street address.", body.fields);
  if (!res.ok || !Array.isArray(body.data)) {
    throw new ApiError("Address search is unavailable right now. Please try again in a moment.");
  }
  return body.data;
}

export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/** The city form only accepts addresses inside the City of Los Angeles. */
export function isOutsideCity(candidate: AddressCandidate): boolean {
  const inCity = candidate.inCity;
  return inCity !== null && inCity !== undefined && String(inCity).trim().toUpperCase() !== "YES";
}

export function getSimilarRequests(latitude: number, longitude: number): Promise<SimilarRequests> {
  return request(`/api/similar-requests?lat=${latitude}&lng=${longitude}`);
}

export function submitReport(input: ReportInput): Promise<{ id: number }> {
  return request("/api/reports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

/** Questions that apply given the current answers (same rule the backend enforces). */
export function visibleQuestions(form: FormDefinition, answers: Answers): Question[] {
  const byId = new Map(form.questions.map((q) => [q.id, q]));
  const memo = new Map<string, boolean>();
  const isVisible = (q: Question, depth = 0): boolean => {
    const known = memo.get(q.id);
    if (known !== undefined) return known;
    let visible = q.always;
    if (!visible && q.parent && depth < 20) {
      const parent = byId.get(q.parent.id);
      if (parent && isVisible(parent, depth + 1)) {
        const answer = answers[parent.id] ?? parent.defaultValue ?? "";
        const given = Array.isArray(answer) ? answer : [answer];
        visible = given.some((value) => q.parent!.answers.includes(value));
      }
    }
    memo.set(q.id, visible);
    return visible;
  };
  return form.questions.filter((q) => isVisible(q));
}
