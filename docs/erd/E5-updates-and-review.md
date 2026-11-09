# E5: Updates and review

**Status:** approved; NOTE.1 in progress.\
**Repo:** `group3`, the `client/` workspace; one branch per ticket.\
**Scope:** the "What's new with you?" half of the workspace:
- writing a note and getting resume suggestions from it;
- notes still waiting for suggestions, with Try again;
- the review dialog: accepting, editing, and dismissing suggestions;
- follow-up questions: answering and skipping them (NOTE.2).\
**Not in scope:**
- server or API changes: E2 built every endpoint this epic uses;
- the design's "1 suggestion" chip on a resume field, which belongs to the editor (E4).\
**Tickets:** NOTE.1–NOTE.2 below; planning IDs, not existing GitHub issues.

## Goal

From the workspace, a person writes a short note about something new (a class, a project, a
job) and gets suggested changes to their resume, each one quoting the note. They review each
suggestion beside the words it came from, and accept it, accept their own wording, or dismiss
it. Nothing reaches the resume without their approval. When a note is missing details, they
can answer the AI's one follow-up question, or skip it.

## Where we start

- **Hooks (UI.2):** `useGetReviewQuery`, `useCreateNoteMutation`,
  `useGenerateSuggestionsMutation`, `useAnswerQuestionMutation`, `useSkipQuestionMutation`,
  `useAcceptSuggestionMutation`, and `useDismissSuggestionMutation`, with their types in
  `store/api/notesApi.ts` and `store/api/suggestionsApi.ts`.
- **Cache tags:** these already refresh what this epic shows. No tag changes are needed.

  | Change | Refreshes |
  | --- | --- |
  | saving a note, generating, answering, skipping, dismissing | the review |
  | accepting | the review, the resume, and the jobs (their comparisons may now be out of date) |

- **Panels (UI.5):** the updates panel lists counts only ("1 suggestion to review"). The
  header's "Review" count is text, which E3 left for this epic to make open the review.
- **Shared pieces:**
  - components: Panel (`action`), Dialog, Button (`busy`), Notice, SegmentedControl, Badge,
    ErrorState, LoadingLines, EmptyState, and the Toaster (`showToast`);
  - hooks and helpers: `useDialog`, `formatWhen`, `plural`, and the analyzer's item names and
    field labels in `utils/format.ts`.
- **What the AI can suggest** (`server/src/services/ai/suggestions.ts`): up to three changes
  per note, each one of:
  - rewriting a project or job bullet (`replace_bullet`);
  - adding a bullet to a project or job (`append_bullet`);
  - changing one text field, such as a project's context or a job's title (`set_field`);
  - adding a skill or a course (`add_item`).

  Every one is text, so every one can be accepted with the person's own wording.
- **Demo data:** John has one pending suggestion ("Clarify your contribution") and one open
  question ("Did you build this alone or with a team, and which parts were yours?"). Jane and
  Alex have none.
- **Designs:**
  - `02-workspace-desktop`: the panel;
  - `03-suggestion-review`: the dialog;
  - `07-workspace-mobile`: the same panel, stacked.

## Decisions

**One click saves the note, then asks the AI.** "Suggest updates" calls `POST /api/notes`,
then `POST /api/notes/:id/suggestions`.
- The note is saved before the AI is asked, so a failed AI call never loses what was written.
- Once saved, the text clears and the note shows under "Waiting for suggestions" with
  "Reading your note… this takes a few seconds." Until the review reloads without it, the
  button shows a spinner and the text box can't change.
- The kind (Project, Course, Work, Other) uses SegmentedControl. Project is the default, as in
  the design.
- The text box's hint asks for what makes good suggestions: what was built, the tools, and
  the part that was theirs.

**What happens when it finishes:**

| Outcome | What the person sees |
| --- | --- |
| Suggestions came back | The review opens at the first new suggestion, loading until the review reloads with it |
| Nothing passed the server's checks | "No changes to suggest from that note. Try naming what you built and the tools you used.", or, when the AI asked a question instead, "No changes to suggest yet. There's a follow-up question about your note." |
| Saving failed | The text stays, with the error and Retry |
| The AI failed | The note stays under "Waiting for suggestions", with the error and Try again |

**Notes waiting for suggestions** (`waitingNotes`) are listed under the composer: the start
of the note, its kind and when it was written, and "Get suggestions" ("Try again" after a
failure). This covers the note being read now, a failed AI call, and notes left from an
earlier session. A failure shows on its note, not in a second place.

