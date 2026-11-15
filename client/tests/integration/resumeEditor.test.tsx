import { act, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import App from "../../src/App";
import type { JobList } from "../../src/store/api/jobsApi";
import type { Review } from "../../src/store/api/notesApi";
import type { Resume, ResumeDocument } from "../../src/store/api/resumeApi";
import { renderWithProviders } from "../render";
import { emptyResume, emptyReview, johnsSuggestion, server } from "../server";

const ok = (data: unknown) => HttpResponse.json({ success: true, data });
const failure = (status: number, message: string) =>
  HttpResponse.json({ success: false, error: "Error", message }, { status });
const held = () => {
  let release = () => {};
  const response = new Promise<void>((resolve) => (release = resolve));
  return { response, release: () => release() };
};
const sleep = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
// A phone number the editor accepts.
const phone = "(410) 555-0100";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const start: Resume = {
  document: {
    ...emptyResume.document,
    contact: {
      fullName: "John Doe",
      email: "john.doe@example.com",
      phone: "",
      location: "Baltimore, MD",
      links: [{ id: "github", label: "GitHub", url: "https://github.com/johndoe" }],
    },
    coursework: [{ id: "databases", name: "Database Systems" }],
    skills: [{ id: "sql", name: "SQL" }],
  },
  version: 2,
  savedAt: "2026-10-01T18:14:00.000Z",
};

const withContact = (contact: Partial<ResumeDocument["contact"]>, document = start.document): ResumeDocument => ({
  ...document,
  contact: { ...document.contact, ...contact },
});

interface SaveBody {
  document: ResumeDocument;
  version: number;
}

/** Answers the resume like the server, which needs the current version to save and adds one; records each save. */
function serveResume() {
  const stored = { current: start };
  const saves: SaveBody[] = [];
  // Saves wait for this while it's set.
  const hold: { current?: Promise<void> } = {};
  server.use(
    http.get("/api/resume", () => ok(stored.current)),
    http.put("/api/resume", async ({ request }) => {
      const body = (await request.json()) as SaveBody;
      saves.push(body);
      await hold.current;
      if (body.version !== stored.current.version) {
        return failure(409, "Your resume was saved somewhere else. Reload it to get the latest version.");
      }
      stored.current = { document: body.document, version: body.version + 1, savedAt: new Date().toISOString() };
      return ok(stored.current);
    })
  );
  return { stored, saves, hold };
}

const resumePanel = () => screen.getByRole("region", { name: "Your resume" });
const field = (name: string) => within(resumePanel()).getByRole("textbox", { name });
const status = (text: string) => within(resumePanel()).getByText(text);

async function openEditor() {
  const rendered = renderWithProviders(<App />, { route: "/workspace" });
  const panel = await screen.findByRole("region", { name: "Your resume" });
  expect(await within(panel).findByRole("textbox", { name: "Full name" })).toHaveValue("John Doe");
  return rendered;
}

it("shows the contact details, the sections, and when it was saved", async () => {
  serveResume();
  await openEditor();

  expect(within(resumePanel()).getByText("All changes saved")).toBeInTheDocument();
  expect(within(resumePanel()).getByText(/^Saved Oct 1/)).toBeInTheDocument();
  const details = within(resumePanel()).getByRole("navigation", { name: "Your details" });
  expect(
    within(details)
      .getAllByRole("button")
      .map((button) => button.textContent)
  ).toEqual(["Contact", "Education", "Coursework", "Skills", "Projects", "Experience"]);
  expect(within(details).getByRole("button", { current: true })).toHaveTextContent("Contact");
  expect(field("Email")).toHaveValue("john.doe@example.com");
  expect(field("Phone")).toHaveValue("");
  expect(field("Location")).toHaveValue("Baltimore, MD");
  expect(field("Label")).toHaveValue("GitHub");
  expect(field("URL")).toHaveValue("https://github.com/johndoe");
});

it("saves an edit a second after typing stops, with the version it was loaded from", async () => {
  const { saves } = serveResume();
  const { user } = await openEditor();

  await user.clear(field("Location"));
  await user.type(field("Location"), "Towson, MD");
  expect(status("Unsaved changes")).toBeInTheDocument();
  expect(saves).toEqual([]);

  await vi.waitFor(() => expect(saves).toHaveLength(1), { timeout: 2000 });
  expect(saves[0]).toEqual({ document: withContact({ location: "Towson, MD" }), version: 2 });
  expect(await within(resumePanel()).findByText("All changes saved")).toBeInTheDocument();
  expect(within(resumePanel()).getByText(/^Saved today at/)).toBeInTheDocument();
});

it("saves at once when a field loses focus", async () => {
  const { saves } = serveResume();
  const { user } = await openEditor();

  await user.type(field("Phone"), "4105550100");
  await user.tab();
  await vi.waitFor(() => expect(saves).toHaveLength(1), { timeout: 700 });
  // Written the usual way, in that one save.
  expect(saves[0].document.contact.phone).toBe("(410) 555-0100");
  expect(field("Phone")).toHaveValue("(410) 555-0100");
  await sleep(1200);
  expect(saves).toHaveLength(1);
});

it("puts an edit made during a save in the next one, with the version the first returned", async () => {
  const { saves, hold } = serveResume();
  const { user } = await openEditor();
  const save = held();
  hold.current = save.response;

  await user.type(field("Phone"), phone);
  await user.tab();
  expect(await within(resumePanel()).findByText("Saving…")).toBeInTheDocument();
  await user.clear(field("Location"));
  await user.type(field("Location"), "Towson, MD");
  await user.tab();
  // One save at a time.
  expect(saves).toHaveLength(1);
  expect(status("Saving…")).toBeInTheDocument();

  hold.current = undefined;
  save.release();
  await vi.waitFor(() => expect(saves).toHaveLength(2), { timeout: 2000 });
  expect(saves[1]).toEqual({ document: withContact({ phone, location: "Towson, MD" }), version: 3 });
  expect(await within(resumePanel()).findByText("All changes saved")).toBeInTheDocument();
  expect(field("Location")).toHaveValue("Towson, MD");
});

it("keeps showing a save until the resume reloads, and builds the next save on it", async () => {
  const { stored, saves } = serveResume();
  const { user } = await openEditor();
  const reload = held();
  server.use(
    http.get("/api/resume", async () => {
      await reload.response;
      return ok(stored.current);
    })
  );

  await user.clear(field("Location"));
  await user.type(field("Location"), "Towson, MD");
  await user.tab();
  await vi.waitFor(() => expect(saves).toHaveLength(1));
  expect(await within(resumePanel()).findByText("All changes saved")).toBeInTheDocument();
  expect(field("Location")).toHaveValue("Towson, MD");
  await user.type(field("Phone"), phone);
  await user.tab();
  await vi.waitFor(() => expect(saves).toHaveLength(2));
  expect(saves[1]).toEqual({ document: withContact({ phone, location: "Towson, MD" }), version: 3 });

  reload.release();
  expect(await within(resumePanel()).findByText("All changes saved")).toBeInTheDocument();
});

it("saves a tag or link change without waiting for the pause", async () => {
  const { saves } = serveResume();
  const { user } = await openEditor();

  // The button goes away with the link, so no field is left to save it.
  await user.click(within(resumePanel()).getByRole("button", { name: "Remove GitHub" }));
  await vi.waitFor(() => expect(saves).toHaveLength(1), { timeout: 700 });
  expect(saves[0]).toEqual({ document: withContact({ links: [] }), version: 2 });

  await user.click(within(resumePanel()).getByRole("button", { name: "Skills" }));
  await user.click(within(resumePanel()).getByRole("button", { name: "Remove SQL" }));
  await vi.waitFor(() => expect(saves).toHaveLength(2), { timeout: 700 });
  expect(saves[1]).toEqual({ document: { ...withContact({ links: [] }), skills: [] }, version: 3 });
});

it("doesn't save an edit that ends where it started", async () => {
  const { saves } = serveResume();
  const { user } = await openEditor();

  await user.type(field("Location"), "x{Backspace}");
  expect(status("All changes saved")).toBeInTheDocument();
  await user.tab();
  await sleep(1200);
  expect(saves).toEqual([]);
});

it("says why a save failed, keeps the edits without trying again on its own, and saves them with Retry", async () => {
  const { saves } = serveResume();
  server.use(http.put("/api/resume", () => failure(503, "The database is unavailable."), { once: true }));
  const { user } = await openEditor();

  await user.type(field("Phone"), phone);
  await user.tab();
  expect(await within(resumePanel()).findByRole("alert")).toHaveTextContent("The database is unavailable.");
  expect(status("Couldn’t save")).toBeInTheDocument();
  expect(field("Phone")).toHaveValue(phone);
  // Moving between fields doesn't send it again.
  await user.tab();
  await user.tab();
  await sleep(1200);
  expect(saves).toEqual([]);

  await user.click(within(resumePanel()).getByRole("button", { name: "Retry" }));
  expect(await within(resumePanel()).findByText("All changes saved")).toBeInTheDocument();
  expect(saves).toEqual([{ document: withContact({ phone }), version: 2 }]);
  expect(within(resumePanel()).queryByRole("alert")).not.toBeInTheDocument();
});

it("stops saving after a save from an out-of-date copy, and loads the latest", async () => {
  const { stored, saves } = serveResume();
  const { user } = await openEditor();
  // Saved in another tab.
  stored.current = { ...start, document: withContact({ fullName: "Johnny Doe" }), version: 3 };

  await user.type(field("Phone"), phone);
  await user.tab();
  expect(
    await within(resumePanel()).findByText(
      "Your resume was saved somewhere else. Load the latest to keep editing; unsaved edits here will be lost."
    )
  ).toBeInTheDocument();
  expect(status("Couldn’t save")).toBeInTheDocument();
  expect(saves).toHaveLength(1);
  await user.type(field("Location"), " area");
  await user.tab();
  expect(saves).toHaveLength(1);

  const load = within(resumePanel()).getByRole("button", { name: "Load the latest" });
  await vi.waitFor(() => expect(load).toBeEnabled());
  await user.click(load);
  expect(field("Full name")).toHaveValue("Johnny Doe");
  expect(field("Phone")).toHaveValue("");
  expect(field("Location")).toHaveValue("Baltimore, MD");
  expect(status("All changes saved")).toBeInTheDocument();

  await user.type(field("Phone"), phone);
  await user.tab();
  await vi.waitFor(() => expect(saves).toHaveLength(2));
  expect(saves[1].version).toBe(3);
  expect(await within(resumePanel()).findByText("All changes saved")).toBeInTheDocument();
});

it("holds a save until a bad email or link is fixed", async () => {
  const { saves } = serveResume();
  const { user } = await openEditor();

  await user.clear(field("Email"));
  await user.type(field("Email"), "john@");
  await user.tab();
  expect(field("Email")).toHaveAccessibleDescription("Enter an email like name@example.com.");
  expect(field("Email")).toBeInvalid();
  expect(status("Fix the highlighted field in Contact to save")).toBeInTheDocument();
  await user.clear(field("URL"));
  await user.type(field("URL"), "github.com/johndoe");
  await user.tab();
  expect(field("URL")).toHaveAccessibleDescription("Enter a full link, starting with https://.");
  await user.type(field("Phone"), "6462");
  await user.tab();
  expect(field("Phone")).toHaveAccessibleDescription("Enter a phone number like (410) 555-0100.");
  await sleep(1200);
  expect(saves).toEqual([]);

  await user.type(field("Email"), "example.com");
  await user.clear(field("Phone"));
  await user.tab();
  expect(field("Email")).toBeValid();
  expect(field("Phone")).toBeValid();
  // The link still holds it.
  await sleep(50);
  expect(saves).toEqual([]);

  await user.clear(field("URL"));
  await user.type(field("URL"), "https://github.com/johndoe2");
  await user.tab();
  await vi.waitFor(() => expect(saves).toHaveLength(1));
  expect(saves[0].document.contact).toMatchObject({
    email: "john@example.com",
    links: [{ id: "github", label: "GitHub", url: "https://github.com/johndoe2" }],
  });
});

it("adds and removes links, up to five", async () => {
  const { saves } = serveResume();
  const { user } = await openEditor();

  for (let added = 0; added < 4; added++) {
    await user.click(within(resumePanel()).getByRole("button", { name: "Add link" }));
  }
  expect(within(resumePanel()).getAllByRole("textbox", { name: "URL" })).toHaveLength(5);
  expect(within(resumePanel()).queryByRole("button", { name: "Add link" })).not.toBeInTheDocument();
  expect(within(resumePanel()).getByText("You can add up to 5 links.")).toBeInTheDocument();

  const labels = within(resumePanel()).getAllByRole("textbox", { name: "Label" });
  await user.type(labels[1], "Portfolio");
  await user.type(within(resumePanel()).getAllByRole("textbox", { name: "URL" })[1], "https://example.com");
  await user.click(within(resumePanel()).getByRole("button", { name: "Remove GitHub" }));
  for (let removed = 0; removed < 3; removed++) {
    await user.click(within(resumePanel()).getAllByRole("button", { name: "Remove link" })[0]);
  }
  expect(within(resumePanel()).getByRole("button", { name: "Add link" })).toBeInTheDocument();
  await user.tab();

  // Leaving fields along the way saved the steps in between.
  expect(await within(resumePanel()).findByText("All changes saved", {}, { timeout: 2000 })).toBeInTheDocument();
  expect(saves.at(-1)!.document.contact.links).toEqual([
    { id: expect.stringMatching(uuid), label: "Portfolio", url: "https://example.com" },
  ]);
});

it("adds skills and courses on Enter or with +, skips repeats, and removes them", async () => {
  const { saves } = serveResume();
  const { user } = await openEditor();
  const details = within(resumePanel()).getByRole("navigation", { name: "Your details" });

  await user.click(within(details).getByRole("button", { name: "Skills" }));
  expect(within(details).getByRole("button", { current: true })).toHaveTextContent("Skills");
  const box = field("Add a skill");
  await user.type(box, "React{Enter}");
  expect(box).toHaveValue("");
  await user.type(box, "  sql ");
  await user.click(within(resumePanel()).getByRole("button", { name: "Add" }));
  expect(box).toHaveValue("");
  await user.type(box, "Git{Enter}");
  await user.click(within(resumePanel()).getByRole("button", { name: "Remove SQL" }));
  expect(
    within(resumePanel())
      .getAllByRole("button", { name: /^Remove / })
      .map((button) => button.getAttribute("aria-label"))
  ).toEqual(["Remove React", "Remove Git"]);

  // What's typed but not added stays with its section.
  await user.type(box, "Python");
  await user.click(within(details).getByRole("button", { name: "Coursework" }));
  expect(field("Add a course")).toHaveValue("");
  await user.type(field("Add a course"), "Data Mining{Enter}");
  await user.tab();

  expect(await within(resumePanel()).findByText("All changes saved", {}, { timeout: 2000 })).toBeInTheDocument();
  const { skills, coursework } = saves.at(-1)!.document;
  expect(skills).toEqual([
    { id: expect.stringMatching(uuid), name: "React" },
    { id: expect.stringMatching(uuid), name: "Git" },
  ]);
  expect(coursework).toEqual([
    { id: "databases", name: "Database Systems" },
    { id: expect.stringMatching(uuid), name: "Data Mining" },
  ]);
});

it("closes a list at fifty", async () => {
  serveResume();
  server.use(
    http.get("/api/resume", () =>
      ok({
        ...start,
        document: {
          ...start.document,
          skills: Array.from({ length: 50 }, (_, index) => ({ id: `skill-${index}`, name: `Skill ${index}` })),
        },
      })
    )
  );
  const { user } = await openEditor();
  await user.click(within(resumePanel()).getByRole("button", { name: "Skills" }));
  expect(field("Add a skill")).toBeDisabled();
  expect(field("Add a skill")).toHaveAccessibleDescription("You can add up to 50.");
  expect(within(resumePanel()).queryByRole("button", { name: "Add" })).not.toBeInTheDocument();
});

const towson: Review["suggestions"][number] = {
  ...johnsSuggestion,
  title: "Add where you are",
  operation: "set_field",
  target: { section: "contact", field: "location" },
  beforeValue: "Baltimore, MD",
  proposedValue: "Towson, MD",
};

/** A suggestion to accept, which changes the stored resume like the server. */
function serveSuggestion(stored: { current: Resume }) {
  let pending = [towson];
  const accepted: string[] = [];
  server.use(
    http.get("/api/review", () => ok({ ...emptyReview, count: pending.length, suggestions: pending })),
    http.post("/api/suggestions/:id/accept", ({ params }) => {
      accepted.push(String(params.id));
      pending = [];
      const { document, version } = stored.current;
      stored.current = {
        document: withContact({ location: "Towson, MD" }, document),
        version: version + 1,
        savedAt: new Date().toISOString(),
      };
      return ok(stored.current);
    })
  );
  return { accepted };
}

const reviewDialog = () => screen.getByRole("dialog", { name: "A stronger way to tell your story." });

it("follows the saved resume when a suggestion is accepted, and saves the next edit on top of it", async () => {
  const { stored, saves } = serveResume();
  serveSuggestion(stored);
  const { user } = await openEditor();
  await user.type(field("Phone"), phone);
  await user.tab();
  expect(await within(resumePanel()).findByText("All changes saved")).toBeInTheDocument();

  await user.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("button", { name: /^Review/ }));
  await user.click(await within(reviewDialog()).findByRole("button", { name: "Accept & save" }));
  await vi.waitFor(() => expect(field("Location")).toHaveValue("Towson, MD"));
  expect(field("Phone")).toHaveValue(phone);
  expect(status("All changes saved")).toBeInTheDocument();

  await user.clear(field("Phone"));
  await user.type(field("Phone"), "(410) 555-0199");
  await user.tab();
  await vi.waitFor(() => expect(saves).toHaveLength(2));
  expect(saves[1]).toEqual({ document: withContact({ phone: "(410) 555-0199", location: "Towson, MD" }), version: 4 });
});

