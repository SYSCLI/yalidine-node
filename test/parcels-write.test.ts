import { describe, it, expect } from "vitest";
import { Yalidine, ValidationError } from "../src";
import type { FetchLike } from "../src/http";

function recorder(reply: unknown): {
  fetch: FetchLike;
  calls: { method: string; url: string; body: string | undefined }[];
} {
  const calls: { method: string; url: string; body: string | undefined }[] = [];
  const fetch: FetchLike = async (input, init) => {
    calls.push({
      method: init?.method ?? "GET",
      url: String(input),
      body: init?.body as string | undefined,
    });
    return new Response(JSON.stringify(reply), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetch, calls };
}

function client(fetch: FetchLike): Yalidine {
  return new Yalidine({ id: "12345", token: "secret-token", fetch });
}

describe("parcels.update", () => {
  it("PATCHes the changed fields and returns the parcel", async () => {
    const { fetch, calls } = recorder({
      tracking: "yal-9F3K21",
      order_id: "ORD-1",
      price: 9000,
    });

    const updated = await client(fetch).parcels.update("yal-9F3K21", { price: 9000 });

    expect(calls[0]!.method).toBe("PATCH");
    expect(calls[0]!.url).toBe("https://api.yalidine.app/v1/parcels/yal-9F3K21");
    expect(calls[0]!.body).toBe(JSON.stringify({ price: 9000 }));
    expect(updated.price).toBe(9000);
  });

  it("validates only the fields the patch provides", async () => {
    const { fetch, calls } = recorder({});

    await expect(
      client(fetch).parcels.update("yal-9F3K21", { price: 500_000 }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(calls).toHaveLength(0);
  });
});

describe("parcels.remove", () => {
  // The live API answers a delete with an array of { tracking, deleted }.
  it("deletes one tracking and reports it", async () => {
    const { fetch, calls } = recorder([{ tracking: "yal-9F3K21", deleted: true }]);

    const result = await client(fetch).parcels.remove("yal-9F3K21");

    expect(calls[0]!.method).toBe("DELETE");
    expect(result.deleted).toEqual(["yal-9F3K21"]);
  });

  it("splits a mixed multi-delete into kept and removed", async () => {
    const { fetch, calls } = recorder([
      { tracking: "yal-9F3K21", deleted: true },
      { tracking: "yal-7B2M88", deleted: false },
    ]);

    const result = await client(fetch).parcels.remove(["yal-9F3K21", "yal-7B2M88"]);

    expect(calls[0]!.url).toBe(
      "https://api.yalidine.app/v1/parcels/yal-9F3K21,yal-7B2M88",
    );
    expect(result.deleted).toEqual(["yal-9F3K21"]);
    expect(result.results).toHaveLength(2);
    expect(result.results[1]).toMatchObject({ tracking: "yal-7B2M88", deleted: false });
  });
});
