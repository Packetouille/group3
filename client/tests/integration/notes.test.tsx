import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import App from "../../src/App";
import type { Note, Review } from "../../src/store/api/notesApi";
import type { Suggestion } from "../../src/store/api/suggestionsApi";
import { renderWithProviders } from "../render";
import { emptyReview, johnsSuggestion, server } from "../server";

const ok = (data: unknown, status = 200) => HttpResponse.json({ success: true, data }, { status });
const failure = (status: number, message: string) =>
  HttpResponse.json({ success: false, error: "Error", message }, { status });
const held = () => {
  let release = () => {};
  const response = new Promise<void>((resolve) => (release = resolve));
  return { response, release: () => release() };
};

const statsNote: Note = {
  id: "3b1f2c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
  parentNoteId: null,
  category: "course",
  body: "I finished Statistics 101 and used R for the final project.",
  followUpQuestion: null,
  followUpSkippedAt: null,
  generatedAt: null,
  createdAt: new Date().toISOString(),
};
const olderNote: Note = {
  ...statsNote,
  id: "9a8b7c6d-5e4f-4a3b-9c1d-0e9f8a7b6c5d",
  category: "work",
  body: "I started at the campus help desk.",
};

const suggestion = (id: string, title: string, name: string): Suggestion => ({
  id,
  status: "pending",
  title,
  operation: "add_item",
  target: { section: title === "Add a course" ? "coursework" : "skills" },
  beforeValue: null,
  proposedValue: { id: `${id}-item`, name },
  rationale: "Shows what you studied.",
  evidence: [{ noteId: statsNote.id, excerpt: "I finished Statistics 101" }],
  baseResumeVersion: 1,
  createdAt: new Date().toISOString(),
});
const course = suggestion("6f5e4d3c-2b1a-4c9d-8e7f-6a5b4c3d2e1f", "Add a course", "Statistics 101");
const skill = suggestion("1a2b3c4d-5e6f-4789-9abc-def012345678", "Add a skill you used", "R");

/**
 * Answers the notes endpoints like the server: a new note waits for suggestions until they're generated, and
 * generating `found` suggestions adds them to the review once `release` is called.
 */
function serveNotes({
  review: start = { ...emptyReview, count: 1, suggestions: [johnsSuggestion] },
  found = [course, skill],
  question = null as string | null,
}: { review?: Review; found?: Suggestion[]; question?: string | null } = {}) {
  let review = start;
  const created: unknown[] = [];
  const generated: string[] = [];
  const hold = held();
  server.use(
    http.get("/api/review", () => ok(review)),
    http.post("/api/notes", async ({ request }) => {
      created.push(await request.json());
      review = { ...review, waitingNotes: [...review.waitingNotes, statsNote] };
      return ok({ note: statsNote }, 201);
    }),
    http.post("/api/notes/:id/suggestions", async ({ params }) => {
      const noteId = String(params.id);
      generated.push(noteId);
      await hold.response;
      const note = { ...[...review.waitingNotes].find(({ id }) => id === noteId)!, followUpQuestion: question };
      review = {
        ...review,
        count: review.count + found.length + (question ? 1 : 0),
        suggestions: [...review.suggestions, ...found.map((item) => ({ ...item, note }))],
        questions: question ? [...review.questions, note] : review.questions,
        waitingNotes: review.waitingNotes.filter(({ id }) => id !== noteId),
      };
      return ok({ note, suggestions: found }, 201);
    })
  );
  return { created, generated, release: hold.release };
}

const updates = () => screen.getByRole("region", { name: "What’s new with you?" });
const noteBox = () => within(updates()).getByRole("textbox", { name: "What’s new?" });
const suggestButton = () => within(updates()).getByRole("button", { name: "Suggest updates" });
const reviewName = "A stronger way to tell your story.";
const reviewDialog = () => screen.getByRole("dialog", { name: reviewName });
const openedReview = () => screen.findByRole("dialog", { name: reviewName });

async function openWorkspace() {
  const rendered = renderWithProviders(<App />, { route: "/workspace" });
  await screen.findByRole("region", { name: "What’s new with you?" });
  return rendered;
}

