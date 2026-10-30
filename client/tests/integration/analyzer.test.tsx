import { act, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { useNavigate } from "react-router";
import { expect, it, vi } from "vitest";
import App from "../../src/App";
import type { Comparison, JobList } from "../../src/store/api/jobsApi";
import type { ResumeDocument } from "../../src/store/api/resumeApi";
import { CurrentUrl, currentUrl, renderWithProviders } from "../render";
import { emptyResume, server } from "../server";

const ok = (data: unknown, status = 200) => HttpResponse.json({ success: true, data }, { status });
const failure = (status: number, message: string) =>
  HttpResponse.json({ success: false, error: "Error", message }, { status });
// Today at 2:14 PM in the test's time zone.
const todayAt214 = () => new Date(new Date().setHours(14, 14, 0, 0)).toISOString();

// The resume as it was compared. The current resume is empty (the default), so labels must come from this copy.
const snapshot: ResumeDocument = {
  ...emptyResume.document,
  skills: [{ id: "git", name: "Git" }],
  projects: [
    {
      id: "tracker",
      name: "Campus Inventory Tracker",
      context: "Class project",
      startMonth: null,
      endMonth: null,
      ongoing: false,
      technologies: ["React", "SQL"],
      url: "",
      bullets: [],
    },
  ],
};

type ListedJob = JobList["jobs"][number];
const listed = (id: string, title: string, company: string): ListedJob => ({
  id,
  position: 1,
  source: "demo",
  title,
  company,
  location: "Baltimore, MD",
  workplace: "hybrid",
  roleLevel: "internship",
  sourceUrl: `https://example.com/jobs/${id}`,
  publishedAt: null,
  searchedAt: todayAt214(),
  latestComparison: null,
});
const acme = listed("8fb0e426-334c-44a7-bfba-b25fdd386f8f", "Software Engineering Intern", "Acme Health");
const northwind = listed("5d1c7a2e-9b3f-4c8d-a1e6-2f7b8c9d0e1a", "Data Analyst Intern", "Northwind");
const jobs = [acme, northwind];

const comparison = (fields: Partial<Comparison> = {}): Comparison => ({
  id: "comparison-1",
  result: {
    fitLabel: "good",
    summary: "Your project work shows most of the core skills; testing is the main gap.",
    // Mixed up, since the analyzer lists demonstrated, then missing, then unverified.
    requirements: [
      {
        requirement: "React",
        postingExcerpt: "Experience with React",
        assessment: "demonstrated",
        explanation: "Listed in the project's technologies.",
        // Two entries of one list field read as one place.
        resumeEvidence: [
          { section: "projects", itemId: "tracker", field: "technologies", quote: "React" },
          { section: "projects", itemId: "tracker", field: "technologies", quote: "SQL" },
        ],
      },
      {
        requirement: "Automated testing",
        postingExcerpt: "Experience with automated testing.",
        assessment: "missing",
        explanation: "No automated testing appears in the resume.",
        resumeEvidence: [],
      },
      {
        requirement: "Git",
        postingExcerpt: "Familiarity with Git",
        assessment: "demonstrated",
        explanation: "Listed in your skills.",
        resumeEvidence: [{ section: "skills", itemId: "git", field: "name", quote: "Git" }],
      },
      {
        requirement: "Work authorization",
        postingExcerpt: "Must be authorized to work in the United States",
        assessment: "unverified",
        explanation: "The resume does not establish whether this requirement is met.",
        resumeEvidence: [],
      },
    ],
  },
  resumeVersion: 2,
  resumeSavedAt: todayAt214(),
  resumeSnapshot: snapshot,
  createdAt: todayAt214(),
  outOfDate: false,
  ...fields,
});

const detail = (job: ListedJob, saved: Comparison | null) => ({
  job: { ...job, descriptionText: "Requirements: Experience with React." },
  comparison: saved,
});

/** Answers the jobs endpoints from `saved`, which comparing updates, and records each comparison request. */
function serveJobs(saved: Record<string, Comparison | null> = { [acme.id]: comparison(), [northwind.id]: null }) {
  const compared: string[] = [];
  const latest = (job: ListedJob) => {
    const kept = saved[job.id];
    return kept ? { fitLabel: kept.result.fitLabel, outOfDate: kept.outOfDate } : null;
  };
  server.use(
    http.get("/api/jobs", () =>
      ok({
        lastJobSearch: {
          searchedAt: todayAt214(),
          filters: { roleLevel: "internship", location: "US", openToRemote: true },
        },
        jobs: jobs.map((job) => ({ ...job, latestComparison: latest(job) })),
      })
    ),
    http.get("/api/jobs/:id", ({ params }) => {
      const job = jobs.find(({ id }) => id === params.id);
      return job ? ok(detail(job, saved[job.id])) : failure(404, "Job not found");
    }),
    http.post("/api/jobs/:id/comparison", ({ params }) => {
      const job = jobs.find(({ id }) => id === params.id)!;
      compared.push(job.id);
      // Like the server: a comparison of the current resume comes back as it is.
      const current = saved[job.id]?.outOfDate === false;
      if (!current) saved[job.id] = comparison();
      return ok(detail(job, saved[job.id]), current ? 200 : 201);
    })
  );
  return { saved, compared };
}

const analyzer = () => screen.getByRole("region", { name: "Resume analyzer" });
const jobCards = async () =>
  within(await screen.findByRole("region", { name: "Openings to explore" })).findAllByRole("listitem");
const rows = () => within(analyzer()).getAllByRole("listitem");
const held = () => {
  let release = () => {};
  const response = new Promise<void>((resolve) => (release = resolve));
  return { response, release: () => release() };
};

// Stands in for the browser's address bar and Back button.
function Browser() {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate(-1)}>
        Browser back
      </button>
      <button type="button" onClick={() => navigate(`/workspace?job=${acme.id}`)}>
        Open Acme's link
      </button>
      <button type="button" onClick={() => navigate(`/workspace?job=${northwind.id}`)}>
        Open Northwind's link
      </button>
    </>
  );
}

