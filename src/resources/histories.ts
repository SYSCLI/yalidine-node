import { Resource } from "./base";
import { pathSegment } from "../path";
import type { Page, ListResponse } from "../pagination";
import type { History, HistoryListParams } from "../types";

export class Histories extends Resource {
  list(params?: HistoryListParams): Promise<Page<History>> {
    return this.getPage<History>("histories", params);
  }

  paginate(params?: HistoryListParams): AsyncIterableIterator<History> {
    return this.iterate<History>("histories", params);
  }

  /** Every status change for one parcel, oldest to newest as the API returns them. */
  async get(tracking: string): Promise<History[]> {
    const response = await this.http.request<ListResponse<History>>(
      "GET",
      `histories/${pathSegment(tracking, "tracking")}`,
    );
    return response.data ?? [];
  }
}
