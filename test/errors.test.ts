import { describe, it, expect } from "vitest";
import {
  YalidineError,
  AuthError,
  NotFoundError,
  RateLimitError,
  RequestError,
  ValidationError,
  errorFromResponse,
} from "../src/errors";

describe("errorFromResponse", () => {
  it("maps 401 and 403 to AuthError", () => {
    expect(errorFromResponse(401, {})).toBeInstanceOf(AuthError);
    expect(errorFromResponse(403, {})).toBeInstanceOf(AuthError);
  });

  it("maps 404 to NotFoundError", () => {
    expect(errorFromResponse(404, {})).toBeInstanceOf(NotFoundError);
  });

  it("maps 429 to RateLimitError and keeps retryAfter", () => {
    const error = errorFromResponse(429, {}, 30);
    expect(error).toBeInstanceOf(RateLimitError);
    expect((error as RateLimitError).retryAfter).toBe(30);
  });

  it("falls back to RequestError for other 4xx and 5xx", () => {
    expect(errorFromResponse(422, {})).toBeInstanceOf(RequestError);
    expect(errorFromResponse(500, {})).toBeInstanceOf(RequestError);
  });

  it("uses the API's own message when the body carries one", () => {
    const error = errorFromResponse(404, { message: "Parcel yal-9F3K21 not found" });
    expect(error.message).toBe("Parcel yal-9F3K21 not found");
    expect(error.status).toBe(404);
    expect(error.body).toEqual({ message: "Parcel yal-9F3K21 not found" });
  });
});

describe("the hierarchy", () => {
  it("makes every error catchable as YalidineError", () => {
    const error = errorFromResponse(401, {});
    expect(error).toBeInstanceOf(YalidineError);
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("AuthError");
  });
});

describe("ValidationError", () => {
  it("has no status and summarizes its issues", () => {
    const error = new ValidationError([
      { field: "stopdesk_id", message: "is required for a stop-desk delivery", orderId: "ORD-7" },
    ]);
    expect(error.status).toBeUndefined();
    expect(error.code).toBe("validation");
    expect(error.issues).toHaveLength(1);
    expect(error.message).toContain("stopdesk_id");
    expect(error.message).toContain("ORD-7");
  });
});
