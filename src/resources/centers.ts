import { Resource } from "./base";
import type { Page } from "../pagination";
import type { Center, CenterListParams } from "../types";

export class Centers extends Resource {
  list(params?: CenterListParams): Promise<Page<Center>> {
    return this.getPage<Center>("centers", params);
  }

  paginate(params?: CenterListParams): AsyncIterableIterator<Center> {
    return this.iterate<Center>("centers", params);
  }

  get(centerId: number): Promise<Center> {
    return this.getOne<Center>(`centers/${centerId}`);
  }
}