/** Renders the app at `route` and waits for the workspace, which renders once the profile has loaded. */
async function openWorkspace(route: string) {
  const rendered = renderWithProviders(
    <>
      <App />
      <Browser />
      <CurrentUrl />
    </>,
    { route }
  );
  await screen.findByRole("region", { name: "Resume analyzer" });
  return rendered;
}

it("compares a job from its card and shows the result in the analyzer", async () => {
  const { compared } = serveJobs();
  const { user } = await openWorkspace("/workspace");
  const [acmeCard] = await jobCards();
  await user.click(within(acmeCard).getByRole("button", { name: "Compare resume" }));

  expect(await within(analyzer()).findByText("React, Git")).toBeInTheDocument();
  expect(compared).toEqual([acme.id]);
  expect(currentUrl()).toHaveTextContent(`/workspace?job=${acme.id}`);
  expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toEqual([analyzer()]);
  expect(within(acmeCard).getByText("Selected for analysis")).toBeInTheDocument();
  expect(within(acmeCard).queryByRole("button", { name: "Compare resume" })).not.toBeInTheDocument();

  expect(within(analyzer()).getByText("Your resume → Software Engineering Intern · Acme Health")).toBeInTheDocument();
  expect(within(analyzer()).getByText("Selected job")).toBeInTheDocument();
  for (const count of ["2 demonstrated", "1 missing", "1 unverified"]) {
    expect(within(analyzer()).getByText(count)).toBeInTheDocument();
  }
  expect(rows().map((row) => row.textContent)).toEqual([
    "React, GitDemonstrated",
    "Automated testingMissing",
    "Work authorizationUnverified",
  ]);
  // The closed dialog says it too.
  expect(
    within(analyzer()).getByText(/^Based on resume saved today at 2:14\sPM$/, { ignore: "dialog *" })
  ).toBeInTheDocument();

  // Picking a job replaces the address, so Back doesn't step through every pick.
  await user.click(screen.getByRole("button", { name: "Browser back" }));
  expect(currentUrl()).toHaveTextContent(`/workspace?job=${acme.id}`);
});

