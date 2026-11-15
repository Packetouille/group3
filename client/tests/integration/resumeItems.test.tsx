import { act, fireEvent, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import App from "../../src/App";
import type { Project, Resume, ResumeDocument } from "../../src/store/api/resumeApi";
import { renderWithProviders } from "../render";
import { emptyResume, server } from "../server";

const ok = (data: unknown) => HttpResponse.json({ success: true, data });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const tracker: Project = {
  id: "tracker",
  name: "Campus Inventory Tracker",
  context: "Class project",
  startMonth: "2026-08",
  endMonth: "2026-09",
  ongoing: false,
  technologies: ["React", "SQL"],
  url: "",
  bullets: [{ id: "tracker-1", text: "Built an inventory web app for a class project." }],
};
const budget: Project = {
  id: "budget",
  name: "Budget Tracker",
  context: "Personal project",
  startMonth: "2025-06",
  endMonth: "2026-01",
  ongoing: false,
  technologies: [],
  url: "",
  bullets: [],
};

const start: Resume = {
  document: {
    ...emptyResume.document,
    contact: { ...emptyResume.document.contact, fullName: "John Doe" },
    education: [
      {
        id: "towson",
        school: "Towson University",
        degree: "B.S.",
        major: "Computer Science",
        startMonth: "2023-08",
        endMonth: "2027-05",
        inProgress: true,
      },
    ],
    projects: [tracker, budget],
    experience: [
      {
        id: "help-desk",
        title: "IT Help Desk Assistant",
        organization: "Towson University",
        location: "Towson, MD",
        startMonth: "2025-01",
        endMonth: null,
        current: true,
        bullets: [],
      },
    ],
  },
  version: 2,
  savedAt: "2026-10-01T18:14:00.000Z",
};

/** Answers the resume like the server, adding one to the version on each save, and records the saves. */
function serveResume(resume = start) {
  let stored = resume;
  const saves: { document: ResumeDocument; version: number }[] = [];
  server.use(
    http.get("/api/resume", () => ok(stored)),
    http.put("/api/resume", async ({ request }) => {
      const body = (await request.json()) as { document: ResumeDocument; version: number };
      saves.push(body);
      stored = { document: body.document, version: body.version + 1, savedAt: new Date().toISOString() };
      return ok(stored);
    })
  );
  return saves;
}

const resumePanel = () => screen.getByRole("region", { name: "Your resume" });
// An entry's row, by the name it shows.
const row = (name: string) => within(resumePanel()).getByText(name).closest("li")!;
const details = (item: HTMLElement) => item.querySelector("details")!;
const allSaved = () => within(resumePanel()).findByText("All changes saved", {}, { timeout: 2000 });

// Opens an entry's row by clicking its name, and waits for its fields.
async function openRow(user: { click: (element: Element) => Promise<void> }, name: string) {
  await user.click(within(row(name)).getByText(name));
  await within(row(name)).findByRole("button", { name: /^Delete / });
  return within(row(name));
}

async function openSection(name: string) {
  const rendered = renderWithProviders(<App />, { route: "/workspace" });
  const panel = await screen.findByRole("region", { name: "Your resume" });
  await within(panel).findByRole("textbox", { name: "Full name" });
  const nav = within(panel).getByRole("navigation", { name: "Your details" });
  await rendered.user.click(within(nav).getByRole("button", { name }));
  return rendered;
}

it("shows each entry as a row with its dates, and opens one to edit", async () => {
  serveResume();
  const { user } = await openSection("Education");
  expect(row("Towson University")).toHaveTextContent("Towson UniversityB.S., Computer ScienceExpected May 2027");

  await user.click(within(resumePanel()).getByRole("button", { name: "Projects" }));
  const rows = within(resumePanel())
    .getAllByRole("listitem")
    .filter((item) => item.querySelector("details"));
  expect(rows.map((item) => item.querySelector("summary")?.textContent)).toEqual([
    "Campus Inventory TrackerClass projectAug – Sep 2026",
    "Budget TrackerPersonal projectJun 2025 – Jan 2026",
  ]);
  expect(details(row("Campus Inventory Tracker")).open).toBe(false);
  // Only an open row draws its fields.
  expect(within(resumePanel()).queryByRole("textbox", { name: "Project name" })).not.toBeInTheDocument();
  const item = await openRow(user, "Campus Inventory Tracker");
  expect(details(row("Campus Inventory Tracker")).open).toBe(true);
  expect(item.getByRole("textbox", { name: "Project name" })).toHaveValue("Campus Inventory Tracker");
  const startDate = within(item.getByRole("group", { name: "Start date" }));
  expect(startDate.getByRole("combobox", { name: "Month" })).toHaveValue("08");
  expect(startDate.getByRole("combobox", { name: "Year" })).toHaveValue("2026");
  expect(item.getByRole("textbox", { name: "Bullet 1" })).toHaveValue(
    "Built an inventory web app for a class project."
  );

  // Opening another closes this one.
  await openRow(user, "Budget Tracker");
  expect(details(row("Campus Inventory Tracker")).open).toBe(false);
  expect(within(row("Campus Inventory Tracker")).queryByRole("textbox")).not.toBeInTheDocument();

  await user.click(within(resumePanel()).getByRole("button", { name: "Experience" }));
  expect(row("IT Help Desk Assistant")).toHaveTextContent("Towson University · Towson, MDJan 2025 – Present");
});

it("adds a project at the top, opened at its name, and saves it in the document's shape", async () => {
  const saves = serveResume();
  const { user } = await openSection("Projects");

  await user.click(within(resumePanel()).getByRole("button", { name: "Add project" }));
  const added = row("New project");
  expect(details(added).open).toBe(true);
  const item = within(added);
  expect(item.getByRole("textbox", { name: "Project name" })).toHaveFocus();
  await user.type(item.getByRole("textbox", { name: "Project name" }), "Study Room Finder");
  await user.type(item.getByRole("textbox", { name: "Context" }), "Class project");
  const startDate = within(item.getByRole("group", { name: "Start date" }));
  await user.selectOptions(startDate.getByRole("combobox", { name: "Month" }), "Aug");
  await user.selectOptions(startDate.getByRole("combobox", { name: "Year" }), "2026");
  await user.click(item.getByRole("checkbox", { name: "Ongoing" }));
  expect(item.queryByRole("group", { name: "End date" })).not.toBeInTheDocument();
  await user.type(item.getByRole("textbox", { name: "Add a technology" }), "PostgreSQL{Enter}");
  await user.type(item.getByRole("textbox", { name: "Add a technology" }), "postgresql{Enter}");
  await user.type(item.getByRole("textbox", { name: "Link" }), "https://github.com/you/rooms");
  await user.type(item.getByRole("textbox", { name: "Bullet 1" }), "Wrote SQL queries to find open rooms.");
  await user.tab();

  expect(await allSaved()).toBeInTheDocument();
  const { projects } = saves.at(-1)!.document;
  expect(projects).toEqual([
    {
      id: expect.stringMatching(uuid),
      name: "Study Room Finder",
      context: "Class project",
      startMonth: "2026-08",
      endMonth: null,
      ongoing: true,
      technologies: ["PostgreSQL"],
      url: "https://github.com/you/rooms",
      bullets: [{ id: expect.stringMatching(uuid), text: "Wrote SQL queries to find open rooms." }],
    },
    tracker,
    budget,
  ]);
  expect(row("Study Room Finder")).toHaveTextContent("Aug 2026 – Present");
});

it("saves a date only once it has a month and a year", async () => {
  const saves = serveResume();
  const { user } = await openSection("Projects");
  const item = await openRow(user, "Budget Tracker");
  const endDate = within(item.getByRole("group", { name: "End date" }));

  await user.selectOptions(endDate.getByRole("combobox", { name: "Year" }), "Year");
  await user.tab();
  expect(await allSaved()).toBeInTheDocument();
  expect(saves.at(-1)!.document.projects[1].endMonth).toBeNull();
  expect(endDate.getByRole("combobox", { name: "Month" })).toHaveValue("01");

  await user.selectOptions(endDate.getByRole("combobox", { name: "Year" }), "2025");
  await user.tab();
  await vi.waitFor(() => expect(saves.at(-1)!.document.projects[1].endMonth).toBe("2025-01"));
});

it("drops the end date for a job you have now, and makes a degree's end the expected one", async () => {
  const saves = serveResume();
  const { user } = await openSection("Experience");
  const job = await openRow(user, "IT Help Desk Assistant");

  expect(job.queryByRole("group", { name: "End date" })).not.toBeInTheDocument();
  await user.click(job.getByRole("checkbox", { name: "I work here now" }));
  const endDate = within(job.getByRole("group", { name: "End date" }));
  await user.selectOptions(endDate.getByRole("combobox", { name: "Month" }), "Dec");
  await user.selectOptions(endDate.getByRole("combobox", { name: "Year" }), "2025");
  await user.tab();
  await vi.waitFor(() =>
    expect(saves.at(-1)?.document.experience[0]).toMatchObject({ current: false, endMonth: "2025-12" })
  );
  await user.click(job.getByRole("checkbox", { name: "I work here now" }));
  await vi.waitFor(
    () => expect(saves.at(-1)?.document.experience[0]).toMatchObject({ current: true, endMonth: null }),
    { timeout: 2000 }
  );

  await user.click(within(resumePanel()).getByRole("button", { name: "Education" }));
  const school = await openRow(user, "Towson University");
  expect(school.getByRole("group", { name: "Expected end" })).toBeInTheDocument();
  await user.click(school.getByRole("checkbox", { name: "In progress" }));
  expect(school.getByRole("group", { name: "End date" })).toBeInTheDocument();
  await vi.waitFor(
    () => expect(saves.at(-1)?.document.education[0]).toMatchObject({ inProgress: false, endMonth: "2027-05" }),
    { timeout: 2000 }
  );
});

it("moves entries, and deletes one only after asking", async () => {
  const saves = serveResume();
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  const { user } = await openSection("Projects");

  expect((await openRow(user, "Budget Tracker")).getByRole("button", { name: "Move down" })).toBeDisabled();
  const item = await openRow(user, "Campus Inventory Tracker");
  expect(item.getByRole("button", { name: "Move up" })).toBeDisabled();
  await user.click(item.getByRole("button", { name: "Move down" }));
  expect(await allSaved()).toBeInTheDocument();
  expect(saves.at(-1)!.document.projects.map(({ id }) => id)).toEqual(["budget", "tracker"]);

  await user.click(within(row("Campus Inventory Tracker")).getByRole("button", { name: "Delete project" }));
  expect(confirm).toHaveBeenCalledWith("Delete “Campus Inventory Tracker”? You can’t undo this.");
  expect(row("Campus Inventory Tracker")).toBeInTheDocument();
  confirm.mockReturnValue(true);
  await user.click(within(row("Campus Inventory Tracker")).getByRole("button", { name: "Delete project" }));
  expect(within(resumePanel()).queryByText("Campus Inventory Tracker")).not.toBeInTheDocument();
  await vi.waitFor(() => expect(saves.at(-1)!.document.projects.map(({ id }) => id)).toEqual(["budget"]));
});

it("keeps focus on the move buttons, passing it on when one turns off at the end", async () => {
  serveResume();
  const { user } = await openSection("Projects");
  const item = await openRow(user, "Campus Inventory Tracker");

  await user.click(item.getByRole("button", { name: "Move down" }));
  expect(item.getByRole("button", { name: "Move down" })).toBeDisabled();
  expect(item.getByRole("button", { name: "Move up" })).toHaveFocus();
  await user.click(item.getByRole("button", { name: "Move up" }));
  expect(item.getByRole("button", { name: "Move down" })).toHaveFocus();

  await user.click(item.getByRole("button", { name: "Add bullet" }));
  const second = item.getByRole("textbox", { name: "Bullet 2" }).closest("li")!;
  await user.click(within(second).getByRole("button", { name: "Move bullet up" }));
  const first = item.getByRole("textbox", { name: "Bullet 1" }).closest("li")!;
  expect(within(first).getByRole("button", { name: "Move bullet down" })).toHaveFocus();
});

it("saves an added, moved, or removed entry, bullet, or technology without the pause", async () => {
  const saves = serveResume();
  const { user } = await openSection("Projects");
  const item = await openRow(user, "Campus Inventory Tracker");
  // Focus is on the button before the click, as after a keyboard press, so no field is left to save the change.
  const press = (button: HTMLElement) => {
    act(() => button.focus());
    fireEvent.click(button);
  };
  const savedQuickly = (count: number) => vi.waitFor(() => expect(saves).toHaveLength(count), { timeout: 500 });

  const bullet = (n: number) => within(item.getByRole("textbox", { name: `Bullet ${n}` }).closest("li")!);

  press(item.getByRole("button", { name: "Move down" }));
  await savedQuickly(1);
  press(item.getByRole("button", { name: "Add bullet" }));
  await savedQuickly(2);
  press(item.getByRole("button", { name: "Add bullet" }));
  await savedQuickly(3);
  // To the middle, where both move buttons stay on.
  press(bullet(1).getByRole("button", { name: "Move bullet down" }));
  await savedQuickly(4);
  expect(item.getByRole("textbox", { name: "Bullet 2" })).toHaveValue(tracker.bullets[0].text);
  press(bullet(1).getByRole("button", { name: "Remove bullet" }));
  await savedQuickly(5);
  press(bullet(2).getByRole("button", { name: "Remove bullet" }));
  await savedQuickly(6);
  await user.type(item.getByRole("textbox", { name: "Add a technology" }), "Docker");
  press(item.getByRole("button", { name: "Add" }));
  await savedQuickly(7);
  press(item.getByRole("button", { name: "Remove SQL" }));
  await savedQuickly(8);
  press(within(resumePanel()).getByRole("button", { name: "Add project" }));
  await savedQuickly(9);

  const [added, , moved] = saves.at(-1)!.document.projects;
  expect(added.name).toBe("");
  expect(moved).toEqual({ ...tracker, technologies: ["React", "Docker"] });
});

it("adds a job and a school, each opened at its first field", async () => {
  const saves = serveResume();
  const { user } = await openSection("Experience");

  await user.click(within(resumePanel()).getByRole("button", { name: "Add job" }));
  const job = within(row("New job"));
  expect(job.getByRole("textbox", { name: "Job title" })).toHaveFocus();
  expect(job.getByRole("textbox", { name: "Bullet 1" })).toHaveValue("");
  expect(await allSaved()).toBeInTheDocument();
  expect(saves.at(-1)!.document.experience[0]).toEqual({
    id: expect.stringMatching(uuid),
    title: "",
    organization: "",
    location: "",
    startMonth: null,
    endMonth: null,
    current: false,
    bullets: [{ id: expect.stringMatching(uuid), text: "" }],
  });

  await user.click(within(resumePanel()).getByRole("button", { name: "Education" }));
  await user.click(within(resumePanel()).getByRole("button", { name: "Add school" }));
  expect(within(row("New school")).getByRole("textbox", { name: "School" })).toHaveFocus();
  await vi.waitFor(() =>
    expect(saves.at(-1)!.document.education[0]).toEqual({
      id: expect.stringMatching(uuid),
      school: "",
      degree: "",
      major: "",
      startMonth: null,
      endMonth: null,
      inProgress: false,
    })
  );
});

it("adds, edits, moves, and removes bullets", async () => {
  const saves = serveResume();
  const { user } = await openSection("Projects");
  const item = await openRow(user, "Campus Inventory Tracker");

  await user.click(item.getByRole("button", { name: "Add bullet" }));
  await user.type(item.getByRole("textbox", { name: "Bullet 2" }), "Designed the database schema.");
  const second = item.getByRole("textbox", { name: "Bullet 2" }).closest("li")!;
  await user.click(within(second).getByRole("button", { name: "Move bullet up" }));
  expect(item.getByRole("textbox", { name: "Bullet 1" })).toHaveValue("Designed the database schema.");
  await user.tab();
  expect(await allSaved()).toBeInTheDocument();
  expect(saves.at(-1)!.document.projects[0].bullets).toEqual([
    { id: expect.stringMatching(uuid), text: "Designed the database schema." },
    tracker.bullets[0],
  ]);

  const last = item.getByRole("textbox", { name: "Bullet 2" }).closest("li")!;
  await user.click(within(last).getByRole("button", { name: "Remove bullet" }));
  await vi.waitFor(() =>
    expect(saves.at(-1)!.document.projects[0].bullets.map(({ text }) => text)).toEqual([
      "Designed the database schema.",
    ])
  );
});

it("holds a save until a project's link is fixed, and says where to fix it", async () => {
  const saves = serveResume();
  const { user } = await openSection("Projects");
  const item = await openRow(user, "Budget Tracker");

  await user.type(item.getByRole("textbox", { name: "Link" }), "budget.example.com");
  await user.tab();
  expect(item.getByRole("textbox", { name: "Link" })).toHaveAccessibleDescription(
    "Enter a full link, starting with https://."
  );
  expect(row("Budget Tracker")).toHaveTextContent("Fix the link");
  expect(within(resumePanel()).getByText("Fix the highlighted field in Projects to save")).toBeInTheDocument();
  expect(saves).toEqual([]);

  await user.clear(item.getByRole("textbox", { name: "Link" }));
  await user.type(item.getByRole("textbox", { name: "Link" }), "https://budget.example.com");
  await user.tab();
  await vi.waitFor(() => expect(saves.at(-1)?.document.projects[1].url).toBe("https://budget.example.com"));
});

it("stops adding at each list's limit, and says so", async () => {
  const bullets = Array.from({ length: 20 }, (_, index) => ({ id: `bullet-${index}`, text: `Bullet ${index}` }));
  const technologies = Array.from({ length: 20 }, (_, index) => `Tool ${index}`);
  const projects = Array.from({ length: 50 }, (_, index) => ({ ...budget, id: `project-${index}`, name: `P${index}` }));
  projects[0] = { ...projects[0], bullets, technologies };
  serveResume({ ...start, document: { ...start.document, projects } });
  const { user } = await openSection("Projects");

  expect(within(resumePanel()).queryByRole("button", { name: "Add project" })).not.toBeInTheDocument();
  expect(within(resumePanel()).getByText("You can add up to 50 projects.")).toBeInTheDocument();
  const item = await openRow(user, "P0");
  expect(item.queryByRole("button", { name: "Add bullet" })).not.toBeInTheDocument();
  expect(item.getByText("You can add up to 20 bullets.")).toBeInTheDocument();
  expect(item.getByRole("textbox", { name: "Add a technology" })).toBeDisabled();
});
