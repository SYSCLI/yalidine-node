// Low-level transport for the Yalidine client. Everything that touches the
// network goes through here: header construction, query encoding, the timeout,
// quota tracking, the 429 retry, and JSON parsing. Resources call `request` and
// never build a URL themselves.

import {
  AbortedError,
  errorFromResponse,
  NetworkError,
  RateLimitError,
  RequestError,
  TimeoutError,
  YalidineError,
} from "./errors";
import { createQuota, updateQuota, type Quota } from "./quota";

export type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

/** A fetch implementation compatible with the platform global. */
export type FetchLike = typeof globalThis.fetch;

export interface RetryConfig {
  /** Total attempts including the first. 1 disables retrying. */
  attempts: number;
  /** Wait the Retry-After header when the API sends one. */
  respectRetryAfter: boolean;
  /**
   * Longest Retry-After, in seconds, worth waiting for. A longer one surfaces
   * the RateLimitError straight away. Defaults to 60.
   */
  maxWaitSeconds?: number;
}

const DEFAULT_MAX_WAIT_SECONDS = 60;

/** Wait `ms`, or reject with the signal's reason as soon as it aborts. */
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * One query parameter. Arrays become a single comma-joined value; `undefined`
 * and `null` are dropped entirely.
 */
export type QueryValue =
  | string
  | number
  | boolean
  | ReadonlyArray<string | number>
  | null
  | undefined;

export type QueryParams = Record<string, QueryValue>;

export interface HttpClientConfig {
  id: string;
  token: string;
  /** Trailing slash is optional; it is added if missing. */
  baseUrl: string;
  fetch: FetchLike;
  timeoutMs: number;
  retry: RetryConfig;
}

export interface RequestOptions {
  query?: QueryParams;
  /** Serialized as JSON. Its presence is what adds the Content-Type header. */
  body?: unknown;
  /** Caller cancellation, merged with the per-request timeout. */
  signal?: AbortSignal;
}

/**
 * Turn a params object into a query string, including the leading `?`. Returns
 * an empty string when nothing survives filtering.
 *
 * The rules come straight from the API's quirks:
 * - `undefined` and `null` are dropped, as are empty arrays.
 * - Booleans go over the wire as the strings `"true"` and `"false"`.
 * - Arrays are comma-joined into one value: `wilaya_id=16,19`, not repeated keys.
 * - `asc` and `desc` are sort-direction flags. The API wants them as bare keys
 *   with no value (`order_by=date_creation&desc`), so they are never `key=value`.
 */
export function encodeQuery(params: QueryParams | undefined): string {
  if (!params) return "";

  const parts: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;

    if (key === "asc" || key === "desc") {
      if (value) parts.push(encodeURIComponent(key));
      continue;
    }

    if (Array.isArray(value)) {
      if (value.length === 0) continue;
      const joined = value
        .map((item) => encodeURIComponent(String(item)))
        .join(",");
      parts.push(`${encodeURIComponent(key)}=${joined}`);
      continue;
    }

    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }

  return parts.length ? `?${parts.join("&")}` : "";
}

/** Build the headers every request carries, plus Content-Type when sending a body. */
export function buildHeaders(
  config: HttpClientConfig,
  hasBody: boolean,
): Record<string, string> {
  const headers: Record<string, string> = {
    "X-API-ID": config.id,
    "X-API-TOKEN": config.token,
    Accept: "application/json",
  };
  if (hasBody) headers["Content-Type"] = "application/json";
  return headers;
}

/**
 * Read a Retry-After header into a number of seconds. The header is either a
 * delta in seconds or an HTTP date, so both forms are handled; anything else
 * returns undefined.
 */
export function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;

  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds);

  const at = Date.parse(value);
  if (Number.isNaN(at)) return undefined;
  return Math.max(0, Math.round((at - Date.now()) / 1000));
}

export class HttpClient {
  private readonly config: HttpClientConfig;
  private readonly quotaState: Quota = createQuota();

  /** The most recent quota reading. Updated after every response. */
  get quota(): Quota {
    return this.quotaState;
  }

