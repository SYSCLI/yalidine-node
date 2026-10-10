import { describe, it, expect } from "vitest";
import { Yalidine, ValidationError } from "../src";
import type { FetchLike } from "../src/http";
import { pathList, pathSegment } from "../src/path";

function recorder(reply: unknown = { data: [{ tracking: "x" }] }): {
  fetch: FetchLike;
  urls: string[];
} {
  const urls: string[] = [];
  const fetch: FetchLike = async (input) => {
    urls.push(String(input));
    return new Response(JSON.stringify(reply), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetch, urls };
}

function client(fetch: FetchLike): Yalidine {
  return new Yalidine({ id: "12345", token: "secret-token", fetch });
}

describe("pathSegment", () => {
  it("percent-encodes reserved characters", () => {
    expect(pathSegment("a/b?c#d")).toBe("a%2Fb%3Fc%23d");
    expect(pathSegment(16)).toBe("16");
  });

  it("refuses empty and dot segments", () => {
    for (const bad of ["", "  ", ".", ".."]) {
      expect(() => pathSegment(bad)).toThrow(ValidationError);
    }
  });

  it("joins a list with commas and refuses an empty list", () => {
    expect(pathList(["yal-1", "yal,2"])).toBe("yal-1,yal%2C2");
    expect(() => pathList([])).toThrow(ValidationError);
  });
});

describe("resource paths", () => {
  it("keeps a hostile tracking inside the parcels path", async () => {
    const { fetch, urls } = recorder();
    await client(fetch).parcels.get("../wilayas?x=1");
    expect(urls[0]).toBe(
      "https://api.yalidine.app/v1/parcels/..%2Fwilayas%3Fx%3D1",
    );
  });

  it("encodes the tracking on histories, update and remove", async () => {
    const { fetch, urls } = recorder({ data: [] });
    const yal = client(fetch);
    await yal.histories.get("a/b");
    await yal.parcels.update("a/b", { price: 100 }).catch(() => undefined);
    await yal.parcels.remove(["a/b", "c"]).catch(() => undefined);
    expect(urls).toEqual([
      "https://api.yalidine.app/v1/histories/a%2Fb",
      "https://api.yalidine.app/v1/parcels/a%2Fb",
      "https://api.yalidine.app/v1/parcels/a%2Fb,c",
    ]);
  });

  it("refuses a dot tracking before any request is sent", async () => {
    const { fetch, urls } = recorder();
    await expect(client(fetch).parcels.remove("..")).rejects.toThrow(
      ValidationError,
    );
    await expect(client(fetch).parcels.remove([])).rejects.toThrow(
      ValidationError,
    );
    expect(urls).toHaveLength(0);
  });

  it("gets a single commune and center by id", async () => {
    const { fetch, urls } = recorder({ data: [{ id: 1601 }] });
    const yal = client(fetch);
    await yal.communes.get(1601);
    await yal.centers.get(160101);
    expect(urls).toEqual([
      "https://api.yalidine.app/v1/communes/1601",
      "https://api.yalidine.app/v1/centers/160101",
    ]);
  });
});
