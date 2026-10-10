import { describe, it, expect } from "vitest";
import { Yalidine, YalidineError } from "../src";
import type { FetchLike } from "../src/http";

// A fetch that records the URLs it was asked for and replies with a canned
// list response. Real per-resource mocks come with the msw suite later.
function recordingFetch(payload: unknown): {
  fetch: FetchLike;
  urls: string[];
} {
  const urls: string[] = [];
  const fetch: FetchLike = async (input) => {
    urls.push(String(input));
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetch, urls };
}

function client(fetch: FetchLike): Yalidine {
  return new Yalidine({ id: "12345", token: "secret-token", fetch });
}

describe("Yalidine constructor", () => {
  it("rejects missing credentials", () => {
    expect(() => new Yalidine({ id: "", token: "x" })).toThrow(/id and an API token/);
    expect(() => new Yalidine({ id: "1", token: "" })).toThrow(YalidineError);
  });
});

describe("wilayas", () => {
  it("lists into a Page with the totals", async () => {
    const { fetch } = recordingFetch({
      has_more: false,
      total_data: 58,
      data: [
        { id: 16, name: "Alger", zone: 1, is_deliverable: true },
        { id: 19, name: "Sétif", zone: 3, is_deliverable: true },
      ],
    });

    const page = await client(fetch).wilayas.list();

    expect(page.data).toHaveLength(2);
    expect(page.total).toBe(58);
    expect(page.hasMore).toBe(false);
    expect(page.data[0]!.name).toBe("Alger");
  });

  it("gets one wilaya by id", async () => {
    const { fetch, urls } = recordingFetch({
      has_more: false,
      total_data: 1,
      data: [{ id: 16, name: "Alger", zone: 1, is_deliverable: true }],
    });

    const wilaya = await client(fetch).wilayas.get(16);

    expect(wilaya.name).toBe("Alger");
    expect(urls[0]).toBe("https://api.yalidine.app/v1/wilayas/16");
  });

  it("throws NotFoundError when the lookup is empty", async () => {
    const { fetch } = recordingFetch({ has_more: false, total_data: 0, data: [] });
    await expect(client(fetch).wilayas.get(99)).rejects.toMatchObject({
      code: "not_found",
    });
  });
});

describe("communes", () => {
  it("encodes the filters onto the query", async () => {
    const { fetch, urls } = recordingFetch({ has_more: false, total_data: 0, data: [] });

    await client(fetch).communes.list({ wilaya_id: 16, has_stop_desk: true });

    expect(urls[0]).toBe(
      "https://api.yalidine.app/v1/communes?wilaya_id=16&has_stop_desk=true",
    );
  });
});

describe("quota", () => {
  it("is readable on the client after a call", async () => {
    const fetch: FetchLike = async () =>
      new Response(JSON.stringify({ has_more: false, total_data: 0, data: [] }), {
        status: 200,
        headers: { "content-type": "application/json", "day-quota-left": "9400" },
      });

    const yal = client(fetch);
    await yal.centers.list({ wilaya_id: 16 });

    expect(yal.quota.perDay.left).toBe(9400);
  });
});
