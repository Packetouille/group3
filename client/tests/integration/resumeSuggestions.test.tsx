import { act, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import App from "../../src/App";
import type { Review } from "../../src/store/api/notesApi";
import type { Project, Resume } from "../../src/store/api/resumeApi";
import { renderWithProviders } from "../render";
import { emptyResume, emptyReview, johnsSuggestion, server } from "../server";

const ok = (data: unknown) => HttpResponse.json({ success: true, data });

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
const budget: Project = { ...tracker, id: "budget", name: "Budget Tracker", bullets: [] };

const resume: Resume = {
  document: { ...emptyResume.document, projects: [tracker, budget] },
  version: 2,
  savedAt: "2026-10-01T18:14:00.000Z",
};

type Pending = Review["suggestions"][number];
// Rewrites the tracker's bullet.
const clarify = johnsSuggestion;
const addBullet: Pending = {
  ...johnsSuggestion,
  id: "3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a",
  title: "Say what you designed",
  operation: "append_bullet",
  target: { section: "projects", itemId: "tracker" },
  beforeValue: null,
  proposedValue: { id: "tracker-2", text: "Designed the database schema." },
};
const addSkill: Pending = {
  ...johnsSuggestion,
  id: "4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b",
  title: "Add a skill you used",
  operation: "add_item",
  target: { section: "skills" },
  beforeValue: null,
  proposedValue: { id: "sql", name: "SQL" },
};

const budgetContext: Pending = {
  ...johnsSuggestion,
  id: "5f6a7b8c-9d0e-4f1a-8b2c-3d4e5f6a7b8c",
  title: "Name the class",
  operation: "set_field",
  target: { section: "projects", itemId: "budget", field: "context" },
  beforeValue: "Class project",
  proposedValue: "Class project, Personal Finance",
};
const held = () => {
  let release = () => {};
  const response = new Promise<void>((resolve) => (release = resolve));
  return { response, release: () => release() };
};

/** The resume and a review with `pending`, which accepting a suggestion takes from. */
function serve(start: Pending[] = [clarify, addBullet, addSkill]) {
  let pending = start;
  // The review's reloads wait for this while it's set.
  const hold: { review?: Promise<void> } = {};
  server.use(
    http.get("/api/resume", () => ok(resume)),
    http.get("/api/review", async () => {
      const answer = { ...emptyReview, count: pending.length, suggestions: pending };
      await hold.review;
      return ok(answer);
    }),
    http.post("/api/suggestions/:id/accept", ({ params }) => {
      pending = pending.filter(({ id }) => id !== params.id);
      return ok({ ...resume, version: resume.version + 1 });
    })
  );
  return hold;
}

const resumePanel = () => screen.getByRole("region", { name: "Your resume" });
const sectionButton = (name: string) =>
  within(within(resumePanel()).getByRole("navigation", { name: "Your details" })).getByRole("button", { name });
const marked = (name: string) => within(sectionButton(name)).queryByTitle("Suggestions waiting") !== null;
const row = (name: string) => within(resumePanel()).getByText(name).closest("li")!;
const reviewDialog = () => screen.getByRole("dialog", { name: "A stronger way to tell your story." });

async function openProjects() {
  const rendered = renderWithProviders(<App />, { route: "/workspace" });
  const panel = await screen.findByRole("region", { name: "Your resume" });
  await within(panel).findByRole("textbox", { name: "Full name" });
  await rendered.user.click(sectionButton("Projects"));
  return rendered;
}

it("marks the sections with suggestions waiting", async () => {
  serve();
  await openProjects();
  await vi.waitFor(() => expect(marked("Projects")).toBe(true));
  expect(marked("Skills")).toBe(true);
  expect(["Contact", "Education", "Coursework", "Experience"].filter(marked)).toEqual([]);
});

it("shows an entry's suggestions in its row, and opens the review at the first", async () => {
  // The review starts elsewhere, so opening at the entry's first shows.
  serve([addSkill, clarify, addBullet]);
  const { user } = await openProjects();

  const chip = await within(row("Campus Inventory Tracker")).findByRole("button", { name: "2 suggestions" });
  expect(within(row("Budget Tracker")).queryByRole("button", { name: /suggestion/ })).not.toBeInTheDocument();
  await user.click(chip);
  expect(await within(reviewDialog()).findByRole("heading", { name: clarify.title })).toBeInTheDocument();
  // The row stays as it was: closed here, and open in the next test.
  expect(row("Campus Inventory Tracker").querySelector("details")!.open).toBe(false);
});

it("leaves an open row open when its chip is clicked", async () => {
  serve();
  const { user } = await openProjects();
  const chip = await within(row("Campus Inventory Tracker")).findByRole("button", { name: "2 suggestions" });
  await user.click(within(row("Campus Inventory Tracker")).getByText("Campus Inventory Tracker"));
  await within(row("Campus Inventory Tracker")).findByRole("textbox", { name: "Project name" });

  await user.click(chip);
  expect(await within(reviewDialog()).findByRole("heading", { name: clarify.title })).toBeInTheDocument();
  expect(row("Campus Inventory Tracker").querySelector("details")!.open).toBe(true);
});

it("opens at the entry's first suggestion still waiting, before the review has reloaded", async () => {
  // The review's first entry is another project's, which a fallback would show.
  const hold = serve([budgetContext, clarify, addBullet]);
  const { user } = await openProjects();
  await user.click(await within(row("Campus Inventory Tracker")).findByRole("button", { name: "2 suggestions" }));
  const reload = held();
  hold.review = reload.response;
  await user.click(await within(reviewDialog()).findByRole("button", { name: "Accept & save" }));
  expect(await within(reviewDialog()).findByRole("heading", { name: addBullet.title })).toBeInTheDocument();

  // Closed before the review reloads, so the chip still counts the accepted one.
  act(() => reviewDialog().removeAttribute("open"));
  await user.click(within(row("Campus Inventory Tracker")).getByRole("button", { name: "2 suggestions" }));
  expect(within(reviewDialog()).getByRole("heading", { name: addBullet.title })).toBeInTheDocument();
  reload.release();
  expect(
    await within(row("Campus Inventory Tracker")).findByRole("button", { name: "1 suggestion" })
  ).toBeInTheDocument();
});

it("leaves a suggestion for a deleted entry to the review, without a dot", async () => {
  serve([{ ...budgetContext, target: { section: "projects", itemId: "deleted", field: "context" } }, addSkill]);
  await openProjects();
  await vi.waitFor(() => expect(marked("Skills")).toBe(true));
  expect(marked("Projects")).toBe(false);
});

it("counts down as suggestions are decided, and drops the mark with the last", async () => {
  serve([clarify, addBullet]);
  const { user } = await openProjects();

  await user.click(await within(row("Campus Inventory Tracker")).findByRole("button", { name: "2 suggestions" }));
  await user.click(await within(reviewDialog()).findByRole("button", { name: "Accept & save" }));
  expect(
    await within(row("Campus Inventory Tracker")).findByRole("button", { name: "1 suggestion" })
  ).toBeInTheDocument();
  await user.click(await within(reviewDialog()).findByRole("button", { name: "Accept & save" }));
  await vi.waitFor(() =>
    expect(within(row("Campus Inventory Tracker")).queryByRole("button", { name: /suggestion/ })).toBeNull()
  );
  expect(marked("Projects")).toBe(false);
});
