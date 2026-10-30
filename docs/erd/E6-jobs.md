# E6: Jobs

**Status:** done: JOB.1 (#27) and JOB.2. Better search results are a later server ticket (see "Later").\
**Repo:** `group3`, the `client/` workspace; one branch per ticket.\
**Scope:** the jobs half of the workspace:
- picking one of the openings and comparing it with the resume;
- the resume analyzer panel and the full comparison dialog;
- running a new job search with filters.\
**Not in scope:**
- server or API changes: E2 built every endpoint this epic uses;
- the "Looking for" preferences (E4);
- "Add relevant experience", which needs E5's note composer.\
**Tickets:** JOB.1–JOB.2 below; planning IDs, not existing GitHub issues.

## Goal

From the workspace, a person picks one of their openings and sees how their resume compares
with it: which of the posting's requirements the resume shows and where, and what's missing or
unclear. They can open the full comparison, compare again after the resume changes, and run a
new search with their own filters. JOB.1 is step 5 of the November 3 demo; JOB.2 is for
December 1.

## Where we start

- **Hooks (UI.2):** `useGetJobsQuery`, `useGetJobQuery`, `useCompareJobMutation`, and
  `useSearchJobsMutation`, with their types in `store/api/jobsApi.ts`.
- **Cache tags:** these already refresh what this epic shows. No tag changes are needed.

  | Change | Refreshes |
  | --- | --- |
  | `compareJob` | that job and the list |
  | `searchJobs` | the list |
  | saving the resume or accepting a suggestion | both, so the "out of date" flags update on their own |

- **Panels (UI.5):**
  - The openings panel lists the latest search's jobs, with fit badges, "Resume changed
    since", and the employer link.
  - The analyzer panel is a placeholder ("Pick a job to compare").
- **Shared pieces:**
  - components: Panel (`titleBadge`, `action`), Badge, Button (`busy`), IconButton,
    EmptyState, ErrorState, LoadingLines, and TextField;
  - hooks and helpers: `usePopoverUnder`, plus `fitBadge`, `formatWhen`, and `jobWhere` in
    `utils/format.ts`.
- **Demo data:**
  - John's three seeded jobs each have a comparison saved against his current resume version:
    Acme Health is a good fit, Northwind partial, and Brightline good.
  - Comparing any of them returns the saved result at once, with no OpenAI call and nothing
    counted against the hourly limit.
  - Jane has no jobs.
- **Designs:**
  - `02-workspace-desktop`: the openings and analyzer panels;
  - `04-job-comparison`: the dialog;
  - `07-workspace-mobile`: the same panels, stacked.

## Decisions

**Picking a job compares it.** A card's "Compare resume →" selects the job and calls
`POST /api/jobs/:id/comparison`, in one click.
- **Already compared:** when the saved comparison used the current resume, the server returns
  it at once (200). There's no OpenAI call and nothing counts against the limit.
- **Not compared, or the resume changed since:** the server calls OpenAI (201), which can take
  up to a minute.
- So looking at a compared job costs nothing, and "compare" always means against the resume
  as it is now.

**The selected job is in the address.** `/workspace?job=<id>`, set with `replace` so Back
doesn't step through every pick.
- A refresh keeps the job.
- Nothing is selected at first, so the demo shows the click.
- Only a UUID counts, checked the way the server's `z.uuid()` checks it. Anything else in the
  address (a mangled link, or `..%2Fme`, which would otherwise reach another endpoint) is the
  same as none picked, with no request.
- A job that isn't found shows "Pick a job to compare", not an error. This covers an old link,
  and another account's job when an expired session's redirect brings the address back.
- **Log out starts fresh.** It marks the auth state as logged out on purpose, so
  `ProtectedRoute`'s redirect keeps only the page (`/?redirect=/workspace`), not details like
  the selected job. An expired session still keeps the whole address, as UI.4 decided.
- A new search (JOB.2) clears the selection.

**Loading the selected job.** `useGetJobQuery(requestedId ?? skipToken)`, where `requestedId` is
the address's job ID when it's a UUID. It reads `currentData`, so a newly picked job never shows
the previous job's comparison. This follows E3's "Using the hooks".

**One comparing state for both panels.**
- The workspace page calls `useJobAnalysis` once and passes it to both panels, so there's one
  compare request at a time and it knows which job it's for. RTK Query's `fixedCacheKey` would
  share the state too, but it hides each request's job from the hook.
- So the analyzer shows "Comparing…" for a comparison started from a card.
- Every Compare button, in the cards and the analyzer, is disabled while one runs, and
  `compare()` ignores a second call.
- A finished comparison reaches the page with the job's refetch, so while the job's old data
  is still showing, the analyzer keeps saying "Comparing…" rather than flashing it. A job
  with no data yet shows its loading lines instead.

**The analyzer comes into view after Compare.** If it's off screen, it scrolls into view
(`scrollIntoView({ block: "nearest" })`). On a phone it sits below the openings, and on a short
laptop screen it can be below the fold.

**Errors show where the person is looking.**
- **A failed comparison** shows the server's message in the analyzer, with Retry, until the
  next try. A comparison can take up to a minute while the person watches the analyzer, and a
  toast could disappear before they look. When there's an older comparison, the message takes
  the place of the "changed since" note above it, so the old result stays readable. The
  messages:
  - "Too many requests. Please try again later." (429);
  - "The AI couldn't answer right now. Please try again." (502);
  - "AI is not configured" (503).
- **A failed load of the selected job** shows an inline error with Retry, like the other panels.
  When a refresh fails after the job has loaded, for example right after comparing, the
  message and Retry go above the kept comparison, or replace "Not compared yet" for a first
  comparison. Otherwise the comparison would look as if nothing happened.
- **Notices show the request's reference** with the message, like ErrorState, so a failure can
  be traced in the server's logs.
- **A failed search (JOB.2)** shows its message and reference in the openings panel, above the
  list, which stays, with Retry for the same filters: "The job boards couldn't be reached.
  Please try again." (502) or the 429.
- **This narrows E3's rule** that mutations show a toast. A slow action that a panel waits on
  shows its error in that panel; toasts stay for quick actions.

**The comparison dialog has no route.** E3 left this to the epic.
- **Opening and closing:** "See full comparison" opens it, and a refresh closes it.
- **Native `<dialog>` with `showModal()`:** focus starts on the dialog itself (so no ring
  lands on the X after a click), stays inside, Escape closes it, and focus returns to "See full
  comparison" when it closes. Where the browser supports `closedby="any"`,
  a click outside closes it too; the X button works everywhere.
- **Around it:** the page behind doesn't scroll while it's open, and it fades in unless the
  device asks for reduced motion.
- **No request on open:** the dialog renders from the analyzer's data.
- **Shared:** `components/ui/Dialog.tsx` and `hooks/useDialog.ts` are built here, and E5's
  review dialog reuses them.
- **Testing:** jsdom has no `showModal()`, so tests stub it, and the real behavior is checked
  in Chrome.

**Evidence is labeled from the compared resume** (`resumeSnapshot`), not the current one, so
the labels stay right after the resume changes.
- **The label:** the section and the item, then the field for a list field like a project's
  technologies, or the quoted words for a bullet:
  - Projects → Campus Inventory Tracker → Technologies
  - Skills → Git
  - Education → B.S. Computer Science
  - Experience → IT Help Desk Assistant, Towson University → “Resolved…”
  - Contact → Location
- **Item names:**
  - a project's name;
  - an experience's title and organization;
  - an education's degree and major, or else its school;
  - a skill's or course's name.
- **Fields shown:** technologies, context, location, and the start and end dates. The others are
  part of the item's name (a project's name, an experience's title and organization, an
  education's degree and major), or are left out (an education's school when it has a degree
  or major, and links).
