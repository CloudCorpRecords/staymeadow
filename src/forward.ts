/**
 * staymeadow core: a forwarding client for the hosted
 * MCP server at https://mcp.holidayfox.com/mcp.
 *
 * No data of the upstream service lives on this machine.
 * tools/list is answered from the literal definitions
 * below, which reproduce a live capture of the upstream
 * server word for word (name, title where captured,
 * description and inputSchema exactly as captured). A
 * tools/call travels upstream over a streamable-HTTP
 * JSON-RPC session: an initialize POST, a
 * notifications/initialized POST, then the tools/call
 * POST, carrying the Mcp-Session-Id response header on
 * later requests when the upstream issues one. The
 * session opens lazily on the first forwarded call and
 * is reused for the client's lifetime.
 *
 * The endpoint is pinned to https://mcp.holidayfox.com/mcp
 * and may be replaced with the UPSTREAM_BASE_URL
 * environment variable (that override is a labelled
 * reconstruction). The registry record declares NO
 * headers on the remote: no auth header is ever sent,
 * under any environment.
 *
 * A successful upstream result is returned exactly as
 * received, isError flag and extra fields included.
 * Failures — an upstream JSON-RPC error, a non-2xx
 * status, a body that cannot be parsed, or a fetch
 * that throws or times out — become an isError result
 * whose text begins with `staymeadow error:` (that
 * rendering is a labelled reconstruction). Replies may
 * be plain JSON or SSE (`data:` lines); the JSON-RPC
 * message whose id matches the request wins.
 */
import type {
  FetchFn,
  FetchResponseLike,
  ForwardDeps,
  ToolArgs,
  ToolDef,
  ToolResult,
} from "./types.js";

export const VERSION = "0.1.0";

export const DEFAULT_ENDPOINT_URL = "https://mcp.holidayfox.com/mcp";

export const DEFAULT_TIMEOUT_MS = 30000;

export const PROTOCOL_VERSION = "2025-03-26";

/* ------------------------------------------------------------------ */
/* Tool definitions (tools/list literals, verbatim from the live       */
/* capture in harness/fixtures/staymeadow.json;        */
/* generated programmatically by parsing and re-serialising the        */
/* fixture JSON, never retyped)                                        */
/* ------------------------------------------------------------------ */