it("shows the job in the address with its saved comparison, without comparing", async () => {
  const { compared } = serveJobs();
  await openWorkspace(`/workspace?job=${acme.id}`);

  const [acmeCard, northwindCard] = await jobCards();
  expect(await within(analyzer()).findByText("React, Git")).toBeInTheDocument();
  expect(within(acmeCard).getByText("Selected for analysis")).toBeInTheDocument();
  expect(within(northwindCard).getByRole("button", { name: "Compare resume" })).toBeEnabled();
  expect(compared).toEqual([]);
});

it("says when the resume changed since, and keeps saying it's comparing until the new comparison loads", async () => {
  const { compared } = serveJobs({ [acme.id]: comparison({ outOfDate: true }), [northwind.id]: null });
  const { user } = await openWorkspace(`/workspace?job=${acme.id}`);
  const compareAgain = await within(analyzer()).findByRole("button", { name: "Compare again" });

  // The comparison comes back at once; the job's refresh waits.
  const refresh = held();
  let refreshed = false;
  server.use(
    http.get(
      `/api/jobs/${acme.id}`,
      async () => {
        refreshed = true;
        await refresh.response;
        return ok(detail(acme, comparison()));
      },
      { once: true }
    )
  );
  await user.click(compareAgain);
  await vi.waitFor(() => expect(refreshed).toBe(true));
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(within(analyzer()).getByRole("status")).toHaveTextContent("Comparing your resume with this job");
  expect(within(analyzer()).queryByText("Your resume changed since this comparison.")).not.toBeInTheDocument();

  refresh.release();
  expect(await within(analyzer()).findByText("React, Git")).toBeInTheDocument();
  expect(within(analyzer()).queryByText("Your resume changed since this comparison.")).not.toBeInTheDocument();
  expect(compared).toEqual([acme.id]);
});

it("offers to compare a job that hasn't been compared", async () => {
  const { compared } = serveJobs();
  const { user } = await openWorkspace(`/workspace?job=${northwind.id}`);

  expect(await within(analyzer()).findByText("Not compared yet")).toBeInTheDocument();
  await user.click(within(analyzer()).getByRole("button", { name: "Compare" }));
  expect(await within(analyzer()).findByText("React, Git")).toBeInTheDocument();
  expect(compared).toEqual([northwind.id]);
});

it("says it's comparing, with every other Compare waiting, until the result arrives", async () => {
  const { saved } = serveJobs({ [acme.id]: comparison({ outOfDate: true }), [northwind.id]: null });
  const answer = held();
  server.use(
    http.post(
      "/api/jobs/:id/comparison",
      async () => {
        await answer.response;
        saved[northwind.id] = comparison();
        return ok(detail(northwind, saved[northwind.id]), 201);
      },
      { once: true }
    )
  );
  const { user } = await openWorkspace("/workspace");
  const [acmeCard, northwindCard] = await jobCards();
  await user.click(within(northwindCard).getByRole("button", { name: "Compare resume" }));

  expect(await within(analyzer()).findByRole("status")).toHaveTextContent("Comparing your resume with this job");
  expect(within(acmeCard).getByRole("button", { name: "Compare resume" })).toBeDisabled();
  // Even another job opened from a link waits for the running comparison.
  await user.click(screen.getByRole("button", { name: "Open Acme's link" }));
  expect(await within(analyzer()).findByRole("button", { name: "Compare again" })).toBeDisabled();

  answer.release();
  await vi.waitFor(() => expect(within(analyzer()).getByRole("button", { name: "Compare again" })).toBeEnabled());
  expect(within(acmeCard).queryByRole("button", { name: "Compare resume" })).not.toBeInTheDocument();
});

