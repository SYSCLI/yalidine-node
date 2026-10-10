// The error hierarchy. Every failure the client raises is an instance of
// YalidineError, so callers can catch one type and branch on `instanceof` or
// the stable `code` string. HTTP failures map from the status; ValidationError
// is the one raised client-side, before any request leaves.

export type YalidineErrorCode =
  | "auth"
  | "not_found"
  | "rate_limit"
  | "validation"
  | "request"
  | "timeout"
  | "network"
  | "aborted";

export interface YalidineErrorOptions {
  status?: number;
  /** The parsed response body, kept so callers can read the API's own message. */
  body?: unknown;
  cause?: unknown;
}

export class YalidineError extends Error {
  /** HTTP status, or undefined for a client-side error such as validation. */
  readonly status?: number;
  readonly code: YalidineErrorCode;
  readonly body: unknown;

  constructor(
    message: string,
    code: YalidineErrorCode,
    options: YalidineErrorOptions = {},
  ) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = new.target.name;
    this.code = code;
    this.status = options.status;
    this.body = options.body;
  }
}

export class AuthError extends YalidineError {
  constructor(
    message = "Authentication failed. Check the API id and token.",
    options: YalidineErrorOptions = {},
  ) {
    super(message, "auth", options);
  }
}

export class NotFoundError extends YalidineError {
  constructor(
    message = "The requested resource was not found.",
    options: YalidineErrorOptions = {},
  ) {
    super(message, "not_found", options);
  }
}

export interface RateLimitErrorOptions extends YalidineErrorOptions {
  /** Seconds to wait before retrying, read from the Retry-After header. */
  retryAfter?: number;
}

export class RateLimitError extends YalidineError {
  readonly retryAfter?: number;

  constructor(
    message = "Rate limit reached. Slow down before the next request.",
    options: RateLimitErrorOptions = {},
  ) {
    super(message, "rate_limit", options);
    this.retryAfter = options.retryAfter;
  }
}

export class RequestError extends YalidineError {
  constructor(message: string, options: YalidineErrorOptions = {}) {
    super(message, "request", options);
  }
}

/** The request did not finish within the configured timeoutMs. */
export class TimeoutError extends YalidineError {
  constructor(message: string, options: YalidineErrorOptions = {}) {
    super(message, "timeout", options);
  }
}

/** The request never got a response: DNS, TLS, a reset connection, and so on. */
export class NetworkError extends YalidineError {
  constructor(message: string, options: YalidineErrorOptions = {}) {
    super(message, "network", options);
  }
}

/** The caller's AbortSignal cancelled the request. */
export class AbortedError extends YalidineError {
  constructor(
    message = "The request was aborted.",
    options: YalidineErrorOptions = {},
  ) {
    super(message, "aborted", options);
  }
}

export interface ValidationIssue {
  field: string;
  message: string;
  /** The parcel's order_id when the issue comes from a batch create. */
  orderId?: string;
}

export class ValidationError extends YalidineError {
  readonly issues: ValidationIssue[];

  constructor(issues: ValidationIssue[], message?: string) {
    super(message ?? describeIssues(issues), "validation");
    this.issues = issues;
  }
}

function describeIssues(issues: ValidationIssue[]): string {
  if (issues.length === 0) return "Validation failed.";
  const lines = issues.map((issue) =>
    issue.orderId
      ? `${issue.orderId}: ${issue.field} ${issue.message}`
      : `${issue.field} ${issue.message}`,
  );
  return `Validation failed: ${lines.join("; ")}`;
}

/** Map an HTTP error response onto the matching error class. */
export function errorFromResponse(
  status: number,
  body: unknown,
  retryAfter?: number,
): YalidineError {
  const message = messageFromBody(body, status);
  const options: YalidineErrorOptions = { status, body };

  switch (status) {
    case 401:
    case 403:
      return new AuthError(message, options);
    case 404:
      return new NotFoundError(message, options);
    case 429:
      return new RateLimitError(message, { ...options, retryAfter });
    default:
      return new RequestError(message, options);
  }
}

function messageFromBody(body: unknown, status: number): string {
  if (body && typeof body === "object" && "message" in body) {
    const message = (body as { message?: unknown }).message;
    if (typeof message === "string" && message.length > 0) return message;
  }
  return `Yalidine request failed with status ${status}.`;
}
