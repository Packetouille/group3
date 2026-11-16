# E4: Resume

**Status:** done: RES.1 (#32), RES.2 (#33), RES.3 (#34), and RES.4.\
**Repo:** `group3`, the `client/` workspace; one branch per ticket.\
**Scope:** the "Your resume" quadrant and the header's "Looking for":
- editing every section of the resume, saved automatically;
- what happens when the resume was saved somewhere else;
- editing what the person is looking for (target role, level, remote);
- marking the parts of the resume that have suggestions waiting (RES.4).\
**Not in scope:**
- server or API changes: E2 built `GET`/`PUT /api/resume` and `PATCH /api/me`;
- "Preview resume →" in the design's footer, which belongs to export (E7);
- the AI suggesting a whole new project or job (a server change; see "Later");
- E6's "Add relevant experience" link, a small separate ticket now that E5's composer exists.\
**Tickets:** RES.1–RES.4 below; planning IDs, not existing GitHub issues.

## Goal

A person sees their resume in the workspace and edits any part of it: contact details,
education, courses, skills, projects, and jobs, with their bullets. Changes save by
themselves, and the panel says when they're saved. Nothing typed is lost to an AI suggestion
or another tab saving at the same time. The header's "Looking for" can be set and changed,
which is what job search ranks by.

## Where we start

- **Hooks (UI.2):** `useGetResumeQuery` and `useSaveResumeMutation` (`store/api/resumeApi.ts`),
  and `useUpdateProfileMutation` (`profileApi.ts`).
- **Cache tags:** saving the resume refreshes `Resume`, `Jobs`, and `Job`, so compared jobs
  show "Resume changed since" on their own. Accepting a suggestion refreshes `Resume` too.
- **The save rule:** `PUT /api/resume` takes the whole document and the version it was loaded
  from. A save from an out-of-date copy is a 409 ("Your resume was saved somewhere else.
  Reload it to get the latest version."). Every save adds one to the version.
- **The document's limits** (`docs/api/api_reference.md`, "The resume document"):

  | Rule | Limit |
  | --- | --- |
  | Text fields | up to 200 characters; empty is fine |
  | Email | a valid email, or empty |
  | Phone | up to 30 characters |
  | Links and project URLs | `http(s)://`, or empty |
  | Months | `YYYY-MM`, or none |
  | Education, coursework, skills, projects, experience | up to 50 each |
  | Links | up to 5 |
  | Bullets | up to 20 per item, each up to 1,000 characters |
  | Technologies | up to 20 per project |
  | IDs | UUIDs the client creates, unique across the document |

- **The panel (UI.5):** "Your resume" shows only the name and "Saved {when}". The header's
  "Looking for" is read-only and hidden when there's no target role.
- **Shared pieces:** TextField, TextArea, Select, Button, IconButton, Notice, Badge, Dialog,
  `usePopoverUnder` (native popovers, from JOB.2), `useOpenReview` and the review's data
  (from E5), and the toast.
- **Demo data:** John's resume is seeded at version 2. Alex is the demo account, so hand checks
  use the test account (`andres@example.com`).
- **Designs:** `02-workspace-desktop` (the editor and "Looking for") and `07-workspace-mobile`.

## Decisions

**The editor works on a copy.** E3 left this to E4.
- `useResumeEditor` keeps a working copy of the document (the draft), started from the cached
  resume. Typing changes the draft; the RTK Query cache stays the server's copy.
- **Saving:** a second after typing stops, and right away when a field loses focus or a tag or
  link is added or removed. An edit that ends where it started isn't saved. One save
  runs at a time. Changes made during a save go in the next one, with the version the save
  returned; a field left during a save is saved as soon as it ends, so Accept or Compare can't
  go ahead in between.
- **The panel's status** (top right, design 02): "Unsaved changes", "Saving…", and "All changes
  saved". A failed save says "Couldn't save" with the reason and **Retry**, and keeps the
  edits. It doesn't repeat on its own: the next edit or Retry tries again. The footer says
  "Saved {when}".
- **When the resume changes elsewhere** (an accepted suggestion, or another tab after a reload)
  and the draft has nothing unsaved, the draft follows the saved resume.
- **Every save is a new version,** so a compared job shows "Resume changed since" after an edit.
  That's correct: comparing again uses the resume as it is now.

**A save from an out-of-date copy (409).** Saving stops, and a notice says the resume was
saved somewhere else, with **Load the latest**. That replaces the draft, and the notice says
unsaved edits will be lost. Two rules below keep this rare.

**Saves come first.**
- **Before the review:** clicking "Review" takes focus off the field, which saves. **Accept &
  save** also waits while a resume save is running ("Saving your resume…"), and while the editor
  holds edits it can't save yet, like a field to fix or a failed save ("Your resume has edits
  that aren't saved yet…"). This is E2's rule: an accepted suggestion must not land on top of
  unsaved typing. The editor shares that through a small slice (`resumeEditor.unsaved`).
- **Before a comparison:** clicking **Compare resume** from a field starts that field's save, and
  the comparison starts when the save ends ("Comparing…" meanwhile), so the AI compares what's
  on screen. The button isn't disabled during the save, since that would swallow the click.
- Both learn about a running save from the store (`selectSavingResume`), like
  `selectReadingNote` in E5.

**Checks before saving.** The editor applies the server's rules as people type, so a save
isn't refused.
- Lengths use `maxLength`. A bad email or link shows a message under the field, and saving
  waits until it's fixed. The status names the section ("Fix the highlighted field in Projects
  to save"), and a project with a bad link says "Fix the link" in its row.
- **Phone** gets one check of our own: the server takes any text up to 30 characters, but a
  number on a resume should be 10 to 15 digits with the usual separators ("Enter a phone number
  like (410) 555-0100."). Empty is fine. Leaving a field writes a US number the usual way,
  "(646) 280-5433", in that same save; an international number (`+44 …`) stays as typed.
- "Add" buttons stop at a list's limit, saying so.
- If the server still refuses a save (400), its message shows with Retry.

**The layout** (design 02):
- **Left:** "Your details", with Contact, Education, Coursework, Skills, Projects, and
  Experience as buttons. The open one is marked.
- **A new account** sees the editor at Contact, with empty fields, rather than an empty state.
- **Right:** the open section.
  - **Contact:** full name, email, phone, location, and up to five links (a label and a URL).
  - **Coursework and Skills:** tags, each with a remove button, and a box that adds one on Enter
    or with **Add**.
  - **Education, Projects, and Experience:** one row per item, showing its name, a detail
    (degree and major, context, or organization and location), and its dates. Each row opens its
    editor in place: a native `<details>`, one open at a time, and only the open one draws its
    fields (50 open editors would be slow). The design shows one item; this keeps that, and every
    item stays one click away. State keeps one open rather than a `name` group, since the
    browser closes a new entry inserted already open into a group with another open.
  - **Add project** (or school, or job) adds an empty one at the top and opens it. Each item has
    **Move up**, **Move down**, and **Delete**, which asks first with the browser's own confirm.
    Moving keeps focus on the button, or on the other one when it turns off at the end of the
    list, since Chrome drops focus when the row moves (`useKeepFocus`); bullets do the same.
- **An item's fields:**

  | Section | Fields |
  | --- | --- |
  | Education | School, degree, major, start, end, "In progress" (the end becomes "Expected") |
  | Projects | Name, context, start, end, "Ongoing", technologies (tags), link, "What you built" |
  | Experience | Title, organization, location, start, end, "I work here now", "What you did" |

- **Dates:** a month select and a year select. Safari and Firefox have no month input, and two
  selects work everywhere. A date is saved once it has both; half of one is saved as no date,
  and a date that arrives later (Load the latest) replaces the half.
  Checking "Ongoing" or "I work here now" hides the end date and clears it; in Education, "In
  progress" makes it the expected end. Rows read "Aug – Sep 2026", "Jan 2025 – Present", and
  "Expected May 2027" (`monthRange` in `utils/format.ts`, which E7's preview uses too).
- **Bullets:** one TextArea each, with "Be specific about your contribution and the tools you
  used." (design 02), **Add bullet**, Move up, Move down, and Remove.
- **New items and bullets** get IDs from `crypto.randomUUID()`. A new project or job starts
  with one empty bullet to fill in, and its name field has the cursor.
- **Saving:** adding, moving, or removing an item, bullet, or technology saves without the
  pause, like tags and links; typing waits for it.

**"Looking for"** (RES.3, design 02's header).
- The header's "Looking for" becomes a button. It opens a native popover with the target role
  (text), the level (a select), and "Open to remote jobs", then **Save**. Saving sends
  `PATCH /api/me` with `onboardingComplete: true` each time; the server keeps the first time.
- The role is required ("Enter a role, like Software engineering."), and the hint says what it
  does: "Openings whose titles name it come first in your next search." The form starts from
  the profile each time it opens, and a failed save keeps it open with the reason.
- Reopened during a save, or before the header has reloaded, the form keeps what's being saved,
  so a second save can't undo the first. After saving, focus goes back to the header button (a
  busy Save button loses it); a form the person closed during the save is left alone.
- **A new account** has no target role, so the header says **Add what you're looking for**.
  Today a new account can't set one without Postman, and its first job search ranks by level
  alone.
- The next job search starts from these when it has no earlier search's filters.

**Suggestions on the resume** (RES.4, design 02's "1 suggestion" chip).
- A school, project, or job with pending suggestions shows "N suggestions" in its row, which
  stays above its fields when it's open, so there's no second chip by the bullets. Any section
  with pending suggestions (Contact, Coursework, and Skills too) gets a dot in "Your details".
- Clicking the chip opens the review at the entry's first suggestion (`useOpenReview`) without
  opening or closing the row: it's a button inside the `<summary>`. It passes all of the entry's
  suggestions, and the review opens at the first still listed, so one just accepted is passed
  over while the review reloads.
- A suggestion for an entry that's no longer on the resume waits in the review without a dot.
- A row's chip goes under its name; its dates sit beside the name, or under it in a narrow
  editor, so the name isn't squeezed out.

**Phones:** the section buttons wrap above the editor, and items, fields, and bullets stack.
Nothing scrolls sideways at 375px, so design 07's sideways-scrolling section tabs become
wrapped buttons.

## Tickets

| Ticket | Deliverable |
| --- | --- |
| **RES.1** | The editor: the working copy, saving, the status, out-of-date saves, saves coming first, the checks, and the Contact, Coursework, and Skills sections |
| **RES.2** | Education, Projects, and Experience: items, dates, technologies, and bullets |
| **RES.3** | "Looking for" in the header |
| **RES.4** | Suggestion chips on the resume |

### RES.1 The editor

- [x] `hooks/useResumeEditor.ts`: the draft, saving (after a pause, on leaving a field, one at a
      time), the status, following the saved resume, the 409 notice, and the checks
      (`utils/resumeValidation.ts`: the server's email and link rules, and a phone check).
- [x] `selectSavingResume` in `resumeApi.ts`; Accept & save and Compare resume wait for it.
- [x] `components/ui/TagInput.tsx`: tags with remove buttons and a box that adds one.
- [x] Resume panel: "Your details", the status, "Saved {when}", and Contact (with links),
      Coursework, and Skills.
- [x] Tests: loading; an edit saving after the pause with the right body and version; saving
      on leaving a field; an edit during a save going in the next one; the status; a failed
      save with Retry; a 409 and Load the latest; the checks holding a save; the draft
      following an accepted suggestion; accept and compare waiting for a save.
- [x] Broken on purpose for each rule, with a harmless change as a control.
- [ ] Checked in headless Chrome at 1600px and 375px (done), and by hand on the test account.

### RES.2 Education, Projects, and Experience

- [x] `components/ui/MonthField.tsx`: a month select and a year select for a `YYYY-MM` value.
- [x] The item rows and their editors (`components/features/Resume/ResumeItems.tsx`), Add, Move
      up/down, and Delete with a confirm.
- [x] Each section's fields, "Ongoing" / "I work here now" / "In progress", technologies, and
      bullets (Add, Move, Remove); a project's link is checked like Contact's.
- [x] Tests: adding, editing, moving, and deleting items and bullets, with the saved
      document's exact shape; dates; the limits.
- [x] Broken on purpose, and checked in headless Chrome at 1600px and 375px.
- [ ] Checked by hand on the test account.

### RES.3 "Looking for"

- [x] The header button and its popover form (`useLookingFor`, `features/Profile/LookingFor.tsx`);
      "Add what you're looking for" for a new account.
- [x] Tests: the form's starting values, the `PATCH /api/me` body, a failed save, and a new
      account. Broken on purpose, and checked in headless Chrome at 1600px and 375px.
- [x] Checked by hand on the test account.

### RES.4 Suggestion chips

- [x] Chips on items with pending suggestions, dots on their sections, and opening the review
      at a suggestion (`useResumeSuggestions`).
- [x] Tests, broken on purpose, and checked in headless Chrome at 1600px and 375px.
- [x] Checked by hand on the test account.

## Later

- **The AI suggesting a new project or job.** Today it can only add to items already on the
  resume (E5's hand check: a note about a new project gives nothing until the project exists).
  Allowing `add_item` for projects and experience is a server change to the suggestion rules
  and checks.
- **E6's "Add relevant experience"** in the comparison dialog, now that E5's composer exists.
- **Undo** for a delete, and drag-and-drop ordering.
- **E6's race** of a job load already running when a comparison finishes: autosave makes saves
  more frequent, but "Compare resume" waiting for a save keeps a comparison from starting on a
  resume that's about to change.
