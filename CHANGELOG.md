# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project aims
to follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0] - 2026-10-10

### Added

- `TimeoutError`, `NetworkError`, and `AbortedError`, so transport failures
  are `YalidineError`s too, each with the original error on `cause`.
- `retry.maxWaitSeconds` (default 60): a longer `Retry-After` surfaces the
  `RateLimitError` at once instead of holding the call.
- CI on Node 18, 20, and 22 with typecheck, tests, build, and a pack smoke
  test. `prepublishOnly` now runs typecheck and tests before the build.
- `author` and a `./package.json` entry in `exports`.

### Changed

- `Fees.quote()` and the constructor throw `ValidationError` instead of a
  plain `Error`.
- `update()` no longer demands `stopdesk_id` or `product_to_collect` when a
  patch turns the matching flag on; those checks apply to creates only.
- `createMany([])` returns an empty result without sending a request.
- `npm run typecheck` also covers the tests and examples.
- Dev dependencies: vitest 4.1 and esbuild 0.28; `npm audit` is clean. The
  test suite needs Node 20+; the package itself still supports Node 18.

### Fixed

- Ids and trackings are percent-encoded in request paths, and empty, `.`, and
  `..` values are refused, so a crafted tracking cannot reach another
  endpoint.
- Pagination links are only followed on the origin of the base URL, so the
  API credentials are never sent to another host.
- The abort listener on a caller's signal is removed when a request settles,
  and the wait between retries ends when that signal aborts.
- A repeated `order_id` in one batch is rejected before sending; the reply is
  keyed by order_id and would otherwise drop one of the results.
- Unexpected create, update, and delete responses raise a `RequestError` with
  the body instead of crashing or returning `undefined`.

## [0.1.0] - 2026-06-24

First release. A typed, zero-dependency client covering the whole Yalidine API.

### Added

- Package scaffold: TypeScript (strict), tsup for dual ESM and CJS builds with
  type declarations, and vitest for tests.
- HTTP transport: auth headers (`X-API-ID`, `X-API-TOKEN`), an injectable
  `fetch`, a per-request timeout, and query encoding that matches the API's
  rules: comma-joined arrays, string booleans, and bare `asc`/`desc` flags.
- Error hierarchy: `YalidineError` with `AuthError`, `NotFoundError`,
  `RateLimitError` (carrying `retryAfter`), `RequestError`, and `ValidationError`.
  HTTP failures map from the status code; `RateLimitError` reads `Retry-After`.
- Quota tracking: a live `quota` object with per-second, per-minute, per-hour,
  and per-day windows, refreshed from the response headers after every call,
  including error responses.
- Automatic retry on 429: on by default, waits the `Retry-After` value (or an
  exponential backoff), retries up to `retry.attempts`, then surfaces
  `RateLimitError`. On by default because the API bans repeat offenders.
- Read-only reference resources: `wilayas`, `communes`, and `centers`, each with
  `list()` returning a `Page` and `get(id)` returning a single record. The
  `Yalidine` client resolves the base URL, timeout, retry, and fetch defaults.
- `paginate()` async iterator on each list resource: `for await (const c of
  yal.communes.paginate(...))` walks `links.next` until `has_more` is false.
- `fees.get({ from, to })` returning a `Fees` value object with `quote(commune,
  opts)`: it adds delivery, overweight, COD, and insurance into one total. The
  raw weight and fee math is also exported from `helpers` for use without a call.
- Parcels: `list`/`paginate`, `get(tracking)` and `get([...])`, `create` (single,
  throws on rejection), and `createMany` returning a `BatchResult` that splits
  created from failed while keeping the raw map. `ParcelStatus` and
  `FailureReason` are string-literal unions; masked GET/PATCH fields are noted.
- Client-side validation for parcel create and update: required fields,
  `stopdesk_id` when `is_stopdesk`, `product_to_collect` when `has_exchange`,
  the 0-150000 price range, and the phone format. Failures throw `ValidationError`
  keyed by `order_id` before any request is sent.
- Parcels `update(tracking, patch)` and `remove(tracking)` / `remove([...])`.
  Update validates only the provided fields and returns the parcel; remove
  reports the trackings the API removed alongside the raw response.
- Histories: `histories.list`/`paginate` and `histories.get(tracking)` returning
  every status change for a parcel.
- msw integration tests that drive the client through the real global fetch:
  auth headers, listing with quota, parcel create, and a 429 retry end to end.
- Verified the read endpoints against the live API and corrected the types to
  match: quota headers are `second/minute/hour/day-quota-left` (no `x-` prefix),
  yes/no fields come back as `0`/`1` (the `Flag` type), and `Parcel` now carries
  the full set of returned fields, with nullable dimensions.
- Verified the write path against the live API. Create accepts the boolean
  flags as sent. Fixed `remove`: the delete endpoint answers with an array of
  `{ tracking, deleted }`, not a map, so `DeleteResult` now exposes `deleted`
  and `results` and reports the real trackings. Added the `message` field that
  create returns on each parcel.