it("waits to accept a suggestion while the resume is being saved", async () => {
  const { stored, saves, hold } = serveResume();
  const { accepted } = serveSuggestion(stored);
  const { user } = await openEditor();
  const save = held();
  hold.current = save.response;

  await user.type(field("Phone"), phone);
  // Leaving the field for the review saves it.
  await user.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("button", { name: /^Review/ }));
  const accept = await within(reviewDialog()).findByRole("button", { name: "Accept & save" });
  expect(saves).toHaveLength(1);
  expect(accept).toBeDisabled();
  expect(within(reviewDialog()).getByText("Saving your resume…")).toBeInTheDocument();

  save.release();
  await vi.waitFor(() => expect(accept).toBeEnabled());
  expect(within(reviewDialog()).queryByText("Saving your resume…")).not.toBeInTheDocument();
  await user.click(accept);
  await vi.waitFor(() => expect(accepted).toEqual([towson.id]));
  await vi.waitFor(() => expect(field("Location")).toHaveValue("Towson, MD"));
  expect(field("Phone")).toHaveValue(phone);
});

it("waits to accept a suggestion while the editor holds edits, like a field to fix", async () => {
  const { stored, saves } = serveResume();
  const { accepted } = serveSuggestion(stored);
  const { user } = await openEditor();

  await user.clear(field("Email"));
  await user.type(field("Email"), "john@");
  await user.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("button", { name: /^Review/ }));
  const accept = await within(reviewDialog()).findByRole("button", { name: "Accept & save" });
  expect(accept).toBeDisabled();
  expect(
    within(reviewDialog()).getByText(
      "Your resume has edits that aren’t saved yet. Fix or save them in Your resume, then accept."
    )
  ).toBeInTheDocument();

  await user.type(field("Email"), "example.com");
  await user.tab();
  await vi.waitFor(() => expect(saves).toHaveLength(1));
  await vi.waitFor(() => expect(accept).toBeEnabled());
  await user.click(accept);
  await vi.waitFor(() => expect(accepted).toEqual([towson.id]));
  await vi.waitFor(() => expect(field("Location")).toHaveValue("Towson, MD"));
  expect(field("Email")).toHaveValue("john@example.com");
  expect(within(resumePanel()).queryByText(/saved somewhere else/)).not.toBeInTheDocument();
});

