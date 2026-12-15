/**
 * Client for the upstream MyLA311 site (Salesforce Experience Cloud).
 *
 * The browser never talks to the upstream service: controllers call this
 * client, and it is the only file that knows the upstream wire format.
 * Every data call is a POST to /s/sfsites/aura that runs one Apex method.
 */

/** Envelope every upstream Apex method returns. */
export interface UpstreamEnvelope<T = unknown> {
  isSuccess: boolean;
  message: string | null;
  response: T;
}

export interface UpstreamOption {
  label: string;
  value?: string | null;
}

export interface UpstreamValidation {
  required?: boolean | null;
  minimumLimit?: string | null;
  maximumLimit?: string | null;
  postText?: string | null;
}

export interface UpstreamQuestion {
  iOrder: number;
  sQuestion: string;
  sQuestionType: string;
  brequired?: boolean | string | null;
  sHidden?: boolean | string | null;
  sDisplay?: boolean | string | null;
  sReadOnly?: boolean | string | null;
  sDefaultValue?: string | null;
  sParentQuestion?: string | null;
  sParentAnswer?: string | null;
  sHelpText?: string | null;
  sPlaceHolder?: string | null;
  sFieldtoUpdate?: string | null;
  lstOptions?: UpstreamOption[] | null;
  lstValidations?: UpstreamValidation[] | null;
}

export interface UpstreamCaseTypeDetails {
  allStages: string[];
  inStages: string[];
  objCaseConfigWrapper: {
    sCaseType: string;
    sCaseDescription: string | null;
    sCaseCategory: string | null;
    lstCaseQuestion: UpstreamQuestion[];
  };
}

interface UpstreamCatalogue {
  caseConfigurationList: Array<{
    uxGroup: string;
    caseConfigurations: Array<{ uxType: string; caseConfigId: string }>;
  }>;
}

export interface UpstreamAddressCandidate {
  address: string;
  score: number;
  location: { x: number; y: number };
  attributes?: Record<string, unknown>;
}

export class UpstreamError extends Error {}

const USER_AGENT = "Mozilla/5.0 (compatible; practice-form-backend)";
const CONTEXT_TTL_MS = 10 * 60 * 1000;

/** Aura framework context, scraped from the site's home page and reused per isolate. */
let cachedContext: { origin: string; value: string; expires: number } | null = null;

export class La311Client {
  constructor(private readonly origin: string) {}

  /** Service catalogue: every request type with its (encrypted) config id. */
  async fetchInitialDetails(): Promise<UpstreamCatalogue> {
    return this.unwrap(await this.execute<UpstreamCatalogue>("X11_H_ParentController", "fetchInitialDetails"));
  }

  /** The config id is an encrypted token that changes per visit, so it is looked up by name each time. */
  async findCaseTypeId(caseType: string): Promise<string> {
    const catalogue = await this.fetchInitialDetails();
    const match = catalogue.caseConfigurationList
      .flatMap((group) => group.caseConfigurations)
      .find((config) => config.uxType.trim().toLowerCase() === caseType.trim().toLowerCase());
    if (!match) throw new UpstreamError(`Request type "${caseType}" was not found upstream.`);
    return decodeURIComponent(match.caseConfigId);
  }

  /** Whole form config for one request type: stages and every question. */
  async fetchCaseTypeDetails(caseTypeId: string): Promise<UpstreamCaseTypeDetails> {
    return this.unwrap(
      await this.execute<UpstreamCaseTypeDetails>("X11_RI_ParentController", "fetchCaseTypeDetails", {
        caseTypeId,
        parentWorkOrderId: "",
        isSNC: false,
      }),
    );
  }

