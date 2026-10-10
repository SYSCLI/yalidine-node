// Ids and tracking numbers end up in the URL path. Encode each one so a value
// such as "../x" or "a?b" can never point the request at another endpoint.

import { ValidationError } from "./errors";

/** Encode one path segment. Empty, "." and ".." are refused. */
export function pathSegment(value: string | number, field = "id"): string {
  const raw = String(value).trim();
  if (raw === "" || raw === "." || raw === "..") {
    throw new ValidationError([{ field, message: "must be a non-empty id" }]);
  }
  return encodeURIComponent(raw);
}

/** Encode several values into one comma-joined segment, as the API expects. */
export function pathList(
  values: ReadonlyArray<string | number>,
  field = "id",
): string {
  if (values.length === 0) {
    throw new ValidationError([{ field, message: "needs at least one value" }]);
  }
  return values.map((value) => pathSegment(value, field)).join(",");
}