**One AI request at a time.** While suggestions are being generated, "Suggest updates" and
every "Get suggestions" wait, like comparing and searching in E6. Each call costs money and counts
against the hourly limit.

**The review dialog lives in the app shell.** The header's "Review" and the panel's "Review
N →" both open it, and so does a generation that returns suggestions.
- The shell passes the page a function that opens the review, through React Router's outlet
  context. There's no route, no address change, and no new slice.
- "Review N →" shows in the panel only when something is waiting. The header's button always
  opens the dialog, which says when nothing is waiting.
- **N is what the dialog lists.** Until NOTE.2, that's the pending suggestions, not the
  server's `count`, which adds open questions: the hand check showed "Review 2" over "You're all
  caught up" when two notes had questions. NOTE.2 goes back to `count`.
- **Suggestions that arrive while it's open** (a generation finishing during a review) join the
  list; what's shown, and any edit in progress, stays.
- **A failed reload** shows its message and Retry above what loaded before. Without it, a
  generation whose reload failed would quietly show an older suggestion.

**The review shows one suggestion at a time** (design 03).
- **Left column:** "From your update", the source note with its kind and time ("Project note ·
  today at 2:28 PM"), "No extra experience is assumed", and "In this review · N": a numbered
  list of the title and "{section} · {kind of change}". Selecting an entry shows it.
- **Right column:**
  - where it goes: "Projects › Campus Inventory Tracker › Bullet 1", named from the current
    resume;
  - the suggestion's title;
  - **Current resume**, or "Not on your resume yet" for an addition;
  - **Suggested update**, marked "Ready for your review";
  - **Why this helps**: the rationale;
  - "Grounded in your note", with the quoted words. The design's "No metrics or outcomes
    added" becomes "No new numbers or names added", which is what the server checks.
- **Actions:** Dismiss suggestion, Edit, and Accept & save.

**Accepting, editing, and dismissing:**
- **Accept & save:** a toast ("Saved to your resume") and the next suggestion.
- **Edit:** the suggested update becomes a text box (1 to 1,000 characters) with Cancel and
  "Save my version", which sends `editedText`. Text left unchanged is a plain accept.
- **Dismiss:** the next suggestion, with no toast.
- **The order:** the server's, oldest first. After a decision the next entry is selected, and
  the decided one leaves the list at once, without waiting for the review to reload. While a
  decision is saved, the list waits too, so the next entry isn't chosen from under a pick.
- **When nothing's left:** "You're all caught up" and "Back to workspace".
- **A failed decision** shows the server's message above the actions, such as "That part of
  your resume changed after the suggestion was made…", while that suggestion is shown.
  Accepting refreshes the resume either way (RTK Query invalidates on an error response too),
  and Dismiss is the way out.

**Follow-up questions (NOTE.2)** appear in the same list after the suggestions, as "Add a
little more detail · {kind} · Follow-up question".
- The right column shows the question, an answer box, "Skip question", and "Answer & suggest".
- Answering saves the answer as a new note of the same kind, then generates suggestions from
  it, which join the list and are selected. A failed generation leaves the answer waiting in
  the panel, like any note.
- Until NOTE.2, the panel keeps the line "1 question to answer", and questions aren't counted
  in "Review N".

**Phones:** the dialog's columns stack, with the suggestion and its actions first and the
note and list after; nothing scrolls sideways at 375px. Long words, like an address in a note,
wrap instead of widening the dialog.

## Tickets

| Ticket | Deliverable |
| --- | --- |
| **NOTE.1** | The note composer, notes waiting for suggestions, and the review dialog for suggestions (accept, edit, dismiss), opened from the panel and the header |
| **NOTE.2** | Follow-up questions in the review: answer and skip |

### NOTE.1 The composer and the review

- [x] `components/ui/TextArea.tsx`, like TextField (a label, a hint, an error); E4 can reuse it.
- [x] `components/ui/Dialog.tsx`: a wide size, and a body without padding, for two columns.
      `Notice` takes no action when there's nothing to retry.
- [x] Helpers in `utils/format.ts`:
  - each note kind's words ("Project note");
  - each change's words ("Rewrite a bullet", "Add a bullet", "Update the context", "Add a
    skill", "Add a course");
  - where a suggestion goes in the resume, reusing the analyzer's item names and field labels;
  - the current and suggested text of each kind of change.
- [x] `hooks/useNoteComposer.ts`: the draft, its kind, and its check; saving then generating;
      generating for a waiting note; one request at a time, until the review reloads.
- [x] `hooks/useReview.ts`: the dialog, the selected entry, and accept, edit, and dismiss; the
      shell passes its `open` to the page (`useOpenReview`).
- [x] Updates panel (design 02): "Review N →", the composer, "Waiting for suggestions", and the
      outcomes above.
- [x] Review dialog (design 03), in the app shell; the header's "Review N" becomes a button that
      opens it.
- [x] Tests:
  - unit: where a suggestion goes, for each kind of change and for an item that's gone;
  - `notes.test.tsx`: save then generate, with held responses for the moments between; the
    review opening at the new suggestion; nothing came back; a failed save keeps the text; a
    failed generation moves the note to the waiting list; Try again; one request at a time;
  - `review.test.tsx`: opening from the panel and the header; selecting an entry; accept,
    edit, and dismiss with their exact request bodies; the toast and the next entry; a 409's
    message; all caught up; loading and a failed load; the list waiting during a decision;
  - after the code review: a generation finishing while the review is open (the edit stays) and
    a failed reload after one (its message, then Retry).
- [x] Broken on purpose, each caught by a test, with a harmless change as a control: hiding a
      decided suggestion, loading until a new one arrives, reading until the review reloads,
      one request at a time, an unchanged edit, an error shown only on its suggestion, trimming
      the note, an item that's gone, opening at the new suggestion, the next entry after a
      decision, and after the code review: leaving an open review alone, the list waiting
      during a decision, a failed reload's message, and counting only listed suggestions.
- [x] Checked in headless Chrome with sample data (the API answered by the script), at 1600px
      and 375px: the panel, saving as a course, the reading state, the review opening at the
      new suggestion, where it goes, two columns in a 1024px dialog with the page held still,
      Edit focusing the text box, accept with its toast and the next suggestion, Escape, the
      header's Review, focus on the dialog, a long address in a note wrapping (this check fails
      without the fix), and on a phone the stacked columns, the line between them, and nothing
      scrolling sideways (19 checks).
