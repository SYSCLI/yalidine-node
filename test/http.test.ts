import { describe, it, expect, vi } from "vitest";
import {
  HttpClient,
  encodeQuery,
  buildHeaders,
  parseRetryAfter,
  type FetchLike,
  type HttpClientConfig,
} from "../src/http";
import { AbortedError, NetworkError, TimeoutError } from "../src/errors";

// A fetch stub that records the last call and returns a canned JSON response.
// Resources are tested against msw later; the transport only needs to prove it
// builds the right request and reads the body back.
function stubFetch(
  body: unknown = {},
  init: ResponseInit = { status: 200 },
): { fetch: FetchLike; calls: { url: string; init: RequestInit }[] } {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch: FetchLike = async (input, requestInit) => {
    calls.push({ url: String(input), init: requestInit ?? {} });
    return new Response(JSON.stringify(body), {
      headers: { "content-type": "application/json" },
      ...init,
    });
  };
  return { fetch, calls };
}

function config(overrides: Partial<HttpClientConfig> = {}): HttpClientConfig {
  return {
    id: "12345",
    token: "secret-token",
    baseUrl: "https://api.yalidine.app/v1/",
    fetch: stubFetch().fetch,
    timeoutMs: 30_000,
    // Default to no retry so a single error surfaces straight away; the retry
    // tests opt in with a higher attempt count.
    retry: { attempts: 1, respectRetryAfter: true },
    ...overrides,
  };
}

// A fetch that returns each queued response in turn, counting the calls.
function sequenceFetch(
  responses: { body: unknown; init: ResponseInit }[],
): { fetch: FetchLike; count: () => number } {
  let i = 0;
  const fetch: FetchLike = async () => {
    const next = responses[Math.min(i, responses.length - 1)]!;
    i++;
    return new Response(JSON.stringify(next.body), {
      headers: { "content-type": "application/json" },
      ...next.init,
    });
  };
  return { fetch, count: () => i };
}

describe("encodeQuery", () => {
  it("returns an empty string when there is nothing to send", () => {
    expect(encodeQuery(undefined)).toBe("");
    expect(encodeQuery({})).toBe("");
    expect(encodeQuery({ wilaya_id: undefined, commune_id: null })).toBe("");
  });

  it("joins arrays with commas instead of repeating the key", () => {
    expect(encodeQuery({ wilaya_id: [16, 19] })).toBe("?wilaya_id=16,19");
  });

  it("drops empty arrays", () => {
    expect(encodeQuery({ wilaya_id: [] })).toBe("");
  });

  it("serializes booleans as the strings true and false", () => {
    expect(encodeQuery({ has_stop_desk: true, is_deliverable: false })).toBe(
      "?has_stop_desk=true&is_deliverable=false",
    );
  });

  it("emits asc and desc as bare flags, never key=value", () => {
    expect(encodeQuery({ order_by: "date_creation", desc: true })).toBe(
      "?order_by=date_creation&desc",
    );
    expect(encodeQuery({ asc: true })).toBe("?asc");
  });

  it("omits a direction flag that is false", () => {
    expect(encodeQuery({ order_by: "tracking", desc: false })).toBe(
      "?order_by=tracking",
    );
  });

  it("percent-encodes keys and scalar values", () => {
    expect(encodeQuery({ tracking: "yal-9F3K21" })).toBe("?tracking=yal-9F3K21");
    expect(encodeQuery({ q: "Bordj Bou" })).toBe("?q=Bordj%20Bou");
  });
});

describe("parseRetryAfter", () => {
  it("reads seconds and HTTP dates, and ignores junk", () => {
    expect(parseRetryAfter("12")).toBe(12);
    expect(parseRetryAfter(null)).toBeUndefined();
    expect(parseRetryAfter("soon")).toBeUndefined();
    const inTen = new Date(Date.now() + 10_000).toUTCString();
    const seconds = parseRetryAfter(inTen)!;
    expect(seconds).toBeGreaterThanOrEqual(8);
    expect(seconds).toBeLessThanOrEqual(10);
    expect(parseRetryAfter(new Date(0).toUTCString())).toBe(0);
  });
});

