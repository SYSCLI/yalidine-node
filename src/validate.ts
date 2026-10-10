// Pre-flight guards for parcels. The API documents conditional requirements
// and value ranges; catching them here turns a wasted round trip (and a dent in
// your quota) into an immediate, precise error. Nothing leaves until it passes.

import { ValidationError, type ValidationIssue } from "./errors";
import type { CreateParcelInput } from "./types";

const REQUIRED_FIELDS: (keyof CreateParcelInput)[] = [
  "order_id",
  "from_wilaya_name",
  "firstname",
  "familyname",
  "contact_phone",
  "address",
  "to_commune_name",
  "to_wilaya_name",
  "product_list",
  "price",
  "declared_value",
];

const PRICE_MAX = 150_000;

/** Validate a batch of new parcels, keyed by order_id, or index as a fallback. */
export function validateCreateBatch(parcels: CreateParcelInput[]): void {
  const issues: ValidationIssue[] = [];
  const seen = new Set<string>();
  parcels.forEach((parcel, index) => {
    const orderId = parcel.order_id || `#${index}`;
    collectIssues(parcel, orderId, issues, true);
    // The API answers with a map keyed by order_id, so a repeat would silently
    // hide one of the results.
    if (parcel.order_id && seen.has(parcel.order_id)) {
      issues.push({ field: "order_id", message: "is repeated in this batch", orderId });
    }
    seen.add(parcel.order_id);
  });
  if (issues.length > 0) throw new ValidationError(issues);
}

/**
 * Validate a partial update: only the fields actually present are checked, and
 * the stop-desk and exchange conditionals are left to the API.
 */
export function validateUpdate(
  patch: Partial<CreateParcelInput>,
  orderId: string,
): void {
  const issues: ValidationIssue[] = [];
  collectIssues(patch, orderId, issues, false);
  if (issues.length > 0) throw new ValidationError(issues);
}

function collectIssues(
  parcel: Partial<CreateParcelInput>,
  orderId: string,
  issues: ValidationIssue[],
  requirePresence: boolean,
): void {
  if (requirePresence) {
    for (const field of REQUIRED_FIELDS) {
      if (isEmpty(parcel[field])) {
        issues.push({ field, message: "is required", orderId });
      }
    }
  }

  if (parcel.contact_phone !== undefined && !isValidPhones(parcel.contact_phone)) {
    issues.push({
      field: "contact_phone",
      message: "must start with 0 and hold 9 or 10 digits, comma-separated for several",
      orderId,
    });
  }

  for (const field of ["price", "declared_value"] as const) {
    const value = parcel[field];
    if (value !== undefined && !inRange(value)) {
      issues.push({ field, message: `must be between 0 and ${PRICE_MAX}`, orderId });
    }
  }

  // Stop-desk delivery needs the desk id; an exchange needs the product to
  // collect. Both are conditional on their flag being on. A patch is not held
  // to this: the parcel may already carry the desk id or the product.
  if (!requirePresence) return;
  if (parcel.is_stopdesk === true && parcel.stopdesk_id === undefined) {
    issues.push({
      field: "stopdesk_id",
      message: "is required when is_stopdesk is true",
      orderId,
    });
  }
  if (parcel.has_exchange === true && isEmpty(parcel.product_to_collect)) {
    issues.push({
      field: "product_to_collect",
      message: "is required when has_exchange is true",
      orderId,
    });
  }
}

function isEmpty(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "")
  );
}

function inRange(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= PRICE_MAX;
}

function isValidPhones(input: string): boolean {
  const numbers = input
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (numbers.length === 0) return false;
  return numbers.every((number) => /^0\d{8,9}$/.test(number));
}
