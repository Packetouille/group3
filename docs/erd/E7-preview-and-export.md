# E7: Preview and export

**Status:** approved; in progress (PREV.1–PREV.3 built, not yet merged). Updated for one page, with notes for the developer.\
**Repo:** `group3`, the `client/` workspace; one branch per ticket.\
**Scope:** seeing the resume formatted, and saving it as a one-page PDF:
- the preview dialog (design 05), opened from "Preview resume →" and "Export resume";
- the Classic and Modern templates;
- fitting the resume on one US Letter page;
- downloading a PDF through the browser's print window.\
**Not in scope:**
- server or API changes: E2 decided export needs no endpoint, since the client prints the
  resume from `GET /api/resume`;
- editing the resume, which is E4;
- the demo rehearsal, which E3 grouped with export; it becomes its own short checklist later.\
**Tickets:** PREV.1–PREV.3 below; planning IDs, not existing GitHub issues.

## Goal

From the workspace, a person sees their saved resume as it will look on paper, picks Classic
or Modern, and saves it as a one-page PDF they can send or upload. The PDF is real text, so
employers' screening software can read it, and only approved changes are in it.

## Where we start

- **Data:** `useGetResumeQuery` returns the saved resume (`document`, `version`, `savedAt`).
  Pending suggestions aren't part of the document, so they can't reach the preview or the PDF.
- **Earlier decisions:**
  - E1: export uses the browser's print window, with Classic and Modern print styles, and never
    includes pending suggestions;
  - E2: no endpoint.
- **Shared pieces:** Dialog (with `wide`, from E5), `useDialog`, Notice, ErrorState,
  LoadingLines, Button, `formatWhen`, and in `utils/format.ts` the section names and
  `monthRange` (from E4).
- **Where the buttons go** (design 02): "Export resume" in the page header, beside E4's "Looking
  for" button, and "Preview resume →" in the Your resume panel's footer, beside "Saved {when}".
- **Designs:** `05-resume-export` (the dialog), `02-workspace-desktop` (the two buttons).

## Decisions

**One dialog for preview and export** (design 05). "Preview resume →" and "Export resume" open
the same dialog: the formatted resume, the template choice, and **Download PDF**.
- **Header:** "Your experience, ready to share", "A clean resume. A confident next step.", and
  "Choose a template for your current resume."
- **Left:**
  - "Choose your template": Classic and Modern as cards, which are native radio buttons;
  - "Simple, readable layouts that keep the focus on your experience.";
  - "US Letter · 1 page" (see "One page" below), and "Your saved resume, as of {when}";
  - **Download PDF**, with "Opens your browser's print window. Choose Save as PDF.";
  - "Your pending suggestions are left out until you approve them."
- **Right:** a white sheet with the resume in the chosen template.
- **States:** loading; a failed load with Retry; an empty resume ("Your resume is empty. Add
  your details in Your resume first."); and too long for one page (below). Download PDF waits
  in all four.
- **E4's autosave:** the dialog waits for a save that's running ("Saving your resume…"), so the
  preview shows what's on screen (`selectSavingResume` in `resumeApi.ts`).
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
  2027", from `monthRange`, which reads the text, so no time zone moves a month.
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

**One page.** Every PDF is a single US Letter page. Employers and screening software expect one
page from an early-career resume, and a second page often goes unread.
- **The sheet is drawn at true size:** 8.5 × 11 inches with half-inch margins, so the preview
  measures what will print. The dialog shows it scaled down to fit.
- **A long resume tightens itself:** the template's type and spacing step down together (body
  text from 10.5pt to no smaller than 9pt) until the content fits the page's 10 inches. Both
  templates size their text and spacing from one CSS variable, so one number tightens them.
- **Still too long at the smallest size:** the preview marks where the page ends, the left side
  says "Your resume runs past one page. Shorten a few bullets or remove an older entry in Your
  resume, then come back.", and Download PDF waits.
- **Measuring:** a hook (`useOnePage`) measures the sheet after it renders, in
  `useLayoutEffect` so people don't see it shrink, and again when the resume or the template
  changes and once the fonts have loaded (`document.fonts.ready`), since a late font changes the
  height.
- **The print copy** uses the size the preview settled on, so the PDF matches the preview and
  never spills onto a second page.

