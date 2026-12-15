import type { Answers, FormDefinition } from "./form.model";

/**
 * Model: contact and location rules plus all database access for reports.
 * Reports are stored in our own D1 database only.
 */
export interface Contact {
  anonymous: boolean;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  extension: string | null;
}

export interface Location {
  address: string;
  latitude: number | null;
  longitude: number | null;
}

export interface Report {
  id: number;
  created_at: string;
}

type Result<T> = { ok: true; data: T } | { ok: false; errors: Record<string, string> };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function coordinate(value: unknown, limit: number): number | null {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
}

export class ReportModel {
  constructor(private readonly db: D1Database) {}

  static validateContact(input: unknown): Result<Contact> {
    const body = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
    const errors: Record<string, string> = {};
    if (typeof body.anonymous !== "boolean") errors.anonymous = "Choose whether to request anonymously.";
    const anonymous = body.anonymous === true;
    const firstName = text(body.firstName);
    const lastName = text(body.lastName);
    const email = text(body.email);
    const phone = text(body.phone);
    const extension = text(body.extension);
    if (!anonymous) {
      if (!firstName) errors.firstName = "First name is required.";
      else if (firstName.length > 80) errors.firstName = "Use 80 characters or fewer.";
      if (!lastName) errors.lastName = "Last name is required.";
      else if (lastName.length > 80) errors.lastName = "Use 80 characters or fewer.";
      if (!email) errors.email = "Email is required.";
      else if (email.length > 200 || !EMAIL_PATTERN.test(email)) errors.email = "Enter a valid email address.";
      if (phone.length > 30) errors.phone = "Use 30 characters or fewer.";
      if (extension.length > 10) errors.extension = "Use 10 characters or fewer.";
    }
    if (Object.keys(errors).length > 0) return { ok: false, errors };
    return {
      ok: true,
      data: {
        anonymous,
        firstName: anonymous ? null : firstName,
        lastName: anonymous ? null : lastName,
        email: anonymous ? null : email,
        phone: anonymous || !phone ? null : phone,
        extension: anonymous || !extension ? null : extension,
      },
    };
  }

  static validateLocation(input: unknown): Result<Location> {
    const body = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
    const address = text(body.address);
    if (!address) return { ok: false, errors: { address: "Location of the issue is required." } };
    if (address.length > 300) return { ok: false, errors: { address: "Use 300 characters or fewer." } };
    return {
      ok: true,
      data: { address, latitude: coordinate(body.latitude, 90), longitude: coordinate(body.longitude, 180) },
    };
  }

  async create(form: FormDefinition, contact: Contact, location: Location, answers: Answers): Promise<Report> {
    // Store answers with their question text so a row is readable on its own.
    const stored = form.questions
      .filter((q) => answers[q.id] !== undefined)
      .map((q) => ({ id: q.id, question: q.label, answer: answers[q.id] }));

    const created = await this.db
      .prepare(
        `INSERT INTO reports
           (case_type, anonymous, first_name, last_name, email, phone, extension, address, latitude, longitude, answers)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         RETURNING id, created_at`,
      )
      .bind(
        form.caseType,
        contact.anonymous ? 1 : 0,
        contact.firstName,
        contact.lastName,
        contact.email,
        contact.phone,
        contact.extension,
        location.address,
        location.latitude,
        location.longitude,
        JSON.stringify(stored),
      )
      .first<Report>();
    if (!created) throw new Error("Insert did not return a row.");
    return created;
  }
}
