import { act, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import App from "../../src/App";
import type { JobList } from "../../src/store/api/jobsApi";
import type { Review } from "../../src/store/api/notesApi";
import { resumeApi, type Resume } from "../../src/store/api/resumeApi";
import { renderWithProviders } from "../render";
import { emptyResume, emptyReview, johnsNote, johnsSuggestion, profile, server } from "../server";

const ok = (data: unknown) => HttpResponse.json({ success: true, data });
// Today at 2:14 PM in the test's time zone.
const todayAt214 = () => new Date(new Date().setHours(14, 14, 0, 0)).toISOString();

const johnsResume = (): Resume => ({
  ...emptyResume,
  document: { ...emptyResume.document, contact: { ...emptyResume.document.contact, fullName: "John Doe" } },
  savedAt: todayAt214(),
});

const johnsReview: Review = { ...emptyReview, count: 2, suggestions: [johnsSuggestion], questions: [johnsNote] };

const job = (id: string, fields: Partial<JobList["jobs"][number]>): JobList["jobs"][number] => ({
  id,
  position: 1,
  source: "demo",
  title: "Software Engineering Intern",
  company: "Acme Health",
  location: "Baltimore, MD",
  workplace: "hybrid",
  roleLevel: "internship",
  sourceUrl: "https://example.com/jobs/acme",
  publishedAt: null,
  searchedAt: todayAt214(),
  latestComparison: { fitLabel: "good", outOfDate: false },
  ...fields,
});

const johnsJobs = (): JobList => ({
  lastJobSearch: { searchedAt: todayAt214(), filters: { roleLevel: "internship", location: "US", openToRemote: true } },
  jobs: [
    job("1", {}),
    job("2", {
      title: "Data Analyst Intern",
      company: "Northwind",
      location: "Washington, DC",
      latestComparison: { fitLabel: "partial", outOfDate: true },
    }),
    job("3", {
      title: "Junior Web Developer",
      company: "Brightline",
      location: null,
      workplace: "remote",
      latestComparison: null,
    }),
  ],
});

const panel = (name: string) => screen.getByRole("region", { name });

it("shows John's resume, updates, and openings, with the analyzer waiting for a job", async () => {
  server.use(
    http.get("/api/resume", () => ok(johnsResume())),
    http.get("/api/review", () => ok(johnsReview)),
    http.get("/api/jobs", () => ok(johnsJobs()))
  );
  renderWithProviders(<App />, { route: "/workspace" });

  expect(await screen.findByRole("heading", { name: "Let’s build your next chapter, John." })).toBeInTheDocument();
  expect(screen.getByText("Software engineering · Internship")).toBeInTheDocument();

  const resume = panel("Your resume");
  expect(await within(resume).findByText("John Doe")).toBeInTheDocument();
  expect(within(resume).getByText(/Saved today at 2:14\sPM/)).toBeInTheDocument();

  const updates = panel("What’s new with you?");
  expect(await within(updates).findByRole("button", { name: "Review 1" })).toBeInTheDocument();
  expect(within(updates).getByRole("textbox", { name: "What’s new?" })).toBeInTheDocument();
  expect(within(updates).getByText("1 question to answer")).toBeInTheDocument();

  const openings = panel("Openings to explore");
  const jobs = await within(openings).findAllByRole("listitem");
  expect(jobs.map((item) => within(item).getByRole("heading").textContent)).toEqual([
    "Software Engineering Intern",
    "Data Analyst Intern",
    "Junior Web Developer",
  ]);
  expect(jobs[0]).toHaveTextContent("Good fit");
  expect(jobs[0]).not.toHaveTextContent("Resume changed since");
  expect(jobs[0]).toHaveTextContent("Acme Health · Baltimore, MD · Hybrid");
  expect(jobs[1]).toHaveTextContent("Partial fit");
  expect(jobs[1]).toHaveTextContent("Resume changed since");
  expect(jobs[2]).toHaveTextContent("Brightline · Remote");
  expect(within(jobs[2]).queryByText(/fit$/)).not.toBeInTheDocument();
  expect(
    within(jobs[0]).getByRole("link", { name: "Employer site for Software Engineering Intern (opens in a new tab)" })
  ).toHaveAttribute("href", "https://example.com/jobs/acme");
  expect(within(openings).getByText("3")).toBeInTheDocument();
  expect(within(openings).getByText("Demo listings")).toBeInTheDocument();
  expect(within(openings).getByText(/Searched today at 2:14\sPM/)).toBeInTheDocument();

  expect(within(panel("Resume analyzer")).getByText("Pick a job to compare")).toBeInTheDocument();
});

it("shows a new account's empty states", async () => {
  server.use(http.get("/api/me", () => ok({ profile: { ...profile, displayName: "Sam Lee", targetRole: null } })));
  renderWithProviders(<App />, { route: "/workspace" });

  expect(await screen.findByRole("heading", { name: "Let’s build your next chapter, Sam." })).toBeInTheDocument();
  expect(screen.queryByText("Looking for")).not.toBeInTheDocument();
  expect(await within(panel("Your resume")).findByText("Your resume is empty")).toBeInTheDocument();
  expect(await within(panel("Openings to explore")).findByText("No openings yet")).toBeInTheDocument();
  const updates = panel("What’s new with you?");
  expect(within(updates).getByRole("textbox", { name: "What’s new?" })).toHaveValue("");
  expect(within(updates).queryByRole("button", { name: /^Review/ })).not.toBeInTheDocument();
  expect(within(updates).queryByText("Waiting for suggestions")).not.toBeInTheDocument();
});

it.each([
  ["Your resume", "/api/resume", () => johnsResume(), "John Doe"],
  ["Openings to explore", "/api/jobs", () => johnsJobs(), "Junior Web Developer"],
])("shows the %s panel's error with Retry, which shows it loading, then loads it", async (name, path, data, loaded) => {
  let answer = () => {};
  // The first request fails, then the next waits for answer(); handlers are tried in order.
  server.use(
    http.get(
      path,
      () => HttpResponse.json({ success: false, error: "Bad Gateway", message: "Try again soon." }, { status: 502 }),
      { once: true }
    ),
    http.get(path, () => new Promise<Response>((resolve) => (answer = () => resolve(ok(data())))))
  );
  const { user } = renderWithProviders(<App />, { route: "/workspace" });
  await screen.findByRole("heading", { name: /Let’s build your next chapter/ });

  expect(await within(panel(name)).findByRole("alert")).toHaveTextContent("Try again soon.");
  await user.click(within(panel(name)).getByRole("button", { name: "Retry" }));
  expect(await within(panel(name)).findByRole("status")).toBeInTheDocument();
  expect(within(panel(name)).queryByRole("alert")).not.toBeInTheDocument();
  answer();
  expect(await within(panel(name)).findByText(loaded)).toBeInTheDocument();
});

it("says each panel is loading until its data arrives, while a note can already be written", async () => {
  const never = () => new Promise<Response>(() => {});
  server.use(http.get("/api/resume", never), http.get("/api/review", never), http.get("/api/jobs", never));
  renderWithProviders(<App />, { route: "/workspace" });
  await screen.findByRole("heading", { name: /Let’s build your next chapter/ });

  expect(within(panel("Your resume")).getByRole("status")).toHaveTextContent("Loading your resume");
  // Writing a note doesn't wait for what's already waiting.
  expect(within(panel("What’s new with you?")).getByRole("textbox", { name: "What’s new?" })).toBeEnabled();
  expect(within(panel("Openings to explore")).getByRole("status")).toHaveTextContent("Loading your openings");
});

it("keeps a panel's data when a later refresh fails", async () => {
  server.use(http.get("/api/resume", () => ok(johnsResume()), { once: true }));
  const { store } = renderWithProviders(<App />, { route: "/workspace" });
  expect(await within(await screen.findByRole("region", { name: "Your resume" })).findByText("John Doe")).toBeVisible();

  let failed = false;
  server.use(
    http.get("/api/resume", () => {
      failed = true;
      return HttpResponse.json({ success: false, error: "Bad Gateway", message: "Try again soon." }, { status: 502 });
    })
  );
  act(() => store.dispatch(resumeApi.util.invalidateTags(["Resume"])));
  await vi.waitFor(() => expect(failed).toBe(true));
  // The failure is in the store, then a moment for it to reach the page.
  await vi.waitFor(() =>
    expect(
      Object.values(store.getState().api.queries).find((query) => query?.endpointName === "getResume")?.status
    ).toBe("rejected")
  );
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(within(panel("Your resume")).getByText("John Doe")).toBeInTheDocument();
  expect(within(panel("Your resume")).queryByRole("alert")).not.toBeInTheDocument();
});

it("shows the updates panel's error with Retry, then what's waiting", async () => {
  server.use(
    http.get(
      "/api/review",
      () => HttpResponse.json({ success: false, error: "Bad Gateway", message: "Try again soon." }, { status: 502 }),
      { once: true }
    ),
    http.get("/api/review", () => ok(johnsReview))
  );
  const { user } = renderWithProviders(<App />, { route: "/workspace" });
  const updates = await screen.findByRole("region", { name: "What’s new with you?" });

  expect(await within(updates).findByRole("alert")).toHaveTextContent("Try again soon.");
  await user.click(within(updates).getByRole("button", { name: "Retry" }));
  expect(await within(updates).findByRole("button", { name: "Review 1" })).toBeInTheDocument();
  expect(within(updates).queryByRole("alert")).not.toBeInTheDocument();
});

it("says how many questions wait, without counting them for the review until it lists them", async () => {
  server.use(http.get("/api/review", () => ok({ ...emptyReview, count: 1, questions: [johnsNote] })));
  renderWithProviders(<App />, { route: "/workspace" });
  const updates = await screen.findByRole("region", { name: "What’s new with you?" });
  expect(await within(updates).findByText("1 question to answer")).toBeInTheDocument();
  expect(within(updates).queryByRole("button", { name: /^Review/ })).not.toBeInTheDocument();
  const nav = screen.getByRole("navigation", { name: "Main" });
  expect(within(nav).getByRole("button", { name: "Review" })).toBeInTheDocument();
});

it("says when a search found nothing, and when it ran", async () => {
  const { lastJobSearch } = johnsJobs();
  server.use(http.get("/api/jobs", () => ok({ lastJobSearch, jobs: [] })));
  renderWithProviders(<App />, { route: "/workspace" });
  const openings = await screen.findByRole("region", { name: "Openings to explore" });
  expect(await within(openings).findByText("No openings matched")).toBeInTheDocument();
  expect(within(openings).getByText(/Searched today at 2:14\sPM/)).toBeInTheDocument();
});

it("marks demo listings only when there are some", async () => {
  const jobs = johnsJobs();
  server.use(
    http.get("/api/jobs", () => ok({ ...jobs, jobs: jobs.jobs.map((item) => ({ ...item, source: "greenhouse" })) }))
  );
  renderWithProviders(<App />, { route: "/workspace" });
  const openings = await screen.findByRole("region", { name: "Openings to explore" });
  await within(openings).findByText("Junior Web Developer");
  expect(within(openings).queryByText("Demo listings")).not.toBeInTheDocument();
});

it("counts contact details as content, so a resume without a name isn't empty", async () => {
  const resume = johnsResume();
  server.use(
    http.get("/api/resume", () =>
      ok({
        ...resume,
        document: { ...resume.document, contact: { ...resume.document.contact, fullName: "", location: "Towson, MD" } },
      })
    )
  );
  renderWithProviders(<App />, { route: "/workspace" });
  const panelEl = await screen.findByRole("region", { name: "Your resume" });
  expect(await within(panelEl).findByText("No name yet")).toBeInTheDocument();
  expect(within(panelEl).queryByText("Your resume is empty")).not.toBeInTheDocument();
});
