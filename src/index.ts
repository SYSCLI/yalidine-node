// Public entry point for the Yalidine client.

export { Yalidine, type YalidineOptions } from "./client";

export { Page } from "./pagination";
export type { ListResponse, PageLinks } from "./pagination";

export { Fees } from "./resources/fees";
export {
  volumetricWeight,
  billableWeight,
  overweightFee,
  percentageFee,
  type Dimensions,
} from "./helpers";

export type { RetryConfig } from "./http";
export type { Quota, QuotaWindow } from "./quota";

export type {
  Flag,
  ListParams,
  Wilaya,
  WilayaListParams,
  Commune,
  CommuneListParams,
  Center,
  CenterListParams,
  CommuneFee,
  FeesResponse,
  FeesGetParams,
  QuoteOptions,
  Quote,
  Parcel,
  ParcelStatus,
  FailureReason,
  ParcelListParams,
  CreateParcelInput,
  CreatedParcel,
  ParcelCreateError,
  ParcelCreateResult,
  BatchResult,
  UpdateParcelInput,
  DeleteResult,
  ParcelDeleteResult,
  History,
  HistoryListParams,
} from "./types";

export {
  YalidineError,
  AuthError,
  NotFoundError,
  RateLimitError,
  RequestError,
  ValidationError,
  TimeoutError,
  NetworkError,
  AbortedError,
} from "./errors";
export type {
  YalidineErrorCode,
  YalidineErrorOptions,
  RateLimitErrorOptions,
  ValidationIssue,
} from "./errors";
