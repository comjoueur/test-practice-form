import type { UpstreamAddressCandidate } from "../clients/la311.client";

/**
 * Model: the rules for looking up a "Location Of Issue". The city locator only
 * matches full addresses, so this decides which query texts to try and tidies
 * the candidates that come back.
 */
const CITY_SUFFIX = "Los Angeles, CA";
const MAX_RESULTS = 8;
/**
 * The locator always answers with its nearest guesses. Real matches score in
 * the 90s; guesses for text it could not place were seen at 70-79.
 */
const MIN_SCORE = 80;

/** A city or state is already written: "..., Los Angeles", "..., CA 90012", "... California". */
function hasCityOrState(query: string): boolean {
  return /\b(los angeles|california)\b/i.test(query) || /[,\s]ca\.?,?(\s+\d{5}(-\d{4})?)?$/i.test(query);
}

function addressKey(address: string): string {
  return address.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}

/** About 0.1 m: the same point reported under two spellings counts once. */
function pointKey(candidate: UpstreamAddressCandidate): string {
  return `${candidate.location.y.toFixed(6)},${candidate.location.x.toFixed(6)}`;
}

/**
 * With the city appended, text the locator cannot place comes back as
 * "LOS ANGELES ST & ..." intersections: it matched our suffix, not the user's
 * street. Those are dropped unless the user wrote "Los Angeles" themselves.
 */
function matchesOnlyTheSuffix(candidate: UpstreamAddressCandidate, input: string): boolean {
  return !/los angeles/i.test(input) && /\blos angeles\b/i.test(candidate.address.split(",")[0]);
}

export const AddressModel = {
  /**
   * Query texts to try, in order. A plain street address ("200 N Main St")
   * gets the city appended first, because the locator finds nothing without
   * it; what the user typed is kept as a fallback.
   */
  queries(input: string): string[] {
    const query = input.trim().replace(/\s+/g, " ").replace(/,+$/, "");
    if (hasCityOrState(query)) return [query];
    const zip = query.match(/^(.*?)[,\s]+(\d{5}(?:-\d{4})?)$/);
    const withCity = zip ? `${zip[1]}, ${CITY_SUFFIX} ${zip[2]}` : `${query}, ${CITY_SUFFIX}`;
    return [withCity, query];
  },

  /** Confident matches only, best score first, without repeats of the same address text or the same point. */
  rank(candidates: UpstreamAddressCandidate[]): UpstreamAddressCandidate[] {
    const usable = candidates.filter(
      (c) =>
        typeof c?.address === "string" &&
        c.address.trim() !== "" &&
        Number(c.score) >= MIN_SCORE &&
        Number.isFinite(c.location?.x) &&
        Number.isFinite(c.location?.y),
    );
    const sorted = [...usable].sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
    const seen = new Set<string>();
    const unique: UpstreamAddressCandidate[] = [];
    for (const candidate of sorted) {
      const keys = [`a:${addressKey(candidate.address)}`, `p:${pointKey(candidate)}`];
      if (keys.some((key) => seen.has(key))) continue;
      keys.forEach((key) => seen.add(key));
      unique.push(candidate);
    }
    return unique.slice(0, MAX_RESULTS);
  },

  /** Runs the lookup for each query text until one finds something. An empty list means no match. */
  async search(
    input: string,
    lookup: (query: string) => Promise<UpstreamAddressCandidate[]>,
  ): Promise<UpstreamAddressCandidate[]> {
    for (const query of AddressModel.queries(input)) {
      const found = AddressModel.rank((await lookup(query)).filter((c) => !matchesOnlyTheSuffix(c, input)));
      if (found.length > 0) return found;
    }
    return [];
  },
};
