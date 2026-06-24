// Yalidine returns how many requests you have left in each time window on
// every response. Reading these is the difference between a working
// integration and a banned account, so the client keeps a live quota object
// and refreshes it after each call.

export interface QuotaWindow {
  /** Requests left in this window, or undefined before the first response. */
  left: number | undefined;
}

export interface Quota {
  perSecond: QuotaWindow;
  perMinute: QuotaWindow;
  perHour: QuotaWindow;
  perDay: QuotaWindow;
}

// The live API sends these without an x- prefix, e.g. `day-quota-left: 9998`.
const HEADER_BY_WINDOW: Record<keyof Quota, string> = {
  perSecond: "second-quota-left",
  perMinute: "minute-quota-left",
  perHour: "hour-quota-left",
  perDay: "day-quota-left",
};

/** The slice of the Headers interface we read, so the parser is easy to test. */
export interface HeaderReader {
  get(name: string): string | null;
}

export function createQuota(): Quota {
  return {
    perSecond: { left: undefined },
    perMinute: { left: undefined },
    perHour: { left: undefined },
    perDay: { left: undefined },
  };
}

/**
 * Refresh a quota object in place from a response's headers. A header that is
 * missing or unparseable leaves the previous reading alone, so the object
 * always holds the most recent value the API actually sent.
 */
export function updateQuota(quota: Quota, headers: HeaderReader): void {
  for (const window of Object.keys(HEADER_BY_WINDOW) as (keyof Quota)[]) {
    const raw = headers.get(HEADER_BY_WINDOW[window]);
    if (raw === null || raw.trim() === "") continue;

    const value = Number(raw);
    if (Number.isFinite(value)) quota[window].left = value;
  }
}
