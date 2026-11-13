import { act, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import App from "../../src/App";
import { profileApi, type Profile } from "../../src/store/api/profileApi";
import { sessionChanged } from "../../src/store/thunks/authThunks";
import { CurrentUrl, currentUrl, renderWithProviders } from "../render";
import { johnSession, profile, server } from "../server";

const app = (
  <>
    <App />
    <CurrentUrl />
  </>
);

// A new account: no profile until POST /api/me, which records the name it was sent. Like the server, the
// resume, review, and jobs are 404 until then, and asking for them is recorded. forget() makes the next account new.
function newAccount() {
  const received: unknown[] = [];
  const askedTooEarly: string[] = [];
  let created: Profile | null = null;
  const forget = () => (created = null);
  const notSetUp = ({ request }: { request: Request }) => {
    askedTooEarly.push(new URL(request.url).pathname);
    return HttpResponse.json(
      { success: false, error: "Not Found", message: "Set up your profile first" },
      { status: 404 }
    );
  };
  server.use(
    http.get("/api/me", () => HttpResponse.json({ success: true, data: { profile: created } })),
    ...["/api/resume", "/api/review", "/api/jobs"].map((path) =>
      http.get(path, (info) => (created ? undefined : notSetUp(info)))
    ),
    http.post("/api/me", async ({ request }) => {
      const body = (await request.json()) as { displayName: string };
      received.push(body);
      created = { ...profile, displayName: body.displayName };
      return HttpResponse.json({ success: true, data: { profile: created } }, { status: 201 });
    })
  );
  return { received, forget, askedTooEarly };
}

it("shows a spinner and sends no request until supabase-js reports the session", async () => {
  let requested = false;
  server.use(
    http.get("/api/me", () => {
      requested = true;
      return HttpResponse.json({ success: true, data: { profile } });
    })
  );
  renderWithProviders(app, { route: "/workspace", session: "loading" });
  // Long enough for a request on mount to reach the handler.
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(screen.getByRole("status", { name: "" })).toHaveTextContent("Loading");
  expect(requested).toBe(false);
});

it("shows a spinner on the landing page until the session is known, then moves a signed-in visitor on", async () => {
  const { store } = renderWithProviders(app, { route: "/", session: "loading" });
  expect(screen.getByRole("status", { name: "" })).toHaveTextContent("Loading");
  expect(screen.queryByRole("heading", { name: /You’ve done more than you think/ })).not.toBeInTheDocument();

  act(() => store.dispatch(sessionChanged(johnSession)));
  expect(await screen.findByRole("heading", { name: /Let’s build your next chapter/ })).toBeInTheDocument();
});

it("sends a signed-out visitor to log in, then back to the page they asked for", async () => {
  const { store } = renderWithProviders(app, { route: "/workspace?tab=jobs#notes", session: null });
  expect(currentUrl()).toHaveTextContent("/?redirect=%2Fworkspace%3Ftab%3Djobs%23notes");
  // They have an account already.
  expect(screen.getByRole("radio", { name: "Log in" })).toBeChecked();

  act(() => store.dispatch(sessionChanged(johnSession)));
  expect(await screen.findByRole("heading", { name: /Let’s build your next chapter/ })).toBeInTheDocument();
  expect(currentUrl()).toHaveTextContent(/^\/workspace\?tab=jobs#notes$/);
});

it.each(["//evil.example", "https://evil.example", "/\\evil.example", "/\t/evil.example", "/.//evil.example"])(
  "ignores a redirect to another site: %s",
  async (redirect) => {
    const { store } = renderWithProviders(app, { route: `/?${new URLSearchParams({ redirect })}`, session: null });
    act(() => store.dispatch(sessionChanged(johnSession)));
    expect(await screen.findByRole("heading", { name: /Let’s build your next chapter/ })).toBeInTheDocument();
    expect(currentUrl()).toHaveTextContent(/^\/workspace$/);
  }
);

it("sets up a new account's profile with the name given at sign-up", async () => {
  const { received, askedTooEarly } = newAccount();
  renderWithProviders(app, {
    route: "/workspace",
    session: { user: { id: profile.id, email: "jane.doe@example.com", user_metadata: { full_name: "Jane Doe" } } },
  });
  expect(await screen.findByRole("button", { name: "Jane Doe" })).toBeInTheDocument();
  expect(await screen.findByRole("textbox", { name: "Full name" })).toHaveValue("");
  expect(received).toEqual([{ displayName: "Jane Doe" }]);
  // The workspace waited for the profile, so nothing came back "Set up your profile first".
  expect(askedTooEarly).toEqual([]);
});

it("uses the start of the email address when there's no name", async () => {
  const { received } = newAccount();
  renderWithProviders(app, {
    route: "/workspace",
    session: { user: { id: profile.id, email: "sam.lee@example.com", user_metadata: {} } },
  });
  expect(await screen.findByRole("button", { name: "sam.lee" })).toBeInTheDocument();
  expect(received).toEqual([{ displayName: "sam.lee" }]);
});

it("sets up the next new account too, after switching accounts", async () => {
  const { received, forget } = newAccount();
  const { store } = renderWithProviders(app, {
    route: "/workspace",
    session: { user: { id: profile.id, email: "jane.doe@example.com", user_metadata: { full_name: "Jane Doe" } } },
  });
  await screen.findByRole("button", { name: "Jane Doe" });

  forget();
  const sam = { id: "7b4c2d63-8e2f-4a1b-9c0d-3e5f7a9b1c2d", email: "sam.lee@example.com", user_metadata: {} };
  act(() => store.dispatch(sessionChanged({ user: sam })));
  expect(await screen.findByRole("button", { name: "sam.lee" })).toBeInTheDocument();
  expect(received).toEqual([{ displayName: "Jane Doe" }, { displayName: "sam.lee" }]);
});

it("keeps the page when a later refresh of the profile fails", async () => {
  const { store } = renderWithProviders(app, { route: "/workspace" });
  await screen.findByRole("heading", { name: /Let’s build your next chapter/ });

  let failed = false;
  server.use(
    http.get("/api/me", () => {
      failed = true;
      return HttpResponse.json(
        { success: false, error: "Service Unavailable", message: "Unavailable." },
        { status: 503 }
      );
    })
  );
  act(() => store.dispatch(profileApi.util.invalidateTags(["Profile"])));
  await vi.waitFor(() => expect(failed).toBe(true));
  // Long enough for the failure to reach the page.
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(screen.getByRole("heading", { name: /Let’s build your next chapter/ })).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("offers Retry when the setup fails", async () => {
  const { received } = newAccount();
  server.use(
    http.post(
      "/api/me",
      () =>
        HttpResponse.json(
          { success: false, error: "Service Unavailable", message: "Sign-in is temporarily unavailable." },
          { status: 503 }
        ),
      { once: true }
    )
  );
  const { user } = renderWithProviders(app, { route: "/workspace" });
  expect(await screen.findByRole("alert")).toHaveTextContent("Sign-in is temporarily unavailable.");

  await user.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByRole("heading", { name: /Let’s build your next chapter/ })).toBeInTheDocument();
  expect(received).toEqual([{ displayName: "John Doe" }]);
});
