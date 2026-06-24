import { describe, it, expect } from "vitest";
import { createQuota, updateQuota } from "../src/quota";

// A tiny stand-in for the Headers interface, holding lowercased keys.
function headers(map: Record<string, string>): { get(name: string): string | null } {
  return { get: (name) => map[name.toLowerCase()] ?? null };
}

describe("updateQuota", () => {
  it("starts undefined and fills in from the four headers", () => {
    const quota = createQuota();
    expect(quota.perSecond.left).toBeUndefined();

    updateQuota(
      quota,
      headers({
        "second-quota-left": "5",
        "minute-quota-left": "48",
        "hour-quota-left": "950",
        "day-quota-left": "9500",
      }),
    );

    expect(quota.perSecond.left).toBe(5);
    expect(quota.perMinute.left).toBe(48);
    expect(quota.perHour.left).toBe(950);
    expect(quota.perDay.left).toBe(9500);
  });

  it("keeps the previous reading when a header is absent", () => {
    const quota = createQuota();
    updateQuota(quota, headers({ "day-quota-left": "9000" }));
    updateQuota(quota, headers({ "second-quota-left": "3" }));

    expect(quota.perSecond.left).toBe(3);
    expect(quota.perDay.left).toBe(9000);
  });

  it("ignores a non-numeric header value", () => {
    const quota = createQuota();
    updateQuota(quota, headers({ "minute-quota-left": "n/a" }));
    expect(quota.perMinute.left).toBeUndefined();
  });
});
