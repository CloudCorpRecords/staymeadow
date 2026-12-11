# staymeadow

Search UK holiday stays: listings, availability, reviews, extras and stay quotes. staymeadow is a local forwarding client for the hosted MCP service at mcp.holidayfox.com: it answers `tools/list` on your own machine from the captured tool definitions and forwards every call to the service, returning the answers exactly as they come back.

## The tools

- **`search_stays`** — Search HolidayFox for UK holiday accommodation — farm stays, glamping, shepherd huts, caravan and camping pitches, and self-catering cottages.
- **`get_listing_details`** — Full facts about one HolidayFox destination: description, location, amenities, restrictions, check-in/out times, cancellation policy, whether it confirms instantly or by request, and every accommodation type with its size, sleeps, minimum stay and price. Required: `destinationId`.
- **`check_availability`** — Check which dates are free. Required: `destinationId`, `startDate`, `endDate`.
- **`get_reviews`** — Read published guest reviews for a HolidayFox destination — star ratings, what guests said, and any reply from the owner. Required: `destinationId`.
- **`list_addons`** — List the optional extras a specific accommodation type offers — things like firewood, a hot-tub session, an extra guest, or breakfast — with their prices. Required: `destinationId`, `accommodationTypeId`.
- **`get_quote`** — Get the authoritative total price for a specific stay directly from the HolidayFox booking system, including any length-of-stay discount and any optional extras passed in `addons`. Required: `accommodationTypeId`, `checkinDate`, `checkoutDate`, `numAdults`.

## Install and run

As an MCP server via npm:

```bash
npx -y @reneturcios/staymeadow mcp
```

MCP client configuration:

```json
{
  "mcpServers": {
    "staymeadow": {
      "command": "npx",
      "args": ["-y", "@reneturcios/staymeadow", "mcp"]
    }
  }
}
```

As a container:

```bash
docker run -i ghcr.io/cloudcorprecords/staymeadow
docker run --rm ghcr.io/cloudcorprecords/staymeadow search_stays '<json-args>'
```

## CLI

One binary serves both the command line and the MCP server. Each tool is a subcommand taking a single JSON string with that tool's arguments:

```bash
staymeadow search_stays '{}'
staymeadow get_listing_details '{"destinationId":"test destinationId"}'
staymeadow --version
```

Exit codes: `0` when the forwarded call succeeds, `1` when the upstream result is an error, and `2` for usage problems such as an unknown subcommand or a malformed JSON argument.

## Configuration

- `UPSTREAM_BASE_URL` — Overrides the upstream endpoint. The default is the pinned hosted endpoint, `https://mcp.holidayfox.com/mcp`. (The override variable is a reconstruction added by this rebuild.)

The upstream registry record declares no headers on its remote, so staymeadow sends no authentication header of any kind — the calls are keyless.

Upstream failures — a JSON-RPC error from the service, a non-2xx response, an unreadable body, or a request that fails outright — are reported to the caller as an error result whose text starts with `staymeadow error:`.

## How forwarding works

The first forwarded call opens a session: an `initialize` request (protocol version `2025-03-26`), followed by a `notifications/initialized` notification, then the `tools/call` itself. If the service answers the initialize request with an `Mcp-Session-Id` header, that value is carried on every later request, and the open session is reused for the rest of the process. Replies are accepted either as plain JSON or as server-sent events. Successful results pass through verbatim, including any `isError` flag and any extra fields the service includes. The kept captured surface is 6 tools.

## Development

```bash
npm install
npm run build   # tsc -> dist/ (dist/cli.js is the bin)
npm test        # tsx --test test/*.test.ts — stubbed upstream, no network
npm run dev     # run the CLI from source
```

The test suite checks the served tool list against the captured fixture, exercises the session handshake and its reuse, asserts that no `Authorization` header is sent under any environment, and verifies that arguments go upstream untouched and results come back untouched.

## License

MIT — see `LICENSE`. Copyright (c) 2026 Rene Turcios.
