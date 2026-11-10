import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import App from "../../src/App";
import type { Note, Review } from "../../src/store/api/notesApi";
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
  expect(within(dialog()).getByText("From your update")).toBeInTheDocument();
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

// Follow-up questions: John's note asks one, after his suggestion.
const asking: Note = {
  ...johnsNote,
  id: "4c3b2a19-0f8e-4d7c-9b6a-5f4e3d2c1b0a",
  category: "course",
  body: "I finished Statistics 101 and used R for the final project.",
  followUpQuestion: "Which methods did you use in R, and what did you analyze?",
};
const question = asking.followUpQuestion!;
const answerText = "I built it with two classmates. I designed the database schema and the search.";
const answerNote = {
  ...asking,
  id: "7e6d5c4b-3a29-4180-9f7e-6d5c4b3a2918",
  parentNoteId: asking.id,
  body: answerText,
  followUpQuestion: null,
  generatedAt: null,
};
const team: Pending = {
  ...johnsSuggestion,
  id: "5a4b3c2d-1e0f-4a9b-8c7d-6e5f4a3b2c1d",
  title: "Say who you built it with",
  operation: "append_bullet",
  target: { section: "projects", itemId: "tracker" },
  beforeValue: null,
  proposedValue: { id: "team", text: "Designed the database schema and search with two classmates." },
  evidence: [{ noteId: answerNote.id, excerpt: "I designed the database schema and the search" }],
  note: answerNote,
};

/** Answers the review with John's suggestion and a course note's question, and answering, reading, and skipping. */
function serveQuestion({ found = [team] }: { found?: Pending[] } = {}) {
  let review: Review = { ...emptyReview, count: 2, suggestions: [clarify], questions: [asking] };
  const answered: { id: string; body: unknown }[] = [];
  const read: string[] = [];
  const skipped: string[] = [];
  const reading = held();
  server.use(
    http.get("/api/resume", () => ok(resume)),
    http.get("/api/review", () => ok(review)),
    http.post("/api/notes/:id/answer", async ({ params, request }) => {
      answered.push({ id: String(params.id), body: await request.json() });
      review = { ...review, count: review.count - 1, questions: [], waitingNotes: [answerNote] };
      return HttpResponse.json({ success: true, data: { note: answerNote } }, { status: 201 });
    }),
    http.post("/api/notes/:id/suggestions", async ({ params }) => {
      read.push(String(params.id));
      await reading.response;
      review = {
        ...review,
        count: review.count + found.length,
        suggestions: [...review.suggestions, ...found],
        waitingNotes: [],
      };
      return ok({ note: { ...answerNote, generatedAt: new Date().toISOString() }, suggestions: found });
    }),
    http.post("/api/notes/:id/skip", ({ params }) => {
      skipped.push(String(params.id));
      review = { ...review, count: review.count - 1, questions: [] };
      return ok({ note: { ...asking, followUpSkippedAt: new Date().toISOString() } });
    })
  );
  return { answered, read, skipped, release: reading.release };
}

const answerBox = () => within(dialog()).getByRole("textbox", { name: "Your answer" });

it("lists a note's question after the suggestions, with a box to answer it", async () => {
  serveQuestion();
  const { user } = await openReview();
  expect(entries().map((entry) => entry.textContent)).toEqual([
    "1Clarify your contributionProjects · Rewrite a bullet",
    "2Add a little more detailCourse · Follow-up question",
  ]);
  expect(screen.getByRole("navigation", { name: "Main" })).toHaveTextContent("Review 2");

  await user.click(entries()[1]);
  expect(within(dialog()).getByRole("heading", { name: "Add a little more detail" })).toBeInTheDocument();
  expect(within(dialog()).getByText(question)).toBeInTheDocument();
  expect(within(dialog()).getByText(`“${asking.body}”`)).toBeInTheDocument();
  expect(within(dialog()).getByText("The question is about this note. Your answer adds to it.")).toBeInTheDocument();
  expect(answerBox()).toHaveValue("");
  expect(within(dialog()).getByRole("button", { name: "Skip question" })).toBeEnabled();
});

it("saves an answer as a note of the same kind, reads it, and shows what it suggests", async () => {
  const { answered, read, release } = serveQuestion();
  const { user } = await openReview();
  await user.click(entries()[1]);
  await user.type(answerBox(), `  ${answerText}  `);
  await user.click(within(dialog()).getByRole("button", { name: "Answer & suggest" }));

  expect(await within(dialog()).findByRole("status")).toHaveTextContent("Reading your answer");
  expect(answered).toEqual([{ id: asking.id, body: { category: "course", body: answerText } }]);
  expect(read).toEqual([answerNote.id]);
  // The panel waits too: one note is read at a time.
  const updates = screen.getByRole("region", { name: "What’s new with you?", hidden: true });
  expect(within(updates).getByRole("button", { name: "Suggest updates", hidden: true })).toBeDisabled();

  release();
  expect(await within(dialog()).findByRole("heading", { name: "Say who you built it with" })).toBeInTheDocument();
  expect(entries().map((entry) => entry.textContent)).toEqual([
    "1Clarify your contributionProjects · Rewrite a bullet",
    "2Say who you built it withProjects · Add a bullet",
  ]);
  expect(within(dialog()).getByText(`“${answerText}”`)).toBeInTheDocument();
  expect(within(dialog()).getByText("From your answer")).toBeInTheDocument();
  expect(dialog()).toHaveTextContent(/Your answer to a follow-up question · /);
  expect(within(updates).getByRole("button", { name: "Suggest updates", hidden: true })).toBeEnabled();
});

