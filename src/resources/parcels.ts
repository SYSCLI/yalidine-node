import { Resource } from "./base";
import { pathList, pathSegment } from "../path";
import type { Page, ListResponse } from "../pagination";
import { NotFoundError, RequestError } from "../errors";
import { validateCreateBatch, validateUpdate } from "../validate";
import type {
  Parcel,
  ParcelListParams,
  CreateParcelInput,
  CreatedParcel,
  ParcelCreateResult,
  BatchResult,
  UpdateParcelInput,
  DeleteResult,
  ParcelDeleteResult,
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
        `parcels/${pathList(tracking, "tracking")}`,
      );
      return response.data ?? [];
    }

    const response = await this.http.request<ListResponse<Parcel>>(
      "GET",
      `parcels/${pathSegment(tracking, "tracking")}`,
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
    if (parcels.length === 0) return { created: [], failed: [], byOrderId: {} };
    validateCreateBatch(parcels);
    const raw = await this.http.request<Record<string, ParcelCreateResult>>(
      "POST",
      "parcels",
      { body: parcels },
    );
    return toBatchResult(raw);
  }

  /** Edit a parcel. The API only allows this while it is still en préparation. */
  async update(tracking: string, patch: UpdateParcelInput): Promise<Parcel> {
    validateUpdate(patch, tracking);
    const path = `parcels/${pathSegment(tracking, "tracking")}`;
    const body = await this.http.request<unknown>("PATCH", path, { body: patch });
    return unwrapParcel(body);
  }

  remove(tracking: string): Promise<DeleteResult>;
  remove(tracking: string[]): Promise<DeleteResult>;
  async remove(tracking: string | string[]): Promise<DeleteResult> {
    const list = Array.isArray(tracking) ? tracking : [tracking];
    const raw = await this.http.request<unknown>(
      "DELETE",
      `parcels/${pathList(list, "tracking")}`,
    );
    return toDeleteResult(raw);
  }
}

/** The PATCH body is the updated parcel, sometimes wrapped in a list envelope. */
function unwrapParcel(body: unknown): Parcel {
  if (
    body &&
    typeof body === "object" &&
    "data" in body &&
    Array.isArray((body as ListResponse<Parcel>).data)
  ) {
    return (body as ListResponse<Parcel>).data[0] as Parcel;
  }
  return body as Parcel;
}

/**
 * The delete endpoint answers with an array of { tracking, deleted } entries,
 * not a map. Pull the confirmed trackings out and keep the raw entries.
 */
function toDeleteResult(raw: unknown): DeleteResult {
  const results: ParcelDeleteResult[] = Array.isArray(raw) ? raw : [];
  const deleted = results
    .filter((entry) => entry.deleted)
    .map((entry) => entry.tracking);
  return { deleted, results };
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