describe("buildHeaders", () => {
  it("always sends the auth pair and Accept", () => {
    const headers = buildHeaders(config(), false);
    expect(headers["X-API-ID"]).toBe("12345");
    expect(headers["X-API-TOKEN"]).toBe("secret-token");
    expect(headers["Accept"]).toBe("application/json");
    expect(headers["Content-Type"]).toBeUndefined();
  });

  it("adds Content-Type only when there is a body", () => {
    expect(buildHeaders(config(), true)["Content-Type"]).toBe("application/json");
  });
});

describe("HttpClient.request", () => {
  it("sends auth headers and the encoded query on a GET", async () => {
    const { fetch, calls } = stubFetch({ data: [], has_more: false });
    const client = new HttpClient(config({ fetch }));

    await client.request("GET", "parcels", {
      query: { wilaya_id: [16, 19], order_by: "date_creation", desc: true },
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe(
      "https://api.yalidine.app/v1/parcels?wilaya_id=16,19&order_by=date_creation&desc",
    );
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers["X-API-ID"]).toBe("12345");
    expect(headers["Content-Type"]).toBeUndefined();
    expect(calls[0]!.init.body).toBeUndefined();
  });

  it("serializes the body and sets Content-Type on a POST", async () => {
    const { fetch, calls } = stubFetch({ "yal-9F3K21": { success: true } });
    const client = new HttpClient(config({ fetch }));

    await client.request("POST", "parcels", {
      body: [{ order_id: "ORD-1", to_wilaya_name: "Sétif" }],
    });

    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/json");
    expect(calls[0]!.init.body).toBe(
      JSON.stringify([{ order_id: "ORD-1", to_wilaya_name: "Sétif" }]),
    );
  });

  it("keeps the /v1 prefix when the base URL lacks a trailing slash", async () => {
    const { fetch, calls } = stubFetch();
    const client = new HttpClient(
      config({ fetch, baseUrl: "https://api.yalidine.app/v1" }),
    );

    await client.request("GET", "wilayas");

    expect(calls[0]!.url).toBe("https://api.yalidine.app/v1/wilayas");
  });

  it("returns the parsed JSON body", async () => {
    const { fetch } = stubFetch({ total_data: 58, has_more: false });
    const client = new HttpClient(config({ fetch }));

    const body = await client.request<{ total_data: number }>("GET", "wilayas");

    expect(body.total_data).toBe(58);
  });

  it("maps a non-2xx response to the matching typed error", async () => {
    const { fetch } = stubFetch({ message: "Parcel not found" }, { status: 404 });
    const client = new HttpClient(config({ fetch }));

    await expect(
      client.request("GET", "parcels/yal-000000"),
    ).rejects.toMatchObject({
      name: "NotFoundError",
      code: "not_found",
      status: 404,
      message: "Parcel not found",
    });
  });

  it("carries the Retry-After seconds on a 429", async () => {
    const { fetch } = stubFetch(
      { message: "Too many requests" },
      { status: 429, headers: { "retry-after": "12" } },
    );
    const client = new HttpClient(config({ fetch }));

    await expect(client.request("GET", "parcels")).rejects.toMatchObject({
      code: "rate_limit",
      retryAfter: 12,
    });
  });

  it("reads quota from the response headers", async () => {
    const { fetch } = stubFetch(
      { data: [] },
      { status: 200, headers: { "second-quota-left": "4", "day-quota-left": "8800" } },
    );
    const client = new HttpClient(config({ fetch }));

    await client.request("GET", "wilayas");

    expect(client.quota.perSecond.left).toBe(4);
    expect(client.quota.perDay.left).toBe(8800);
  });

  it("still updates quota when the response is an error", async () => {
    const { fetch } = stubFetch(
      { message: "Too many requests" },
      { status: 429, headers: { "second-quota-left": "0", "retry-after": "1" } },
    );
    const client = new HttpClient(config({ fetch }));

    await expect(client.request("GET", "parcels")).rejects.toMatchObject({
      code: "rate_limit",
    });
    expect(client.quota.perSecond.left).toBe(0);
  });

  it("retries a 429 and returns once the call succeeds", async () => {
    const { fetch, count } = sequenceFetch([
      { body: { message: "slow down" }, init: { status: 429, headers: { "retry-after": "0" } } },
      { body: { total_data: 58 }, init: { status: 200 } },
    ]);
    const client = new HttpClient(config({ fetch, retry: { attempts: 3, respectRetryAfter: true } }));

    const body = await client.request<{ total_data: number }>("GET", "wilayas");

    expect(body.total_data).toBe(58);
    expect(count()).toBe(2);
  });

  it("gives up with a RateLimitError after exhausting the attempts", async () => {
    const { fetch, count } = sequenceFetch([
      { body: { message: "slow down" }, init: { status: 429, headers: { "retry-after": "0" } } },
    ]);
    const client = new HttpClient(config({ fetch, retry: { attempts: 3, respectRetryAfter: true } }));

    await expect(client.request("GET", "parcels")).rejects.toMatchObject({
      code: "rate_limit",
    });
    expect(count()).toBe(3);
  });

  it("does not wait out a Retry-After past the cap", async () => {
    const { fetch, count } = sequenceFetch([
      { body: { message: "slow down" }, init: { status: 429, headers: { "retry-after": "3600" } } },
    ]);
    const client = new HttpClient(
      config({ fetch, retry: { attempts: 3, respectRetryAfter: true, maxWaitSeconds: 60 } }),
    );

    await expect(client.request("GET", "parcels")).rejects.toMatchObject({
      code: "rate_limit",
      retryAfter: 3600,
    });
    expect(count()).toBe(1);
  });

  it("stops waiting between retries when the caller aborts", async () => {
    const { fetch, count } = sequenceFetch([
      { body: { message: "slow down" }, init: { status: 429, headers: { "retry-after": "30" } } },
    ]);
    const client = new HttpClient(config({ fetch, retry: { attempts: 3, respectRetryAfter: true } }));
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 20);

    const started = Date.now();
    await expect(
      client.request("GET", "parcels", { signal: controller.signal }),
    ).rejects.toBeInstanceOf(AbortedError);
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(count()).toBe(1);
  });

  it("removes its abort listener from the caller signal", async () => {
    const signal = new AbortController().signal;
    const add = vi.spyOn(signal, "addEventListener");
    const remove = vi.spyOn(signal, "removeEventListener");

    const client = new HttpClient(config({ fetch: stubFetch({ data: [] }).fetch }));
    await client.request("GET", "wilayas", { signal });

    expect(add).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith("abort", add.mock.calls[0]![1]);
  });
});

// A fetch that never answers on its own and rejects once its signal aborts.
const hangingFetch: FetchLike = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  });

describe("transport failures", () => {
  it("raises a TimeoutError when the API is too slow", async () => {
    const client = new HttpClient(config({ fetch: hangingFetch, timeoutMs: 20 }));

    const error = await client.request("GET", "wilayas").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TimeoutError);
    expect(error).toMatchObject({ code: "timeout" });
    expect((error as Error).cause).toBeDefined();
  });

  it("raises an AbortedError when the caller cancels", async () => {
    const client = new HttpClient(config({ fetch: hangingFetch }));
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 10);

    await expect(
      client.request("GET", "wilayas", { signal: controller.signal }),
    ).rejects.toBeInstanceOf(AbortedError);
  });

  it("raises a NetworkError, keeping the cause, when fetch itself fails", async () => {
    const cause = new TypeError("fetch failed");
    const fetch: FetchLike = async () => {
      throw cause;
    };
    const client = new HttpClient(config({ fetch }));

    const error = await client.request("GET", "wilayas").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NetworkError);
    expect((error as Error).cause).toBe(cause);
    expect((error as Error).message).not.toContain("secret-token");
  });
});
