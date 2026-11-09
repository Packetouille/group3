import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import App from "../../src/App";
import type { Review } from "../../src/store/api/notesApi";
import type { Resume } from "../../src/store/api/resumeApi";
import { renderWithProviders } from "../render";
import { emptyResume, emptyReview, johnsNote, johnsSuggestion, server } from "../server";

const ok = (data: unknown) => HttpResponse.json({ success: true, data });
const failure = (status: number, message: string) =>
  HttpResponse.json({ success: false, error: "Error", message }, { status });
const held = () => {
  let release = () => {};
  const response = new Promise<void>((resolve) => (release = resolve));
  return { response, release: () => release() };
};

const resume: Resume = {
  ...emptyResume,
  document: {
    ...emptyResume.document,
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
        bullets: [{ id: "tracker-1", text: "Built an inventory web app for a class project." }],
      },
    ],
  },
};

type Pending = Review["suggestions"][number];
const clarify = johnsSuggestion;
const proposed = clarify.proposedValue as string;
const sql: Pending = {
  ...johnsSuggestion,
  id: "2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f",
  title: "Add a skill you used",
  operation: "add_item",
  target: { section: "skills" },
  beforeValue: null,
  proposedValue: { id: "sql", name: "SQL" },
  rationale: "Lists a tool an employer may look for.",
  evidence: [{ noteId: johnsNote.id, excerpt: "using React and SQL" }],
};

/** Answers the review and the decisions like the server, and records each decision. */
function serveReview(start: Pending[] = [clarify, sql]) {
  let pending = start;
  const accepted: { id: string; body: unknown }[] = [];
  const dismissed: string[] = [];
  server.use(
    http.get("/api/resume", () => ok(resume)),
    http.get("/api/review", () => ok({ ...emptyReview, count: pending.length, suggestions: pending })),
    http.post("/api/suggestions/:id/accept", async ({ params, request }) => {
      accepted.push({ id: String(params.id), body: await request.json() });
      pending = pending.filter(({ id }) => id !== params.id);
      return ok({ ...resume, version: resume.version + 1 });
    }),
    http.post("/api/suggestions/:id/dismiss", ({ params }) => {
      dismissed.push(String(params.id));
      pending = pending.filter(({ id }) => id !== params.id);
      return ok({ suggestion: { id: params.id, status: "dismissed", reviewedAt: new Date().toISOString() } });
    })
  );
  return { accepted, dismissed };
}

const reviewName = "A stronger way to tell your story.";
const dialog = () => screen.getByRole("dialog", { name: reviewName });
const entries = () => within(within(dialog()).getByRole("list", { name: /^In this review/ })).getAllByRole("button");

/** Renders the workspace and opens the review from the header. */
async function openReview() {
  const rendered = renderWithProviders(<App />, { route: "/workspace" });
  const nav = await screen.findByRole("navigation", { name: "Main" });
  await rendered.user.click(await within(nav).findByRole("button", { name: /^Review/ }));
  await screen.findByRole("dialog", { name: reviewName });
  return rendered;
}

it("opens from the header and shows a suggestion beside the note it came from", async () => {
  serveReview();
  await openReview();

  expect(dialog()).toHaveTextContent(/Project note · /);
  expect(within(dialog()).getByText(`“${johnsNote.body}”`)).toBeInTheDocument();
  expect(within(dialog()).getByText("In this review · 2")).toBeInTheDocument();
  expect(entries().map((entry) => entry.textContent)).toEqual([
    "1Clarify your contributionProjects · Rewrite a bullet",
    "2Add a skill you usedSkills · Add a skill",
  ]);
  expect(within(dialog()).getByRole("button", { current: true })).toHaveTextContent("Clarify your contribution");

  const place = within(dialog()).getByRole("navigation", { name: "Where it goes" });
  expect(await within(place).findAllByRole("listitem")).toHaveLength(3);
  expect(
    within(place)
      .getAllByRole("listitem")
      .map((part) => part.textContent)
  ).toEqual(["Projects", "Campus Inventory Tracker", "Bullet 1"]);
  expect(within(dialog()).getByRole("heading", { name: "Clarify your contribution" })).toBeInTheDocument();
  expect(within(dialog()).getByText(clarify.beforeValue as string)).toBeInTheDocument();
  expect(within(dialog()).getByText(proposed)).toBeInTheDocument();
  expect(within(dialog()).getByText(clarify.rationale)).toBeInTheDocument();
  expect(within(dialog()).getByText("Grounded in your note · No new numbers or names added")).toBeInTheDocument();
  expect(
    within(dialog()).getByText(
      "From your note: “I designed the database schema and built the item search and filtering”"
    )
  ).toBeInTheDocument();
});

