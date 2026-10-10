import { Resource } from "./base";
import { pathSegment } from "../path";
import type { Page } from "../pagination";
import type { Commune, CommuneListParams } from "../types";

export class Communes extends Resource {
  list(params?: CommuneListParams): Promise<Page<Commune>> {
    return this.getPage<Commune>("communes", params);
  }

  paginate(params?: CommuneListParams): AsyncIterableIterator<Commune> {
    return this.iterate<Commune>("communes", params);
  }

  get(id: number): Promise<Commune> {
    return this.getOne<Commune>(`communes/${pathSegment(id)}`);
  }
}
