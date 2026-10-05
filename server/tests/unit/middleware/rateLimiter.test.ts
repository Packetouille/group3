import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

jest.mock("../../../src/config/rateLimiter", () => ({
  ...jest.requireActual("../../../src/config/rateLimiter"),
  studentRateLimit: { windowMs: 60_000, limit: 2 },
}));

import { errorHandler } from "../../../src/middleware/errorHandler";
import { createStudentLimiter } from "../../../src/middleware/rateLimiter";

let server: Server;
let baseUrl: string;

beforeAll((done) => {
  const app = express();
  // Stands in for authenticate: the student's ID comes from a header.
  app.use((req, _res, next) => {
    req.user = { id: String(req.headers["x-student"]) };
    next();
  });
  app.post("/ai", createStudentLimiter(), (_req, res) => {
    res.sendStatus(200);
  });
  app.post("/other-ai", createStudentLimiter(), (_req, res) => {
    res.sendStatus(200);
  });
  app.use(errorHandler);
  server = app.listen(0, () => {
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    done();
  });
});

afterAll((done) => {
  server.close(done);
});

const post = (path: string, student: string) =>
  fetch(baseUrl + path, { method: "POST", headers: { "x-student": student } }).then((res) => res.status);

it("limits each student separately, and each route keeps its own count", async () => {
  expect([await post("/ai", "john"), await post("/ai", "john"), await post("/ai", "john")]).toEqual([200, 200, 429]);
  expect(await post("/ai", "jane")).toBe(200);
  expect(await post("/other-ai", "john")).toBe(200);
});
