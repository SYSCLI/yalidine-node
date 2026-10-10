import { Resource } from "./base";
import { pathSegment } from "../path";
import type { Page } from "../pagination";
import type { Wilaya, WilayaListParams } from "../types";

export class Wilayas extends Resource {
  list(params?: WilayaListParams): Promise<Page<Wilaya>> {
    return this.getPage<Wilaya>("wilayas", params);
  }

  paginate(params?: WilayaListParams): AsyncIterableIterator<Wilaya> {
    return this.iterate<Wilaya>("wilayas", params);
  }

  get(id: number): Promise<Wilaya> {
    return this.getOne<Wilaya>(`wilayas/${pathSegment(id)}`);
  }
}
