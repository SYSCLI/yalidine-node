import { HttpClient, type FetchLike, type RetryConfig } from "./http";
import { ValidationError } from "./errors";
import type { Quota } from "./quota";
import { Wilayas } from "./resources/wilayas";
import { Communes } from "./resources/communes";
import { Centers } from "./resources/centers";
import { FeesResource } from "./resources/fees";
import { Parcels } from "./resources/parcels";
import { Histories } from "./resources/histories";

const DEFAULT_BASE_URL = "https://api.yalidine.app/v1/";
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_RETRY: RetryConfig = { attempts: 3, respectRetryAfter: true };

export interface YalidineOptions {
  id: string;
  token: string;
  /** Defaults to the production v1 endpoint. */
  baseUrl?: string;
  /** Per-request timeout in milliseconds. Defaults to 30000. */
  timeoutMs?: number;
  /** Override either retry field; the rest keep their defaults. */
  retry?: Partial<RetryConfig>;
  /** Supply a fetch for older runtimes or for tests. Defaults to the global. */
  fetch?: FetchLike;
}

export class Yalidine {
  readonly wilayas: Wilayas;
  readonly communes: Communes;
  readonly centers: Centers;
  readonly fees: FeesResource;
  readonly parcels: Parcels;
  readonly histories: Histories;

  private readonly http: HttpClient;

  constructor(options: YalidineOptions) {
    if (!options.id || !options.token) {
      throw new ValidationError(
        [{ field: options.id ? "token" : "id", message: "is required" }],
        "Yalidine needs both an API id and an API token.",
      );
    }

    const fetchImpl = options.fetch ?? globalThis.fetch;
    if (typeof fetchImpl !== "function") {
      throw new ValidationError(
        [{ field: "fetch", message: "is not available" }],
        "No fetch is available. Run on Node 18+ or pass one in options.fetch.",
      );
    }

    this.http = new HttpClient({
      id: options.id,
      token: options.token,
      baseUrl: options.baseUrl ?? DEFAULT_BASE_URL,
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      retry: { ...DEFAULT_RETRY, ...options.retry },
      fetch: fetchImpl,
    });

    this.wilayas = new Wilayas(this.http);
    this.communes = new Communes(this.http);
    this.centers = new Centers(this.http);
    this.fees = new FeesResource(this.http);
    this.parcels = new Parcels(this.http);
    this.histories = new Histories(this.http);
  }

  /** The latest rate-limit reading, refreshed after every request. */
  get quota(): Quota {
    return this.http.quota;
  }
}