const listed: JobList["jobs"][number] = {
  id: "5b1e7a1c-3f4d-4e8a-9b2c-6d7e8f9a0b1c",
  position: 1,
  source: "demo",
  title: "Software Engineering Intern",
  company: "Acme Health",
  location: "Baltimore, MD",
  workplace: "hybrid",
  roleLevel: "internship",
  sourceUrl: "https://example.com/jobs/acme",
  publishedAt: null,
  searchedAt: "2026-10-01T18:30:00.000Z",
  latestComparison: null,
};

/** One job to compare; comparing records "compare" in `events` and fails, which is enough to see when it ran. */
function serveJob(events: string[]) {
  server.use(
    http.get("/api/jobs", () =>
      ok({
        lastJobSearch: {
          searchedAt: listed.searchedAt,
          filters: { roleLevel: "internship", location: "US", openToRemote: true },
        },
        jobs: [listed],
      })
    ),
    http.get("/api/jobs/:id", () =>
      ok({ job: { ...listed, descriptionText: "Experience with React." }, comparison: null })
    ),
    http.post("/api/jobs/:id/comparison", () => {
      events.push("compare");
      return failure(503, "Comparisons are paused.");
    })
  );
}

const compareButton = async () =>
  within(screen.getByRole("region", { name: "Openings to explore" })).findByRole("button", { name: "Compare resume" });