- **Each place once:** two pieces of evidence can read the same, like an education's degree and
  major, or two entries of one technologies list, so identical labels are listed once
  (`evidencePaths`). Found with a real comparison in JOB.2's hand check.
- **Edge cases:** an item missing from the copy shows the section alone (the server checks
  that items exist, so this shouldn't happen). A requirement has up to three pieces of
  evidence, one per line.

**Requirements are listed by kind:** demonstrated, then missing, then unverified, as in the
designs, keeping the AI's order within each kind.

**Two small additions beyond the designs.** Each is a line or two, and both can be dropped.
- **The AI's one-sentence summary,** under the fit in the dialog, when there is one. The server
  clears it when it lowers the fit.
- **The posting's own words** for missing and unclear requirements, for example "The posting
  says: “Experience with automated testing.”" People can then use the same term when it's
  true, since the scanners employers use mostly search for the posting's terms.

**Search filters (JOB.2).**
- **The controls:**
  - the role level is a native `<select>`, the Select component E3 planned;
  - location and "Include remote jobs" go in a popover under the location chip, lined up with
    its left edge (`usePopoverUnder("left")`), with a Search button; Enter sends it, and
    Escape or a click outside closes it without searching. It starts from the current filters
    each time it opens, and an empty location asks for a place.
- **Starting values:** the latest search's filters. Before the first search, they come from
  the profile (its level and remote preference), with "US" as the location, the server's
  default. The filters aren't copied into local state: they're the latest search's, or, while
  a search runs or after it fails, the ones asked for (the mutation's `originalArgs`).
- **A filter searches as soon as it's chosen** (changed from "only the refresh button
  searches", which would leave people changing a filter and seeing nothing happen). The role
  level searches on change; the location on the popover's Search. The refresh button ("Search
  again") runs the same filters again, and a new account's "No openings yet" gets "Find
  openings".
- **While a search runs:** "Searching job boards… This can take a few seconds." The list
  stays, dimmed and `inert`, and the filters wait, so changes can't pile up searches (each one
  downloads every board and counts against the hourly limit of 20). As with comparing, it
  keeps saying so until the new list has loaded.
- **Searching and comparing wait for each other:** the filters wait while a comparison runs,
  and the analyzer's buttons wait while a search runs.
- **A known cost of searching on change:** on Windows, the arrow keys change a closed select's
  value, so the first press searches (and the select waits). Opening the select first, or
  using the mouse, picks without searching in between.
- **After a search:** the list, its count, and "Searched …" update, and the picked job is
  cleared, since it's usually no longer in the list.

**Keep John's demo jobs.**
- A search as John replaces his seeded jobs in the list with live postings, and comparing those
  calls OpenAI.
- Hand checks that search, or that change a resume, use Jane, never John.
- If John's jobs change anyway, re-seed John, with the maintainer's OK.

**Mobile, where it's cheap.**
- The panels already stack.
- The dialog fits the screen's width, and its body scrolls.
- The filters wrap.
- Nothing scrolls sideways at 375px.

## Tickets

| Ticket | Deliverable | Needed by |
| --- | --- | --- |
| **JOB.1** | The resume analyzer: pick and compare a job, the analyzer panel, and the comparison dialog | November 3 demo, step 5 |
| **JOB.2** | Job search with filters | December 1 |

### JOB.1 The resume analyzer

- [x] `hooks/useJobAnalysis.ts`, called once by `WorkspacePage`:
  - the selected job from `?job=`, and its query;
  - the compare mutation, and its error when it was for the selected job;
  - `compare(jobId)`: select the job, bring the analyzer into view, and compare it;
  - a 404 for the selected job counts as nothing selected.
- [x] Helpers in `utils/format.ts`:
  - each assessment's label and badge tone: Demonstrated is `good`, Missing is `bad`, and
    Unverified is `warn`;
  - `evidencePath(evidence, snapshot)`.
- [x] `components/ui/Dialog.tsx` (a title that names the dialog, an X button, and a scrolling
      body) and `hooks/useDialog.ts`.
- [x] Openings panel (design 02):
  - each card gets "Compare resume →", disabled while a comparison runs;
  - the selected card is outlined and says "Selected for analysis ✓" instead.
- [x] Analyzer panel (design 02):
  - **nothing selected:** "Pick a job to compare", as now;
  - **loading the job:** loading lines. A failed load shows an error with Retry;
  - **comparing:** "Comparing your resume with this job", noting that it can take up to a
    minute;
  - **the result:**
    - the description "Your resume → {title} · {company}", and a "Selected job" badge;
    - the counts ("4 demonstrated · 1 missing · 1 unverified") and a bar with one segment per
      requirement;
    - one row per kind, listing its requirements' names, with the kind's badge;
    - "Based on resume saved {when}", and "See full comparison →";
  - **out of date:** "Your resume changed since this comparison", with Compare again;
  - **a failed comparison:** the server's message with Retry, above the older comparison if
    there is one;
  - **a failed refresh** after the job has loaded: its message with Retry, above the kept
    comparison, or in place of "Not compared yet";
  - **never compared** (a first comparison failed, then the page was refreshed): Compare.
- [x] Comparison dialog (design 04):
  - **header:**
    - "Resume ⇔ Job comparison";
    - the job title;
    - "{company} · {location} · {workplace}", plus "Fictional demo listing" for a demo job;
    - the X button;
  - **the fit:** "Potential match · {fit}", "Resume changed since" when out of date, and
    "Based on resume saved {when}". The summary goes below, when there is one;
  - **one row per requirement:**
    - its icon, its name, and its badge, which shares the name's line so the details below
      get the full width on a phone;
    - for a demonstrated requirement, the evidence labels;
    - otherwise, the explanation and the posting's words;
  - **after the requirements:**
    - "View employer posting ↗", which opens in a new tab;
    - "A potential match is not an eligibility guarantee. Check the original posting for
      current requirements and availability.";
  - **the footer bar:** the source and when the job was searched, and "Demo content" for a
    demo job.
- [x] Tests:
  - comparing from a card sends that job's request, puts `?job=` in the address, marks the
    card, brings the analyzer into view, and shows the counts and rows;
  - opening `/workspace?job=…` shows that job's saved comparison with no compare request;
  - out of date shows the note and Compare again; never compared shows Compare;
  - while comparing, the analyzer says so, and every Compare button waits, including the
    analyzer's own Compare again and Compare for another job opened from a link;
  - after Compare again, "Comparing…" stays until the refreshed comparison loads;
  - a 429, 502, or 503 shows the server's message in the analyzer with Retry, above the
    older comparison when there is one, and the message stays with its own job;
  - a failed refresh after comparing shows its message over the kept comparison, or in place
    of "Not compared yet" after a first comparison, without hanging on "Comparing…";
  - a job reloading from scratch after its comparison says it's loading, not comparing;
  - a failed comparison's notice shows the request's reference;
  - a failed load shows Retry, and an unknown job shows "Pick a job to compare";
  - a link that isn't a job ID makes no request, including one the server's `z.uuid()` would
    reject;
  - picking a job replaces the address entry;
  - opening another job never shows the previous job's comparison while the new one loads;
  - Log out leaves for `/?redirect=/workspace`, without the selected job (`appShell` and
    `authThunks` tests);
  - the dialog's contents:
    - evidence labels from the compared copy, not the current resume;
    - the summary;
    - the posting's words for missing and unclear requirements;
    - the demo labels and the employer link;
    - "See full comparison" opens the dialog (`showModal` stubbed);
  - unit tests for `evidencePath`: each section, a bullet, a list field, a missing item, and
    an item with an empty name.
- [x] Checked in headless Chrome with sample data (the API answered by the script), at
      1440px, 1920px, and 375px:
  - comparing shows its state, disables the other cards, puts the job in the address, and
    brings the analyzer into view;
  - the dialog opens as a modal with focus on the dialog itself (no ring on the X after a
    click; Tab reaches it next) and the page behind locked; Escape, the X, and a click outside
    close it, a click inside doesn't, and focus returns to "See full comparison";
  - a failed Compare again keeps the older result readable, and Retry recovers;
  - buttons, links, and the user menu show a pointer;
  - Log out lands on `/?redirect=%2Fworkspace`;
  - at 375px nothing scrolls sideways, and the dialog fits the screen with its body scrolling.
- [x] Checked by hand as John (October 29):
  - compare each of the three jobs; each comes back at once, with no OpenAI call;
  - open the dialog, and close it with the X, Escape, and a click outside;
  - a refresh keeps the selected job;
  - logging out and back in starts with nothing selected.
- [ ] Optional, as Jane (calls OpenAI), after a Postman search gives her jobs:
  - a first comparison calls OpenAI;
  - after editing her resume in Postman, the job shows "Resume changed since", and Compare
    again calls OpenAI.

### JOB.2 Job search and filters

- [x] `components/ui/Select.tsx`: a labeled native `<select>`, like TextField, with an icon and
      an optional hidden label for filters. `components/ui/Notice.tsx`: the analyzer's notice,
      moved so both panels share it.
- [x] `hooks/useJobSearch.ts`, called once by `WorkspacePage`:
  - the filters, from the latest search, or else from the profile with "US";
  - `search(changes)`, and `searching` until the new list has loaded;
  - on success it clears the selected job (`clear()` from `useJobAnalysis`); on failure its
    error shows above the list.
- [x] `hooks/useLocationFilter.ts`: the popover's draft, its check, and its placement.
- [x] Openings panel (design 02), in `features/Jobs/JobFilters.tsx`:
  - the role-level select, the location chip and popover, and "Search again";
  - "Searching job boards…", with the list dimmed and `inert`;
  - "Find openings" in the "No openings yet" state, and "No openings matched" suggests another
    location or role level, or remote jobs;
  - after a search, the list, the count, and "Searched" all update;
  - found in the hand check: a long title with a long badge ("Not enough evidence") pushed the
    badges onto their own line, so from 640px up the title wraps beside them and they stay top
    right, stacked; phones still let them wrap below. Grey (neutral) badges get a thin outline,
    since their background barely showed on a white card. A real comparison listed
    "Education → B.S. Computer Science" twice, so identical evidence labels now show once, and
    dates are labeled ("→ End date").
  - from the code review:
    - the location popover moves left rather than run off the window (`usePopoverUnder`'s
      left mode keeps it 8px inside), and its Search waits during a comparison like the rest;
    - as it opens, the location is focused and selected, ready to type over;
    - a long location truncates on its chip, and the workspace's grid columns can shrink below
      their content (`minmax(0, …)`), so a long unbroken line can't widen the page;
    - the role select sizes to its choice where `field-sizing` is supported, like the design's
      compact chip;
    - a failed reload of the list, even right after a successful search, shows its message
      with Retry above the kept list.
  - from the PR review:
    - the analyzer's Retry after a failed first comparison waits for a search, like its other
      buttons (`ErrorState` takes `retryDisabled`);
    - popovers follow their button while the page scrolls or the window resizes, replacing
      UI.3's close on resize. The location chip sits mid-page, and a popover pinned to the
      window can't be scrolled into view, so one opened near the bottom of a short window is
      reached by scrolling; closing on scroll would strand it. The user menu, in the sticky
      header, behaves the same as before;
    - kept as is: "Searching job boards…" also shows while retrying a failed reload right after
      a search, since the search's results still haven't arrived.
- [x] Tests (`jobSearch.test.tsx`, and the popover hook's left edge in `usePopoverUnder.test.tsx`):
  - the filters start from the latest search, or from the profile before the first one;
  - changing the role level searches at once with all the filters; while it runs, the list is
    inert, the filters and the analyzer's buttons wait, and the filters show the new choice;
    after it, the new jobs show and the picked job is cleared;
  - "Searching…" stays until the new list has loaded;
  - the location popover searches with its draft and closes; an empty location asks for a
    place without searching; it starts from the current filters each time it opens;
  - "Search again" runs the same filters;
  - a failure keeps the list, shows the message and the filters asked for, and Retry runs them;
  - "No openings matched", and a new account's "Find openings";
  - the filters wait while a comparison runs.
- [x] Checked by hand (October 30), as Jane and as a test account, Alex Rivera, whose stronger
      resume was saved through Postman (it isn't part of the demo seed):
  - a new account's first search came from its profile, and changing the role level searched at
    once, with real jobs whose employer links open the postings;
  - the location popover searched "Baltimore + Remote"; an empty location asked for a place;
    the filters and the refresh button show a pointer;
  - real comparisons: Jane's thin resume came back "Partial fit" and "Not enough evidence";
    Alex's came back "Good fit" (Stripe) and "Strong fit" (Affirm);
  - fixed along the way: the badges' place beside a long title, the faint grey badges, and a
    repeated evidence label (see the openings panel item above). The search's weak matches went
    to "Later".

## Later

- **"Add relevant experience"** in the dialog (design 04), once E5's note composer exists. It
  closes the dialog and moves focus to the composer.
- **The design's mobile section tabs** stay out, per E3's desktop-first decision.
- **A job or list load already running when a comparison or search finishes.**
  - **The cause:** with `invalidationBehavior: "immediately"`, RTK Query doesn't re-run a query
    that's still loading when its tag is invalidated. If that load read the job (or the list)
    before the comparison (or search) was saved, the page shows it as it was.
  - **Today:** it can't happen for a comparison, because it would need an OpenAI call to
    finish before a database read, and for a search only if something else reloads the list
    in the moments before the search finishes.
  - **Once E4's autosave can save the resume while a comparison runs:** handle it there, for
    example by refetching the job once the comparison lands, or by not loading the job while
    its comparison runs.
- **Better search results (server, its own ticket).** Found in JOB.2's hand check.
  - **Today:** the search ranks only by the profile and the filters. Its score is how much of
    the target role the title names, plus the role level, with each company's best match picked
    first (`pickBest` in `server/src/services/jobSearch.ts`). The role level comes from the title
    (and, on Lever and Ashby, the board's job type), and location and remote from the boards'
    location fields. Neither the resume nor the posting's description is used.
  - **What that shows:**
    - weak title matches fill the five slots ("Product Counsel, Data Products" for "Data
      analysis", because of "Data");
    - roles that ask for experience but don't say "Senior" in the title get through ("2+ years
      of professional experience" on an entry-level search);
    - a location with few postings among the employer list's companies returns mostly remote
      jobs (Baltimore).
  - **Fixes to consider, still without AI**, so searches stay free and repeatable:
    - boost jobs whose posting text names the resume's skills;
    - drop titles that barely match the target role rather than filling every slot, and don't
      give a company a slot for a weak match;
    - treat postings that ask for several years of experience as senior;
    - and, if a location keeps coming back empty, widen the employer list.
  - **Changes with it:** E2's job search rules and the API reference's description of the
    search, with server tests on the same fixtures.

## Decisions log

- **One click:** picking a job compares it. A comparison that used the current resume comes
  back at once, with no OpenAI call.
- **Selection:** the selected job is in the address, not a slice, with none selected at first.
- **Errors:** a failed comparison or search shows in the panel waiting for it, not in a toast.
  This narrows E3's rule for slow actions. A failed load is inline, with Retry.
- **Dialog:** the comparison dialog has no route. It's a native `<dialog>`, built here and shared
  with E5.
- **Evidence:** labeled from the compared copy of the resume.
- **Search:** a filter searches as soon as it's chosen (JOB.2 changed this from "only the
  refresh button searches"); while a search runs, the list and the filters wait, so changes
  can't pile up slow, rate-limited searches.
- **Demo data:** hand checks that search or change a resume use Jane, so John's demo data stays
  as seeded.
- **Log out:** starts fresh. The redirect keeps only the page; an expired session keeps the whole
  address.
- **Pointers:** buttons and selects show a pointer (`index.css`), since Tailwind 4 leaves them
  with the default cursor.
