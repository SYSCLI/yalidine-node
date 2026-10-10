import { describe, it, expect } from "vitest";
import { Yalidine, ValidationError } from "../src";
import type { FetchLike } from "../src/http";
import type { CreateParcelInput } from "../src";
import { validateCreateBatch, validateUpdate } from "../src/validate";

function parcel(overrides: Partial<CreateParcelInput> = {}): CreateParcelInput {
  return {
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
    ...overrides,
  };
}

describe("validateCreateBatch", () => {
  it("passes a well-formed parcel", () => {
    expect(() => validateCreateBatch([parcel()])).not.toThrow();
  });

  it("requires stopdesk_id when is_stopdesk is true", () => {
    try {
      validateCreateBatch([parcel({ order_id: "ORD-7", is_stopdesk: true })]);
      throw new Error("expected a ValidationError");
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      const issues = (error as ValidationError).issues;
      expect(issues).toContainEqual({
        field: "stopdesk_id",
        message: "is required when is_stopdesk is true",
        orderId: "ORD-7",
      });
    }
  });

  it("requires product_to_collect when has_exchange is true", () => {
    expect(() =>
      validateCreateBatch([parcel({ has_exchange: true })]),
    ).toThrow(/product_to_collect/);
  });

  it("rejects a phone that does not start with 0", () => {
    expect(() =>
      validateCreateBatch([parcel({ contact_phone: "661234567" })]),
    ).toThrow(ValidationError);
  });

  it("accepts several comma-separated phones", () => {
    expect(() =>
      validateCreateBatch([parcel({ contact_phone: "0661234567, 036123456" })]),
    ).not.toThrow();
  });

  it("rejects a price above the ceiling", () => {
    try {
      validateCreateBatch([parcel({ price: 200_000 })]);
      throw new Error("expected a ValidationError");
    } catch (error) {
      expect((error as ValidationError).issues[0]!.field).toBe("price");
    }
  });

  it("keys issues by order_id across a batch", () => {
    try {
      validateCreateBatch([
        parcel({ order_id: "ORD-A" }),
        parcel({ order_id: "ORD-B", contact_phone: "12" }),
      ]);
      throw new Error("expected a ValidationError");
    } catch (error) {
      const issues = (error as ValidationError).issues;
      expect(issues.every((i) => i.orderId === "ORD-B")).toBe(true);
    }
  });
  it("rejects an order_id repeated within one batch", () => {
    try {
      validateCreateBatch([parcel({ order_id: "ORD-A" }), parcel({ order_id: "ORD-A" })]);
      throw new Error("expected a ValidationError");
    } catch (error) {
      expect((error as ValidationError).issues).toEqual([
        { field: "order_id", message: "is repeated in this batch", orderId: "ORD-A" },
      ]);
    }
  });
});

describe("validateUpdate", () => {
  it("lets a patch switch to stop-desk without restating the desk id", () => {
    expect(() => validateUpdate({ is_stopdesk: true }, "yal-1")).not.toThrow();
    expect(() => validateUpdate({ has_exchange: true }, "yal-1")).not.toThrow();
  });

  it("still checks the fields a patch does carry", () => {
    expect(() => validateUpdate({ contact_phone: "12" }, "yal-1")).toThrow(ValidationError);
  });
});

describe("createMany validation", () => {
  it("throws before any request is sent", async () => {
    let called = false;
    const fetch: FetchLike = async () => {
      called = true;
      return new Response("{}", { status: 200 });
    };
    const yal = new Yalidine({ id: "12345", token: "secret-token", fetch });

    await expect(
      yal.parcels.createMany([parcel({ is_stopdesk: true })]),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(called).toBe(false);
  });
});
