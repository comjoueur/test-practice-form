import type { Context } from "hono";
import { FormModel } from "../models/form.model";
import { loadForm } from "../models/form.repository";
import { ReportModel } from "../models/report.model";
import type { AppEnv } from "../types";
import { ApiView } from "../views/api.view";

export const ReportController = {
  /**
   * POST /api/reports — validates against the live question list and saves
   * the report in our database. It is not forwarded to the upstream service.
   */
  async create(c: Context<AppEnv>) {
    let body: Record<string, unknown>;
    try {
      body = (await c.req.json()) as Record<string, unknown>;
    } catch {
      return c.json(ApiView.error("Request body must be JSON."), 400);
    }

    const form = await loadForm(c.env, c.executionCtx);
    const contact = ReportModel.validateContact(body.contact);
    const location = ReportModel.validateLocation(body.location);
    const answers = FormModel.validateAnswers(form, body.answers);

    if (!contact.ok || !location.ok || !answers.ok) {
      return c.json(
        ApiView.validationError({
          ...(contact.ok ? {} : contact.errors),
          ...(location.ok ? {} : location.errors),
          ...(answers.ok ? {} : answers.errors),
        }),
        422,
      );
    }

    const report = await new ReportModel(c.env.DB).create(form, contact.data, location.data, answers.answers);
    return c.json(ApiView.reportCreated(report), 201);
  },
};