it("keeps another job's Compare waiting while one runs", async () => {
  serveJobs({ [acme.id]: comparison({ outOfDate: true }), [northwind.id]: null });
  const answer = held();
  server.use(
    http.post(
      "/api/jobs/:id/comparison",
      async () => {
        await answer.response;
        return ok(detail(acme, comparison()), 201);
      },
      { once: true }
    )
  );
  const { user } = await openWorkspace(`/workspace?job=${acme.id}`);
  await user.click(await within(analyzer()).findByRole("button", { name: "Compare again" }));
  await user.click(screen.getByRole("button", { name: "Open Northwind's link" }));

  expect(await within(analyzer()).findByRole("button", { name: "Compare" })).toBeDisabled();
  answer.release();
  await vi.waitFor(() => expect(within(analyzer()).getByRole("button", { name: "Compare" })).toBeEnabled());
});

it("shows a failed refresh after a first comparison, with Retry", async () => {
  serveJobs();
  const { user } = await openWorkspace(`/workspace?job=${northwind.id}`);
  const compare = await within(analyzer()).findByRole("button", { name: "Compare" });

  // The comparison succeeds; the job's refresh fails.
  server.use(http.get(`/api/jobs/${northwind.id}`, () => failure(502, "Try again soon."), { once: true }));
  await user.click(compare);
  expect(await within(analyzer()).findByRole("alert")).toHaveTextContent("Try again soon.");
  expect(within(analyzer()).queryByText("Not compared yet")).not.toBeInTheDocument();

  await user.click(within(analyzer()).getByRole("button", { name: "Retry" }));
  expect(await within(analyzer()).findByText("React, Git")).toBeInTheDocument();
});

it("shows a job loading from scratch as loading, not comparing, after its comparison is done", async () => {
  serveJobs();
  const answer = held();
  const reload = held();
  let firstFailed = false;
  let reloading = false;
  server.use(
    http.get(
      `/api/jobs/${northwind.id}`,
      () => {
        firstFailed = true;
        return failure(502, "Try again soon.");
      },
      { once: true }
    ),
    http.get(
      `/api/jobs/${northwind.id}`,
      async () => {
        reloading = true;
        await reload.response;
        return ok(detail(northwind, comparison()));
      },
      { once: true }
    ),
    http.post(
      "/api/jobs/:id/comparison",
      async () => {
        await answer.response;
        return ok(detail(northwind, comparison()), 201);
      },
      { once: true }
    )
  );
  const { user } = await openWorkspace("/workspace");
  const [, northwindCard] = await jobCards();
  await user.click(within(northwindCard).getByRole("button", { name: "Compare resume" }));

  // The job's first load fails while comparing; the finished comparison then reloads it, with nothing to show yet.
  await vi.waitFor(() => expect(firstFailed).toBe(true));
  answer.release();
  await vi.waitFor(() => expect(reloading).toBe(true));
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(within(analyzer()).getByRole("status")).toHaveTextContent("Loading the comparison");

  reload.release();
  expect(await within(analyzer()).findByText("React, Git")).toBeInTheDocument();
});

it("shows the next job loading, never the last job's comparison", async () => {
  serveJobs({ [acme.id]: comparison(), [northwind.id]: comparison() });
  const { user } = await openWorkspace(`/workspace?job=${acme.id}`);
  expect(await within(analyzer()).findByText("React, Git")).toBeInTheDocument();

  const load = held();
  server.use(
    http.get(
      `/api/jobs/${northwind.id}`,
      async () => {
        await load.response;
        return ok(detail(northwind, comparison()));
      },
      { once: true }
    )
  );
  await user.click(screen.getByRole("button", { name: "Open Northwind's link" }));
  expect(await within(analyzer()).findByRole("status")).toHaveTextContent("Loading the comparison");
  expect(within(analyzer()).queryByText("React, Git")).not.toBeInTheDocument();

  load.release();
  expect(await within(analyzer()).findByText("Your resume → Data Analyst Intern · Northwind")).toBeInTheDocument();
  expect(within(analyzer()).getByText("React, Git")).toBeInTheDocument();
});

