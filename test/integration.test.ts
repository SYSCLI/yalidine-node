import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setupServer } from "msw/node";
import { http, HttpResponse } from "msw";
import { Yalidine } from "../src";

// These run the client through the real global fetch, with msw answering at the
// network boundary. The injected-fetch unit tests cover the edge cases; this
// proves the whole path holds together against mocked endpoints.

const base = "https://api.yalidine.app/v1";
const quotaHeaders = { "x-second-quota-left": "5", "x-day-quota-left": "9000" };

const server = setupServer(
  http.get(`${base}/wilayas`, () =>
    HttpResponse.json(
      {
        has_more: false,
        total_data: 58,
        data: [
          { id: 16, name: "Alger", zone: 1, is_deliverable: true },
          { id: 19, name: "Sétif", zone: 3, is_deliverable: true },
        ],
      },
      { headers: quotaHeaders },
    ),
  ),

  http.get(`${base}/parcels/yal-9F3K21`, () =>
    HttpResponse.json({
      has_more: false,
      total_data: 1,
      data: [{ tracking: "yal-9F3K21", order_id: "ORD-1", last_status: "Livré" }],
    }),
  ),

  http.post(`${base}/parcels`, async ({ request }) => {
    const body = (await request.json()) as { order_id: string }[];
    const out: Record<string, unknown> = {};
    for (const parcel of body) {
      out[parcel.order_id] = {
        success: true,
        order_id: parcel.order_id,
        tracking: "yal-9F3K21",
        import_id: 1,
        label: `${base}/labels/yal-9F3K21`,
        labels: `${base}/labels/yal-9F3K21`,
      };
    }
    return HttpResponse.json(out);
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function client(): Yalidine {
  return new Yalidine({ id: "12345", token: "secret-token" });
}

describe("against mocked endpoints", () => {
  it("sends the auth headers the API expects", async () => {
    let seen: Headers | undefined;
    server.use(
      http.get(`${base}/centers`, ({ request }) => {
        seen = request.headers;
        return HttpResponse.json({ has_more: false, total_data: 0, data: [] });
      }),
    );

    await client().centers.list({ wilaya_id: 16 });

    expect(seen?.get("x-api-id")).toBe("12345");
    expect(seen?.get("x-api-token")).toBe("secret-token");
  });

  it("lists wilayas and tracks quota from the headers", async () => {
    const yal = client();
    const page = await yal.wilayas.list();

    expect(page.total).toBe(58);
    expect(page.data[0]!.name).toBe("Alger");
    expect(yal.quota.perDay.left).toBe(9000);
  });

  it("creates a parcel through the network path", async () => {
    const created = await client().parcels.create({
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
    });

    expect(created.tracking).toBe("yal-9F3K21");
  });

  it("retries a 429 served once, then succeeds", async () => {
    let hits = 0;
    server.use(
      http.get(`${base}/parcels/yal-9F3K21`, () => {
        hits += 1;
        if (hits === 1) {
          return HttpResponse.json(
            { message: "slow down" },
            { status: 429, headers: { "retry-after": "0" } },
          );
        }
        return HttpResponse.json({
          has_more: false,
          total_data: 1,
          data: [{ tracking: "yal-9F3K21", order_id: "ORD-1", last_status: "Livré" }],
        });
      }),
    );

    const parcel = await client().parcels.get("yal-9F3K21");

    expect(hits).toBe(2);
    expect(parcel.tracking).toBe("yal-9F3K21");
  });
});