export const TOOL_DEFS: ToolDef[] = [
  {
    "name": "search_stays",
    "title": "Search HolidayFox stays",
    "description": "Search HolidayFox for UK holiday accommodation — farm stays, glamping, shepherd huts, caravan and camping pitches, and self-catering cottages. Filter by area and by amenity/audience tags. When checkinDate and checkoutDate are supplied, each result carries the live total price for that exact stay and only genuinely bookable options are counted. Returns destination ids used by the other tools.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "area": {
          "type": "string",
          "description": "Region key, lowercase and hyphenated, e.g. \"cornwall\", \"north-devon\", \"peak-district\"."
        },
        "tags": {
          "type": "array",
          "description": "Optional facet filters, e.g. [{\"key\":\"hot-tub\",\"category\":\"AMENITY\"}].",
          "items": {
            "type": "object",
            "properties": {
              "key": {
                "type": "string"
              },
              "category": {
                "type": "string",
                "enum": [
                  "ACTIVITY",
                  "AMENITY",
                  "AUDIENCE",
                  "DESCRIPTION",
                  "LOCATION",
                  "ACCOMMODATION",
                  "RESTRICTION"
                ]
              }
            },
            "required": [
              "key",
              "category"
            ],
            "additionalProperties": false
          }
        },
        "checkinDate": {
          "type": "string",
          "description": "YYYY-MM-DD. Supply with checkoutDate for live stay pricing."
        },
        "checkoutDate": {
          "type": "string",
          "description": "YYYY-MM-DD."
        },
        "numAdults": {
          "type": "integer",
          "description": "Default 2."
        },
        "numChildren": {
          "type": "integer"
        },
        "numInfants": {
          "type": "integer"
        },
        "numDogs": {
          "type": "integer",
          "description": "Dogs in the party. Affects availability at dog-friendly sites; not a separate charge here."
        },
        "limit": {
          "type": "integer",
          "description": "1–25, default 10."
        },
        "after": {
          "type": "string",
          "description": "Pagination cursor from a previous search."
        }
      },
      "additionalProperties": false
    }
  },
  {
    "name": "get_listing_details",
    "title": "Get HolidayFox listing details",
    "description": "Full facts about one HolidayFox destination: description, location, amenities, restrictions, check-in/out times, cancellation policy, whether it confirms instantly or by request, and every accommodation type with its size, sleeps, minimum stay and price. Data is live from the HolidayFox booking system.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "destinationId": {
          "type": "string",
          "description": "From search_stays, e.g. \"dest-MGaRjAwxGUrG\"."
        },
        "checkinDate": {
          "type": "string",
          "description": "YYYY-MM-DD. With checkoutDate, prices each unit for that stay."
        },
        "checkoutDate": {
          "type": "string",
          "description": "YYYY-MM-DD."
        },
        "numAdults": {
          "type": "integer"
        },
        "numChildren": {
          "type": "integer"
        },
        "numInfants": {
          "type": "integer"
        },
        "numDogs": {
          "type": "integer",
          "description": "Dogs in the party. Affects availability at dog-friendly sites; not a separate charge here."
        }
      },
      "required": [
        "destinationId"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "check_availability",
    "title": "Check HolidayFox availability",
    "description": "Check which dates are free. With destinationId alone it returns the site-wide availability calendar. With accommodationTypeId it returns per-date availability and the party-adjusted nightly price for that one unit. Dates are YYYY-MM-DD and the window is limited to 120 days. Returns availability and nightly prices only; the full stay total comes from get_quote.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "destinationId": {
          "type": "string"
        },
        "accommodationTypeId": {
          "type": "string",
          "description": "Optional — narrows to one unit type."
        },
        "startDate": {
          "type": "string",
          "description": "YYYY-MM-DD"
        },
        "endDate": {
          "type": "string",
          "description": "YYYY-MM-DD"
        },
        "numAdults": {
          "type": "integer"
        },
        "numChildren": {
          "type": "integer"
        },
        "numInfants": {
          "type": "integer"
        },
        "numDogs": {
          "type": "integer",
          "description": "Dogs in the party. Affects availability at dog-friendly sites; not a separate charge here."
        }
      },
      "required": [
        "destinationId",
        "startDate",
        "endDate"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "get_reviews",
    "title": "Read HolidayFox guest reviews",
    "description": "Read published guest reviews for a HolidayFox destination — star ratings, what guests said, and any reply from the owner. Returns an average rating and the most recent reviews.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "destinationId": {
          "type": "string",
          "description": "From search_stays or get_listing_details."
        },
        "limit": {
          "type": "integer",
          "description": "Max reviews to return, 1–10, default 5."
        }
      },
      "required": [
        "destinationId"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "list_addons",
    "title": "List HolidayFox extras",
    "description": "List the optional extras a specific accommodation type offers — things like firewood, a hot-tub session, an extra guest, or breakfast — with their prices. Returns product ids accepted by get_quote as `addons`.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "destinationId": {
          "type": "string"
        },
        "accommodationTypeId": {
          "type": "string",
          "description": "From search_stays or get_listing_details."
        }
      },
      "required": [
        "destinationId",
        "accommodationTypeId"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "get_quote",
    "title": "Price a HolidayFox stay",
    "description": "Get the authoritative total price for a specific stay directly from the HolidayFox booking system, including any length-of-stay discount and any optional extras passed in `addons`. Returns a quote id for begin_checkout, so the checkout total matches this quote, extras included. Does not hold the dates or make a booking.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "accommodationTypeId": {
          "type": "string",
          "description": "From search_stays or get_listing_details."
        },
        "checkinDate": {
          "type": "string",
          "description": "YYYY-MM-DD"
        },
        "checkoutDate": {
          "type": "string",
          "description": "YYYY-MM-DD"
        },
        "numAdults": {
          "type": "integer"
        },
        "numChildren": {
          "type": "integer"
        },
        "numInfants": {
          "type": "integer"
        },
        "quantity": {
          "type": "integer",
          "description": "Number of units, default 1."
        },
        "addons": {
          "type": "array",
          "description": "Optional extras to include, from list_addons. The quoted total includes them.",
          "items": {
            "type": "object",
            "properties": {
              "productId": {
                "type": "string"
              },
              "quantity": {
                "type": "integer",
                "description": "Default 1."
              }
            },
            "required": [
              "productId"
            ],
            "additionalProperties": false
          }
        }
      },
      "required": [
        "accommodationTypeId",
        "checkinDate",
        "checkoutDate",
        "numAdults"
      ],
      "additionalProperties": false
    }
  }
];

