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
