import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import App from "../../src/App";
import { notesApi } from "../../src/store/api/notesApi";
import { sessionChanged } from "../../src/store/thunks/authThunks";
import { CurrentUrl, currentUrl, renderWithProviders } from "../render";
import { emptyReview, johnsNote, johnsSuggestion, server } from "../server";
import { supabase } from "../supabase";

// Two suggestions wait; until NOTE.2, the question beside them isn't counted.
const review = {
  ...emptyReview,
  count: 3,
  suggestions: [johnsSuggestion, { ...johnsSuggestion, id: "1f2e3d4c-5b6a-4798-8a9b-0c1d2e3f4a5b" }],
  questions: [johnsNote],
};

it("shows the user's name, the current page, and how many suggestions wait for review", async () => {
  server.use(http.get("/api/review", () => HttpResponse.json({ success: true, data: review })));
  renderWithProviders(<App />, { route: "/workspace" });

  expect(await screen.findByRole("button", { name: "John Doe" })).toBeInTheDocument();
  const nav = screen.getByRole("navigation", { name: "Main" });
  expect(within(nav).getByRole("link", { name: "Workspace" })).toHaveAttribute("aria-current", "page");
  expect(await within(nav).findByText("2")).toBeInTheDocument();
});

it("hides the count once nothing waits for review", async () => {
  server.use(
    http.get("/api/review", () => HttpResponse.json({ success: true, data: review }), {
      once: true,
    })
  );
  const { store } = renderWithProviders(<App />, { route: "/workspace" });
  const nav = await screen.findByRole("navigation", { name: "Main" });
  await within(nav).findByText("2");
  // The refreshed review comes from the default handler: nothing to review.
  store.dispatch(notesApi.util.invalidateTags(["Review"]));
  await vi.waitFor(() => expect(within(nav).getByText(/Review/)).toHaveTextContent(/^Review$/));
});

it("logs out of this browser and shows the landing page, ready to log back in to a fresh workspace", async () => {
  const { store, user } = renderWithProviders(
    <>
      <App />
      <CurrentUrl />
    </>,
    { route: "/workspace?job=left-behind#notes" }
  );
  // What the session listener does when supabase-js signs out.
  supabase.auth.signOut.mockImplementation(async () => {
    store.dispatch(sessionChanged(null));
    return { error: null };
  });
  // jsdom can't open a native popover, so this checks the wiring and then uses the closed menu.
  const logOut = await screen.findByRole("button", { name: "Log out", hidden: true });
  const menu = logOut.closest("[popover]")!;
  expect(await screen.findByRole("button", { name: "John Doe" })).toHaveAttribute("popovertarget", menu.id);
  await user.click(logOut);
  expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(await screen.findByRole("heading", { name: /You’ve done more than you think/ })).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "Log in" })).toBeChecked();
  // Logging back in returns to the workspace, without the page's details like the selected job.
  expect(currentUrl().textContent).toBe("/?redirect=%2Fworkspace");
});
