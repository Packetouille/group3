import { StudentProfile } from "../../src/database/models";
import { type Api, startApi } from "./harness";

let api: Api;

beforeAll(async () => {
  api = await startApi();
});

afterAll(() => api?.stop());

it("reports the test database as up", async () => {
  const res = await api.request("/api/health");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ success: true, data: { status: "ok", database: "up" } });
});

it("starts with John and Jane seeded", async () => {
  expect(await StudentProfile.count({ where: { id: [api.johnId, api.janeId] } })).toBe(2);
});