it("asks for an answer before sending one", async () => {
  const { answered } = serveQuestion();
  const { user } = await openReview();
  await user.click(entries()[1]);
  await user.type(answerBox(), "   ");
  await user.click(within(dialog()).getByRole("button", { name: "Answer & suggest" }));
  expect(within(dialog()).getByText("Write your answer, or skip the question.")).toBeInTheDocument();
  expect(answered).toEqual([]);
});

it("skips a question, which leaves the list", async () => {
  const { skipped, answered } = serveQuestion();
  const { user } = await openReview();
  await user.click(entries()[1]);
  await user.click(within(dialog()).getByRole("button", { name: "Skip question" }));
  expect(await within(dialog()).findByRole("heading", { name: "Clarify your contribution" })).toBeInTheDocument();
  expect(entries()).toHaveLength(1);
  expect(skipped).toEqual([asking.id]);
  expect(answered).toEqual([]);
});

it("says when an answer gave nothing to change, and waits for Next", async () => {
  const { release } = serveQuestion({ found: [] });
  const { user } = await openReview();
  await user.click(entries()[1]);
  await user.type(answerBox(), answerText);
  await user.click(within(dialog()).getByRole("button", { name: "Answer & suggest" }));
  release();
  expect(await within(dialog()).findByText("Your answer is saved")).toBeInTheDocument();
  expect(
    within(dialog()).getByText(/^Nothing new to add to your resume from it\. Suggestions add to projects/)
  ).toBeInTheDocument();
  expect(within(dialog()).queryByRole("heading", { name: "Clarify your contribution" })).not.toBeInTheDocument();

  await user.click(within(dialog()).getByRole("button", { name: "Next" }));
  expect(within(dialog()).getByRole("heading", { name: "Clarify your contribution" })).toBeInTheDocument();
  expect(within(dialog()).queryByText("Your answer is saved")).not.toBeInTheDocument();
});

it("keeps an answer whose reading failed, with Try again", async () => {
  const { read, release } = serveQuestion();
  server.use(
    http.post("/api/notes/:id/suggestions", () => failure(502, "The AI couldn't answer right now. Please try again."), {
      once: true,
    })
  );
  const { user } = await openReview();
  await user.click(entries()[1]);
  await user.type(answerBox(), answerText);
  await user.click(within(dialog()).getByRole("button", { name: "Answer & suggest" }));

  expect(await within(dialog()).findByRole("alert")).toHaveTextContent("The AI couldn't answer right now.");
  expect(within(dialog()).getByText("Your answer is saved")).toBeInTheDocument();
  expect(within(dialog()).getByRole("button", { name: "Next" })).toBeInTheDocument();
  // The answer waits in the panel too.
  const updates = screen.getByRole("region", { name: "What’s new with you?", hidden: true });
  expect(within(updates).getByText(answerText)).toBeInTheDocument();

  await user.click(within(dialog()).getByRole("button", { name: "Try again" }));
  release();
  expect(await within(dialog()).findByRole("heading", { name: "Say who you built it with" })).toBeInTheDocument();
  expect(read).toEqual([answerNote.id]);
});

it("shows why an answer couldn't be saved, keeping it", async () => {
  serveQuestion();
  server.use(
    http.post("/api/notes/:id/answer", () => failure(502, "Something went wrong. Please try again."), { once: true })
  );
  const { user } = await openReview();
  await user.click(entries()[1]);
  await user.type(answerBox(), answerText);
  await user.click(within(dialog()).getByRole("button", { name: "Answer & suggest" }));
  expect(await within(dialog()).findByRole("alert")).toHaveTextContent("Something went wrong. Please try again.");
  expect(answerBox()).toHaveValue(answerText);
});

