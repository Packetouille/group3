# E7: Preview and export

**Status:** approved; not started.\
**Repo:** `group3`, the `client/` workspace; one branch per ticket.\
**Scope:** seeing the resume formatted, and saving it as a PDF:
- the preview dialog (design 05), opened from "Preview resume →" and "Export resume";
- the Classic and Modern templates;
- downloading a PDF through the browser's print window.\
**Not in scope:**
- server or API changes: E2 decided export needs no endpoint, since the client prints the
  resume from `GET /api/resume`;
- editing the resume, which is E4;
- the demo rehearsal, which E3 grouped with export; it becomes its own short checklist later.\
**Tickets:** PREV.1–PREV.2 below; planning IDs, not existing GitHub issues.

## Goal

From the workspace, a person sees their saved resume as it will look on paper, picks Classic
or Modern, and saves it as a PDF they can send or upload. The PDF is real text, so employers'
screening software can read it, and only approved changes are in it.

## Where we start

- **Data:** `useGetResumeQuery` returns the saved resume (`document`, `version`, `savedAt`).
  Pending suggestions aren't part of the document, so they can't reach the preview or the PDF.
- **Earlier decisions:**
  - E1: export uses the browser's print window, with Classic and Modern print styles, and never
    includes pending suggestions;
  - E2: no endpoint.
- **Shared pieces:** Dialog (with `wide`, from E5), `useDialog`, Notice, ErrorState,
  LoadingLines, Button, `formatWhen`, and the section names in `utils/format.ts`.
- **Where the buttons go:** "Export resume" in the page header beside "Looking for" (design 02),
  and "Preview resume →" in the Your resume panel's footer (design 02). E4 changes both areas
  (RES.1's footer and RES.3's "Looking for"), so whichever lands second adds its button beside
  the other's work.
- **Designs:** `05-resume-export` (the dialog), `02-workspace-desktop` (the two buttons).

## Decisions

**One dialog for preview and export** (design 05). "Preview resume →" and "Export resume" open
the same dialog: the formatted resume, the template choice, and **Download PDF**.
- **Header:** "Your experience, ready to share", "A clean resume. A confident next step.", and
  "Choose a template for your current resume."
- **Left:**
  - "Choose your template": Classic and Modern as cards, which are native radio buttons;
  - "Simple, readable layouts that keep the focus on your experience.";
  - "US Letter", and "Your saved resume, as of {when}";
  - **Download PDF**, with "Opens your browser's print window. Choose Save as PDF.";
  - "Your pending suggestions are left out until you approve them."
- **Right:** a white sheet with the resume in the chosen template.
- **One change from the design:** "US Letter · 1 page" becomes "US Letter". The app can't count
  pages, but the browser's print window shows the count.
- **States:** loading; a failed load with Retry; and an empty resume ("Your resume is empty. Add
  your details in Your resume first."). Download PDF waits in all three.
- **Once E4's autosave exists,** the dialog waits for a save that's running ("Saving your
  resume…"), so the preview shows what's on screen (E4's `selectSavingResume`).
- **Phones:** the two sides stack, with the preview below.

**What the resume shows.**
- **Order:** the name and a contact line, then Education (with a "Coursework:" line), Skills,
  Projects, and Experience. That's design 05's order. The design's "Technical skills" heading
  becomes "Skills", since skills aren't always technical.
- **Each item:**

  | Section | First line | Second line | Then |
  | --- | --- | --- | --- |
  | Education | School, with dates on the right | Degree and major | — |
  | Projects | Name, with dates on the right | Technologies · context · link | Bullets |
  | Experience | Title, with dates on the right | Organization · location | Bullets |

- **Blanks are left out:** empty fields, items, bullets, and sections don't appear.
- **Dates:** "Aug – Sep 2026", "Jun 2025 – Jan 2026", "Aug 2025 – Present", and "Expected May
  2027". Months are read as UTC, or "2026-08" shows as July in US time zones.
- **Links** show as short text ("example.com/alex-rivera") and stay clickable in the PDF.

**The templates.**
- **Modern** (the design's preview, and the default): the app's Inter font, violet section
  headings with thin rules, left-aligned.
- **Classic:** a serif font, a centered name and contact line, and black small-caps headings
  with rules.
- **Both:** a single column of real text with standard headings, and no icons, tables, or
  background colors. Screening software reads them reliably, and they print right with
  "Background graphics" off.
- **The choice** stays while the page is open. It isn't saved to the account.

**The PDF comes from the browser's print window** (E1).
- **Why:** the PDF has selectable text, links work, the file is small, and nothing new is
  installed. Rejected: image-based PDF libraries (screening software can't read them),
  `react-pdf` (a large dependency and a second copy of the layout), and making PDFs on the
  server (too heavy for this).
- **Only the resume prints:** a copy of the sheet sits outside the app (a portal on `<body>`),
  and print styles hide everything else, including the open dialog.
- **US Letter,** with no date or `localhost` address in the margins. The page margins are zero,
  so the browser leaves its header and footer off; the spacing is inside the sheet and repeats
  on a second page. Checked in Chrome; if a browser still adds them, the hint tells people to
  turn off "Headers and footers".
- **The file name** is the resume's name ("Alex Rivera Resume"). The page title changes while
  the print window is open, and the browser suggests it.

## Tickets

| Ticket | Deliverable |
| --- | --- |
| **PREV.1** | The preview dialog: the formatted resume, the two templates, its states, and the two buttons that open it |
| **PREV.2** | Download PDF: printing only the resume, US Letter, clean margins, and the file name |

### PREV.1 The preview

- [x] A month range in `utils/format.ts` ("Aug – Sep 2026", "Present", "Expected"):
      `monthRange`, built for E4's RES.2 rows.
- [ ] A link's short text in `utils/format.ts`.
- [ ] `components/features/Export/ResumeSheet.tsx`: a resume document in a template.
- [ ] The dialog (design 05), its states, and "Export resume" and "Preview resume →".
- [ ] Tests:
  - unit: date ranges, including the time zone case, and link text;
  - integration: opening from both buttons; the order, with blanks left out; switching
    templates; loading, a failed load, and an empty resume.
- [ ] Checked in headless Chrome at 1600px and 375px, and by hand on the test account.

### PREV.2 Download PDF

- [ ] The print copy, the print styles, `@page` (US Letter, no margins), the file name, and the
      button with its hint.
- [ ] Tests: Download calls the browser's print with the file name set, then restores the
      title; the print copy uses the chosen template.
- [ ] Checked in Chrome by printing to PDF: only the resume, US Letter, no header or footer,
      spacing kept on a second page, and working links. Then by hand: a PDF in each template.

## Later

- **The demo rehearsal** (E3's other half of E7): re-seed John and Jane, a runbook for the app
  rather than Postman, and a dry run.
- **A preview at true page scale,** with a page count, if the natural-size preview proves
  misleading.
- **Remembering the template** on the account, if people ask.