it("saves the note, asks for suggestions, then opens the review at the first new one", async () => {
  const { created, generated, release } = serveNotes();
  const { user } = await openWorkspace();
  await within(updates()).findByRole("button", { name: "Review 1" });

  await user.type(noteBox(), `  ${statsNote.body}  `);
  await user.click(within(updates()).getByRole("radio", { name: "Course" }));
  await user.click(suggestButton());

  // The note is saved, then read: it waits in the list, and nothing else can be sent.
  const waiting = await within(updates()).findByRole("region", { name: "Waiting for suggestions" });
  expect(await within(waiting).findByRole("status")).toHaveTextContent("Reading your note…");
  expect(within(waiting).getByText(statsNote.body)).toBeInTheDocument();
  expect(created).toEqual([{ category: "course", body: statsNote.body }]);
  expect(generated).toEqual([statsNote.id]);
  expect(noteBox()).toHaveValue("");
  expect(noteBox()).toHaveAttribute("readonly");
  expect(suggestButton()).toBeDisabled();
  expect(HTMLDialogElement.prototype.showModal).not.toHaveBeenCalled();

  release();
  expect(await within(await openedReview()).findByRole("heading", { name: "Add a course" })).toBeInTheDocument();
  expect(within(reviewDialog()).getByRole("button", { current: true })).toHaveTextContent("Add a course");
  expect(within(reviewDialog()).getByText("In this review · 3")).toBeInTheDocument();
  await vi.waitFor(() => expect(within(updates()).queryByText("Waiting for suggestions")).not.toBeInTheDocument());
  expect(within(updates()).getByRole("button", { name: "Review 3" })).toBeInTheDocument();
  expect(suggestButton()).toBeEnabled();
});

it("shows the review loading until the new suggestions arrive", async () => {
  const { release } = serveNotes();
  const { user } = await openWorkspace();
  await within(updates()).findByRole("button", { name: "Review 1" });
  await user.type(noteBox(), statsNote.body);
  await user.click(suggestButton());
  await within(updates()).findByText("Reading your note… this takes a few seconds.");

  // The review's reload after the suggestions waits.
  const reload = held();
  let review: Review | undefined;
  server.use(
    http.get("/api/review", async () => {
      await reload.response;
      return ok(review);
    })
  );
  review = {
    ...emptyReview,
    count: 3,
    suggestions: [johnsSuggestion, ...[course, skill].map((item) => ({ ...item, note: statsNote }))],
  };
  release();
  expect(await within(await openedReview()).findByRole("status")).toHaveTextContent("Loading your suggestions");
  expect(within(reviewDialog()).queryByText("Clarify your contribution")).not.toBeInTheDocument();
  // The note is still being read until the list reloads without it.
  expect(within(updates()).getByRole("status")).toHaveTextContent("Reading your note…");
  expect(suggestButton()).toBeDisabled();
  reload.release();
  expect(await within(await openedReview()).findByRole("heading", { name: "Add a course" })).toBeInTheDocument();
});

it("asks for a few words before saving a note", async () => {
  serveNotes();
  const { user } = await openWorkspace();
  await user.type(noteBox(), "   ");
  await user.click(suggestButton());
  expect(within(updates()).getByText("Write a sentence or two about what’s new.")).toBeInTheDocument();
  expect(noteBox()).toBeInvalid();
  await user.type(noteBox(), "I");
  expect(within(updates()).queryByText("Write a sentence or two about what’s new.")).not.toBeInTheDocument();
});

it("says when a note gave nothing to change or ask", async () => {
  const { release } = serveNotes({ found: [] });
  const { user } = await openWorkspace();
  await user.type(noteBox(), statsNote.body);
  await user.click(suggestButton());
  release();
  expect(
    await within(updates()).findByText(
      "No changes to suggest from that note. Try naming what you built and the tools you used."
    )
  ).toBeInTheDocument();
  expect(noteBox()).toHaveValue("");
  expect(HTMLDialogElement.prototype.showModal).not.toHaveBeenCalled();
});

it("opens the review at the note's question when that's all it got", async () => {
  const { release } = serveNotes({ found: [], question: "Which methods did you use in R?" });
  const { user } = await openWorkspace();
  await user.type(noteBox(), statsNote.body);
  await user.click(suggestButton());
  release();
  const review = await openedReview();
  expect(await within(review).findByText("Which methods did you use in R?")).toBeInTheDocument();
  expect(within(review).getByRole("button", { current: true })).toHaveTextContent("Add a little more detail");
  expect(within(updates()).queryByText(/No changes to suggest/)).not.toBeInTheDocument();
});

it("keeps the note's text when saving it fails, and Retry saves it", async () => {
  const { created, release } = serveNotes();
  server.use(http.post("/api/notes", () => failure(502, "Something went wrong. Please try again."), { once: true }));
  const { user } = await openWorkspace();
  await user.type(noteBox(), statsNote.body);
  await user.click(suggestButton());

  expect(await within(updates()).findByRole("alert")).toHaveTextContent("Something went wrong. Please try again.");
  expect(noteBox()).toHaveValue(statsNote.body);
  expect(created).toEqual([]);
  await user.click(within(updates()).getByRole("button", { name: "Retry" }));
  release();
  expect(await within(await openedReview()).findByRole("heading", { name: "Add a course" })).toBeInTheDocument();
  expect(created).toEqual([{ category: "project", body: statsNote.body }]);
});