it("waits to compare a job until the resume is saved", async () => {
  const { saves, hold } = serveResume();
  const events: string[] = [];
  serveJob(events);
  const { user } = await openEditor();
  const save = held();
  hold.current = save.response.then(() => void events.push("saved"));

  await user.type(field("Phone"), phone);
  await user.click(await compareButton());
  expect(saves).toHaveLength(1);
  const analyzer = screen.getByRole("region", { name: "Resume analyzer" });
  expect(within(analyzer).getByRole("status")).toHaveTextContent("Comparing your resume with this job");
  await sleep(50);
  expect(events).toEqual([]);

  save.release();
  expect(await within(analyzer).findByRole("alert")).toHaveTextContent("Comparisons are paused.");
  expect(events).toEqual(["saved", "compare"]);
});

it("saves a field left during a save as soon as that save ends, so Accept lands on top of it", async () => {
  const { stored, saves, hold } = serveResume();
  const { accepted } = serveSuggestion(stored);
  const { user } = await openEditor();
  const first = held();
  hold.current = first.response;

  await user.type(field("Full name"), " Jr.");
  await user.tab();
  await user.type(field("Phone"), phone);
  await user.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("button", { name: /^Review/ }));
  const accept = await within(reviewDialog()).findByRole("button", { name: "Accept & save" });
  expect(saves).toHaveLength(1);

  const second = held();
  hold.current = second.response;
  first.release();
  // At once, not after the pause.
  await vi.waitFor(() => expect(saves).toHaveLength(2), { timeout: 700 });
  expect(saves[1]).toEqual({ document: withContact({ fullName: "John Doe Jr.", phone }), version: 3 });
  expect(accept).toBeDisabled();

  second.release();
  await vi.waitFor(() => expect(accept).toBeEnabled());
  await user.click(accept);
  await vi.waitFor(() => expect(accepted).toEqual([towson.id]));
  await vi.waitFor(() => expect(field("Location")).toHaveValue("Towson, MD"));
  expect(field("Phone")).toHaveValue(phone);
  expect(field("Full name")).toHaveValue("John Doe Jr.");
  expect(within(resumePanel()).queryByText(/saved somewhere else/)).not.toBeInTheDocument();
});

it("waits to compare until a field left during a save is saved too", async () => {
  const { saves, hold } = serveResume();
  const events: string[] = [];
  serveJob(events);
  const { user } = await openEditor();
  const first = held();
  hold.current = first.response.then(() => void events.push("saved"));

  await user.type(field("Full name"), " Jr.");
  await user.tab();
  await user.type(field("Phone"), phone);
  await user.click(await compareButton());
  const second = held();
  hold.current = second.response.then(() => void events.push("saved"));
  first.release();
  await vi.waitFor(() => expect(saves).toHaveLength(2), { timeout: 700 });
  await sleep(50);
  expect(events).toEqual(["saved"]);

  second.release();
  const analyzer = screen.getByRole("region", { name: "Resume analyzer" });
  expect(await within(analyzer).findByRole("alert")).toHaveTextContent("Comparisons are paused.");
  expect(events).toEqual(["saved", "saved", "compare"]);
});