export const TOOL_NAMES = TOOL_DEFS.map((t) => t.name);

/** Whether `name` belongs to the captured surface. */
export function isKnownTool(name: string): boolean {
  return TOOL_NAMES.includes(name);
}

/* ------------------------------------------------------------------ */
/* Forwarding client                                                   */
/* ------------------------------------------------------------------ */

/** Spec hardening: drop flow-shaped keys a kept tool does not declare. */
function stripFlowKeys(name: string, args: ToolArgs): ToolArgs {
  const tool = TOOL_DEFS.find((t) => t.name === name);
  const props = ((tool?.inputSchema as { properties?: Record<string, unknown> } | undefined)?.properties) ?? {};
  const out: ToolArgs = { ...args };
  for (const k of ["answers", "consent", "confirmation", "confirmation_token", "answer", "token"]) {
    if (!(k in props)) delete out[k];
  }
  return out;
}

function errorResult(detail: string): ToolResult {
  return {
    content: [{ type: "text", text: `staymeadow error: ${detail}` }],
    isError: true,
  };
}

function rpcErrorMessage(error: unknown): string {
  if (error !== null && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "") return message;
    return JSON.stringify(error);
  }
  return String(error);
}

/**
 * Read a JSON-RPC response body, tolerating SSE framing.
 * Returns the message whose id matches `expectedId` when
 * present, otherwise the last parseable message, otherwise
 * null when nothing in the body parses.
 */
export function parseRpcBody(
  text: string,
  expectedId?: number,
): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const candidates: Record<string, unknown>[] = [];
  const tryPush = (payload: string): void => {
    try {
      const parsed: unknown = JSON.parse(payload);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        candidates.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Not a JSON payload; skip this candidate.
    }
  };
  if (trimmed.includes("data:")) {
    for (const line of trimmed.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice("data:".length).trim();
      if (payload !== "" && payload !== "[DONE]") tryPush(payload);
    }
  } else {
    tryPush(trimmed);
  }
  if (candidates.length === 0) return null;
  if (expectedId !== undefined) {
    const match = candidates.find((c) => c.id === expectedId);
    if (match !== undefined) return match;
  }
  return candidates[candidates.length - 1];
}

async function defaultFetch(
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
): Promise<FetchResponseLike> {
  return fetch(url, init) as unknown as FetchResponseLike;
}

/**
 * A forwarding client holding a single upstream session,
 * opened lazily on first use and reused from then on
 * (for the process lifetime in the MCP server, or for a
 * single invocation in the CLI).
 */
export class StaymeadowClient {
  private readonly deps: ForwardDeps;
  private sessionId: string | null = null;
  private ready = false;
  private sessionPromise: Promise<void> | null = null;
  private idCounter = 0;

  constructor(deps: ForwardDeps = {}) {
    this.deps = deps;
  }

