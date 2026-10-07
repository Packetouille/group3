import { delay, http, HttpResponse } from "msw";
import { afterEach, expect, it, vi } from "vitest";
import { makeStore } from "../../src/store";
import { apiErrorMessage } from "../../src/store/api/baseApi";
import { jobsApi } from "../../src/store/api/jobsApi";
import { profileApi } from "../../src/store/api/profileApi";
import { server } from "../server";
import { session, supabase } from "../supabase";

afterEach(() => {
  vi.useRealTimers();
});

// Answers GET /api/me like the server: 401 unless the request has this token. Returns the tokens it received.
function meAccepts(token: string) {
  const received: (string | null)[] = [];
  server.use(
    http.get("/api/me", ({ request }) => {
      const authorization = request.headers.get("authorization");
      received.push(authorization);
      return authorization === `Bearer ${token}`
        ? HttpResponse.json({ success: true, data: { profile: null } })
        : HttpResponse.json({ success: false, error: "Unauthorized", message: "Sign in to continue" }, { status: 401 });
    })
  );
  return received;
}

const getMe = () => makeStore().dispatch(profileApi.endpoints.getMe.initiate());

// The token supabase-js hands out; refreshing replaces it.
function tokenRefreshesTo(refreshed: string) {
  let token = "expired";
  supabase.auth.getSession.mockImplementation(async () => session(token));
  supabase.auth.refreshSession.mockImplementation(async () => session((token = refreshed)));
}

it("sends the signed-in user's token", async () => {
  const received = meAccepts("test-token");
  expect((await getMe()).data).toEqual({ profile: null });
  expect(received).toEqual(["Bearer test-token"]);
});

it("refreshes an expired token once and retries", async () => {
  tokenRefreshesTo("fresh");
  const received = meAccepts("fresh");
  expect((await getMe()).data).toEqual({ profile: null });
  expect(received).toEqual(["Bearer expired", "Bearer fresh"]);
  expect(supabase.auth.refreshSession).toHaveBeenCalledTimes(1);
  expect(supabase.auth.signOut).not.toHaveBeenCalled();
});

it("signs out when the token can't be refreshed", async () => {
  const received = meAccepts("fresh");
  expect((await getMe()).error).toMatchObject({ status: 401 });
  expect(received).toEqual(["Bearer test-token"]);
  expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
});

it("signs out when the retry is refused too", async () => {
  tokenRefreshesTo("also-rejected");
  const received = meAccepts("never");
  expect((await getMe()).error).toMatchObject({ status: 401 });
  expect(received).toEqual(["Bearer expired", "Bearer also-rejected"]);
  expect(supabase.auth.refreshSession).toHaveBeenCalledTimes(1);
  expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
});

it("never signs out on a 503, which means a service is down", async () => {
  const message = "Sign-in is temporarily unavailable. Please try again.";
  server.use(
    http.get("/api/me", () =>
      HttpResponse.json({ success: false, error: "Service Unavailable", message }, { status: 503 })
    )
  );
  const { error } = await getMe();
  expect(apiErrorMessage(error).message).toBe(message);
  expect(supabase.auth.refreshSession).not.toHaveBeenCalled();
  expect(supabase.auth.signOut).not.toHaveBeenCalled();
});

it("gives up after 15 seconds, but gives job search and the AI 90", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  server.use(
    http.get("/api/me", () => delay("infinite")),
    http.post("/api/jobs/search", () => delay("infinite"))
  );
  const store = makeStore();
  const done = { me: false, search: false };
  const me = store.dispatch(profileApi.endpoints.getMe.initiate());
  const search = store.dispatch(jobsApi.endpoints.searchJobs.initiate({}));
  void me.finally(() => (done.me = true));
  void search.finally(() => (done.search = true));

  await vi.advanceTimersByTimeAsync(14_999);
  expect(done).toEqual({ me: false, search: false });
  await vi.advanceTimersByTimeAsync(1);
  expect((await me).error).toMatchObject({ status: "TIMEOUT_ERROR" });

  await vi.advanceTimersByTimeAsync(74_999);
  expect(done.search).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(await search).toMatchObject({ error: { status: "TIMEOUT_ERROR" } });
});
