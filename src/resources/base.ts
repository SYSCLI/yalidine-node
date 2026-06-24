import type { HttpClient, QueryParams } from "../http";
import { Page, type ListResponse } from "../pagination";
import { NotFoundError } from "../errors";

/** Shared plumbing for the resource classes: list, paginate, and single-get. */
export abstract class Resource {
  constructor(protected readonly http: HttpClient) {}

  protected async getPage<T>(
    path: string,
    query?: QueryParams,
  ): Promise<Page<T>> {
    const response = await this.http.request<ListResponse<T>>("GET", path, {
      query,
    });
    // The next link is an absolute URL, so it is followed as-is with no query.
    return new Page<T>(response, (link) => this.getPage<T>(link));
  }

  /** Walk every page, yielding one record at a time until has_more is false. */
  protected async *iterate<T>(
    path: string,
    query?: QueryParams,
  ): AsyncIterableIterator<T> {
    let page: Page<T> | undefined = await this.getPage<T>(path, query);
    while (page) {
      yield* page.data;
      page = await page.nextPage();
    }
  }

  protected async getOne<T>(path: string, query?: QueryParams): Promise<T> {
    const response = await this.http.request<ListResponse<T>>("GET", path, {
      query,
    });
    const item = response.data?.[0];
    if (item === undefined) {
      throw new NotFoundError(`No record found at ${path}.`);
    }
    return item;
  }
}
