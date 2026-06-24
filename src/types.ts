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
