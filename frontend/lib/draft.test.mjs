// Unit tests for the pure draft logic. No test framework: run with
//   npm test   (node --experimental-strip-types --test lib/*.test.mjs)
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DRAFT_KEY,
  DRAFT_TTL_MS,
  DRAFT_VERSION,
  buildDraft,
  dataKey,
  describeAge,
  hasProgress,
  parseDraft,
  resolveStep,
  slugToStep,
  stepToSlug,
} from "./draft.ts";

const STEPS = ["Contact Details", "Request Details", "Review Similar Request", "Review & Submit"];
const [CONTACT, DETAILS, SIMILAR, REVIEW] = STEPS;
const NOW = 1_800_000_000_000;
const EMPTY_CONTACT = { anonymous: null, firstName: "", lastName: "", email: "", phone: "", extension: "" };
const EMPTY = { contact: EMPTY_CONTACT, addressQuery: "", candidates: null, location: null, answers: {}, similarSkipped: false };
const PLACE = { address: "200 N MAIN ST", latitude: 34.05, longitude: -118.24, score: 100 };
const FILLED = {
  contact: { ...EMPTY_CONTACT, anonymous: false, firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" },
  addressQuery: "200 n main",
  candidates: [PLACE],
  location: PLACE,
  answers: { q4: "No", q15: ["Monitors"] },
  similarSkipped: true,
};
const context = (over = {}) => ({
  now: NOW,
  caseType: "Illegal Dumping Item Pickup",
  questionIds: ["q4", "q15"],
  steps: STEPS,
  detailsStep: DETAILS,
  ...over,
});
const saved = (over = {}, data = FILLED) =>
  JSON.stringify({
    ...buildDraft(data, { caseType: "Illegal Dumping Item Pickup", step: REVIEW, furthest: REVIEW, now: NOW - 60_000 }),
    ...over,
  });

test("step slugs are readable and round-trip", () => {
  assert.deepEqual(STEPS.map(stepToSlug), [
    "contact-details",
    "request-details",
    "review-similar-request",
    "review-submit",
  ]);
  for (const step of STEPS) assert.equal(slugToStep(stepToSlug(step), STEPS), step);
  assert.equal(slugToStep("request-type", STEPS), null);
  assert.equal(slugToStep("nonsense", STEPS), null);
  assert.equal(slugToStep("", STEPS), null);
  assert.equal(slugToStep(null, STEPS), null);
});

test("resolveStep clamps to the furthest step reached", () => {
  assert.equal(resolveStep(REVIEW, CONTACT, STEPS), CONTACT);
  assert.equal(resolveStep(REVIEW, DETAILS, STEPS), DETAILS);
  assert.equal(resolveStep(DETAILS, REVIEW, STEPS), DETAILS);
  assert.equal(resolveStep(null, REVIEW, STEPS), CONTACT);
  assert.equal(resolveStep("Unknown", REVIEW, STEPS), CONTACT);
  assert.equal(resolveStep(REVIEW, "Unknown", STEPS), CONTACT);
});

test("resolveStep falls back past a step that cannot be shown", () => {
  const blocked = (step) => step === SIMILAR;
  assert.equal(resolveStep(SIMILAR, REVIEW, STEPS, blocked), DETAILS);
  assert.equal(resolveStep(REVIEW, REVIEW, STEPS, blocked), REVIEW);
});

test("hasProgress ignores an untouched form, whatever its default contact is", () => {
  assert.equal(hasProgress(EMPTY, EMPTY_CONTACT), false);
  const preset = { ...EMPTY_CONTACT, anonymous: true };
  assert.equal(hasProgress({ ...EMPTY, contact: preset }, preset), false);
  assert.equal(hasProgress({ ...EMPTY, addressQuery: "   " }, EMPTY_CONTACT), false);
  assert.equal(hasProgress({ ...EMPTY, answers: { q4: "", q15: [] } }, EMPTY_CONTACT), false);
  assert.equal(hasProgress({ ...EMPTY, similarSkipped: true }, EMPTY_CONTACT), false);
});

test("hasProgress notices anything typed or chosen", () => {
  assert.equal(hasProgress({ ...EMPTY, contact: { ...EMPTY_CONTACT, anonymous: true } }, EMPTY_CONTACT), true);
  assert.equal(hasProgress({ ...EMPTY, contact: { ...EMPTY_CONTACT, phone: "5" } }, EMPTY_CONTACT), true);
  assert.equal(hasProgress({ ...EMPTY, addressQuery: "200" }, EMPTY_CONTACT), true);
  assert.equal(hasProgress({ ...EMPTY, location: PLACE }, EMPTY_CONTACT), true);
  assert.equal(hasProgress({ ...EMPTY, answers: { q4: "No" } }, EMPTY_CONTACT), true);
});

test("a draft round-trips through storage form", () => {
  const draft = parseDraft(saved(), context());
  assert.equal(draft.version, DRAFT_VERSION);
  assert.equal(draft.savedAt, NOW - 60_000);
  assert.equal(draft.step, REVIEW);
  assert.equal(draft.furthest, REVIEW);
  assert.equal(dataKey(draft), dataKey(FILLED));
  assert.ok(DRAFT_KEY.endsWith(`v${DRAFT_VERSION}`));
});

test("buildDraft keeps only the fields worth saving", () => {
  const noisy = { ...FILLED, errors: { email: "bad" }, similar: { count: 3 }, submitting: true };
  const draft = buildDraft(noisy, { caseType: "X", step: DETAILS, furthest: DETAILS, now: NOW });
  assert.deepEqual(Object.keys(draft).sort(), [
    "addressQuery", "answers", "candidates", "caseType", "contact", "furthest",
    "location", "savedAt", "similarSkipped", "step", "version",
  ]);
});

test("unusable drafts are rejected", () => {
  assert.equal(parseDraft(null, context()), null);
  assert.equal(parseDraft("", context()), null);
  assert.equal(parseDraft("{not json", context()), null);
  assert.equal(parseDraft("[]", context()), null);
  assert.equal(parseDraft("null", context()), null);
  assert.equal(parseDraft(saved({ version: DRAFT_VERSION + 1 }), context()), null);
  assert.equal(parseDraft(saved({ caseType: "Graffiti Removal" }), context()), null);
  assert.equal(parseDraft(saved({ step: "Request Type" }), context()), null);
  assert.equal(parseDraft(saved({ savedAt: "yesterday" }), context()), null);
  assert.equal(parseDraft(saved({ contact: { anonymous: "yes" } }), context()), null);
  assert.equal(parseDraft(saved({ answers: [] }), context()), null);
  assert.equal(parseDraft(saved({ location: { address: "x" } }), context()), null);
  assert.equal(parseDraft(saved({ addressQuery: 5 }), context()), null);
});

test("drafts expire after 24 hours", () => {
  assert.notEqual(parseDraft(saved({ savedAt: NOW - DRAFT_TTL_MS + 1 }), context()), null);
  assert.equal(parseDraft(saved({ savedAt: NOW - DRAFT_TTL_MS }), context()), null);
  assert.equal(parseDraft(saved({ savedAt: NOW + DRAFT_TTL_MS }), context()), null);
});

test("answers to questions that no longer exist are dropped, and the step falls back", () => {
  const draft = parseDraft(saved(), context({ questionIds: ["q4"] }));
  assert.deepEqual(draft.answers, { q4: "No" });
  assert.equal(draft.step, DETAILS);
  assert.equal(draft.furthest, DETAILS);
  assert.equal(draft.contact.firstName, "Ada");
});

test("a draft without a location cannot be past the details step", () => {
  const draft = parseDraft(saved({ location: null }), context());
  assert.equal(draft.furthest, DETAILS);
  assert.equal(draft.step, DETAILS);
  const early = parseDraft(saved({ location: null, step: CONTACT, furthest: CONTACT }), context());
  assert.equal(early.step, CONTACT);
  assert.equal(early.furthest, CONTACT);
});

test("the step is never past the furthest step, and a bad furthest falls back to the step", () => {
  assert.equal(parseDraft(saved({ step: REVIEW, furthest: DETAILS }), context()).step, DETAILS);
  assert.equal(parseDraft(saved({ step: DETAILS, furthest: "nope" }), context()).furthest, DETAILS);
});

test("malformed candidates are dropped without losing the draft", () => {
  const draft = parseDraft(saved({ candidates: [PLACE, { address: 1 }, null] }), context());
  assert.equal(draft.candidates.length, 1);
  assert.equal(parseDraft(saved({ candidates: "x" }), context()).candidates, null);
});

test("the restored location is the same object as its candidate", () => {
  const other = { ...PLACE, address: "200 S MAIN ST", latitude: 34.04 };
  const draft = parseDraft(saved({ candidates: [other, PLACE] }), context());
  assert.equal(draft.location, draft.candidates[1]);
});

test("describeAge", () => {
  assert.equal(describeAge(NOW - 20_000, NOW), "just now");
  assert.equal(describeAge(NOW - 60_000, NOW), "1 minute ago");
  assert.equal(describeAge(NOW - 59 * 60_000, NOW), "59 minutes ago");
  assert.equal(describeAge(NOW - 60 * 60_000, NOW), "1 hour ago");
  assert.equal(describeAge(NOW - 23 * 60 * 60_000, NOW), "23 hours ago");
});
