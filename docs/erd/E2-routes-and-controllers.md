# E2: Routes, controllers, and OpenAI

**Status:** done; API.1–API.8 and AI.1–AI.3 are complete.\
**Product:** name not chosen yet; "Group 3" is the placeholder.\
**Repo:** `group3`; one branch per ticket.\
**Scope:** the authenticated REST API over the E1 tables (routes, controllers, the
services they call, request schemas), the OpenAI integration behind suggestions and
resume–job comparisons, and live job search from a curated employer list, with tests.\
**Not in scope:** the React client, including Supabase sign-up and login screens.\
**Tickets:** API.1–API.8 and AI.1–AI.3 below; planning IDs, not existing GitHub issues.

## Goal

A student who is logged in through Supabase Auth can set up their profile, load and save
their resume, add notes, get AI suggestions grounded in those notes, answer or skip
follow-up questions, accept, edit, or dismiss suggestions, search for real jobs, and
compare their resume with a job, all through the API. Every endpoint checks that the data
belongs to the logged-in student, and nothing the AI returns is saved without checking it
against the student's own notes, resume, and the real posting.

## Pattern (from gastronomy-api)

The server already has gastronomy's building blocks: `createHandler`, the success/error
envelopes, `HttpException`, the `validate` middleware, request IDs, and central rate
limiting. Every endpoint follows the same chain:

```
route:      router.<verb>(path, authenticate, validate({ body / params / query }),
              createHandler((req) => context, handler))
controller: export async function <action>Handler(ctx: <Action>Context): Promise<HandlerResult<T>>
service:    business logic, ownership checks, transactions; returns plain objects
```

| Layer | File | Convention |
| --- | --- | --- |
| Route | `src/routes/<resource>Routes.ts` | `export default router`, mounted in `app.ts` at `/api/<resource>`; static paths before `/:id` |
| Controller | `src/controllers/<resource>Controller.ts` | `<Action>Context extends BaseContext` and `<action>Handler`; no `req`/`res`, no try/catch, no business logic |
| Service | `src/services/<resource>Service.ts` | Named functions taking plain arguments; return plain objects, not model instances; throw `HttpException` |
| Request schema | `src/schemas/<resource>.ts` | Zod schemas for body/params/query next to the existing data schemas; types via `z.infer` |
| OpenAI | `src/services/ai/` | The OpenAI wrapper, prompts, and the answer schemas the AI must follow |
| Test | `server/tests/api/<resource>.test.ts` | Real HTTP against the test project (see "Testing") |

Status codes: 200 by default, 201 when something is created, 204 when nothing is returned.
The existing health controller is renamed `getHealthHandler` to match.

**Differences from gastronomy, on purpose:**
- One `HttpException(status, message)` class instead of a subclass per status.
- Express 5 forwards rejected promises, so `createHandler` needs no try/catch.
- IDs are UUIDs, so params use `z.uuid()` instead of `z.coerce.number()`.
- Another student's data returns **404**, the same as missing data, so the API never
  confirms that someone else's row exists. gastronomy uses 403 for owner mismatches.
- Rate limiters are built once at startup, so the set can't grow with request paths.

## Decisions

**Auth: Supabase issues and refreshes tokens; our server only verifies them.**

| Who | Responsibility | Where |
| --- | --- | --- |
| Supabase Auth | Creates and signs the access token (a JWT, one hour by default) and the refresh token at sign-up and login; exchanges the refresh token for a new access token; logout, password reset, confirmation emails | Supabase |
| Browser (`supabase-js`) | Signs up and logs in, stores both tokens, refreshes automatically, and sends the current access token as `Authorization: Bearer <token>` on every API request | UI epic |
| Our server | Verifies the access token on every request and takes the student's ID from it; returns 401 for a missing, forged, expired, anonymous, or wrong-project token | API.1 |

