import { Resource } from "./base";
import type { Page, ListResponse } from "../pagination";
import { NotFoundError, RequestError } from "../errors";
import { validateCreateBatch } from "../validate";
import type {
  Parcel,
  ParcelListParams,
  CreateParcelInput,
  CreatedParcel,
  ParcelCreateResult,
  BatchResult,
} from "../types";

export class Parcels extends Resource {
  list(params?: ParcelListParams): Promise<Page<Parcel>> {
    return this.getPage<Parcel>("parcels", params);
  }

  paginate(params?: ParcelListParams): AsyncIterableIterator<Parcel> {
    return this.iterate<Parcel>("parcels", params);
  }

  get(tracking: string): Promise<Parcel>;
  get(tracking: string[]): Promise<Parcel[]>;
  async get(tracking: string | string[]): Promise<Parcel | Parcel[]> {
    if (Array.isArray(tracking)) {
      const response = await this.http.request<ListResponse<Parcel>>(
        "GET",
        `parcels/${tracking.join(",")}`,
      );
      return response.data ?? [];
    }

    const response = await this.http.request<ListResponse<Parcel>>(
      "GET",
      `parcels/${tracking}`,
    );
    const parcel = response.data?.[0];
    if (!parcel) throw new NotFoundError(`Parcel ${tracking} was not found.`);
    return parcel;
  }

  /** Create one parcel. Throws if the API rejects it. Use createMany for batches. */
  async create(parcel: CreateParcelInput): Promise<CreatedParcel> {
    const batch = await this.createMany([parcel]);
    const created = batch.created[0];
    if (!created) {
      const failure = batch.failed[0];
      throw new RequestError(failure?.message ?? "Parcel creation failed.", {
        body: batch.byOrderId,
      });
    }
    return created;
  }

  async createMany(parcels: CreateParcelInput[]): Promise<BatchResult> {
    validateCreateBatch(parcels);
    const raw = await this.http.request<Record<string, ParcelCreateResult>>(
      "POST",
      "parcels",
      { body: parcels },
    );
    return toBatchResult(raw);
  }
}

/**
 * The create endpoint answers with a map keyed by order_id, each entry a
 * success or a failure. Split it into the two lists callers actually want,
 * keeping the raw map for the rest.
 */
function toBatchResult(raw: Record<string, ParcelCreateResult>): BatchResult {
  const created: CreatedParcel[] = [];
  const failed: { orderId: string; message: string }[] = [];

  for (const [orderId, result] of Object.entries(raw)) {
    if (result.success) created.push(result);
    else failed.push({ orderId, message: result.message });
  }

  return { created, failed, byOrderId: raw };
}
