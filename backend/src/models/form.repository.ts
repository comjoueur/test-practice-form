import { La311Client } from "../clients/la311.client";
import type { Env } from "../types";
import { type FormDefinition, FormModel } from "./form.model";

const CACHE_SECONDS = 600;

/**
 * Loads the form definition through the upstream client. The upstream config
 * is large and slow, so the mapped result is kept in the edge cache.
 */
export async function loadForm(env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }): Promise<FormDefinition> {
  const cacheKey = new Request(`https://form-cache.internal/${encodeURIComponent(env.LA311_CASE_TYPE)}`);
  const cached = await caches.default.match(cacheKey);
  if (cached) return (await cached.json()) as FormDefinition;

  const client = new La311Client(env.LA311_ORIGIN);
  const caseTypeId = await client.findCaseTypeId(env.LA311_CASE_TYPE);
  const form = FormModel.fromUpstream(await client.fetchCaseTypeDetails(caseTypeId));

  ctx.waitUntil(
    caches.default.put(
      cacheKey,
      new Response(JSON.stringify(form), {
        headers: { "Content-Type": "application/json", "Cache-Control": `max-age=${CACHE_SECONDS}` },
      }),
    ),
  );
  return form;
}