The server has no sign-up, login, refresh, or logout endpoints and never stores tokens. Both
projects sign tokens with ES256 key pairs and publish the public keys at
`https://<project>.supabase.co/auth/v1/.well-known/jwks.json`. An `authenticate`
middleware verifies the signature against those keys (jose's `createRemoteJWKSet`, which
caches them and re-fetches when Supabase rotates keys), checks the issuer
(`<SUPABASE_URL>/auth/v1`), audience (`authenticated`), and expiry, rejects anonymous
users (`is_anonymous: true`), and sets `req.user = { id }` from `sub`. If the keys can't
be fetched (for example, the free project is paused), it returns 503 rather than 401, so
the client doesn't log the student out. This needs:
- **`jose` 5.x** (new dependency). JWT verification is security-critical, so a maintained
  library is safer than hand-written crypto. Version 6 is ES-module-only and Jest can't
  load it on Node 22, so we pin 5.x. Tokens are verified locally, so a token stays valid
  until it expires even after logout (at most an hour).
- **`SUPABASE_URL`** in `server/.env` (not secret; teammates add one line).

**OpenAI: server-side only, through one small wrapper.**
- `OPENAI_API_KEY` lives only in `server/.env`, never in the
  client or the repo. The OpenAI project has a monthly budget limit.
- The model is `gpt-6-luna`: OpenAI's most efficient current model ($0.10 / $0.50 per
  1M tokens, about a tenth of a cent per suggestion call), with strict JSON output. It is the default for an `OPENAI_MODEL` setting, so switching (for example
  to `gpt-6.1-sol` if quality falls short) is a settings change, not a code change.
