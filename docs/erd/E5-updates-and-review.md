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
- While it runs, the button shows a spinner, the text can't change, and a line says "Reading
  your note… this takes a few seconds."
- The kind (Project, Course, Work, Other) uses SegmentedControl. Project is the default, as in
  the design.
- The text box's hint asks for what makes good suggestions: what was built, the tools, and
  the part that was theirs.

**What happens when it finishes:**

| Outcome | What the person sees |
| --- | --- |
| Suggestions came back | The text clears and the review opens at the first new suggestion |
| Nothing passed the server's checks | The text clears, with "No changes to suggest from that note. Try naming what you built and the tools you used." |
| Saving failed | The text stays, with the error and Retry |
| The AI failed | The note is already saved, so it moves to "Waiting for suggestions", with the error and Try again |

**Notes waiting for suggestions** (`waitingNotes`) are listed under the composer: the start
of the note, when it was written, and Try again. This covers a failed AI call now and notes
left from an earlier session. A failure shows on its note, not in a second place.

**One AI request at a time.** While suggestions are being generated, "Suggest updates" and
every Try again wait, like comparing and searching in E6. Each call costs money and counts
against the hourly limit.

**The review dialog lives in the app shell.** The header's "Review" and the panel's "Review
N →" both open it, and so does a generation that returns suggestions.
- The shell passes the page a function that opens the review, through React Router's outlet
  context. There's no route, no address change, and no new slice.
- "Review N →" shows in the panel only when something is waiting. The header's button always
  opens the dialog, which says when nothing is waiting.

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
- **The order:** the server's, oldest first. After a decision the next entry is selected; the
  decided one leaves the list as soon as the review reloads.
- **When nothing's left:** "You're all caught up" and "Back to workspace".
- **A failed decision** shows the server's message above the actions, such as "That part of
  your resume changed after the suggestion was made…". Accepting refreshes the resume either
  way, and Dismiss is the way out.

**Follow-up questions (NOTE.2)** appear in the same list after the suggestions, as "Add a
little more detail · {kind} · Follow-up question".
- The right column shows the question, an answer box, "Skip question", and "Answer & suggest".
- Answering saves the answer as a new note of the same kind, then generates suggestions from
  it, which join the list and are selected. A failed generation leaves the answer waiting in
  the panel, like any note.
- Until NOTE.2, the panel keeps the line "1 question to answer".

**Phones:** the dialog's columns stack; nothing scrolls sideways at 375px.

## Tickets

| Ticket | Deliverable |
| --- | --- |
| **NOTE.1** | The note composer, notes waiting for suggestions, and the review dialog for suggestions (accept, edit, dismiss), opened from the panel and the header |
| **NOTE.2** | Follow-up questions in the review: answer and skip |

### NOTE.1 The composer and the review

- [ ] `components/ui/TextArea.tsx`, like TextField (a label, a hint, an error); E4 can reuse it.
- [ ] `components/ui/Dialog.tsx`: a wide size, and a body without padding, for two columns.
- [ ] Helpers in `utils/format.ts`:
  - each note kind's words ("Project note");
  - each change's words ("Rewrite a bullet", "Add a bullet", "Update the context", "Add a
    skill", "Add a course");
  - where a suggestion goes in the resume, reusing the analyzer's item names and field labels;
  - the current and suggested text of each kind of change.
- [ ] `hooks/useNoteComposer.ts`: the draft, its kind, and its check; saving then generating;
      generating for a waiting note; one request at a time.
- [ ] `hooks/useReview.ts`: the dialog, the selected entry, and accept, edit, and dismiss.
- [ ] Updates panel (design 02): "Review N →", the composer, "Waiting for suggestions", and the
      outcomes above.
- [ ] Review dialog (design 03), in the app shell; the header's "Review N" becomes a button that
      opens it.
- [ ] Tests:
  - unit: where a suggestion goes, for each kind of change and for an item that's gone;
  - `notes.test.tsx`: save then generate, with held responses for the moments between; the
    review opening at the new suggestion; nothing came back; a failed save keeps the text; a
    failed generation moves the note to the waiting list; Try again; one request at a time;
  - `review.test.tsx`: opening from the panel and the header; selecting an entry; accept,
    edit, and dismiss with their exact request bodies; the toast and the next entry; a 409's
    message; all caught up; loading and a failed load.
- [ ] Broken on purpose for each non-trivial rule, with a harmless change as a control.
- [ ] Checked in headless Chrome with sample data, at 1600px and 375px.
- [ ] Checked by hand, as Jane or Alex: it calls OpenAI and changes the resume, so John's demo
      data stays as seeded.

### NOTE.2 Follow-up questions

- [ ] Questions in the review list, after the suggestions.
- [ ] Answer: save the answer, then generate from it; the new suggestions are selected.
- [ ] Skip: the question leaves the list.
- [ ] Tests, and checked by hand as Jane or Alex.

## Later

- **For E4's editor:** save before the review opens, so accepting doesn't overwrite unsaved
  typing (E2's rule), and reload when a suggestion is accepted (the `Resume` tag does this).
- **The "1 suggestion" chip** on a resume field (design 02) comes with the editor.

## Decisions log

- **One click:** "Suggest updates" saves the note, then generates.
- **Waiting notes:** a failed generation shows on its note in the waiting list, with Try again.
- **One AI request at a time** across the composer and Try again.
- **Dialog:** in the app shell, opened through the outlet context; no route.
- **Wording:** "No new numbers or names added", which is what the server checks.
