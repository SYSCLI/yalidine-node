// Public entry point for the Yalidine client.

export { Yalidine, type YalidineOptions } from "./client";

export { Page } from "./pagination";
export type { ListResponse, PageLinks } from "./pagination";

export type { RetryConfig } from "./http";
export type { Quota, QuotaWindow } from "./quota";

export type {
  ListParams,
  Wilaya,
  WilayaListParams,
  Commune,
  CommuneListParams,
  Center,
  CenterListParams,
} from "./types";

export {
  YalidineError,
  AuthError,
  NotFoundError,
  RateLimitError,
  RequestError,
  ValidationError,
} from "./errors";
export type {
  YalidineErrorCode,
  YalidineErrorOptions,
  RateLimitErrorOptions,
  ValidationIssue,
} from "./errors";