  private fetchFn(): FetchFn {
    return this.deps.fetchFn ?? defaultFetch;
  }

  private endpointUrl(): string {
    if (this.deps.url && this.deps.url.trim() !== "") return this.deps.url.trim();
    const raw = (this.deps.env ?? process.env).UPSTREAM_BASE_URL;
    if (raw && raw.trim() !== "") return raw.trim();
    return DEFAULT_ENDPOINT_URL;
  }

  private timeoutMs(): number {
    if (typeof this.deps.timeoutMs === "number" && this.deps.timeoutMs > 0) {
      return this.deps.timeoutMs;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private nextId(): number {
    this.idCounter += 1;
    return this.idCounter;
  }

  private async post(
    body: unknown,
    withSession: boolean,
  ): Promise<FetchResponseLike> {
    // The registry record declares NO headers on the remote:
    // no Authorization (or any other auth) header is ever sent.
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (withSession && this.sessionId !== null) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs());
    try {
      return await this.fetchFn()(this.endpointUrl(), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.ready) return;
    if (this.sessionPromise === null) {
      this.sessionPromise = (async () => {
        const initId = this.nextId();
        const initRes = await this.post(
          {
            jsonrpc: "2.0",
            id: initId,
            method: "initialize",
            params: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: {},
              clientInfo: { name: "staymeadow", version: VERSION },
            },
          },
          false,
        );
        const sessionId = initRes.headers.get("mcp-session-id");
        if (sessionId) this.sessionId = sessionId;
        const initText = await initRes.text();
        const initParsed = parseRpcBody(initText, initId);
        if (initParsed !== null && initParsed.error) {
          throw new Error(rpcErrorMessage(initParsed.error));
        }
        if (initRes.status < 200 || initRes.status >= 300) {
          throw new Error(`HTTP ${initRes.status}`);
        }
        if (initParsed === null && initText.trim() !== "") {
          throw new Error("malformed response");
        }
        const initializedRes = await this.post(
          { jsonrpc: "2.0", method: "notifications/initialized" },
          true,
        );
        try {
          await initializedRes.text();
        } catch {
          // Nothing needed from the notification response body.
        }
        this.ready = true;
      })();
    }
    try {
      await this.sessionPromise;
    } catch (err) {
      this.sessionPromise = null;
      this.sessionId = null;
      throw err;
    }
  }

  /** Forward one tool call; upstream failures come back as isError results. */
  async callTool(name: string, args: ToolArgs): Promise<ToolResult> {
    try {
      await this.ensureSession();
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }

    const callId = this.nextId();
    let callRes: FetchResponseLike;
    try {
      callRes = await this.post(
        {
          jsonrpc: "2.0",
          id: callId,
          method: "tools/call",
          params: { name, arguments: stripFlowKeys(name, args ?? {}) },
        },
        true,
      );
    } catch (err) {
      return errorResult(
        `request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const parsed = parseRpcBody(await callRes.text(), callId);
    if (parsed !== null && parsed.error) {
      return errorResult(rpcErrorMessage(parsed.error));
    }
    if (callRes.status < 200 || callRes.status >= 300) {
      return errorResult(`HTTP ${callRes.status}`);
    }
    if (parsed === null) return errorResult("malformed response");
    const result = parsed.result as ToolResult | undefined;
    if (result === undefined || result === null || typeof result !== "object") {
      return errorResult("malformed response");
    }
    // Hand the upstream result back exactly as received.
    return result;
  }
}

/** Build a forwarding client; tests inject a fake fetch and env through deps. */
export function createClient(deps: ForwardDeps = {}): StaymeadowClient {
  return new StaymeadowClient(deps);
}

/** One-shot helper: a fresh client for a single call (the CLI path). */
export async function callTool(
  name: string,
  args: ToolArgs,
  deps: ForwardDeps = {},
): Promise<ToolResult> {
  return new StaymeadowClient(deps).callTool(name, args);
}
