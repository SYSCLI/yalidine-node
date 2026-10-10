import { describe, it, expect } from "vitest";
import { Yalidine, ValidationError, RequestError } from "../src";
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

describe("unexpected response shapes", () => {
  const input = {
    order_id: "ORD-1",
    from_wilaya_name: "Batna",
    firstname: "Amine",
    familyname: "Khelifi",
    contact_phone: "0661234567",
    address: "12 Rue Didouche Mourad",
    to_commune_name: "Alger Centre",
    to_wilaya_name: "Alger",
    product_list: "Casque audio",
    price: 8500,
    do_insurance: false,
    declared_value: 8500,
    length: 25,
    width: 20,
    height: 15,
    weight: 2,
    freeshipping: false,
    is_stopdesk: false,
    has_exchange: false,
  };

  it("raises a RequestError when create answers with something other than a map", async () => {
    for (const reply of [null, "ok", [1, 2], { "ORD-1": "yes" }]) {
      const { fetch } = recorder(reply);
      await expect(client(fetch).parcels.createMany([input])).rejects.toBeInstanceOf(
        RequestError,
      );
    }
  });

  it("raises a RequestError when update returns no parcel", async () => {
    const { fetch } = recorder({ data: [] });
    await expect(
      client(fetch).parcels.update("yal-9F3K21", { price: 100 }),
    ).rejects.toBeInstanceOf(RequestError);
  });

  it("raises a RequestError when delete does not answer with a list", async () => {
    const { fetch } = recorder({ "yal-9F3K21": true });
    await expect(client(fetch).parcels.remove("yal-9F3K21")).rejects.toBeInstanceOf(
      RequestError,
    );
  });
});
