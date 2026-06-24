// Entity and parameter types, hand-written from the fields the API actually
// returns. Parameter types are `type` aliases on purpose: that makes them
// assignable to the query encoder's Record without an explicit cast.

/** The API returns yes/no fields as the numbers 1 and 0, not booleans. */
export type Flag = 0 | 1;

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
  is_deliverable: Flag;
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
  has_stop_desk: Flag;
  is_deliverable: Flag;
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

// The status and failure-reason values are the enumerated lists from the
// Yalidine docs, kept verbatim so a parcel's last_status narrows correctly.
export type ParcelStatus =
  | "Pas encore expédié"
  | "A vérifier"
  | "En préparation"
  | "Pas encore ramassé"
  | "Prêt à expédier"
  | "Ramassé"
  | "Bloqué"
  | "Débloqué"
  | "Transfert"
  | "Expédié"
  | "Centre"
  | "En localisation"
  | "Vers Wilaya"
  | "Reçu à Wilaya"
  | "En attente du client"
  | "Prêt pour livreur"
  | "Sorti en livraison"
  | "En attente"
  | "En alerte"
  | "Tentative échouée"
  | "Livré"
  | "Echèc livraison"
  | "Retour vers centre"
  | "Retourné au centre"
  | "Retour transfert"
  | "Retour groupé"
  | "Retour à retirer"
  | "Retour vers vendeur"
  | "Retourné au vendeur"
  | "Echange échoué";

export type FailureReason =
  | "Tentative de livraison échouée"
  | "Client ne répond pas"
  | "Téléphone injoignable"
  | "Faux numéro"
  | "Client absent (reporté)"
  | "Client absent (échoué)"
  | "Annulé par le client"
  | "Commande double"
  | "Client a refusé"
  | "Produit erroné"
  | "Produit manquant"
  | "Produit cassé ou défectueux"
  | "Client incapable de payer"
  | "Adresse erronée"
  | "Hors zone de couverture"
  | "Annulé par l'expéditeur"
  | "Bloqué par l'expéditeur";

export interface Parcel {
  tracking: string;
  order_id: string;
  // GET and PATCH responses mask these four fields and the phone inside
  // qr_text. They come back as placeholders such as "M******a" and
  // "0********6" — never write a masked value back to your own database.
  /** Masked in GET/PATCH responses. */
  firstname: string;
  /** Masked in GET/PATCH responses. */
  familyname: string;
  /** Masked in GET/PATCH responses. */
  contact_phone: string;
  /** Masked in GET/PATCH responses. */
  address: string;
  stopdesk_id: number | null;
  stopdesk_name: string | null;
  from_wilaya_id: number;
  from_wilaya_name: string;
  to_commune_name: string;
  to_wilaya_id: number;
  to_wilaya_name: string;
  product_list: string;
  price: number;
  do_insurance: Flag;
  declared_value: number;
  length: number | null;
  width: number | null;
  height: number | null;
  weight: number | null;
  delivery_fee: number;
  freeshipping: Flag;
  import_id: number;
  date_creation: string;
  date_expedition: string | null;
  date_last_status: string;
  last_status: ParcelStatus;
  taxe_percentage: number;
  taxe_from: number;
  taxe_retour: number;
  parcel_type: string;
  parcel_sub_type: string | null;
  has_receipt: Flag | null;
  has_recouvrement: Flag;
  return_center_code: string | null;
  current_center_id: number | null;
  current_center_name: string | null;
  current_wilaya_id: number | null;
  current_wilaya_name: string | null;
  current_commune_id: number | null;
  current_commune_name: string | null;
  payment_status: string;
  payment_id: string | null;
  has_exchange: Flag;
  product_to_collect: string | null;
  label: string;
  pin: string;
  /** Masked in GET/PATCH responses: the phone embedded in the QR text is hidden. */
  qr_text: string;
}

export type ParcelListParams = ListParams & {
  tracking?: string | string[];
  order_id?: string | string[];
  from_wilaya_id?: number | number[];
  to_wilaya_id?: number | number[];
  to_commune_id?: number | number[];
  status?: ParcelStatus | ParcelStatus[];
  payment_status?: string;
};

export interface CreateParcelInput {
  order_id: string;
  from_wilaya_name: string;
  firstname: string;
  familyname: string;
  contact_phone: string;
  address: string;
  to_commune_name: string;
  to_wilaya_name: string;
  product_list: string;
  price: number;
  do_insurance: boolean;
  declared_value: number;
  length: number;
  width: number;
  height: number;
  weight: number;
  freeshipping: boolean;
  is_stopdesk: boolean;
  /** Required when is_stopdesk is true. */
  stopdesk_id?: number;
  has_exchange: boolean;
  /** Required when has_exchange is true. */
  product_to_collect?: string;
}

export interface CreatedParcel {
  success: true;
  order_id: string;
  tracking: string;
  import_id: number;
  /** Link to the single parcel's printable label. */
  label: string;
  /** Link to the batch's labels (by import_id). */
  labels: string;
  message: string;
}

export interface ParcelCreateError {
  success: false;
  order_id: string;
  message: string;
}

export type ParcelCreateResult = CreatedParcel | ParcelCreateError;

export interface BatchResult {
  created: CreatedParcel[];
  failed: { orderId: string; message: string }[];
  /** The raw API map keyed by order_id, for anything the split above omits. */
  byOrderId: Record<string, ParcelCreateResult>;
}

/** Fields an update may change. Editing is only allowed while en préparation. */
export type UpdateParcelInput = Partial<CreateParcelInput>;

/** One entry from a delete call. The API answers with an array of these. */
export interface ParcelDeleteResult {
  tracking: string;
  deleted: boolean;
}

export interface DeleteResult {
  /** Trackings the API confirmed removed. */
  deleted: string[];
  /** The raw per-tracking entries the API returned. */
  results: ParcelDeleteResult[];
}

export interface History {
  tracking: string;
  status: ParcelStatus;
  date_status: string;
  /** Set on a failed delivery; an empty string otherwise. */
  reason: FailureReason | "";
  center_id: number | null;
  center_name: string | null;
  wilaya_id: number | null;
  wilaya_name: string | null;
  commune_id: number | null;
  commune_name: string | null;
}

export type HistoryListParams = ListParams & {
  tracking?: string | string[];
  status?: ParcelStatus | ParcelStatus[];
  reason?: FailureReason | FailureReason[];
};