**The PDF comes from the browser's print window** (E1).
- **Why:** the PDF has selectable text, links work, the file is small, and nothing new is
  installed. Rejected: image-based PDF libraries (screening software can't read them),
  `react-pdf` (a large dependency and a second copy of the layout), and making PDFs on the
  server (too heavy for this).
- **Only the resume prints:** a copy of the sheet sits outside the app (a portal on `<body>`),
  and print styles hide everything else, including the open dialog.
- **US Letter,** with no date or `localhost` address in the margins. The page margins are zero,
  so the browser leaves its header and footer off; the half-inch spacing is inside the sheet.
  Checked in Chrome; if a browser still adds them, the hint tells people to turn off "Headers
  and footers".
- **The file name** is the resume's name ("Alex Rivera Resume"). The page title changes while
  the print window is open, and the browser suggests it.

## Tickets

| Ticket | Deliverable |
| --- | --- |
| **PREV.1** | The preview dialog: the formatted resume, the two templates, its states, and the two buttons that open it |
| **PREV.2** | One page: the true-size sheet, tightening a long resume, and the notice when it still doesn't fit |
| **PREV.3** | Download PDF: printing only the resume, one US Letter page, clean margins, and the file name |

### PREV.1 The preview

- [x] A month range in `utils/format.ts` ("Aug – Sep 2026", "Present", "Expected"):
      `monthRange`, built for E4's RES.2 rows.
- [x] A link's short text in `utils/format.ts` (`linkText`), and `printedResume`, which leaves blanks out.
- [x] `components/features/Export/ResumeSheet.tsx`: a resume document in a template.
- [x] The dialog (design 05), its states, and "Export resume" and "Preview resume →". Download PDF
      and "US Letter · 1 page" come with PREV.3 and PREV.2, when they're true.
- [x] Tests:
  - unit: link text and leaving blanks out (`monthRange` already has its tests);
  - integration: opening from both buttons; the order, with blanks left out; switching
    templates; loading, a failed load, and an empty resume.
- [ ] Checked in headless Chrome at 1600px and 375px, and by hand on the test account.

### PREV.2 One page

- [x] The true-size sheet, the scale variable both templates read, and `hooks/useOnePage.ts`:
      measure, step down, stop at the smallest size.
      - Body text steps down by 0.25pt (10.5pt to 9pt). Every other size in `ResumeSheet` is a
        multiple of `--pt`, which is 1pt at 10.5pt.
      - The page is scaled to fit both the width and the height of the dialog's preview area, so
        the whole page shows without scrolling. A `ResizeObserver` measures again when the dialog
        opens or the window resizes.
- [x] The page-end mark ("Page 1 ends here") and the "runs past one page" notice. Download PDF
      waiting comes with PREV.3, which adds the button.
- [x] Tests: jsdom has no layout, so tests set the sheet's measured height (stub `scrollHeight`)
      to check each step, the smallest size, the notice, and a resume that fits at once; and
      measuring again when the template changes.
- [ ] Checked in Chrome: a long test resume prints to exactly one page (headless Chrome's
      `Page.printToPDF`, counting the PDF's pages), and a too-long one shows the notice.

### PREV.3 Download PDF

- [x] The print copy, the print styles, `@page` (US Letter, no margins), the file name, and the
      button with its hint. Download PDF waits while the resume loads, fails, is empty, is saving,
      or runs past one page.
      - The title goes back on `afterprint`, since only some browsers pause on `print()`.
      - Printing hides the dialog, which made the preview measure as empty and reset its size.
        `useOnePage` now skips measuring while the page is hidden (`checkVisibility`), so the
        print copy keeps the preview's size.
- [x] Tests: Download calls the browser's print with the file name set, then restores the
      title; the print copy uses the chosen template and the preview's size, and keeps it while
      printing hides the preview.
- [x] Checked in Chrome by printing to PDF (headless `--print-to-pdf`): one page, 612 × 792 pt,
      a working link, and, from a print-media screenshot, only the resume, with no header or footer.
      A resume that shrinks prints at the preview's smaller size.
- [ ] By hand: a PDF in each template from the test account.

## Later

- **The demo rehearsal** (E3's other half of E7): re-seed John and Jane, a runbook for the app
  rather than Postman, and a dry run.
- **Remembering the template** on the account, if people ask.
- **Suggesting shorter bullets** for a resume that runs past one page. The AI never shortens the
  PDF on its own: that would put unapproved text in it. Instead, the "runs past one page" notice
  offers **Suggest shorter bullets**, which asks the AI for tighter rewrites of the longest
  bullets. They arrive as ordinary `replace_bullet` suggestions in E5's review, with the same
  checks (no new numbers or names, and each one shorter than the bullet it replaces), and the
  person accepts or dismisses each. This is server work (an endpoint, a prompt and its checks,
  the API reference, Postman, and server tests), so it's its own ticket after PREV.3.

## Notes for the developer

- **The rule that matters most:** every export is one US Letter page. Build the true-size sheet
  first and check the page count early, before polishing the templates.
- **Before you start:** read `CLAUDE.md` at the top of the repo, especially "Before you say
  done", "Where code goes", and "Non-negotiables". Run `npm run dev` and sign in with your own
  test account, not Alex's: Alex is the demo account.
- **One ticket, one branch, one PR:** PREV.1, then PREV.2, then PREV.3, each small enough to
  review in one sitting.
- **Where things go:**
  - `components/features/Export/ResumeSheet.tsx`: markup only, from a `ResumeDocument` and a
    template;
  - `components/features/Export/ExportDialog.tsx`: the dialog;
  - `hooks/useOnePage.ts` and a print hook: the logic, since components stay mostly markup;
  - small helpers in `utils/format.ts`, beside `monthRange`.
- **Reuse before writing:** `Dialog` with `wide`, `useDialog`, `Notice`, `ErrorState`,
  `LoadingLines`, `Button`, `monthRange`, and `sectionText`. `ReviewDialog.tsx` is a wide
  two-column dialog to copy from, and `ResumeItems.tsx` reads each section of the resume.
- **Page size in CSS:** `in` and `pt` units are real sizes in print and in the browser
  (1in = 96px, 1pt = 1/72in), so a sheet styled `8.5in × 11in` is the printed page. Tailwind
  takes them as arbitrary values (`w-[8.5in]`) and has a `print:` variant for print-only styles.
  Measure only after `document.fonts.ready`: a font that loads late changes the height.
- **A long resume to test with:** add projects and bullets to your test account until it runs
  past a page, and keep one that just fits; those two are the cases that matter.
- **Ask first before** adding a package, changing anything in `server/`, or running anything
  against the shared "Group 3" database.
- **Tests:** follow `tests/integration/resumeItems.test.tsx`: MSW answers the API, and Testing
  Library finds things by their label and role. jsdom can't print or measure layout, so stub
  `window.print` and the sheet's height, and check the real page in Chrome.
- **Before opening a PR:** `npm test`, `npm run typecheck -w client`, `npm run lint -w client`,
  and `npm run build -w client` all pass.
- **Wording:** text people see stays neutral; never "student".
