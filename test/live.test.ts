import { describe, it, expect } from "vitest";
import { Yalidine } from "../src";

// Live checks against the real API. They run only when credentials are present
// in the environment and are skipped otherwise, so the normal suite stays
// offline and deterministic.
const id = process.env.YALIDINE_API_ID;
const token = process.env.YALIDINE_API_TOKEN;
const live = id && token ? describe : describe.skip;

live("live API", () => {
  it("lists wilayas and reports quota", async () => {
    const yal = new Yalidine({ id: id!, token: token! });

    const page = await yal.wilayas.list();

    expect(page.data.length).toBeGreaterThan(0);
    expect(yal.quota.perDay.left).toBeDefined();
  });
});