it.each([
  [429, "Too many requests. Please try again later."],
  [502, "The AI couldn't answer right now. Please try again."],
  [503, "AI is not configured"],
])("shows a failed comparison's message (%i) with Retry", async (status, message) => {
  const { compared } = serveJobs();
  server.use(http.post("/api/jobs/:id/comparison", () => failure(status, message), { once: true }));
  const { user } = await openWorkspace(`/workspace?job=${northwind.id}`);

  await user.click(await within(analyzer()).findByRole("button", { name: "Compare" }));
  expect(await within(analyzer()).findByRole("alert")).toHaveTextContent(message);
  await user.click(within(analyzer()).getByRole("button", { name: "Retry" }));
  expect(await within(analyzer()).findByText("React, Git")).toBeInTheDocument();
  expect(within(analyzer()).queryByRole("alert")).not.toBeInTheDocument();
  expect(compared).toEqual([northwind.id]);
});

it("keeps a failed comparison's message with its own job", async () => {
  serveJobs();
  server.use(http.post("/api/jobs/:id/comparison", () => failure(502, "Try again soon."), { once: true }));
  const { user } = await openWorkspace(`/workspace?job=${northwind.id}`);
  await user.click(await within(analyzer()).findByRole("button", { name: "Compare" }));
  expect(await within(analyzer()).findByRole("alert")).toHaveTextContent("Try again soon.");

  await user.click(screen.getByRole("button", { name: "Open Acme's link" }));
  expect(await within(analyzer()).findByText("React, Git")).toBeInTheDocument();
  expect(within(analyzer()).queryByRole("alert")).not.toBeInTheDocument();
});

it("keeps the older comparison readable when comparing again fails", async () => {
  serveJobs({ [acme.id]: comparison({ outOfDate: true }), [northwind.id]: null });
  server.use(
    http.post(
      "/api/jobs/:id/comparison",
      () =>
        HttpResponse.json(
          { success: false, error: "Bad Gateway", message: "The AI couldn't answer right now.", requestId: "req-42" },
          { status: 502 }
        ),
      { once: true }
    )
  );
  const { user } = await openWorkspace(`/workspace?job=${acme.id}`);

  await user.click(await within(analyzer()).findByRole("button", { name: "Compare again" }));
  expect(await within(analyzer()).findByRole("alert")).toHaveTextContent(
    "The AI couldn't answer right now.Reference: req-42"
  );
  expect(within(analyzer()).getByText("React, Git")).toBeInTheDocument();
  expect(within(analyzer()).queryByText("Your resume changed since this comparison.")).not.toBeInTheDocument();

  await user.click(within(analyzer()).getByRole("button", { name: "Retry" }));
  expect(await within(analyzer()).findByText("React, Git")).toBeInTheDocument();
  expect(within(analyzer()).queryByRole("alert")).not.toBeInTheDocument();
  expect(within(analyzer()).queryByText("Your resume changed since this comparison.")).not.toBeInTheDocument();
});

it("shows a failed refresh over the kept comparison, with Retry, instead of hanging on comparing", async () => {
  serveJobs({ [acme.id]: comparison({ outOfDate: true }), [northwind.id]: null });
  const { user } = await openWorkspace(`/workspace?job=${acme.id}`);
  const compareAgain = await within(analyzer()).findByRole("button", { name: "Compare again" });

  // The comparison succeeds; the job's refresh fails.
  server.use(http.get(`/api/jobs/${acme.id}`, () => failure(502, "Try again soon."), { once: true }));
  await user.click(compareAgain);
  expect(await within(analyzer()).findByRole("alert")).toHaveTextContent("Try again soon.");
  expect(within(analyzer()).queryByRole("status")).not.toBeInTheDocument();
  expect(within(analyzer()).getByText("React, Git")).toBeInTheDocument();

  await user.click(within(analyzer()).getByRole("button", { name: "Retry" }));
  await vi.waitFor(() => expect(within(analyzer()).queryByRole("alert")).not.toBeInTheDocument());
  expect(within(analyzer()).queryByText("Your resume changed since this comparison.")).not.toBeInTheDocument();
});