  /**
   * Geocodes free-text addresses with the city locator. Upstream answers
   * isSuccess: false when the locator finds no match (for example a street
   * address with no city), so that is an empty list here, not an error.
   * Transport and framework failures still throw from execute().
   */
  async validateOriginalAddress(address: string): Promise<UpstreamAddressCandidate[]> {
    const envelope = await this.execute<unknown>("LA_AddressController", "validateOriginalAddress", { address });
    if (!envelope?.isSuccess) return [];
    const raw = envelope.response;
    let parsed: { candidates?: UpstreamAddressCandidate[] } | null;
    try {
      parsed = typeof raw === "string" ? JSON.parse(raw) : (raw as typeof parsed);
    } catch {
      throw new UpstreamError("Upstream address response was not JSON.");
    }
    return Array.isArray(parsed?.candidates) ? parsed.candidates : [];
  }

  /**
   * Nearby open requests of the same type. The envelope is returned as is,
   * because upstream currently answers isSuccess: false for this call.
   */
  async getRelatedCaseLst(caseType: string, latitude: number, longitude: number): Promise<UpstreamEnvelope<unknown>> {
    return this.execute("X11_RI_ParentController", "getRelatedCaseLst", {
      caseType,
      caseLatitude: latitude,
      caseLongitude: longitude,
    });
  }

  // submitCase is deliberately not implemented: its payload was never
  // captured, and calling it would file a real service request with the city.

  private unwrap<T>(envelope: UpstreamEnvelope<T>): T {
    if (!envelope.isSuccess) throw new UpstreamError("The upstream service reported an error.");
    return envelope.response;
  }

  private async execute<T>(
    classname: string,
    method: string,
    params: Record<string, unknown> = {},
  ): Promise<UpstreamEnvelope<T>> {
    const message = {
      actions: [
        {
          id: "1;a",
          descriptor: "aura://ApexActionController/ACTION$execute",
          callingDescriptor: "UNKNOWN",
          params: { namespace: "", classname, method, params, cacheable: false, isContinuation: false },
        },
      ],
    };
    const body = new URLSearchParams({
      message: JSON.stringify(message),
      "aura.context": await this.context(),
      "aura.pageURI": "/s/",
      "aura.token": "null",
    });

    const res = await fetch(`${this.origin}/s/sfsites/aura?r=1&aura.ApexAction.execute=1`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "User-Agent": USER_AGENT },
      body,
    });
    if (!res.ok) throw new UpstreamError(`Upstream responded with HTTP ${res.status}.`);

    let action: { state?: string; returnValue?: { returnValue?: unknown } } | undefined;
    try {
      action = ((await res.json()) as { actions?: Array<typeof action> }).actions?.[0];
    } catch {
      throw new UpstreamError("Upstream response was not JSON.");
    }
    if (action?.state !== "SUCCESS") {
      cachedContext = null; // a stale framework id is the usual cause; rescrape next time
      throw new UpstreamError(`Upstream action ${method} did not succeed.`);
    }
    const value = action.returnValue?.returnValue;
    return (typeof value === "string" ? JSON.parse(value) : value) as UpstreamEnvelope<T>;
  }

  /** Reads the Aura context (app, framework id, loaded component hashes) from the home page. */
  private async context(): Promise<string> {
    if (cachedContext && cachedContext.origin === this.origin && cachedContext.expires > Date.now()) {
      return cachedContext.value;
    }
    const res = await fetch(`${this.origin}/s/`, { headers: { "User-Agent": USER_AGENT } });
    if (!res.ok) throw new UpstreamError(`Upstream home page responded with HTTP ${res.status}.`);
    const html = await res.text();

    const bootMatch = html.match(/\/s\/sfsites\/l\/(%7B[^/"]+%7D)\//);
    if (!bootMatch) throw new UpstreamError("Could not read the upstream framework context.");
    const boot = JSON.parse(decodeURIComponent(bootMatch[1])) as Record<string, unknown>;
    const fwuid = html.match(/%22fwuid%22%3A%22([^%]+)%22/)?.[1] ?? boot.fwuid;

    const value = JSON.stringify({
      mode: boot.mode ?? "PROD",
      fwuid,
      app: boot.app,
      loaded: boot.loaded,
      dn: [],
      globals: {},
      uad: false,
    });
    cachedContext = { origin: this.origin, value, expires: Date.now() + CONTEXT_TTL_MS };
    return value;
  }
}