it("opens from the panel, and shows the suggestion that's picked", async () => {
  serveReview();
  const { user } = renderWithProviders(<App />, { route: "/workspace" });
  const updates = await screen.findByRole("region", { name: "What’s new with you?" });
  await user.click(await within(updates).findByRole("button", { name: "Review 2" }));
  await screen.findByRole("dialog", { name: reviewName });

  await user.click(entries()[1]);
  expect(within(dialog()).getByRole("button", { current: true })).toHaveTextContent("Add a skill you used");
  expect(within(dialog()).getByRole("heading", { name: "Add a skill you used" })).toBeInTheDocument();
  expect(within(dialog()).getByText("Not on your resume yet.")).toBeInTheDocument();
  expect(within(dialog()).getByText("SQL")).toBeInTheDocument();
  const place = within(dialog()).getByRole("navigation", { name: "Where it goes" });
  expect(place).toHaveTextContent("SkillsNew skill");
});

it("accepts a suggestion, says so, and shows the next one, until all are reviewed", async () => {
  const { accepted } = serveReview();
  const { user } = await openReview();

  await user.click(within(dialog()).getByRole("button", { name: "Accept & save" }));
  expect(await screen.findByText("Saved to your resume.")).toBeInTheDocument();
  expect(accepted).toEqual([{ id: clarify.id, body: {} }]);
  expect(within(dialog()).getByRole("heading", { name: "Add a skill you used" })).toBeInTheDocument();
  expect(entries()).toHaveLength(1);

  await user.click(within(dialog()).getByRole("button", { name: "Accept & save" }));
  expect(await within(dialog()).findByText("You’re all caught up")).toBeInTheDocument();
  expect(accepted.map(({ id }) => id)).toEqual([clarify.id, sql.id]);
  const nav = screen.getByRole("navigation", { name: "Main" });
  await vi.waitFor(() => expect(within(nav).getByRole("button", { name: "Review" })).toBeInTheDocument());
});

it("accepts the person's own wording, and a plain accept when the wording didn't change", async () => {
  const { accepted } = serveReview();
  const { user } = await openReview();

  await user.click(within(dialog()).getByRole("button", { name: "Edit" }));
  const box = within(dialog()).getByRole("textbox", { name: "Your version" });
  expect(box).toHaveValue(proposed);
  expect(box).toHaveFocus();

  await user.clear(box);
  await user.click(within(dialog()).getByRole("button", { name: "Save my version" }));
  expect(within(dialog()).getByText("Write your version, or cancel to keep the suggestion.")).toBeInTheDocument();
  expect(accepted).toEqual([]);

  await user.type(box, "  Built a campus inventory tracker with React and SQL.  ");
  await user.click(within(dialog()).getByRole("button", { name: "Save my version" }));
  await screen.findByText("Saved to your resume.");
  expect(accepted).toEqual([
    { id: clarify.id, body: { editedText: "Built a campus inventory tracker with React and SQL." } },
  ]);

  // The next suggestion starts without an edit; editing it and keeping the text is a plain accept.
  expect(within(dialog()).queryByRole("textbox", { name: "Your version" })).not.toBeInTheDocument();
  await user.click(within(dialog()).getByRole("button", { name: "Edit" }));
  await user.click(within(dialog()).getByRole("button", { name: "Save my version" }));
  await within(dialog()).findByText("You’re all caught up");
  expect(accepted[1]).toEqual({ id: sql.id, body: {} });
});

it("cancels an edit, keeping the suggestion as it was", async () => {
  serveReview();
  const { user } = await openReview();
  await user.click(within(dialog()).getByRole("button", { name: "Edit" }));
  await user.type(within(dialog()).getByRole("textbox", { name: "Your version" }), " More.");
  await user.click(within(dialog()).getByRole("button", { name: "Cancel" }));
  expect(within(dialog()).queryByRole("textbox", { name: "Your version" })).not.toBeInTheDocument();
  expect(within(dialog()).getByText(proposed)).toBeInTheDocument();
  await user.click(within(dialog()).getByRole("button", { name: "Edit" }));
  expect(within(dialog()).getByRole("textbox", { name: "Your version" })).toHaveValue(proposed);
});

it("dismisses a suggestion and shows the next one, with no toast", async () => {
  const { accepted, dismissed } = serveReview();
  const { user } = await openReview();
  await user.click(within(dialog()).getByRole("button", { name: "Dismiss suggestion" }));
  expect(await within(dialog()).findByRole("heading", { name: "Add a skill you used" })).toBeInTheDocument();
  expect(dismissed).toEqual([clarify.id]);
  expect(accepted).toEqual([]);
  expect(screen.queryByText("Saved to your resume.")).not.toBeInTheDocument();
});

