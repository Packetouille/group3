import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

jest.mock("../../src/services/healthService", () => ({
  checkHealth: jest.fn().mockResolvedValue({ status: "ok", database: "up" }),
}));

jest.mock("../../src/config/rateLimiter", () => ({
  ...jest.requireActual("../../src/config/rateLimiter"),
  endpointRateLimits: { "POST /api/limited": { windowMs: 60_000, limit: 1 } },
}));

import app from "../../src/app";

// Real HTTP requests against the app on a random port. The database is mocked out.
let server: Server;
let baseUrl: string;

beforeAll((done) => {
  server = app.listen(0, () => {
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    done();
  });
});

afterAll((done) => {
  server.close(done);
});

describe("app", () => {
  it("GET /api/health returns the health status in the success envelope", async () => {
    const res = await fetch(`${baseUrl}/api/health`);

    expect(res.status).toBe(200);
    expect(res.headers.get("x-request-id")).toBeTruthy();
    expect(await res.json()).toEqual({ success: true, data: { status: "ok", database: "up" } });
  });

  it("returns a 404 error envelope that echoes the request id", async () => {
    const res = await fetch(`${baseUrl}/api/nope`, { headers: { "x-request-id": "trace-123" } });

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      success: false,
      error: "Not Found",
      message: "The requested resource was not found",
      requestId: "trace-123",
    });
  });

  it("returns a 400 for malformed JSON", async () => {
    const res = await fetch(`${baseUrl}/api/nope`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not json",
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ success: false, error: "Bad Request" });
  });

  it("returns a 429 once an endpoint's rate limit is used up", async () => {
    const first = await fetch(`${baseUrl}/api/limited`, { method: "POST" });
    const second = await fetch(`${baseUrl}/api/limited`, { method: "POST" });

    expect(first.status).toBe(404);
    expect(second.status).toBe(429);
    expect(await second.json()).toMatchObject({ success: false, error: "Too Many Requests" });
  });
});
