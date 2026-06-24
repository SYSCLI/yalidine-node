// Low-level transport for the Yalidine client. Everything that touches the
// network goes through here: header construction, query encoding, the timeout,
// and JSON parsing. Resources call `request` and never build a URL themselves.
//
// Quota parsing and 429 retry arrive in later steps and slot into this same
// `request` method.

import { errorFromResponse } from "./errors";
import { createQuota, updateQuota, type Quota } from "./quota";

export type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

/** A fetch implementation compatible with the platform global. */
export type FetchLike = typeof globalThis.fetch;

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

  async request<T>(
    method: HttpMethod,
    path: string,
    options: RequestOptions = {},
  ): Promise<T> {
    const hasBody = options.body !== undefined;
    const url = new URL(path, this.config.baseUrl);
    // Append our own query string rather than using URLSearchParams: it would
    // re-encode the commas in array values and has no notion of bare flags.
    const target = `${url.toString()}${encodeQuery(options.query)}`;

    const headers = buildHeaders(this.config, hasBody);

    const controller = new AbortController();
    const timer =
      this.config.timeoutMs > 0
        ? setTimeout(() => controller.abort(), this.config.timeoutMs)
        : undefined;
    if (options.signal) {
      if (options.signal.aborted) controller.abort();
      else
        options.signal.addEventListener("abort", () => controller.abort(), {
          once: true,
        });
    }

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
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