it("shows why a decision failed and stays on that suggestion, until another decision works", async () => {
  const { dismissed } = serveReview();
  server.use(
    http.post(
      "/api/suggestions/:id/accept",
      () =>
        failure(
          409,
          "That part of your resume changed after the suggestion was made. Reload your resume and review the suggestion again."
        ),
      { once: true }
    )
  );
  const { user } = await openReview();
  await user.click(within(dialog()).getByRole("button", { name: "Accept & save" }));
  expect(await within(dialog()).findByRole("alert")).toHaveTextContent(
    "That part of your resume changed after the suggestion was made."
  );
  expect(within(dialog()).getByRole("heading", { name: "Clarify your contribution" })).toBeInTheDocument();

  // Another suggestion doesn't show this one's error.
  await user.click(entries()[1]);
  expect(within(dialog()).queryByRole("alert")).not.toBeInTheDocument();
  await user.click(entries()[0]);
  expect(within(dialog()).getByRole("alert")).toBeInTheDocument();

  await user.click(within(dialog()).getByRole("button", { name: "Dismiss suggestion" }));
  expect(await within(dialog()).findByRole("heading", { name: "Add a skill you used" })).toBeInTheDocument();
  expect(within(dialog()).queryByRole("alert")).not.toBeInTheDocument();
  expect(dismissed).toEqual([clarify.id]);
});

it("takes a decided suggestion off the list before the review reloads", async () => {
  serveReview();
  const { user } = await openReview();
  const reload = held();
  server.use(
    http.get("/api/review", async () => {
      await reload.response;
      return ok({ ...emptyReview, count: 1, suggestions: [sql] });
    })
  );
  await user.click(within(dialog()).getByRole("button", { name: "Dismiss suggestion" }));
  expect(await within(dialog()).findByRole("heading", { name: "Add a skill you used" })).toBeInTheDocument();
  expect(entries()).toHaveLength(1);
  expect(within(dialog()).getByText("In this review · 1")).toBeInTheDocument();
  reload.release();
});

it("says when nothing waits for review", async () => {
  serveReview([]);
  await openReview();
  expect(within(dialog()).getByText("You’re all caught up")).toBeInTheDocument();
});

it("shows the review's load error with Retry", async () => {
  server.use(
    http.get("/api/review", () => failure(502, "Try again soon."), { once: true }),
    http.get("/api/resume", () => ok(resume)),
    http.get("/api/review", () => ok({ ...emptyReview, count: 1, suggestions: [clarify] }))
  );
  const { user } = renderWithProviders(<App />, { route: "/workspace" });
  const nav = await screen.findByRole("navigation", { name: "Main" });
  await within(screen.getByRole("region", { name: "What’s new with you?" })).findByRole("alert");
  await user.click(within(nav).getByRole("button", { name: "Review" }));
  const review = await screen.findByRole("dialog", { name: reviewName });
  expect(within(review).getByRole("alert")).toHaveTextContent("Try again soon.");
  await user.click(within(review).getByRole("button", { name: "Retry" }));
  expect(await within(review).findByRole("heading", { name: "Clarify your contribution" })).toBeInTheDocument();
});

it("keeps the shown suggestion while a decision is saved", async () => {
  serveReview();
  const accept = held();
  server.use(
    http.post("/api/suggestions/:id/accept", async () => {
      await accept.response;
      return ok(resume);
    })
  );
  const { user } = await openReview();
  await user.click(within(dialog()).getByRole("button", { name: "Accept & save" }));
  expect(entries().every((entry) => (entry as HTMLButtonElement).disabled)).toBe(true);
  expect(within(dialog()).getByRole("button", { name: "Dismiss suggestion" })).toBeDisabled();
  accept.release();
  expect(await screen.findByText("Saved to your resume.")).toBeInTheDocument();
  expect(entries().every((entry) => !(entry as HTMLButtonElement).disabled)).toBe(true);
});

it("shows the review loading the first time it opens", async () => {
  server.use(
    http.get("/api/resume", () => ok(resume)),
    http.get("/api/review", () => new Promise<Response>(() => {}))
  );
  const { user } = renderWithProviders(<App />, { route: "/workspace" });
  const nav = await screen.findByRole("navigation", { name: "Main" });
  await user.click(within(nav).getByRole("button", { name: "Review" }));
  const review = await screen.findByRole("dialog", { name: reviewName });
  expect(within(review).getByRole("status")).toHaveTextContent("Loading your review");
});
