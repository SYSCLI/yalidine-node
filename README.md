# yalidine

A typed Yalidine API client for Node. It handles the parts every project
otherwise rewrites by hand: auth headers, quota tracking, pagination, and
client-side validation for the parcel endpoints.

This library is for servers, serverless functions, and edge runtimes. Your
API id and token must never reach the browser, so do not import it into
client-side code.

Published as `@syscli/yalidine`. Requires Node 18 or newer; it uses the global
`fetch` and ships zero runtime dependencies.

## Status

Early scaffold. The HTTP core, resources, and the fee quoter are being added
in small steps. Full usage docs, a Limitations section, and examples follow
once the surface is in place.

## License

MIT. See [LICENSE](./LICENSE).
