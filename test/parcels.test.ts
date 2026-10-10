import { describe, it, expect } from "vitest";
import { Yalidine } from "../src";
import type { FetchLike } from "../src/http";
import type { CreateParcelInput } from "../src";

// Records each call and replies with whatever the test queued for that method.
function recorder(handler: (method: string, url: string, body: string | undefined) => unknown): {
  fetch: FetchLike;
  calls: { method: string; url: string; body: string | undefined }[];
} {
  const calls: { method: string; url: string; body: string | undefined }[] = [];
  const fetch: FetchLike = async (input, init) => {
    const method = init?.method ?? "GET";
    const body = init?.body as string | undefined;
    calls.push({ method, url: String(input), body });
    return new Response(JSON.stringify(handler(method, String(input), body)), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetch, calls };
}

function client(fetch: FetchLike): Yalidine {
  return new Yalidine({ id: "12345", token: "secret-token", fetch });
}

// A valid-looking parcel; the validation guards arrive in a later step.
function parcel(orderId: string): CreateParcelInput {
  return {
    order_id: orderId,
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
}

describe("parcels.get", () => {
  it("returns a single parcel by tracking", async () => {
    const { fetch, calls } = recorder(() => ({
      has_more: false,
      total_data: 1,
      data: [{ tracking: "yal-9F3K21", order_id: "ORD-1", last_status: "Livré" }],
    }));

    const found = await client(fetch).parcels.get("yal-9F3K21");

    expect(found.tracking).toBe("yal-9F3K21");
    expect(calls[0]!.url).toBe("https://api.yalidine.app/v1/parcels/yal-9F3K21");
  });

  it("returns an array when given several trackings", async () => {
    const { fetch, calls } = recorder(() => ({
      has_more: false,
      total_data: 2,
      data: [{ tracking: "yal-9F3K21" }, { tracking: "yal-7B2M88" }],
    }));

    const found = await client(fetch).parcels.get(["yal-9F3K21", "yal-7B2M88"]);

    expect(found).toHaveLength(2);
    expect(calls[0]!.url).toBe(
      "https://api.yalidine.app/v1/parcels/yal-9F3K21,yal-7B2M88",
    );
  });
});

describe("parcels.createMany", () => {
  it("splits a partial batch failure into created and failed", async () => {
    const { fetch, calls } = recorder(() => ({
      "ORD-1": {
        success: true,
        order_id: "ORD-1",
        tracking: "yal-9F3K21",
        import_id: 1,
        label: "https://yalidine.app/labels/yal-9F3K21",
        labels: "https://yalidine.app/labels/yal-9F3K21",
      },
      "ORD-2": {
        success: false,
        order_id: "ORD-2",
        message: "to_commune_name is unknown for this wilaya",
      },
    }));

    const result = await client(fetch).parcels.createMany([
      parcel("ORD-1"),
      parcel("ORD-2"),
    ]);

    expect(calls[0]!.method).toBe("POST");
    expect(result.created).toHaveLength(1);
    expect(result.created[0]!.tracking).toBe("yal-9F3K21");
    expect(result.failed).toEqual([
      { orderId: "ORD-2", message: "to_commune_name is unknown for this wilaya" },
    ]);
    expect(Object.keys(result.byOrderId)).toEqual(["ORD-1", "ORD-2"]);
  });
  it("returns an empty result for an empty batch without a request", async () => {
    const { fetch, calls } = recorder(() => ({}));

    const result = await client(fetch).parcels.createMany([]);

    expect(result).toEqual({ created: [], failed: [], byOrderId: {} });
    expect(calls).toHaveLength(0);
  });
});

describe("parcels.create", () => {
  it("returns the created parcel on success", async () => {
    const { fetch } = recorder(() => ({
      "ORD-1": {
        success: true,
        order_id: "ORD-1",
        tracking: "yal-9F3K21",
        import_id: 1,
        label: "https://yalidine.app/labels/yal-9F3K21",
        labels: "https://yalidine.app/labels/yal-9F3K21",
      },
    }));

    const created = await client(fetch).parcels.create(parcel("ORD-1"));
    expect(created.tracking).toBe("yal-9F3K21");
  });

  it("throws with the API message when the single create fails", async () => {
    const { fetch } = recorder(() => ({
      "ORD-9": { success: false, order_id: "ORD-9", message: "price exceeds the limit" },
    }));

    await expect(client(fetch).parcels.create(parcel("ORD-9"))).rejects.toThrow(
      /price exceeds the limit/,
    );
  });
});
