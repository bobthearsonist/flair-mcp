import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { DEFAULT_WRITE_RESOURCE_TYPES, isWritableResourceType } from "../src/config.js";
import { FlairApiClient } from "../src/flairApi.js";
import type { FlairTokenManager } from "../src/flairAuth.js";

const API = "https://api.flair.example";
const tokens = { getAccessToken: async () => "t", getStatus: () => ({}) } as unknown as FlairTokenManager;
const realFetch = globalThis.fetch;

type Call = { method: string; url: string };

// Serves the API root (so resource paths resolve) and answers everything else with `respond`.
const mockFetch = (respond: (call: Call) => Response) => {
  const calls: Call[] = [];
  globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
    const call = { method: init?.method ?? "GET", url: String(input) };
    if (call.url === `${API}/api/`) {
      return Response.json({ links: { "schedule-events": { self: "/api/schedule-events", type: "schedule-events" } } });
    }
    calls.push(call);
    return respond(call);
  }) as typeof fetch;
  return calls;
};

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("a failed POST is not retried, so a create cannot be duplicated", async () => {
  const calls = mockFetch(() => new Response("boom", { status: 500 }));
  await assert.rejects(new FlairApiClient(tokens).createResource("schedule-events", { name: "x" }));
  assert.equal(calls.length, 1);
});

test("a failed GET is retried up to FLAIR_RETRY_MAX times", async () => {
  const calls = mockFetch(() => new Response("boom", { status: 503 }));
  await assert.rejects(new FlairApiClient(tokens).getResource("schedule-events", "e1"));
  assert.equal(calls.length, 3);
});

test("DELETE accepts an empty 204 response", async () => {
  const calls = mockFetch(() => new Response(null, { status: 204 }));
  const result = await new FlairApiClient(tokens).deleteResource("schedule-events", "e1");
  assert.deepEqual(result, { deleted: true, type: "schedule-events", id: "e1" });
  assert.deepEqual(calls, [{ method: "DELETE", url: `${API}/api/schedule-events/e1` }]);
});

test("pagination links to another origin are refused before any request is sent", async () => {
  const calls = mockFetch((call) =>
    call.url.startsWith(API)
      ? Response.json({ data: [], links: { next: "https://evil.example/api/schedule-events?page=2" } })
      : new Response("should not be called", { status: 200 })
  );
  await assert.rejects(new FlairApiClient(tokens).listResources("schedule-events"), /not the configured Flair API origin/);
  assert.equal(calls.filter((c) => !c.url.startsWith(API)).length, 0);
});

// Serves an event whose rooms relationship spans two pages.
const twoPageRooms = (call: Call) => {
  if (call.url === `${API}/api/schedule-events/e1`) {
    return Response.json({
      data: { type: "schedule-events", id: "e1", relationships: { rooms: { links: { related: "/api/schedule-events/e1/rooms" } } } }
    });
  }
  if (call.url.includes("page%5Bnumber%5D=2") || call.url.includes("page[number]=2")) {
    return Response.json({ data: [{ type: "rooms", id: "r2" }], links: {} });
  }
  return Response.json({
    data: [{ type: "rooms", id: "r1" }],
    links: { next: `${API}/api/schedule-events/e1/rooms?page[number]=2` }
  });
};

test("related resources follow pagination links to the last page", async () => {
  const calls = mockFetch(twoPageRooms);
  const result = await new FlairApiClient(tokens).getRelatedResources("schedule-events", "e1", "rooms");
  assert.deepEqual(result.data.map((r) => r.id), ["r1", "r2"]);
  assert.equal(calls.filter((c) => c.url.includes("/rooms")).length, 2);
});

test("an explicit page number returns only that page", async () => {
  mockFetch(twoPageRooms);
  const result = await new FlairApiClient(tokens).getRelatedResources("schedule-events", "e1", "rooms", { pageNumber: 2 });
  assert.deepEqual(result.data.map((r) => r.id), ["r2"]);
});

test("generic writes are limited to device and schedule resource types by default", () => {
  assert.equal(isWritableResourceType("schedule-events", DEFAULT_WRITE_RESOURCE_TYPES), true);
  assert.equal(isWritableResourceType("Vent-States", DEFAULT_WRITE_RESOURCE_TYPES), true);
  assert.equal(isWritableResourceType("users", DEFAULT_WRITE_RESOURCE_TYPES), false);
  assert.equal(isWritableResourceType("oauth2-clients", DEFAULT_WRITE_RESOURCE_TYPES), false);
  assert.equal(isWritableResourceType("users", ["*"]), true);
});