- [x] Code review: fixed a generation that finished during a review moving the selection and
      dropping an edit, entries switchable mid-decision, a failed reload showing nothing, long
      words widening the dialog, and the phone divider on the wrong edge. One race is left for
      later (below).
- [x] Checked by hand (November 9) on a test account with a sample resume saved through Postman,
      since Alex is now the demo account:
  - four notes (a project, a job, a course, another project) each gave one or two suggestions,
    quoting the note, with nothing invented; a vague note gave "No changes to suggest";
  - five accepts and one edited accept each landed where "Where it goes" said (new bullets on
    the right project or job, a skill, a course), one resume version per accept, with the edit
    saved word for word;
  - Edit, Cancel, the empty-edit message, Dismiss, all caught up, the four ways to close, the
    page held still, focus rings, and the phone layout at 375px.
  - Found along the way: an early run as John added a test note and suggestion to his demo data,
    and his openings were already replaced in E3; re-seeding John and Jane restores both.

### NOTE.2 Follow-up questions

- [ ] Questions in the review list, after the suggestions.
- [ ] Answer: save the answer, then generate from it; the new suggestions are selected.
- [ ] Skip: the question leaves the list.
- [ ] Tests, and checked by hand as Jane or Alex.

## Later

- **For E4's editor:** save before the review opens, so accepting doesn't overwrite unsaved
  typing (E2's rule), and reload when a suggestion is accepted (the `Resume` tag does this).
- **The "1 suggestion" chip** on a resume field (design 02) comes with the editor.
- **A review reload already running when a note, generation, or decision finishes.** The same
  race as E6's "Later": with `invalidationBehavior: "immediately"`, RTK Query doesn't re-run a
  query that's still loading, so the later change's reload is dropped and the earlier one may
  have read the review before it.
  - **When:** a generation finishing within a decision's reload, or two decisions faster than
    one reload. Rare by hand, since the second request has to finish before the first reload.
  - **What shows:** the count (and, for a generation, its suggestions) stays out of date until
    the next change; "Get suggestions" then returns the saved result without an OpenAI call.
  - **Fix once, for both epics:** re-invalidate a tag after the query that was loading settles
    (a few lines in the store), rather than RTK's `"delayed"`, which would also wait for every
    60-second AI call.

## Decisions log

- **One click:** "Suggest updates" saves the note, then generates.
- **Waiting notes:** a failed generation shows on its note in the waiting list, with Try again.
- **One AI request at a time** across the composer and Try again.
- **Dialog:** in the app shell, opened through the outlet context; no route.
- **Wording:** "No new numbers or names added", which is what the server checks.
- **Count:** "Review N" counts what the dialog lists; until NOTE.2, suggestions only.
