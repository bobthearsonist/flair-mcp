# Architecture

## Components
- **Entrypoint (`src/index.ts`)**
  - Starts the HTTP server, or the stdio server when `MCP_TRANSPORT=stdio`.
- **HTTP Server (`src/httpServer.ts`)**
  - Serves MCP streamable endpoint and health endpoint.
  - Enforces host/origin checks.
  - Manages per-session MCP transports.
- **Stdio Server (`src/stdioServer.ts`)**
  - Serves one MCP session over stdin/stdout; logs go to stderr.
- **MCP Tool Server (`src/mcp.ts`)**
  - Defines read and optional write tool contracts.
  - Maps MCP tools to Flair API operations.
- **Schedules (`src/schedules.ts`)**
  - Converts between tool fields (day names, HH:MM, Fahrenheit) and Flair schedule-event attributes.
- **Flair API Client (`src/flairApi.ts`)**
  - Handles JSON:API requests, retries, and query shaping.
  - Resolves resource paths from Flair API root links.
  - Refuses absolute links that point away from the configured API origin.
- **OAuth Token Manager (`src/flairAuth.ts`)**
  - Uses client-credentials flow.
  - Caches and refreshes access token before expiry.

## Request Flow
1. MCP client initializes a streamable HTTP session at `/mcp`.
2. Tool invocation reaches MCP server.
3. MCP server calls Flair API client.
4. Flair API client obtains/refreshes token if required.
5. Request is sent to Flair API (`api.flair.co`).
6. JSON:API response is returned through MCP tool output.

## Reliability Choices
- Retry GET requests with exponential backoff for transient network and 429/5xx responses.
  Writes are never retried, because a write that timed out may already have been applied.
- Session lifecycle tracking with stale session cleanup.
- Optional deep health check (`/healthz?deep=1`) validates API reachability and auth path.

## Safety Defaults
- Write tools are opt-in (`WRITE_TOOLS_ENABLED=false`).
- Generic write tools are limited to the resource types in `WRITE_RESOURCE_TYPES`.
- No secrets/tokens emitted by tools.
- Host allowlist enabled by default.
