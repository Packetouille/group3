import { act, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import App from "../../src/App";
import type { JobList, JobSearchFilters } from "../../src/store/api/jobsApi";
import { CurrentUrl, currentUrl, renderWithProviders } from "../render";
import { profile, server } from "../server";

const ok = (data: unknown, status = 200) => HttpResponse.json({ success: true, data }, { status });
const failure = (status: number, message: string) =>
  HttpResponse.json({ success: false, error: "Error", message }, { status });
const held = () => {
  let release = () => {};
  const response = new Promise<void>((resolve) => (release = resolve));
  return { response, release: () => release() };
};

type ListedJob = JobList["jobs"][number];
const listed = (id: string, title: string, company: string, source: ListedJob["source"]): ListedJob => ({
  id,
  position: 1,
  source,
  title,
  company,
  location: "Baltimore, MD",
  workplace: "hybrid",
  roleLevel: "internship",
  sourceUrl: `https://example.com/jobs/${id}`,
  publishedAt: null,
  searchedAt: new Date().toISOString(),
  latestComparison: null,
});
const acme = listed("8fb0e426-334c-44a7-bfba-b25fdd386f8f", "Software Engineering Intern", "Acme Health", "demo");
const stripe = listed("2c4e6a8b-1d3f-4a5b-8c7d-9e0f1a2b3c4d", "Data Analyst, Intern", "Stripe", "greenhouse");

const usAndRemote: JobSearchFilters = { roleLevel: "internship", location: "US", openToRemote: true };
const searchedWith = (filters: JobSearchFilters, jobs = [acme]): JobList => ({
  lastJobSearch: { searchedAt: new Date().toISOString(), filters },
  jobs,
});

/**
 * Answers the jobs endpoints, starting from `latest`. A search records its filters, waits for `answer` if given, and
 * becomes the latest.
 */
function serveJobs(latest: JobList, found = [stripe], answer?: Promise<void>) {
  const searched: JobSearchFilters[] = [];
  server.use(
    http.get("/api/jobs", () => ok(latest)),
    http.get("/api/jobs/:id", ({ params }) => {
      const job = [acme, stripe].find(({ id }) => id === params.id)!;
      return ok({ job: { ...job, descriptionText: "…" }, comparison: null });
    }),
    http.post("/api/jobs/search", async ({ request }) => {
      const filters = (await request.json()) as JobSearchFilters;
      searched.push(filters);
      await answer;
      latest = searchedWith(filters, found);
      return ok(latest, 201);
    })
  );
  return { searched };
}

async function openWorkspace(route = "/workspace") {
  const rendered = renderWithProviders(
    <>
      <App />
      <CurrentUrl />
    </>,
    { route }
  );
  await screen.findByRole("region", { name: "Openings to explore" });
  return rendered;
}

const openings = () => screen.getByRole("region", { name: "Openings to explore" });
const roleLevel = () => within(openings()).getByRole("combobox", { name: "Role level" });
// jsdom can't open the location popover, so its form is found while hidden.
const locationField = () => within(openings()).getByRole("textbox", { name: "Location", hidden: true });

it("starts the filters from the latest search", async () => {
  serveJobs(searchedWith({ roleLevel: "entry_level", location: "Baltimore", openToRemote: false }));
  await openWorkspace();

  expect(await within(openings()).findByRole("button", { name: "Baltimore" })).toBeInTheDocument();
  expect(roleLevel()).toHaveValue("entry_level");
  expect(within(roleLevel()).getByRole("option", { selected: true })).toHaveTextContent("Entry level");
});

it("starts from the profile before the first search, and finds openings", async () => {
  server.use(http.get("/api/me", () => ok({ profile: { ...profile, targetLevel: "both", openToRemote: false } })));
  const { searched } = serveJobs({ lastJobSearch: null, jobs: [] });
  const { user } = await openWorkspace();

  expect(await within(openings()).findByText("No openings yet")).toBeInTheDocument();
  expect(roleLevel()).toHaveValue("both");
  expect(within(openings()).getByRole("button", { name: "US" })).toBeInTheDocument();

  await user.click(within(openings()).getByRole("button", { name: "Find openings" }));
  expect(await within(openings()).findByText("Data Analyst, Intern")).toBeInTheDocument();
  expect(searched).toEqual([{ roleLevel: "both", location: "US", openToRemote: false }]);
  expect(within(openings()).getByText("1")).toBeInTheDocument();
  expect(within(openings()).getByText(/^Searched today at/)).toBeInTheDocument();
});

it("searches as soon as the role level changes, with the list waiting, then clears the picked job", async () => {
  const answer = held();
  const { searched } = serveJobs(searchedWith(usAndRemote), [stripe], answer.response);
  const { user } = await openWorkspace(`/workspace?job=${acme.id}`);
  const analyzer = screen.getByRole("region", { name: "Resume analyzer" });
  await within(analyzer).findByText("Not compared yet");

  await user.selectOptions(roleLevel(), "entry_level");
  expect(await within(openings()).findByRole("status")).toHaveTextContent("Searching job boards");
  expect(roleLevel()).toHaveValue("entry_level");
  expect(roleLevel()).toBeDisabled();
  expect(within(openings()).getByRole("button", { name: "Search again" })).toBeDisabled();
  expect(within(openings()).getByText("Software Engineering Intern").closest("[inert]")).not.toBeNull();
  expect(within(analyzer).getByRole("button", { name: "Compare" })).toBeDisabled();

  answer.release();
  expect(await within(openings()).findByText("Data Analyst, Intern")).toBeInTheDocument();
  expect(within(openings()).queryByText("Software Engineering Intern")).not.toBeInTheDocument();
  expect(roleLevel()).toBeEnabled();
  expect(searched).toEqual([{ ...usAndRemote, roleLevel: "entry_level" }]);
  // The router changes the address in a transition, which can land just after the new list.
  await vi.waitFor(() => expect(currentUrl().textContent).toBe("/workspace"));
  expect(within(analyzer).getByText("Pick a job to compare")).toBeInTheDocument();
});

it("keeps saying it's searching until the new list has loaded", async () => {
  serveJobs(searchedWith(usAndRemote));
  const { user } = await openWorkspace();
  await within(openings()).findByText("Software Engineering Intern");

  // The search answers at once; the list's refresh waits.
  const reload = held();
  let reloading = false;
  server.use(
    http.get(
      "/api/jobs",
      async () => {
        reloading = true;
        await reload.response;
        return ok(searchedWith({ ...usAndRemote, roleLevel: "entry_level" }, [stripe]));
      },
      { once: true }
    )
  );
  await user.selectOptions(roleLevel(), "entry_level");
  await vi.waitFor(() => expect(reloading).toBe(true));
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(within(openings()).getByRole("status")).toHaveTextContent("Searching job boards");
  expect(roleLevel()).toHaveValue("entry_level");
  expect(within(openings()).getByText("Software Engineering Intern").closest("[inert]")).not.toBeNull();

  reload.release();
  expect(await within(openings()).findByText("Data Analyst, Intern")).toBeInTheDocument();
  expect(roleLevel()).toHaveValue("entry_level");
});

// jsdom can't open the popover, so this sends the events a browser would.
const popoverEvent = (type: "beforetoggle" | "toggle") =>
  act(() => {
    const event = Object.assign(new Event(type), { newState: "open", oldState: "closed" });
    locationField().closest("[popover]")!.dispatchEvent(event);
  });

it("starts the location popover fresh from the current filters each time it opens, ready to type", async () => {
  serveJobs(searchedWith(usAndRemote));
  const { user } = await openWorkspace();
  await within(openings()).findByRole("button", { name: "US + Remote" });
  await user.clear(locationField());
  await user.click(within(openings()).getByRole("button", { name: "Search", hidden: true }));
  expect(locationField()).toHaveAttribute("aria-invalid", "true");

  popoverEvent("beforetoggle");
  expect(locationField()).toHaveValue("US");
  expect(locationField()).not.toHaveAttribute("aria-invalid");

  popoverEvent("toggle");
  expect(locationField()).toHaveFocus();
  expect([
    (locationField() as HTMLInputElement).selectionStart,
    (locationField() as HTMLInputElement).selectionEnd,
  ]).toEqual([0, 2]);
});

it("searches a new location from its popover", async () => {
  const { searched } = serveJobs(searchedWith(usAndRemote));
  const { user } = await openWorkspace();
  const where = await within(openings()).findByRole("button", { name: "US + Remote" });
  expect(where).toHaveAttribute("popovertarget", locationField().closest("[popover]")!.id);

  await user.clear(locationField());
  await user.type(locationField(), "Baltimore");
  await user.click(within(openings()).getByRole("checkbox", { name: "Include remote jobs", hidden: true }));
  await user.click(within(openings()).getByRole("button", { name: "Search", hidden: true }));

  expect(HTMLElement.prototype.hidePopover).toHaveBeenCalledOnce();
  expect(await within(openings()).findByRole("button", { name: "Baltimore" })).toBeInTheDocument();
  expect(searched).toEqual([{ roleLevel: "internship", location: "Baltimore", openToRemote: false }]);
});

it("asks for a place before searching", async () => {
  const { searched } = serveJobs(searchedWith(usAndRemote));
  const { user } = await openWorkspace();
  await within(openings()).findByRole("button", { name: "US + Remote" });

  await user.clear(locationField());
  await user.type(locationField(), "   ");
  await user.click(within(openings()).getByRole("button", { name: "Search", hidden: true }));
  expect(locationField()).toHaveAccessibleDescription("Enter a place, like US or Baltimore.");
  expect(locationField()).toHaveAttribute("aria-invalid", "true");
  expect(HTMLElement.prototype.hidePopover).not.toHaveBeenCalled();
  expect(searched).toEqual([]);
});

it("searches again with the same filters", async () => {
  const { searched } = serveJobs(searchedWith(usAndRemote));
  const { user } = await openWorkspace();

  await user.click(await within(openings()).findByRole("button", { name: "Search again" }));
  expect(await within(openings()).findByText("Data Analyst, Intern")).toBeInTheDocument();
  expect(searched).toEqual([usAndRemote]);
});

it("keeps the list when a search fails, with Retry for the same filters", async () => {
  const { searched } = serveJobs(searchedWith(usAndRemote));
  server.use(
    http.post("/api/jobs/search", () => failure(502, "The job boards couldn't be reached. Please try again."), {
      once: true,
    })
  );
  const { user } = await openWorkspace(`/workspace?job=${acme.id}`);
  await within(openings()).findByText("Software Engineering Intern");

  await user.selectOptions(roleLevel(), "entry_level");
  expect(await within(openings()).findByRole("alert")).toHaveTextContent("The job boards couldn't be reached.");
  expect(within(openings()).getByText("Software Engineering Intern")).toBeInTheDocument();
  expect(roleLevel()).toHaveValue("entry_level");
  // Nothing was replaced, so the picked job stays.
  expect(currentUrl().textContent).toBe(`/workspace?job=${acme.id}`);

  await user.click(within(openings()).getByRole("button", { name: "Retry" }));
  expect(await within(openings()).findByText("Data Analyst, Intern")).toBeInTheDocument();
  expect(within(openings()).queryByRole("alert")).not.toBeInTheDocument();
  expect(searched).toEqual([{ ...usAndRemote, roleLevel: "entry_level" }]);
});

it("says when the list didn't reload after a search, with Retry, instead of hanging on searching", async () => {
  serveJobs(searchedWith(usAndRemote));
  const { user } = await openWorkspace();
  await within(openings()).findByText("Software Engineering Intern");

  // The search is saved; the list's reload fails once.
  server.use(http.get("/api/jobs", () => failure(500, "Something went wrong on our end."), { once: true }));
  await user.selectOptions(roleLevel(), "entry_level");
  expect(await within(openings()).findByRole("alert")).toHaveTextContent("Something went wrong on our end.");
  expect(within(openings()).queryByRole("status")).not.toBeInTheDocument();
  expect(roleLevel()).toBeEnabled();

  await user.click(within(openings()).getByRole("button", { name: "Retry" }));
  expect(await within(openings()).findByText("Data Analyst, Intern")).toBeInTheDocument();
  expect(within(openings()).queryByRole("alert")).not.toBeInTheDocument();
  expect(roleLevel()).toHaveValue("entry_level");
});

it("says when a search found nothing", async () => {
  serveJobs(searchedWith(usAndRemote), []);
  const { user } = await openWorkspace();

  await user.click(await within(openings()).findByRole("button", { name: "Search again" }));
  expect(await within(openings()).findByText("No openings matched")).toBeInTheDocument();
  expect(
    within(openings()).getByText("Try another location or role level, or include remote jobs.")
  ).toBeInTheDocument();
});

it("keeps the analyzer's Retry waiting while a search runs", async () => {
  const answer = held();
  serveJobs(searchedWith(usAndRemote), [stripe], answer.response);
  server.use(http.post("/api/jobs/:id/comparison", () => failure(503, "AI is not configured"), { once: true }));
  const { user } = await openWorkspace(`/workspace?job=${acme.id}`);
  const analyzer = screen.getByRole("region", { name: "Resume analyzer" });
  await user.click(await within(analyzer).findByRole("button", { name: "Compare" }));
  await within(analyzer).findByRole("button", { name: "Retry" });

  await user.selectOptions(roleLevel(), "entry_level");
  expect(within(analyzer).getByRole("button", { name: "Retry" })).toBeDisabled();
  answer.release();
  expect(await within(analyzer).findByText("Pick a job to compare")).toBeInTheDocument();
});

it("waits for a running comparison before searching", async () => {
  serveJobs(searchedWith(usAndRemote));
  const answer = held();
  server.use(
    http.post(
      "/api/jobs/:id/comparison",
      async () => {
        await answer.response;
        return failure(503, "AI is not configured");
      },
      { once: true }
    )
  );
  const { user } = await openWorkspace();
  const [card] = await within(openings()).findAllByRole("listitem");

  await user.click(within(card).getByRole("button", { name: "Compare resume" }));
  expect(roleLevel()).toBeDisabled();
  expect(within(openings()).getByRole("button", { name: "US + Remote" })).toBeDisabled();
  expect(within(openings()).getByRole("button", { name: "Search again" })).toBeDisabled();
  // Even from a popover that was already open.
  expect(within(openings()).getByRole("button", { name: "Search", hidden: true })).toBeDisabled();

  answer.release();
  await within(screen.getByRole("region", { name: "Resume analyzer" })).findByRole("alert");
  expect(roleLevel()).toBeEnabled();
});