it("waits to answer while another note is read", async () => {
  serveQuestion();
  const writing = held();
  server.use(
    http.post("/api/notes", () =>
      HttpResponse.json({ success: true, data: { note: { ...answerNote, parentNoteId: null } } }, { status: 201 })
    ),
    http.post("/api/notes/:id/suggestions", async () => {
      await writing.response;
      return ok({ note: answerNote, suggestions: [] });
    })
  );
  const { user } = renderWithProviders(<App />, { route: "/workspace" });
  const updates = await screen.findByRole("region", { name: "What’s new with you?" });
  await user.type(within(updates).getByRole("textbox", { name: "What’s new?" }), "I finished Statistics 101.");
  await user.click(within(updates).getByRole("button", { name: "Suggest updates" }));
  await user.click(await within(updates).findByRole("button", { name: "Review 2" }));
  await screen.findByRole("dialog", { name: reviewName });

  await user.click(entries()[1]);
  expect(within(dialog()).getByText("Answering waits while another note is read.")).toBeInTheDocument();
  expect(within(dialog()).getByRole("button", { name: "Answer & suggest" })).toBeDisabled();
  writing.release();
  await vi.waitFor(() => expect(within(dialog()).getByRole("button", { name: "Answer & suggest" })).toBeEnabled());
  expect(within(dialog()).queryByText("Answering waits while another note is read.")).not.toBeInTheDocument();
});

it("says when a question was already closed, without moving the answer to the next one", async () => {
  // Two open questions; the first was skipped in another tab, so the server answers 409 and drops it.
  const second: Note = { ...asking, id: "2b3c4d5e-6f70-4812-9a3b-4c5d6e7f8091", followUpQuestion: "Who was it for?" };
  let review: Review = { ...emptyReview, count: 2, questions: [asking, second] };
  const answered: string[] = [];
  server.use(
    http.get("/api/resume", () => ok(resume)),
    http.get("/api/review", () => ok(review)),
    http.post("/api/notes/:id/answer", ({ params }) => {
      answered.push(String(params.id));
      review = { ...review, count: 1, questions: [second] };
      return failure(409, "This question was skipped");
    })
  );
  const { user } = await openReview();
  await user.type(answerBox(), answerText);
  await user.click(within(dialog()).getByRole("button", { name: "Answer & suggest" }));

  expect(await within(dialog()).findByText("Who was it for?")).toBeInTheDocument();
  expect(within(dialog()).getByRole("alert")).toHaveTextContent("This question was skipped");
  expect(answerBox()).toHaveValue("");
  expect(answered).toEqual([asking.id]);
});

it("keeps the shown question and its answer when suggestions arrive ahead of it", async () => {
  // Only a question waits, and a note is being read from the panel.
  let review: Review = { ...emptyReview, count: 1, questions: [asking] };
  const reading = held();
  server.use(
    http.get("/api/resume", () => ok(resume)),
    http.get("/api/review", () => ok(review)),
    http.post("/api/notes", () =>
      HttpResponse.json({ success: true, data: { note: { ...answerNote, parentNoteId: null } } }, { status: 201 })
    ),
    http.post("/api/notes/:id/suggestions", async () => {
      await reading.response;
      review = { ...review, count: 2, suggestions: [team] };
      return ok({ note: answerNote, suggestions: [team] });
    })
  );
  const { user } = renderWithProviders(<App />, { route: "/workspace" });
  const updates = await screen.findByRole("region", { name: "What’s new with you?" });
  await user.type(within(updates).getByRole("textbox", { name: "What’s new?" }), "I finished Statistics 101.");
  await user.click(within(updates).getByRole("button", { name: "Suggest updates" }));
  const nav = screen.getByRole("navigation", { name: "Main" });
  await user.click(within(nav).getByRole("button", { name: "Review 1" }));
  await screen.findByRole("dialog", { name: reviewName });
  await user.type(answerBox(), "Linear regression on campus parking data.");
  vi.mocked(HTMLDialogElement.prototype.showModal).mockClear();

  reading.release();
  expect(await within(dialog()).findByText("In this review · 2")).toBeInTheDocument();
  expect(within(dialog()).getByText(question)).toBeInTheDocument();
  expect(answerBox()).toHaveValue("Linear regression on campus parking data.");
  expect(within(dialog()).getByRole("button", { current: true })).toHaveTextContent("Add a little more detail");
});

it("keeps a failed read to show when the review is opened again", async () => {
  serveQuestion();
  server.use(
    http.post("/api/notes/:id/suggestions", () => failure(502, "The AI couldn't answer right now. Please try again."), {
      once: true,
    })
  );
  const { user } = await openReview();
  await user.click(entries()[1]);
  await user.type(answerBox(), answerText);
  await user.click(within(dialog()).getByRole("button", { name: "Answer & suggest" }));
  // Closed while the answer was read; the read fails, and the answer waits in the panel.
  dialog().removeAttribute("open");
  const updates = screen.getByRole("region", { name: "What’s new with you?" });
  await vi.waitFor(() => expect(within(updates).getByRole("button", { name: "Get suggestions" })).toBeEnabled());
  await user.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("button", { name: "Review 1" }));
  expect(await within(dialog()).findByRole("alert")).toHaveTextContent("The AI couldn't answer right now.");
  expect(within(dialog()).getByRole("button", { name: "Try again" })).toBeInTheDocument();
});
