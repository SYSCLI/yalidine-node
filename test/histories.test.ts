import { describe, it, expect } from "vitest";
import { Yalidine } from "../src";
import type { FetchLike } from "../src/http";

function recordingFetch(payload: unknown): { fetch: FetchLike; urls: string[] } {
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

describe("histories.get", () => {
  it("returns the status events for one parcel", async () => {
    const { fetch, urls } = recordingFetch({
      has_more: false,
      total_data: 2,
      data: [
        { tracking: "yal-9F3K21", status: "En préparation", date_status: "2026-06-20 09:12:00", reason: "" },
        { tracking: "yal-9F3K21", status: "Livré", date_status: "2026-06-23 14:05:00", reason: "" },
      ],
    });

    const events = await client(fetch).histories.get("yal-9F3K21");

    expect(urls[0]).toBe("https://api.yalidine.app/v1/histories/yal-9F3K21");
    expect(events).toHaveLength(2);
    expect(events[1]!.status).toBe("Livré");
  });
});

describe("histories.list", () => {
  it("encodes a status filter onto the query", async () => {
    const { fetch, urls } = recordingFetch({ has_more: false, total_data: 0, data: [] });

    const page = await client(fetch).histories.list({ status: "Livré" });

    expect(page.data).toEqual([]);
    expect(urls[0]).toBe("https://api.yalidine.app/v1/histories?status=Livr%C3%A9");
  });
});
