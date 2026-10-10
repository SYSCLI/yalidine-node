import { describe, it, expect } from "vitest";
import { Yalidine, RequestError } from "../src";
import type { FetchLike } from "../src/http";

// Two communes pages: the first points at the second through links.next, the
// second closes the run with has_more false.
function twoPageFetch(
  pageTwoUrl = "https://api.yalidine.app/v1/communes?page=2&wilaya_id=16",
): { fetch: FetchLike; urls: string[] } {
  const urls: string[] = [];

  const pageOne = {
    has_more: true,
    total_data: 3,
    data: [
      { id: 1601, name: "Alger Centre", wilaya_id: 16 },
      { id: 1602, name: "Sidi M'Hamed", wilaya_id: 16 },
    ],
    links: { next: pageTwoUrl },
  };
  const pageTwo = {
    has_more: false,
    total_data: 3,
    data: [{ id: 1635, name: "Bab El Oued", wilaya_id: 16 }],
    links: {},
  };

  const fetch: FetchLike = async (input) => {
    const url = String(input);
    urls.push(url);
    const body = url === pageTwoUrl ? pageTwo : pageOne;
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetch, urls };
}

function client(fetch: FetchLike): Yalidine {
  return new Yalidine({ id: "12345", token: "secret-token", fetch });
}

describe("Page.nextPage", () => {
  it("follows links.next and stops at the last page", async () => {
    const { fetch } = twoPageFetch();
    const first = await client(fetch).communes.list({ wilaya_id: 16 });

    expect(first.hasMore).toBe(true);
    const second = await first.nextPage();
    expect(second?.data[0]!.name).toBe("Bab El Oued");
    expect(await second!.nextPage()).toBeUndefined();
  });

  it("refuses a next link on another host and sends nothing there", async () => {
    const { fetch, urls } = twoPageFetch("https://evil.example/v1/communes?page=2");
    const first = await client(fetch).communes.list({ wilaya_id: 16 });

    await expect(first.nextPage()).rejects.toBeInstanceOf(RequestError);
    expect(urls).toHaveLength(1);
  });
});

describe("paginate", () => {
  it("yields every record across the pages", async () => {
    const { fetch, urls } = twoPageFetch();
    const names: string[] = [];

    for await (const commune of client(fetch).communes.paginate({ wilaya_id: 16 })) {
      names.push(commune.name);
    }

    expect(names).toEqual(["Alger Centre", "Sidi M'Hamed", "Bab El Oued"]);
    expect(urls).toHaveLength(2);
  });
});

describe("paginate on every list resource", () => {
  // One page per resource, so each walk makes a single request.
  function onePage(urls: string[]): FetchLike {
    return async (input) => {
      urls.push(String(input));
      return new Response(
        JSON.stringify({ has_more: false, total_data: 1, data: [{ id: 1 }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };
  }

  it("walks wilayas, centers, parcels, and histories", async () => {
    const urls: string[] = [];
    const yal = client(onePage(urls));
    const counts: number[] = [];

    for (const walk of [
      yal.wilayas.paginate(),
      yal.centers.paginate({ wilaya_id: 16 }),
      yal.parcels.paginate({ to_wilaya_id: 16 }),
      yal.histories.paginate({ tracking: "yal-1" }),
    ]) {
      let n = 0;
      for await (const _ of walk) n++;
      counts.push(n);
    }

    expect(counts).toEqual([1, 1, 1, 1]);
    expect(urls).toEqual([
      "https://api.yalidine.app/v1/wilayas",
      "https://api.yalidine.app/v1/centers?wilaya_id=16",
      "https://api.yalidine.app/v1/parcels?to_wilaya_id=16",
      "https://api.yalidine.app/v1/histories?tracking=yal-1",
    ]);
  });

  it("lists parcels into a Page", async () => {
    const urls: string[] = [];
    const page = await client(onePage(urls)).parcels.list({ page_size: 1 });
    expect(page.total).toBe(1);
    expect(page.hasMore).toBe(false);
    expect(urls[0]).toBe("https://api.yalidine.app/v1/parcels?page_size=1");
  });
});