- A `fetch` wrapper calls the Responses API with `reasoning.effort: "low"`,
  `store: false` (OpenAI doesn't store the response for later retrieval), a `max_output_tokens` cap, a strict
  JSON-schema answer format, and a 60-second timeout. It reads the
  answer from the `message` item in `output[]` and parses it with Zod. A refusal, an
  `incomplete` status, a timeout, or an OpenAI error becomes 502; a missing key becomes
  503 "AI is not configured", so teammates without a key can use everything else. It
  logs the model, tokens used, and duration of every call (never the prompt text). No
  SDK: every answer is checked with Zod anyway.
- **AI answer schemas are separate from the database schemas.** OpenAI's strict mode
  requires every field to be listed as required (optional fields are written as
  nullable), every object to forbid extra fields, and no custom refinements. Each AI
  answer schema is a flat Zod schema (`z.strictObject`, `.nullable()` instead of
  `.optional()`), turned into JSON schema with `z.toJSONSchema`. A unit test checks every
  object in it is strict and fully required. The server, not the AI, then fills in IDs,
  "before" values, and versions and checks the result against the E1 schemas.
- **AI edits are text-only for the MVP:** `replace_bullet`, `append_bullet`, `set_field`
  on text fields, and `add_item` for skills and coursework. The AI never sets dates, IDs,
  or flags. This keeps the answer schema flat and stops it inventing dates.
- Prompts live in code with a version string, stored with every result
  (`prompt_version`, `model`).
- **Quotes are compared after normalizing** spacing and curly quotes, so a correct quote
  with different whitespace isn't rejected.

**Job search: a curated employer list, no AI.** A config file lists the companies to
search (`{ company, source, board }`, 30–50 companies that hire students, compiled by the
group, for example from the SimplifyJobs internship list). A search downloads those
companies' open jobs straight from Greenhouse, Lever, or Ashby, filters and ranks them for
the student, and saves the best few. The same search gives the same results, it costs
nothing, and tests are fully repeatable. OpenAI is used for suggestions and comparisons
only. AI web search could be added later on top of the same fetch-and-save code if the
list proves too narrow.

**Business logic lives in services.** Controllers only translate between the request
context and a service call.

**Ownership through the parent chain.** Services always filter by the student's resume
(for example, a suggestion is found through its note's resume). A row that isn't the
student's is "not found".

**Rate limits.** Every endpoint gets the central default (100 requests a minute). Endpoints
with fixed paths can be tightened in `src/config/rateLimiter.ts` with keys like
`"POST /api/notes"`. The two AI endpoints cost money and job search downloads many job
boards, so those three also get a per-student limiter (keyed by `req.user.id`, applied
after `authenticate`), which also works for paths with an ID; starting limit 20 calls per
student per hour for each of the three, adjustable in config.

## Endpoints

All require `authenticate`. Bodies and responses use camelCase.

| Method and path | Purpose | Success |
| --- | --- | --- |
| `GET /api/me` | Profile, or `{ profile: null }` before setup | 200 |
| `POST /api/me` | First-login setup `{ displayName }`: profile plus empty resume in one transaction; repeating it (even simultaneously) returns the existing profile | 201 / 200 |
| `PATCH /api/me` | Any of `displayName`, `targetRole` (or null), `targetLevel`, `openToRemote`, and `onboardingComplete: true` (keeps the first completion time); 404 before setup | 200 |
| `GET /api/resume` | `{ document, version, savedAt }`; 404 before setup | 200 |
| `PUT /api/resume` | Save `{ document, version }`; only if `version` is still current, otherwise 409 (the client reloads); returns the new `{ document, version, savedAt }` | 200 |
| `POST /api/notes` | Save a note (category, body); returns `{ note }` | 201 |
| `POST /api/notes/:id/suggestions` | **AI:** generate suggestions and an optional follow-up question from the note; returns `{ note, suggestions }`; repeating it returns the saved result without calling OpenAI | 201 / 200 |
| `POST /api/notes/:id/answer` | Answer the note's open follow-up question with a new note (category, body); returns the answer `{ note }`; 409 if the question is already answered or skipped, or the note has none | 201 |
| `POST /api/notes/:id/skip` | Skip the note's open follow-up question; returns `{ note }`; 409 like answering | 200 |
| `GET /api/review` | `{ count, suggestions, questions, waitingNotes }`: pending suggestions (each with its source `note`), open follow-up questions, and notes still waiting for suggestions (so a failed generation can be retried); `count` (the "Review 2" number) is the suggestions plus questions | 200 |
| `POST /api/suggestions/:id/accept` | Apply the proposal, or the student's edited text (`{ editedText }`), to the resume; record `accepted` or `edited`; returns the updated `{ document, version, savedAt }` (a repeat returns the current resume) | 200 |
| `POST /api/suggestions/:id/dismiss` | Record `dismissed`; the resume is unchanged; returns `{ suggestion: { id, status, reviewedAt } }` | 200 |
| `POST /api/jobs/search` | Search the employer list's job boards with filters `{ roleLevel, location, openToRemote }` (defaults from the profile) and save the best (up to five) as a new search; returns the new list, shaped like `GET /api/jobs`; 502 if every board fails | 201 |
| `GET /api/jobs` | `lastJobSearch` (`{ searchedAt, filters }`, or null before the first search) and its jobs in order, each with `source` (for the demo label) and `latestComparison` (`{ fitLabel, outOfDate }`, or null); 404 before setup | 200 |
| `GET /api/jobs/:id` | `{ job, comparison }`: one job with its posting text and search time, and its latest full comparison (or null) with that comparison's resume snapshot (to label the evidence) and `outOfDate`; another student's job is 404 | 200 |
| `POST /api/jobs/:id/comparison` | **AI:** compare the current resume with the job and save the result; if the latest comparison already uses the current resume version, return it instead (no OpenAI call); returns the same `{ job, comparison }` as `GET /api/jobs/:id` | 201 / 200 |

Export needs no endpoint: the client prints the resume from `GET /api/resume`.

## Required behavior

- **Resume save:** a single `UPDATE ... WHERE version = :version` that also increments
  `version` and sets `saved_at`; zero rows updated means another save won, so return 409.
  Always assign a new `document` object. The client should save before opening the
  review, so an accepted suggestion doesn't overwrite unsaved typing.
- **Accepting a suggestion:** one transaction that locks the student's resume and then
  the suggestion, confirms the suggestion is pending and its target still matches
  (`set_field` / `replace_bullet`: the current value equals `before_value`;
  `append_bullet` / `add_item`: the item or section still exists), applies the change to
  a copy of the document, and checks the whole document with `resumeDocumentSchema`
  before saving it with `version` incremented and `saved_at` set. A target that changed
  or disappeared, or a full list (20 bullets, 50 items), returns 409 and leaves the
  suggestion pending. An edited value is text only (the bullet text, or the item's text
  fields); the server keeps its own IDs, and an edit that doesn't fit returns 400. The
  decision is recorded with `applied_resume_version` in the same transaction.
- **Repeated decisions:** repeating an accept returns the current resume (the suggestion
  isn't applied again, and a different edit is ignored); repeating a dismiss returns the
  same dismissal; a different decision on a reviewed suggestion returns 409. Only skills
  and coursework that the AI adds can be edited; other added items are accepted as
  proposed or dismissed.
- **Follow-up questions:** answering requires an open question on a note in the student's
  resume. The answer note gets `parent_note_id` and the category the student chose; it
  never gets its own follow-up question, so questions can't chain. Answer and skip lock
  the parent note, so a simultaneous answer and skip can't both succeed; doing either
  twice returns 409.
- **Generating suggestions:** the note is already saved. Read the resume, call OpenAI
  outside any transaction, then check every proposed edit: it is one of the allowed
  text-only edits, its target exists in the resume, its quote appears in the note (or the
  parent note it answers) after normalizing, its value fits the target, and it adds no
  numbers that aren't in the note or the resume (the design promises "no metrics or
  outcomes added"). The server sets `before_value`, new item IDs, and
  `base_resume_version`, and skips a skill or course the resume already has. Invalid
  edits are dropped, not saved. One short transaction locks the note and saves the
  suggestions, the question, and `generated_at`; if another request already did, return
  the saved result. A vague note may produce only a question or nothing. A failed call
  leaves the note ready to retry.
  Details: at most three edits are kept. A quote must be whole words from a note
  (at least three, or the whole note if it's shorter), compared ignoring case, spacing,
  curly quotes, and full-width characters. `set_field` covers contact location, education
  school, degree, and major, project name and context, and job title, organization, and
  location; a field value (except a project's context) and a new skill or course must
  appear in the notes as whole words. Numbers in digits (with an attached % or x) or in
  words ("forty", "hundreds", "doubled", "percent") must appear in the notes or the
  resume's text, not counting dates or contact details. Repeated or conflicting edits, a
  bullet the item already has, and bullets over 300 characters are dropped. Edits are
  checked against the resume as it is when saving, and only the contact location is sent
  to OpenAI. A bullet's wording can't be fully checked; its quote and numbers are. A
  repeat doesn't count against the per-student limit.
- **Comparison:** send the current resume and the saved posting text. Check every
  requirement: its posting quote appears in `description_text`, and each piece of resume
  evidence names an item that exists and quotes text that appears in the named field or
  bullet (for list fields such as `technologies`, one entry). Evidence that fails is
  dropped; a "demonstrated" requirement left without evidence becomes "unverified"; a
  requirement whose posting quote fails is dropped. Return 502 and save nothing only if
  no valid requirement is left. Save the result with a copy of the resume, its version,
  and saved time.
  Details: up to ten different requirements, with up to three pieces of evidence each,
  are kept, counting only those that pass. A posting excerpt must be at least three whole
  words from the posting; a resume quote must be at least three words or the whole value
  (for a list like `technologies`, one whole entry). Evidence names a bullet or a field of
  an existing item; of the contact details, only the location counts. A "demonstrated"
  requirement left without evidence becomes "unverified", and its explanation is replaced
  with "Your resume doesn't clearly show this." The fit label is lowered (never raised) to
  what the share still demonstrated supports: none is `insufficient_evidence`, under half
  is `partial`, under 80% is `good`; a lowered label clears the summary. Whether evidence
  is relevant and how explanations are worded can't be fully checked. Only the contact
  location is sent to OpenAI. One short transaction locks the job, so two simultaneous
  requests save one comparison and a comparison of an older resume never lands on top of
  a newer one; a repeat doesn't count against the per-student limit.
- **Job search:** load the employer list and download every listed board's open jobs in
  parallel, each with a short timeout.

  | Source | List of open jobs | Notes |
  | --- | --- | --- |
  | Greenhouse | `boards-api.greenhouse.io/v1/boards/{board}/jobs` | Fetch the full posting (`/jobs/{id}`) only for the jobs kept; `content` is escaped HTML to decode |
  | Lever | `api.lever.co/v0/postings/{site}?mode=json` | Includes the plain-text description |
  | Ashby | `api.ashbyhq.com/posting-api/job-board/{org}` | Includes the plain-text description; skip jobs where `isListed` is false |

  A small converter per source produces the `job_matches` fields (plain-text description,
  location, workplace, and role level from the posting or the title). Keep jobs in the
  location filter (or remote, if the student is open to it); rank by how well the title
  matches the student's target role and by role level, which is a preference rather than
  a filter (the design's Brightline result is entry-level). Save the best (up to five) as one
  batch and update `last_job_search` (`{ batchId, searchedAt, resumeVersion, filters:
  { roleLevel, location, openToRemote }, resultCount }`, the shape the demo seed uses) in
  the same transaction. Boards that fail are skipped; no matching jobs saves an empty
  batch; every board failing returns 502 and the previous batch stays. Posting text
  always comes from the job board.

  Details as built: each board download has a 10-second timeout. Filters left out of the
  request come from the profile, and the location defaults to `US`. A location matches a
  place by name, and `US` matches places naming the country, a state, or a big US job
  market (a heuristic: a smaller city listed alone is missed, and a foreign city whose
  two-letter region is also a state code, like "Tel Aviv, IL", is counted). A location
  matches as a whole phrase, so "Baltimore" finds more than "Baltimore, MD". A Greenhouse
  location like "Chicago, Houston, Remote" reads as remote-only, because the same form
  usually means remote within a region ("Maryland, USA, Remote"); in October 2026 that hid
  16 offices-or-remote postings, none of them student-level, from students not open to
  remote. A remote job counts if it's open anywhere or in a region that includes the
  location. A job's score is how much of the target role its title names (words compared
  by their first five letters) plus its role level: 1 for the wanted level, 0.5 for the
  other student level or an unlabeled job, and −1 for senior titles and titles for high
  school, master's, or PhD students, so those come last. Each company's best student-level job naming the target
  role is picked first, so one large board can't fill the list. Ten candidates are
  prepared, so a Greenhouse posting whose text fails to download is replaced, and up to
  five are saved. Posting text has its HTML removed and NUL or broken characters dropped,
  and is capped at 20,000 characters.
- **Jobs:** "latest search" is `resumes.last_job_search.batchId`. A comparison is out of
  date when its `resume_version` differs from the resume's current version.
- **Never trust IDs from the body** for ownership; only `req.user.id`.

## Testing

API tests make real HTTP requests to the app on a random port (no supertest, like the
existing `tests/integration/app.test.ts`) and use the test Supabase project, so they run
with `npm run test:db`: its Jest config adds `tests/api/`, and the default config skips it
so `npm test` still needs no database. Each API test file re-seeds John and Jane in
`beforeAll` (with the demo seed) and removes them afterward, so results don't depend on
file order. Token verification is mocked in these tests so a test can act as John or
Jane; the verifier itself gets unit tests with a locally generated key pair.

Each endpoint is tested for: no token (401), invalid input (400), another student's data
(404, using Jane), the success case, and its conflicts (409). The two riskiest paths also
get a simultaneous-request test: two saves of the same resume version (one wins, one
409), and two accepts of the same suggestion (applied once).

Automated tests never call OpenAI or the job boards: the wrapper and fetches are mocked
with saved sample responses, including bad ones (an invented quote, a target that doesn't
exist, an added number, a posting excerpt that isn't in the posting) to prove they are
rejected. Before the demo, the two AI endpoints and job search are checked once by hand
against the real services.

**Postman.** The repo keeps an importable collection, `docs/postman/group3.postman_collection.json`,
and an environment template, `docs/postman/local.postman_environment.json`. Each ticket
adds its requests, so every endpoint can be tried as soon as it merges.
- An "Auth" folder logs in as John or Jane through Supabase's Auth API
  (`POST {{supabaseUrl}}/auth/v1/token?grant_type=password` with the project's
  publishable key), or creates a new account (`POST {{supabaseUrl}}/auth/v1/signup`), and a
  test script saves the `access_token`; the collection sends `Bearer {{accessToken}}` on
  every request. Tokens last an hour; log in again on a 401.
- Every endpoint has a request with the right method, URL (`{{baseUrl}}`, default
  `http://localhost:4000`), and an example body, plus a status check, so the collection
  runner can smoke-test the whole API.
- The template holds only placeholders. Passwords and the publishable key are entered in
  each person's own Postman environment and never committed.
- The local server uses the shared database, so requests that change data are best tried
  as Jane. To restore John's demo data, delete John's and Jane's `student_profiles` rows
  in Supabase (everything else is removed with them) and run `npm run db:seed -w server`.

## Tickets

Every ticket also adds its requests to the Postman collection, and is done only when
they work there. In build order: the endpoints that only need stored data come first, so the demo screens
can be built against the seeded data while the AI work proceeds. The November 3 demo
needs everything except API.7, which can use the seeded demo jobs until live search is
ready.

| Ticket | Deliverable |
| --- | --- |
| **API.1** | Authentication and the API test setup |
| **API.2** | Profile and first-login setup |
| **API.3** | Resume read and save |
| **API.6** | Jobs and comparisons (read) |
| **API.4** | Notes, follow-up questions, and the review list |
| **API.5** | Accepting, editing, and dismissing suggestions |
| **AI.1** | OpenAI wrapper, configuration, and the per-student AI rate limit |
| **AI.2** | Generating suggestions and follow-up questions |
| **AI.3** | Resume–job comparison |
| **API.7** | Live job search from the employer list |
| **API.8** | Account creation through Supabase |

### API.1 Authentication and test setup

- [x] Add `jose@^5` and `SUPABASE_URL` (env schema, `.env.example`, README setup step).
- [x] `verifyAccessToken` with `createRemoteJWKSet`: verify the ES256 signature, issuer,
      audience, and expiry; reject anonymous users; return the user ID from `sub`;
      throw a "keys unavailable" error when the key set can't be fetched.
- [x] `authenticate` middleware: read the `Bearer` token, call `verifyAccessToken`, set
      `req.user`, or respond 401 (missing header, malformed, forged, expired, anonymous,
      wrong project) or 503 (keys unavailable); `req.user` typing.
- [x] Unit tests for the verifier with a locally generated key pair: valid, expired,
      wrong issuer, wrong audience, wrong signature, unsupported algorithm, anonymous.
- [x] A real token from Group 3 (John, from Postman) passes `verifyAccessToken`, and a
      tampered copy gets 401.
- [x] `tests/api/` harness: start the app, mock verification, re-seed and clean up John
      and Jane; add `tests/api/` to `jest.db.config.js` and skip it in `jest.config.js`.
- [x] The Postman collection and environment template with the "Auth" folder and the
      health request, and a README section on importing them.
- [x] Rename `getHealth` to `getHealthHandler`; replace the two `ponytail:` code comments
      (the global CLAUDE.md rule) with plain one-line notes; remove the "when deployed"
      proxy note in `app.ts` (the app isn't hosted).

**Done when:** a request with a valid Supabase token reaches a handler with `req.user.id`,
and every other token gets 401 (or 503 when the keys are unavailable).

### API.2 Profile and setup

- [x] `GET`, `POST`, and `PATCH /api/me`, with request schemas.
- [x] Setup creates the profile and an empty resume together; repeating it, including two
      requests at once, returns the existing profile (a unique-key conflict is caught).
- [x] Turn off "Confirm email" in both Supabase projects' Auth settings (manual step, from
      E1's notes).
- [x] Tests, including setup twice and a token whose Auth user was deleted (the foreign
      key rejects the profile: 401).
- [x] Manual check in Postman: log in as John and call `GET /api/me` (the first protected
      endpoint) end to end.

### API.3 Resume

- [x] `GET` and `PUT /api/resume` with the version check.
- [x] Tests: save, stale version (409), two simultaneous saves (one 409), invalid
      document (400), no profile yet (404).

### API.6 Jobs and comparisons (read)

- [x] `GET /api/jobs` and `GET /api/jobs/:id` with the shapes in "Endpoints".
- [x] Tests against the demo seed: order, fit labels, out-of-date flag, demo source, Jane
      (404).

### API.4 Notes, follow-ups, and review

- [x] `POST /api/notes`, `POST /api/notes/:id/answer`, `POST /api/notes/:id/skip`.
- [x] `GET /api/review`: pending suggestions with their source notes, open questions, and
      notes waiting for suggestions.
- [x] Tests, including Jane answering John's question (404), answering twice (409), and a
      simultaneous answer and skip (one 409).

### API.5 Suggestion decisions

- [x] A pure function that applies each operation to a copy of the resume document, with
      unit tests that don't need the database.
- [x] `POST /api/suggestions/:id/accept` (with optional edited text) and `/dismiss`.
- [x] Tests: accept (returns the new resume), edit, dismiss, repeat (same result),
      opposite decision (409), changed target (409, stays pending), full list (409),
      invalid edit (400), two simultaneous accepts (applied once), Jane (404).

### AI.1 OpenAI wrapper and limits

- [x] `OPENAI_API_KEY` and `OPENAI_MODEL` (default `gpt-6-luna`) in the env schema and
      `.env.example`; confirm with one real call that the model supports strict
      structured output.
- [x] The `fetch` wrapper with the settings under "OpenAI", reading the `message` output
      item, and logging model, tokens, and duration.
- [x] A helper that turns a Zod answer schema into OpenAI's strict JSON schema, with a
      unit test that every object is strict and fully required.
- [x] Per-student limiter for the AI endpoints and job search, configured in
      `src/config/rateLimiter.ts`.
- [x] Unit tests with mocked `fetch`: success, OpenAI error, refusal, incomplete answer,
      timeout, malformed answer, no key.

### AI.2 Suggestions and follow-up questions

- [x] Prompt (versioned) and the flat AI answer schema for text-only edits plus an
      optional question.
- [x] `POST /api/notes/:id/suggestions` with every check under "Generating suggestions".
- [x] Tests with sample answers: valid edits saved; invented quote, unknown target,
      invalid value, added number, and duplicate skill dropped; question only; repeat
      returns the saved result; answer notes get no question; Jane (404).

### AI.3 Comparison

- [x] Prompt (versioned) and the flat AI answer schema for a comparison.
- [x] `POST /api/jobs/:id/comparison` with the checks under "Comparison", returning the
      latest comparison when it is already current.
- [x] Tests with sample answers: saved; bad evidence dropped and "demonstrated" downgraded;
      bad posting quote dropped; nothing valid left (502, nothing saved); current
      comparison returned without a call; Jane (404).

### API.7 Live job search from the employer list

- [x] The employer list config (`src/config/employers.ts`), first filled with 41
      companies whose boards had student roles in October 2026; the group can edit it.
- [x] Converters for Greenhouse, Lever, and Ashby, with unit tests on saved responses.
- [x] `POST /api/jobs/search`: download, filter, rank, and save up to five postings, updating
      `last_job_search` in the same transaction.
- [x] Tests with saved responses: matching and ranking, role level ranks rather than
      removes, a failing board skipped, empty result saved, every board failing keeps the
      previous batch, and results saved only to the searching student's resume.

### API.8 Account creation through Supabase

Supabase creates accounts, not our server (see "Auth"), so this ticket adds no endpoint. It
covers the project settings and a way to create an account outside the app. The app's
create-account form is E3's UI.4, and first-login setup is API.2's `POST /api/me`.

- [x] "Confirm email" off in both Supabase projects (API.2), so a new account is signed in
      at once.
- [x] A minimum password length of 8 in the shared Supabase project's Auth settings (manual
      step), matching the design's "Use at least 8 characters". The test project's tests
      never create accounts.
- [x] Postman:
  - an Auth → "Create an account" request (`POST {{supabaseUrl}}/auth/v1/signup` with
    `newEmail`, `newPassword`, and `newName`) that saves the new account's token;
  - "Set up my profile" sends `newName`.
- [x] The API reference's "Creating an account" section.
- [x] Manual check in Postman: create an account, then set up its profile, which also
      creates its empty resume.

## Later epics

- **UI:** Supabase sign-up and login in the client with `supabase-js` (token storage
  and refresh included), attaching the access token to every API request, saving the
  resume before opening the review, the workspace screens, and export.

## Decisions log

Text-only AI edits for the MVP; job search from a curated employer list (no AI web
search); comparisons drop bad parts instead of failing; another student's data returns
404; no per-ticket dates. No Redis: one server process, in-memory rate limits and key
cache, and AI calls within the request. No hosting: the app runs locally for the demo and
the final presentation; the professor doesn't need a URL.
