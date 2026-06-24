// Entity and parameter types, hand-written from the fields the API actually
// returns. Parameter types are `type` aliases on purpose: that makes them
// assignable to the query encoder's Record without an explicit cast.

/** Filtering and ordering shared by every list endpoint. */
export type ListParams = {
  page?: number;
  page_size?: number;
  /** Limit the columns the API returns, by name. */
  fields?: string | string[];
  order_by?: string;
  /** Ascending order. Sent as a bare flag, so only `true` has an effect. */
  asc?: boolean;
  /** Descending order. Sent as a bare flag, so only `true` has an effect. */
  desc?: boolean;
};

export interface Wilaya {
  id: number;
  name: string;
  zone: number;
  is_deliverable: boolean;
}

export type WilayaListParams = ListParams & {
  id?: number | number[];
  name?: string;
};

export interface Commune {
  id: number;
  name: string;
  wilaya_id: number;
  wilaya_name: string;
  has_stop_desk: boolean;
  is_deliverable: boolean;
  delivery_time_parcel: number;
  delivery_time_payment: number;
}

export type CommuneListParams = ListParams & {
  id?: number | number[];
  wilaya_id?: number | number[];
  has_stop_desk?: boolean;
  is_deliverable?: boolean;
};

export interface Center {
  center_id: number;
  name: string;
  address: string;
  gps: string;
  commune_id: number;
  commune_name: string;
  wilaya_id: number;
  wilaya_name: string;
}

export type CenterListParams = ListParams & {
  center_id?: number | number[];
  wilaya_id?: number | number[];
  commune_id?: number | number[];
};

/** Per-commune delivery prices. A null price means that option is unavailable. */
export interface CommuneFee {
  commune_id: number;
  commune_name: string;
  express_home: number | null;
  express_desk: number | null;
  economic_home: number | null;
  economic_desk: number | null;
}

export interface FeesResponse {
  from_wilaya_name: string;
  to_wilaya_name: string;
  zone: number;
  retour_fee: number;
  cod_percentage: number;
  insurance_percentage: number;
  /** Charge per kilogram over the 5 kg threshold. */
  oversize_fee: number;
  per_commune: Record<string, CommuneFee>;
}

export interface FeesGetParams {
  /** Origin wilaya id, e.g. Batna = 5. */
  from: number;
  /** Destination wilaya id, e.g. Alger = 16. */
  to: number;
}

export interface QuoteOptions {
  /** Actual weight in kilograms. */
  weight: number;
  /** Parcel size, used for the volumetric weight when it is the larger one. */
  dimensions?: { w: number; h: number; l: number };
  declaredValue?: number;
  price?: number;
  /** Deliver to a desk rather than the recipient's address. */
  stopdesk?: boolean;
  /** Use the economic service instead of express. */
  economic?: boolean;
  /** Opt into insurance, charged as a percentage of the collected amount. */
  insurance?: boolean;
}

export interface Quote {
  delivery: number;
  overweight: number;
  cod: number;
  insurance: number;
  total: number;
}