it("leaves the note waiting when the AI fails, with its error and Try again", async () => {
  const { generated, release } = serveNotes();
  server.use(
    http.post("/api/notes/:id/suggestions", () => failure(502, "The AI couldn't answer right now. Please try again."), {
      once: true,
    })
  );
  const { user } = await openWorkspace();
  await user.type(noteBox(), statsNote.body);
  await user.click(suggestButton());

  const waiting = await within(updates()).findByRole("region", { name: "Waiting for suggestions" });
  expect(await within(waiting).findByRole("alert")).toHaveTextContent(
    "The AI couldn't answer right now. Please try again."
  );
  expect(within(waiting).getByText(statsNote.body)).toBeInTheDocument();
  expect(noteBox()).toHaveValue("");
  expect(suggestButton()).toBeEnabled();

  await user.click(within(waiting).getByRole("button", { name: "Try again" }));
  expect(within(waiting).queryByRole("alert")).not.toBeInTheDocument();
  release();
  expect(await within(await openedReview()).findByRole("heading", { name: "Add a course" })).toBeInTheDocument();
  expect(generated).toEqual([statsNote.id]);
});

it("lists notes left waiting earlier, and reads one at a time", async () => {
  const { generated, release } = serveNotes({
    review: { ...emptyReview, waitingNotes: [olderNote, statsNote] },
  });
  const { user } = await openWorkspace();
  const waiting = await within(updates()).findByRole("region", { name: "Waiting for suggestions" });
  const [older, stats] = within(waiting).getAllByRole("listitem");
  expect(older).toHaveTextContent(olderNote.body);
  expect(older).toHaveTextContent(/Work note · today at/);
  expect(stats).toHaveTextContent(/Course note · today at/);

  await user.click(within(stats).getByRole("button", { name: "Get suggestions" }));
  expect(await within(stats).findByRole("status")).toHaveTextContent("Reading your note…");
  expect(within(older).getByRole("button", { name: "Get suggestions" })).toBeDisabled();
  expect(suggestButton()).toBeDisabled();
  await user.type(noteBox(), "More news");
  expect(noteBox()).toHaveValue("");

  release();
  expect(await within(await openedReview()).findByRole("heading", { name: "Add a course" })).toBeInTheDocument();
  expect(generated).toEqual([statsNote.id]);
  expect(within(older).getByRole("button", { name: "Get suggestions" })).toBeEnabled();
});

it("adds new suggestions to a review that's already open, without leaving the one being edited", async () => {
  const { release } = serveNotes();
  const { user } = await openWorkspace();
  await user.type(noteBox(), statsNote.body);
  await user.click(suggestButton());
  await within(updates()).findByText("Reading your note… this takes a few seconds.");

  await user.click(within(updates()).getByRole("button", { name: "Review 1" }));
  const review = await openedReview();
  await user.click(within(review).getByRole("button", { name: "Edit" }));
  await user.type(within(review).getByRole("textbox", { name: "Your version" }), " Mine.");
  vi.mocked(HTMLDialogElement.prototype.showModal).mockClear();

  release();
  expect(await within(review).findByText("In this review · 3")).toBeInTheDocument();
  expect(within(review).getByRole("textbox", { name: "Your version" })).toHaveValue(
    `${johnsSuggestion.proposedValue} Mine.`
  );
  expect(within(review).getByRole("button", { current: true })).toHaveTextContent("Clarify your contribution");
  expect(HTMLDialogElement.prototype.showModal).not.toHaveBeenCalled();
});

it("says when the review couldn't reload after new suggestions, and Retry shows them", async () => {
  const { release } = serveNotes();
  const { user } = await openWorkspace();
  await user.type(noteBox(), statsNote.body);
  await user.click(suggestButton());
  await within(updates()).findByText("Reading your note… this takes a few seconds.");

  server.use(http.get("/api/review", () => failure(503, "Try again soon."), { once: true }));
  release();
  const review = await openedReview();
  expect(await within(review).findByRole("alert")).toHaveTextContent("Try again soon.");
  await user.click(within(review).getByRole("button", { name: "Retry" }));
  expect(await within(review).findByRole("heading", { name: "Add a course" })).toBeInTheDocument();
  expect(within(review).queryByRole("alert")).not.toBeInTheDocument();
});
