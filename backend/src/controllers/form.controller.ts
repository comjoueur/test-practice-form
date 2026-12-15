import type { Context } from "hono";
import { La311Client } from "../clients/la311.client";
import { AddressModel } from "../models/address.model";
import { loadForm } from "../models/form.repository";
import type { AppEnv } from "../types";
import { ApiView } from "../views/api.view";

/** Controller for everything the form reads: questions, address check, similar requests. */
export const FormController = {
  /** GET /api/form — steps and every question (upstream: fetchInitialDetails + fetchCaseTypeDetails). */
  async show(c: Context<AppEnv>) {
    return c.json(ApiView.form(await loadForm(c.env, c.executionCtx)));
  },

  /**
   * GET /api/addresses?q= — address candidates (upstream: validateOriginalAddress).
   * No match is 200 with an empty list; only a failing upstream is a 502.
   */
  async addresses(c: Context<AppEnv>) {
    const query = (c.req.query("q") ?? "").trim();
    if (query.length < 3 || query.length > 200) {
      return c.json(ApiView.validationError({ address: "Enter between 3 and 200 characters." }), 422);
    }
    const client = new La311Client(c.env.LA311_ORIGIN);
    const candidates = await AddressModel.search(query, (text) => client.validateOriginalAddress(text));
    return c.json(ApiView.addresses(candidates));
  },

  /** GET /api/similar-requests?lat=&lng= — nearby open requests (upstream: getRelatedCaseLst). */
  async similarRequests(c: Context<AppEnv>) {
    const latitude = Number(c.req.query("lat"));
    const longitude = Number(c.req.query("lng"));
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      return c.json(ApiView.error("lat and lng must be valid coordinates."), 400);
    }
    const envelope = await new La311Client(c.env.LA311_ORIGIN).getRelatedCaseLst(
      c.env.LA311_CASE_TYPE,
      latitude,
      longitude,
    );
    const requests = envelope.isSuccess && Array.isArray(envelope.response) ? envelope.response : [];
    return c.json(ApiView.similarRequests(envelope.isSuccess, requests));
  },
};
