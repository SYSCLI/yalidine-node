import { describe, it, expect } from "vitest";

// A scaffold smoke test: it proves the toolchain runs and the public entry
// point resolves. Real resource tests replace it as endpoints land.
describe("package scaffold", () => {
  it("resolves the public entry point", async () => {
    const mod = await import("../src/index");
    expect(mod).toBeTypeOf("object");
  });
});