  constructor(config: HttpClientConfig) {
    // new URL() treats a base without a trailing slash as a file and drops the
    // last path segment, which would silently delete the `/v1` prefix. Pin it.
    this.config = {
      ...config,
      baseUrl: config.baseUrl.endsWith("/")
        ? config.baseUrl
        : `${config.baseUrl}/`,
    };
  }

  /**
   * Send a request, retrying on 429 up to `retry.attempts`. Retrying is on by
   * default because Yalidine bans accounts that keep hammering past the limit,
   * so a brief backoff is safer than letting the call fail straight through.
   */
  async request<T>(
    method: HttpMethod,
    path: string,
    options: RequestOptions = {},
  ): Promise<T> {
    const maxAttempts = Math.max(1, this.config.retry.attempts);

    for (let attempt = 1; ; attempt++) {
      try {
        return await this.send<T>(method, path, options);
      } catch (error) {
        if (error instanceof RateLimitError && attempt < maxAttempts) {
          const wait = this.backoffMs(error, attempt);
          if (wait === undefined) throw error;
          try {
            await sleep(wait, options.signal);
          } catch (reason) {
            throw new AbortedError(undefined, { cause: reason });
          }
          continue;
        }
        throw error;
      }
    }
  }

  /**
   * Wait the API's Retry-After when offered, otherwise an exponential backoff.
   * Undefined means the Retry-After is past the cap and not worth waiting for.
   */
  private backoffMs(error: RateLimitError, attempt: number): number | undefined {
    if (this.config.retry.respectRetryAfter && error.retryAfter !== undefined) {
      const cap = this.config.retry.maxWaitSeconds ?? DEFAULT_MAX_WAIT_SECONDS;
      return error.retryAfter > cap ? undefined : error.retryAfter * 1000;
    }
    return Math.min(2 ** (attempt - 1) * 500, 30_000);
  }

  private async send<T>(
    method: HttpMethod,
    path: string,
    options: RequestOptions,
  ): Promise<T> {
    const hasBody = options.body !== undefined;
    const url = new URL(path, this.config.baseUrl);
    // Pagination links are absolute. Never carry the credentials to a host
    // other than the configured API.
    if (url.origin !== new URL(this.config.baseUrl).origin) {
      throw new RequestError(
        `Refusing to send credentials to ${url.origin}; it does not match the base URL.`,
      );
    }
    // Append our own query string rather than using URLSearchParams: it would
    // re-encode the commas in array values and has no notion of bare flags.
    const target = `${url.toString()}${encodeQuery(options.query)}`;

    const headers = buildHeaders(this.config, hasBody);

    const controller = new AbortController();
    let timedOut = false;
    const timer =
      this.config.timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, this.config.timeoutMs)
        : undefined;
    const signal = options.signal;
    const onAbort = (): void => controller.abort(signal?.reason);
    if (signal?.aborted) onAbort();
    else signal?.addEventListener("abort", onAbort, { once: true });

    const fetchImpl = this.config.fetch;
    try {
      const response = await fetchImpl(target, {
        method,
        headers,
        body: hasBody ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      // Refresh quota from every response, success or failure: a 429 is exactly
      // when the caller most needs to see how little is left.
      updateQuota(this.quotaState, response.headers);

      const text = await response.text();
      let data: unknown;
      try {
        data = text ? JSON.parse(text) : undefined;
      } catch {
        // Some error pages are HTML, not JSON. Keep the raw text to report.
        data = text;
      }

      if (!response.ok) {
        const retryAfter = parseRetryAfter(response.headers.get("retry-after"));
        throw errorFromResponse(response.status, data, retryAfter);
      }

      return data as T;
    } catch (error) {
      // Everything leaves as a YalidineError, transport failures included.
      if (error instanceof YalidineError) throw error;
      if (timedOut) {
        throw new TimeoutError(
          `Yalidine did not answer within ${this.config.timeoutMs} ms.`,
          { cause: error },
        );
      }
      if (signal?.aborted) throw new AbortedError(undefined, { cause: error });
      const reason = error instanceof Error ? error.message : String(error);
      throw new NetworkError(`Could not reach Yalidine: ${reason}`, {
        cause: error,
      });
    } finally {
      if (timer) clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }
}
