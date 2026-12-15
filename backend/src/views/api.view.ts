import type { UpstreamAddressCandidate } from "../clients/la311.client";
import type { FormDefinition } from "../models/form.model";
import type { Report } from "../models/report.model";

/**
 * View: the JSON shapes our API returns. Upstream field names and error
 * text never reach the browser; only what the form needs is passed on.
 */
export const ApiView = {
  form(form: FormDefinition) {
    return { data: form };
  },

  addresses(candidates: UpstreamAddressCandidate[]) {
    return {
      data: candidates.map((candidate) => ({
        address: candidate.address,
        latitude: candidate.location.y,
        longitude: candidate.location.x,
        score: candidate.score,
        inCity: candidate.attributes?.In_City ?? null,
        councilDistrict: candidate.attributes?.SRCouncilDistrictNo ?? null,
      })),
    };
  },

  similarRequests(available: boolean, requests: unknown[]) {
    return { data: { available, count: requests.length, requests } };
  },

  reportCreated(report: Report) {
    return { data: { id: report.id, createdAt: report.created_at } };
  },

  validationError(errors: Record<string, string>) {
    return { error: "Please fix the highlighted fields.", fields: errors };
  },

  error(message: string) {
    return { error: message };
  },
};
