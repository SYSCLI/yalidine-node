import { describe, it, expect } from "vitest";
import { Yalidine, Fees, ValidationError } from "../src";
import type { FetchLike } from "../src/http";
import {
  volumetricWeight,
  billableWeight,
  overweightFee,
  percentageFee,
} from "../src/helpers";

// Batna (5) to Alger (16). Alger Centre = 1601.
const feesPayload = {
  from_wilaya_name: "Batna",
  to_wilaya_name: "Alger",
  zone: 2,
  retour_fee: 250,
  cod_percentage: 1,
  insurance_percentage: 1,
  oversize_fee: 50,
  per_commune: {
    "1601": {
      commune_id: 1601,
      commune_name: "Alger Centre",
      express_home: 600,
      express_desk: 400,
      economic_home: null,
      economic_desk: null,
    },
  },
};

function client(payload: unknown = feesPayload): Yalidine {
  const fetch: FetchLike = async () =>
    new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  return new Yalidine({ id: "12345", token: "secret-token", fetch });
}

describe("helpers", () => {
  it("computes volumetric weight from the dimensions", () => {
    expect(volumetricWeight({ w: 40, h: 30, l: 50 })).toBe(12);
  });

  it("bills the heavier of actual and volumetric", () => {
    expect(billableWeight(7, { w: 40, h: 30, l: 50 })).toBe(12);
    expect(billableWeight(7)).toBe(7);
  });

  it("charges overweight only past the 5 kg threshold", () => {
    expect(overweightFee(5, 50)).toBe(0);
    expect(overweightFee(12, 50)).toBe(350);
  });

  it("takes a percentage of the base", () => {
    expect(percentageFee(1, 12000)).toBe(120);
    expect(percentageFee(0, 12000)).toBe(0);
  });
});

describe("fees.get().quote", () => {
  it("exposes the per-commune prices", async () => {
    const fees = await client().fees.get({ from: 5, to: 16 });
    expect(fees.perCommune["1601"]!.express_desk).toBe(400);
  });

  it("totals a heavy, insured stop-desk shipment", async () => {
    const fees = await client().fees.get({ from: 5, to: 16 });
    expect(fees).toBeInstanceOf(Fees);

    const quote = fees.quote(1601, {
      weight: 7,
      dimensions: { w: 40, h: 30, l: 50 },
      declaredValue: 12000,
      price: 12000,
      stopdesk: true,
      insurance: true,
    });

    // delivery 400 (express_desk) + overweight 350 + cod 120 + insurance 120.
    expect(quote).toEqual({
      delivery: 400,
      overweight: 350,
      cod: 120,
      insurance: 120,
      total: 990,
    });
  });

  it("drops insurance when not opted in and defaults to home delivery", async () => {
    const fees = await client().fees.get({ from: 5, to: 16 });

    const quote = fees.quote(1601, { weight: 2, price: 5000 });

    expect(quote.delivery).toBe(600); // express_home
    expect(quote.overweight).toBe(0);
    expect(quote.insurance).toBe(0);
    expect(quote.cod).toBe(50);
    expect(quote.total).toBe(650);
  });

  it("throws when the chosen delivery option is unavailable", async () => {
    const fees = await client().fees.get({ from: 5, to: 16 });
    expect(() => fees.quote(1601, { weight: 2, economic: true })).toThrow(
      /economic_home/,
    );
  });

  it("throws for a commune outside the wilaya pair", async () => {
    const fees = await client().fees.get({ from: 5, to: 16 });
    expect(() => fees.quote(9999, { weight: 1 })).toThrow(/commune 9999/);
    expect(() => fees.quote(9999, { weight: 1 })).toThrow(ValidationError);
  });
});
