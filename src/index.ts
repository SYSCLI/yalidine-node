// Public entry point for the Yalidine client.
//
// The Yalidine class and the entity types land here as they are built. The
// error classes are public already, so callers can catch and branch on them.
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
export type { Quota, QuotaWindow } from "./quota";
