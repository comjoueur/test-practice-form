import type { UpstreamCaseTypeDetails, UpstreamQuestion } from "../clients/la311.client";

/**
 * Model: turns the upstream form config into our own question list, and
 * owns the rules for which questions show and whether answers are valid.
 */
export type QuestionType = "select" | "multiselect" | "text" | "phone" | "number";

export interface Question {
  id: string;
  order: number;
  label: string;
  type: QuestionType;
  required: boolean;
  /** Hidden questions are never rendered; their default value is submitted. */
  hidden: boolean;
  defaultValue: string | null;
  /** Shown without depending on another answer. */
  always: boolean;
  /** Shown only when the parent question is visible and has one of these answers. */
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
  /** Every step the wizard can show, and the ones active for this request type. */
  allSteps: string[];
  steps: string[];
  questions: Question[];
}

export type Answer = string | string[];
export type Answers = Record<string, Answer>;

const TYPE_MAP: Record<string, QuestionType> = {
  Picklist: "select",
  MultiPicklist: "multiselect",
  Text: "text",
  TextArea: "text",
  Phone: "phone",
  NumberIncrement: "number",
  Number: "number",
};

function flag(value: unknown): boolean {
  return value === true || value === "true";
}

function toNumber(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function stripHtml(value: string | null | undefined): string | null {
  const text = (value ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  return text || null;
}

function questionId(q: UpstreamQuestion): string {
  return `q${q.iOrder}`;
}

export const FormModel = {
  /** Maps the upstream config to our question list, dropping questions that can never show. */
  fromUpstream(details: UpstreamCaseTypeDetails): FormDefinition {
    const config = details.objCaseConfigWrapper;
    const upstream = [...config.lstCaseQuestion].sort((a, b) => a.iOrder - b.iOrder);
    const idByLabel = new Map<string, string>();
    for (const q of upstream) if (!idByLabel.has(q.sQuestion)) idByLabel.set(q.sQuestion, questionId(q));

    const questions: Question[] = [];
    for (const q of upstream) {
      const parentId = q.sParentQuestion ? idByLabel.get(q.sParentQuestion) : undefined;
      const always = flag(q.sDisplay) || !q.sParentQuestion;
      // Orphans depend on a parent question that is not part of this request type.
      if (!always && !parentId) continue;

      const validation = q.lstValidations?.[0];
      const type = TYPE_MAP[q.sQuestionType] ?? "text";
      const limitMax = toNumber(validation?.maximumLimit);
      questions.push({
        id: questionId(q),
        order: q.iOrder,
        label: q.sQuestion,
        type,
        required: flag(q.brequired),
        hidden: flag(q.sHidden),
        defaultValue: q.sDefaultValue || null,
        always,
        parent:
          !always && parentId
            ? { id: parentId, answers: (q.sParentAnswer ?? "").split(";").map((a) => a.trim()).filter(Boolean) }
            : null,
        options: (q.lstOptions ?? [])
          .map((option) => (option.label ?? "").trim())
          .filter((label) => label && !/^(--|select\b)/i.test(label)),
        min: type === "number" ? (toNumber(validation?.minimumLimit) ?? 1) : null,
        max: type === "number" ? limitMax : null,
        maxLength: type === "number" ? null : limitMax,
        helpText: q.sHelpText || null,
        placeholder: q.sPlaceHolder || null,
        note: stripHtml(validation?.postText),
      });
    }

    return {
      caseType: config.sCaseType,
      description: config.sCaseDescription,
      category: config.sCaseCategory,
      allSteps: details.allStages,
      steps: details.inStages,
      questions,
    };
  },

  /** Questions that apply given the current answers, in form order. */
  visibleQuestions(form: FormDefinition, answers: Answers): Question[] {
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
  },

  /** Checks answers against the form and returns only the ones that apply. */
  validateAnswers(
    form: FormDefinition,
    input: unknown,
  ): { ok: true; answers: Answers } | { ok: false; errors: Record<string, string> } {
    const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
    const given: Answers = {};
    for (const [key, value] of Object.entries(raw)) {
      if (typeof value === "string") given[key] = value.trim();
      else if (Array.isArray(value)) given[key] = value.filter((v): v is string => typeof v === "string");
      else if (typeof value === "number") given[key] = String(value);
    }

    const errors: Record<string, string> = {};
    const answers: Answers = {};
    for (const q of FormModel.visibleQuestions(form, given)) {
      if (q.hidden) {
        if (q.defaultValue) answers[q.id] = q.defaultValue;
        continue;
      }
      const value = given[q.id];
      const empty = value === undefined || value.length === 0;
      if (empty) {
        if (q.required) errors[q.id] = "This question is required.";
        continue;
      }
      if (q.type === "multiselect") {
        const list = Array.isArray(value) ? value : [value];
        if (list.some((v) => !q.options.includes(v))) errors[q.id] = "Choose from the listed options.";
        else answers[q.id] = list;
        continue;
      }
      if (Array.isArray(value)) {
        errors[q.id] = "Give a single answer.";
        continue;
      }
      if (q.type === "select" && !q.options.includes(value)) errors[q.id] = "Choose one of the listed options.";
      else if (q.type === "number") {
        const n = Number(value);
        const min = q.min ?? 1;
        const max = q.max ?? Number.MAX_SAFE_INTEGER;
        if (!Number.isInteger(n) || n < min || n > max) errors[q.id] = `Enter a whole number from ${min} to ${max}.`;
      } else if (q.maxLength !== null && value.length > q.maxLength) {
        errors[q.id] = `Use ${q.maxLength} characters or fewer.`;
      }
      if (!errors[q.id]) answers[q.id] = value;
    }

    return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, answers };
  },
};
