import { Resource } from "./base";
import { ValidationError } from "../errors";
import { billableWeight, overweightFee, percentageFee } from "../helpers";
import type {
  CommuneFee,
  FeesGetParams,
  FeesResponse,
  Quote,
  QuoteOptions,
} from "../types";

/** Price keys on a commune, selected by service and delivery place. */
type DeliveryKey =
  | "express_home"
  | "express_desk"
  | "economic_home"
  | "economic_desk";

/**
 * Fees for one wilaya pair, plus quote() to total a real shipment for a given
 * commune. The raw response stays on `data` for anything quote() does not cover.
 */
export class Fees {
  constructor(readonly data: FeesResponse) {}

  get perCommune(): Record<string, CommuneFee> {
    return this.data.per_commune;
  }

  /**
   * Total a shipment to one commune. Delivery comes from the commune's own
   * price for the chosen service and place; overweight, COD, and insurance are
   * added on. Throws when the commune or the chosen delivery option is missing.
   */
  quote(communeId: number, options: QuoteOptions): Quote {
    const commune = this.data.per_commune[String(communeId)];
    if (!commune) {
      throw new ValidationError(
        [{ field: "communeId", message: "has no fees for this wilaya pair" }],
        `No fees for commune ${communeId} between ${this.data.from_wilaya_name} and ${this.data.to_wilaya_name}.`,
      );
    }

    const service = options.economic ? "economic" : "express";
    const place = options.stopdesk ? "desk" : "home";
    const key = `${service}_${place}` as DeliveryKey;
    const base = commune[key];
    if (base === null || base === undefined) {
      throw new ValidationError(
        [{ field: key, message: "is not available for this commune" }],
        `${key} delivery is not available for commune ${communeId}.`,
      );
    }

    const billable = billableWeight(options.weight, options.dimensions);
    const overweight = overweightFee(billable, this.data.oversize_fee);

    // COD and insurance are taken against the larger of the declared value and
    // the collected price.
    const collected = Math.max(options.declaredValue ?? 0, options.price ?? 0);
    const cod = percentageFee(this.data.cod_percentage, collected);
    const insurance = options.insurance
      ? percentageFee(this.data.insurance_percentage, collected)
      : 0;

    const parts = {
      delivery: Math.round(base),
      overweight: Math.round(overweight),
      cod: Math.round(cod),
      insurance: Math.round(insurance),
    };
    return {
      ...parts,
      total: parts.delivery + parts.overweight + parts.cod + parts.insurance,
    };
  }
}

export class FeesResource extends Resource {
  async get(params: FeesGetParams): Promise<Fees> {
    const data = await this.http.request<FeesResponse>("GET", "fees", {
      query: { from_wilaya_id: params.from, to_wilaya_id: params.to },
    });
    return new Fees(data);
  }
}
