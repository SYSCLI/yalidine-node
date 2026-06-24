import { describe, it, expect } from "vitest";
import { Yalidine } from "../src";

// Live checks against the real API. They run only when credentials are present
// in the environment and are skipped otherwise, so the normal suite stays
// offline and deterministic. These read only; they never create or delete.
const id = process.env.YALIDINE_API_ID;
const token = process.env.YALIDINE_API_TOKEN;
const live = id && token ? describe : describe.skip;

live("live API (read-only)", () => {
  // Built inside each test so the describe body does not construct a client
  // (and throw on empty credentials) when the suite is skipped.
  const yal = (): Yalidine => new Yalidine({ id: id!, token: token! });

  it("lists wilayas and reports quota", async () => {
    const client = yal();
    const page = await client.wilayas.list({ page_size: 1 });
    expect(page.data.length).toBeGreaterThan(0);
    expect(page.total).toBeGreaterThan(0);
    expect(client.quota.perDay.left).toBeDefined();
  }, 20000);

  it("lists communes and centers for Alger (16)", async () => {
    const client = yal();
    const communes = await client.communes.list({ wilaya_id: 16, page_size: 1 });
    expect(communes.data[0]!.wilaya_id).toBe(16);

    const centers = await client.centers.list({ wilaya_id: 16, page_size: 1 });
    expect(centers.data[0]!.center_id).toBeGreaterThan(0);
  }, 20000);

  it("quotes a fee from Batna (5) to Alger (16)", async () => {
    const fees = await yal().fees.get({ from: 5, to: 16 });
    const communeId = Number(Object.keys(fees.perCommune)[0]);

    const quote = fees.quote(communeId, { weight: 7, stopdesk: false, price: 8000 });
    expect(quote.total).toBeGreaterThan(0);
    expect(quote.delivery).toBeGreaterThan(0);
  }, 20000);

  it("lists parcels and reads one history", async () => {
    const client = yal();
    const parcels = await client.parcels.list({ page_size: 1 });
    if (parcels.data.length === 0) return;

    const tracking = parcels.data[0]!.tracking;
    const events = await client.histories.get(tracking);
    expect(events.length).toBeGreaterThan(0);
    expect(events[0]!.tracking).toBe(tracking);
  }, 20000);
});