it("shows Retry when the job doesn't load", async () => {
  serveJobs();
  server.use(http.get("/api/jobs/:id", () => failure(502, "Try again soon."), { once: true }));
  const { user } = await openWorkspace(`/workspace?job=${acme.id}`);

  expect(await within(analyzer()).findByRole("alert")).toHaveTextContent("Try again soon.");
  await user.click(within(analyzer()).getByRole("button", { name: "Retry" }));
  expect(await within(analyzer()).findByText("React, Git")).toBeInTheDocument();
});

it("treats a job that isn't found, like another account's, as none picked", async () => {
  serveJobs();
  await openWorkspace("/workspace?job=0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d");

  expect(await within(analyzer()).findByText("Pick a job to compare")).toBeInTheDocument();
  const cards = await jobCards();
  expect(cards.map((card) => within(card).queryByText("Selected for analysis"))).toEqual([null, null]);
});

it.each(["abc", "..%2Fme", "0a1b2c3d-4e5f-0a6b-0c7d-9e0f1a2b3c4d"])(
  "ignores a job link that isn't a job ID: %s",
  async (job) => {
    serveJobs();
    const asked: string[] = [];
    const record = ({ request }: { request: Request }) => void asked.push(new URL(request.url).pathname);
    server.events.on("request:start", record);
    try {
      await openWorkspace(`/workspace?job=${job}`);
      expect(await within(analyzer()).findByText("Pick a job to compare")).toBeInTheDocument();
      await jobCards();
      expect(asked.filter((path) => path === "/api/me")).toHaveLength(1);
      expect(asked.filter((path) => path.startsWith("/api/jobs/"))).toEqual([]);
    } finally {
      server.events.removeListener("request:start", record);
    }
  }
);

it("opens the full comparison, labeled from the resume that was compared", async () => {
  serveJobs();
  const { user } = await openWorkspace(`/workspace?job=${acme.id}`);

  await user.click(await within(analyzer()).findByRole("button", { name: "See full comparison" }));
  expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalledOnce();
  const dialog = screen.getByRole("dialog", { name: "Software Engineering Intern" });
  expect(dialog).toHaveFocus();
  expect(dialog).toHaveTextContent("Acme Health · Baltimore, MD · Hybrid · Fictional demo listing");
  expect(within(dialog).getByText("Potential match · Good fit")).toBeInTheDocument();
  expect(within(dialog).getByText(/^Based on resume saved today at 2:14\sPM$/)).toBeInTheDocument();
  expect(within(dialog).getByText(/^Your project work shows most of the core skills/)).toBeInTheDocument();

  const requirements = within(dialog).getAllByRole("listitem");
  expect(requirements).toHaveLength(4);
  // Whole rows, so a repeated evidence line would show.
  expect(requirements.map((row) => row.textContent)).toEqual([
    "ReactDemonstratedProjects → Campus Inventory Tracker → Technologies",
    "GitDemonstratedSkills → Git",
    "Automated testingMissingNo automated testing appears in the resume.The posting says: “Experience with automated testing.”",
    "Work authorizationUnverifiedThe resume does not establish whether this requirement is met.The posting says: “Must be authorized to work in the United States”",
  ]);

  expect(within(dialog).getByRole("link", { name: "View employer posting" })).toHaveAttribute(
    "href",
    `https://example.com/jobs/${acme.id}`
  );
  expect(dialog).toHaveTextContent(/Source: employer page · Searched today at 2:14\sPM/);
  expect(within(dialog).getByText("Demo content")).toBeInTheDocument();
  expect(within(dialog).getByRole("button", { name: "Close" })).toHaveAttribute("type", "submit");
});
