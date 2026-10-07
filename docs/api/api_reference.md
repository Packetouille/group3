# API Reference

The Group 3 API keeps a student's resume current from short notes about their work, and
matches it to job postings. It runs locally at `http://localhost:4000` (`npm run dev`). Every
endpoint is under `/api`, sends and receives JSON, and uses camelCase field names.

To try any endpoint, import the Postman collection in `docs/postman/` (see "Trying the API
with Postman" in the README). The design behind these endpoints is in
`docs/erd/E2-routes-and-controllers.md`.

| Area | Endpoints | Description |
|------|-----------|-------------|
| [Health](#health) | `GET /api/health` | Checks that the server is running and can reach the database. |
| [Profile](#profile) | `GET /api/me`, `POST /api/me`, `PATCH /api/me` | Reads the student's profile, creates it (with an empty resume) on first login, and updates their name and what kind of job they're looking for. |
| [Resume](#resume) | `GET /api/resume`, `PUT /api/resume` | Loads the student's one resume and saves changes to it, refusing a save made from an out-of-date copy. |
| [Notes](#notes-and-follow-up-questions) | `POST /api/notes`, `POST /api/notes/:id/suggestions`, `POST /api/notes/:id/answer`, `POST /api/notes/:id/skip` | Saves a short note about something new, asks the AI for resume suggestions grounded in that note, and answers or skips the AI's follow-up question. |
| [Review](#review) | `GET /api/review` | Lists everything waiting for the student: pending suggestions, open follow-up questions, and notes still waiting for suggestions. |
| [Suggestions](#suggestions) | `POST /api/suggestions/:id/accept`, `POST /api/suggestions/:id/dismiss` | Accepts a suggestion into the resume (as proposed or with the student's own wording), or dismisses it. |
| [Jobs](#jobs) | `POST /api/jobs/search`, `GET /api/jobs`, `GET /api/jobs/:id`, `POST /api/jobs/:id/comparison` | Searches real job postings from the employer list, shows the saved results, and has the AI compare the resume with a posting. |

---

# Conventions

## Responses

Every success has the same envelope, with the endpoint's result in `data`:

```json
{ "success": true, "data": { } }
```

Every error has this shape. `error` is the HTTP status name and `message` is safe to show to
the user. `details` appears only on validation errors.

```json
{
  "success": false,
  "error": "Bad Request",
  "message": "Validation failed",
  "details": [{ "field": "category", "message": "Invalid option: expected one of \"course\"|\"project\"|\"work\"|\"other\"", "code": "invalid_value" }],
  "requestId": "2f89ac21-f192-4be9-935f-d65acd795231"
}
```

Every response has an `x-request-id` header, also given as `requestId` in errors. Quote it
when reporting a problem; the server logs use the same ID. A client can send its own
`x-request-id` (letters, digits, `_` and `-`, up to 128 characters) to have it reused.

## Status codes

| Status | Meaning |
|--------|---------|
| 200 | Done, or an existing result returned (see each endpoint) |
| 201 | Something new was saved |
| 400 | Invalid input: a malformed ID, a body that doesn't match, malformed JSON, or text with characters that can't be saved |
| 401 | Missing, invalid, or expired sign-in token (`"Sign in to continue"`) |
| 404 | Not found, including another student's data, and the student's own data before profile setup (`"Set up your profile first"`) |
| 409 | Conflict with the current state, for example an out-of-date resume version |
| 413 | Body larger than 1 MB |
| 429 | Rate limit reached (`"Too many requests. Please try again later."`) |
| 502 | OpenAI or the job boards failed; safe to try again |
| 503 | Sign-in keys or OpenAI aren't available (configuration or network) |

## Request bodies

- Bodies are JSON (`Content-Type: application/json`), up to 1 MB.
- Unknown fields are rejected with 400, so a typo in a field name doesn't pass silently.
- Text can't contain NUL or broken Unicode characters; such a body is rejected with 400.
- `:id` in a path is a UUID; anything else is a 400.
- IDs in a body are never trusted for ownership. The student is always the one in the
  sign-in token, and another student's notes, suggestions, or jobs return 404.

## Rate limits

| Limit | Applies to |
|-------|------------|
| 100 requests a minute per IP | Every endpoint except `/api/health` |
| 20 calls an hour per student, per endpoint | `POST /api/notes/:id/suggestions`, `POST /api/jobs/:id/comparison`, and `POST /api/jobs/search` |

The two AI endpoints don't count a repeat that returns a saved result (a 200), since it
makes no OpenAI call. Every job search counts. Limits are in memory and reset when the
server restarts. They are set in `server/src/config/rateLimiter.ts`.

---

# Authentication

Sign-up and login are handled by Supabase Auth, not this API. Every endpoint except
`/api/health` needs a Supabase access token:

```text
Authorization: Bearer <access token>
```

The app talks to Supabase through `supabase-js`. Outside the app (for example in Postman),
call Supabase's Auth API directly with the project's publishable key.

## Creating an account

```text
POST {SUPABASE_URL}/auth/v1/signup
apikey: <publishable key>
Content-Type: application/json

{ "email": "new.student@example.com", "password": "<password>", "data": { "full_name": "New Student" } }
```

`data.full_name` is saved with the Supabase account; the app sends it as `displayName` when it
sets up the profile. Email confirmation is off in the dev project, so the response already includes an
`access_token`: the new account is signed in. Signing up again with the same email fails,
because the account already exists. Next, set up the profile (see
[First login](#first-login)).

## Logging in

```text
POST {SUPABASE_URL}/auth/v1/token?grant_type=password
apikey: <publishable key>
Content-Type: application/json

{ "email": "john.doe@example.com", "password": "<password>" }
```

The response's `access_token` is the token to send. It lasts an hour; log in again on a 401.

## Token errors

| Status | `message` | Cause |
|--------|-----------|-------|
| 401 | `Sign in to continue` | No token, or a forged, expired, anonymous, or other project's token |
| 503 | `Sign-in is temporarily unavailable. Please try again.` | The server couldn't download Supabase's signing keys |

## First login

A new account has no profile. Endpoints that read the student's data return
`404 "Set up your profile first"` until the client calls `POST /api/me`, which creates the
profile and an empty resume.

---

# Health

## GET `/api/health`

Reports whether the server is up and can reach the database. Needs no sign-in and isn't
rate limited.

**Response (200):**
```json
{ "success": true, "data": { "status": "ok", "database": "up" } }
```

When the database can't be reached, it still returns 200 with
`{ "status": "degraded", "database": "down" }`.

---

# Profile

The profile holds the student's name and what they're looking for. The job search uses
`targetRole`, `targetLevel`, and `openToRemote`.

| Field | Type | Notes |
|-------|------|-------|
| `id` | UUID | The Supabase user ID |
| `displayName` | string | 1–100 characters |
| `targetRole` | string or null | For example `"Software engineering"`; 1–100 characters |
| `targetLevel` | string | `internship`, `entry_level`, or `both` (default) |
| `openToRemote` | boolean | Default `false` |
| `onboardingCompletedAt` | ISO date or null | Set the first time onboarding is completed |
| `createdAt`, `updatedAt` | ISO date | |

## GET `/api/me`

Returns the signed-in student's profile, or `null` before first-login setup.

**Auth:** Required

**Response (200):**
```json
{
  "profile": {
    "id": "6a3b1c52-7d1e-4f0a-9b8e-2f4c6d8e0a1b",
    "displayName": "John Doe",
    "targetRole": "Software engineering",
    "targetLevel": "internship",
    "openToRemote": true,
    "onboardingCompletedAt": "2026-09-15T14:00:00.000Z",
    "createdAt": "2026-09-15T14:00:00.000Z",
    "updatedAt": "2026-09-15T14:00:00.000Z"
  }
}
```

Before setup: `{ "profile": null }`.

## POST `/api/me`

First-login setup: creates the profile and an empty resume together. Repeating it (even at
the same moment) returns the existing profile unchanged.

**Auth:** Required

**Request Body:**
```json
{ "displayName": "Jane Doe" }
```

**Response:** `201` with `{ "profile": { ... } }` when created, `200` with the existing
profile when it was already set up.

**Errors:**

| Status | Cause |
|--------|-------|
| 400 | `displayName` missing, blank, or over 100 characters |
| 401 | The sign-in user no longer exists |

## PATCH `/api/me`

Updates any of the profile's fields. Send only the fields to change.

**Auth:** Required

**Request Body** (all optional):
```json
{
  "displayName": "Jane Doe",
  "targetRole": "Data analysis",
  "targetLevel": "internship",
  "openToRemote": false,
  "onboardingComplete": true
}
```

- `targetRole: null` clears the target role.
- `onboardingComplete` only accepts `true`. It sets `onboardingCompletedAt` the first time and
  keeps that time afterwards.

**Response (200):** `{ "profile": { ... } }` with the updated profile.

**Errors:**

| Status | Cause |
|--------|-------|
| 400 | An invalid value or unknown field |
| 404 | Before setup (`Set up your profile first`) |

---

# Resume

Each student has one resume, stored as a single document. `version` goes up by one on every
saved change; it lets the server refuse a save made from an out-of-date copy.

## The resume document

```json
{
  "contact": {
    "fullName": "John Doe",
    "email": "john.doe@example.com",
    "phone": "",
    "location": "Baltimore, MD",
    "links": [{ "id": "…", "label": "GitHub", "url": "https://github.com/johndoe" }]
  },
  "education": [
    { "id": "…", "school": "Towson University", "degree": "B.S.", "major": "Computer Science",
      "startMonth": "2023-08", "endMonth": "2027-05", "inProgress": true }
  ],
  "coursework": [{ "id": "…", "name": "Database Systems" }],
  "skills": [{ "id": "…", "name": "SQL" }],
  "projects": [
    { "id": "…", "name": "Campus Inventory Tracker", "context": "Class project",
      "startMonth": "2026-08", "endMonth": "2026-09", "ongoing": false,
      "technologies": ["React", "SQL"], "url": "",
      "bullets": [{ "id": "…", "text": "Built an inventory web app for a class project." }] }
  ],
  "experience": [
    { "id": "…", "title": "IT Help Desk Assistant", "organization": "Towson University",
      "location": "Towson, MD", "startMonth": "2025-01", "endMonth": null, "current": true,
      "bullets": [] }
  ]
}
```

| Rule | Limit |
|------|-------|
| Text fields | Up to 200 characters; empty strings are allowed |
| `email` | A valid email or `""` |
| `phone` | Up to 30 characters |
| `url` (links and projects) | An `http(s)://` link or `""` |
| Months | `"YYYY-MM"` or `null` |
| Lists (`education`, `coursework`, `skills`, `projects`, `experience`) | Up to 50 items |
| `links` | Up to 5 |
| `bullets` | Up to 20 per item, each up to 1,000 characters |
| `technologies` | Up to 20 |
| `id` | A UUID the client creates; unique across the whole document |

Every section must be present (an empty list is fine), and no other fields are allowed. A new
account's resume has empty strings and empty lists.

## GET `/api/resume`

Returns the current resume.

**Auth:** Required

**Response (200):**
```json
{ "document": { }, "version": 2, "savedAt": "2026-10-01T18:14:00.000Z" }
```

**Errors:** `404` before setup.

## PUT `/api/resume`

Saves the whole document. `version` is the version the client loaded; the save only applies
if it's still the current one, so a save from an out-of-date copy (another tab, or an
accepted suggestion) can't overwrite newer changes.

**Auth:** Required

**Request Body:**
```json
{ "document": { }, "version": 2 }
```

**Response (200):** the saved resume, with `version` increased by one:
```json
{ "document": { }, "version": 3, "savedAt": "2026-10-06T15:02:11.000Z" }
```

**Errors:**

| Status | `message` | Cause | Client action |
|--------|-----------|-------|---------------|
| 400 | `Validation failed` | The document breaks a rule above | Fix the listed fields |
| 404 | `Set up your profile first` | Before setup | Call `POST /api/me` |
| 409 | `Your resume was saved somewhere else. Reload it to get the latest version.` | `version` isn't current | Reload with `GET /api/resume`, then save again |

Save the resume before generating suggestions or comparing it with a job, so the AI sees the
latest version.

---

# Notes and follow-up questions

A note is a short update about something new: a course, a project, a job, or anything else.
The AI turns a note into suggested resume changes, and may ask one follow-up question to get
missing details.

**The note object:**

| Field | Type | Notes |
|-------|------|-------|
| `id` | UUID | |
| `parentNoteId` | UUID or null | Set when this note answers another note's question |
| `category` | string | `course`, `project`, `work`, or `other` |
| `body` | string | The note's text |
| `followUpQuestion` | string or null | The AI's question, if it asked one |
| `followUpSkippedAt` | ISO date or null | When the student skipped the question |
| `generatedAt` | ISO date or null | When suggestions were generated; `null` means not yet |
| `createdAt` | ISO date | |

## POST `/api/notes`

Saves a note. It doesn't call the AI; that's a separate request, so a failed AI call never
loses the note.

**Auth:** Required

**Request Body:**
```json
{ "category": "course", "body": "I finished Statistics 101 and used R for the final project." }
```

`body` is 1–10,000 characters (trimmed).

**Response (201):**
```json
{
  "note": {
    "id": "0d6f3a1e-…",
    "parentNoteId": null,
    "category": "course",
    "body": "I finished Statistics 101 and used R for the final project.",
    "followUpQuestion": null,
    "followUpSkippedAt": null,
    "generatedAt": null,
    "createdAt": "2026-10-06T15:10:00.000Z"
  }
}
```

**Errors:** `400` for an invalid category or body; `404` before setup.

## POST `/api/notes/:id/suggestions`

**Calls OpenAI.** Asks the AI for up to three resume changes based on the note (and, for an
answer, the question's note too), plus an optional follow-up question. The server keeps only
the changes that pass its checks:

- each must quote the note word for word;
- it can't add numbers or names the note doesn't mention;
- it must target a part of the resume that exists, and the result must still be a valid resume.

Answers never get their own question.

Repeating the request returns the saved result without calling OpenAI again.

**Auth:** Required

**Rate limit:** 20 an hour per student (repeats that return the saved result don't count)

**Request Body:** none

**Response:** `201` when generated now, `200` for the saved result. `suggestions` can be empty
when nothing passed the checks.
```json
{
  "note": { "id": "0d6f3a1e-…", "generatedAt": "2026-10-06T15:10:09.000Z", "followUpQuestion": "Which statistical methods did you use in R?", "…": "…" },
  "suggestions": [
    {
      "id": "8c2e…",
      "status": "pending",
      "title": "Add a course",
      "operation": "add_item",
      "target": { "section": "coursework" },
      "beforeValue": null,
      "proposedValue": { "id": "a41f…", "name": "Statistics 101" },
      "rationale": "Shows coursework relevant to data roles, taken from your note.",
      "evidence": [{ "noteId": "0d6f3a1e-…", "excerpt": "I finished Statistics 101" }],
      "baseResumeVersion": 2,
      "createdAt": "2026-10-06T15:10:09.000Z"
    }
  ]
}
```

See [The suggestion object](#the-suggestion-object) for the fields.

**Errors:**

| Status | `message` | Cause |
|--------|-----------|-------|
| 404 | `Note not found` | Not the student's note, or deleted |
| 429 | `Too many requests. Please try again later.` | Over the hourly limit |
| 502 | `The AI couldn't answer right now. Please try again.` | OpenAI failed, timed out (60 s), refused, or returned something unusable; the note stays ready to try again |
| 503 | `AI is not configured` | The server has no `OPENAI_API_KEY` |

## POST `/api/notes/:id/answer`

Answers a note's open follow-up question. The answer is saved as a new note linked to the
question (`parentNoteId`). Generate suggestions from the answer with
`POST /api/notes/{answer id}/suggestions`.

**Auth:** Required

**Request Body:** same as a new note:
```json
{ "category": "project", "body": "I used R for regression on campus parking data." }
```

**Response (201):** `{ "note": { ... } }`, the answer note.

**Errors:**

| Status | `message` |
|--------|-----------|
| 404 | `Note not found` |
| 409 | `This note has no follow-up question` |
| 409 | `This question was skipped` |
| 409 | `This question is already answered` |

## POST `/api/notes/:id/skip`

Skips a note's open follow-up question, which removes it from the review list.

**Auth:** Required

**Request Body:** none

**Response (200):** `{ "note": { ... } }` with `followUpSkippedAt` set.

**Errors:** the same `404` and `409` responses as answering.

---

# Review

## GET `/api/review`

Everything waiting for the student, oldest first. `count` is the number on the "Review"
button: pending suggestions plus open questions.

**Auth:** Required

**Response (200):**
```json
{
  "count": 2,
  "suggestions": [
    { "id": "…", "status": "pending", "title": "Clarify your contribution", "…": "…",
      "note": { "id": "…", "body": "I finished our Campus Inventory Tracker using React and SQL. …", "…": "…" } }
  ],
  "questions": [
    { "id": "…", "followUpQuestion": "Did you build this alone or with a team, and which parts were yours?", "…": "…" }
  ],
  "waitingNotes": []
}
```

| Field | Contents |
|-------|----------|
| `suggestions` | Pending suggestions, each with its source `note` |
| `questions` | Notes whose follow-up question hasn't been answered or skipped |
| `waitingNotes` | Notes without suggestions yet, for example after a failed AI call, so the client can offer to try again |

**Errors:** `404` before setup.

---

# Suggestions

## The suggestion object

| Field | Type | Notes |
|-------|------|-------|
| `id` | UUID | |
| `status` | string | `pending`, `accepted`, `edited` (accepted with the student's own text), or `dismissed` |
| `title` | string | A short label, like `"Add a skill you used"` |
| `operation` | string | One of the four below |
| `target` | object | Where the change goes |
| `beforeValue` | any | The current value, to show next to the proposal; `null` for additions |
| `proposedValue` | any | The new value |
| `rationale` | string | Why the change helps |
| `evidence` | array | `{ noteId, excerpt }`: the words from the note that support it |
| `baseResumeVersion` | number | The resume version the suggestion was made from |
| `createdAt` | ISO date | |

| `operation` | `target` | `proposedValue` |
|-------------|----------|-----------------|
| `replace_bullet` | `{ section, itemId, bulletId }` in `projects` or `experience` | The new bullet text |
| `append_bullet` | `{ section, itemId }` in `projects` or `experience` | `{ id, text }` |
| `set_field` | `{ section: "contact", field }` or `{ section, itemId, field }` | The new text for that field |
| `add_item` | `{ section }` | A full new item for that section |

## POST `/api/suggestions/:id/accept`

Applies a pending suggestion to the resume and records the decision, in one step. The
student can send their own wording instead of the proposal (`editedText`). Accepting an
already accepted suggestion returns the current resume and changes nothing.

**Auth:** Required

**Request Body** (optional):
```json
{ "editedText": "Built a campus inventory tracker with React and SQL." }
```

`editedText` (1–1,000 characters) replaces the bullet text for bullet changes, the field
value for `set_field`, or the name of a new skill or course. Other additions can only be
accepted as proposed.

**Response (200):** the updated resume, with a new `version`:
```json
{ "document": { }, "version": 3, "savedAt": "2026-10-06T15:20:00.000Z" }
```

**Errors:**

| Status | `message` | Client action |
|--------|-----------|---------------|
| 400 | `This suggestion can't be edited. Accept or dismiss it.` | Accept without `editedText` |
| 400 | `Your edit doesn't fit that part of your resume.` | Shorten or fix the edit |
| 404 | `Suggestion not found` | |
| 409 | `You dismissed this suggestion` | |
| 409 | `That part of your resume changed after the suggestion was made. Reload your resume and review the suggestion again.` | Reload; the target was edited since |
| 409 | `That part of your resume no longer exists. …`, `That bullet no longer exists. …`, `That bullet changed after the suggestion was made. …` | Reload |
| 409 | `That section already has 50 items. …`, `That entry already has 20 bullets. …` | Make room first |
| 409 | `This suggestion no longer fits your resume.` | Dismiss it |

## POST `/api/suggestions/:id/dismiss`

Records that the student dismissed a suggestion; the resume doesn't change. Dismissing it
again returns the same result.

**Auth:** Required

**Request Body:** none

**Response (200):**
```json
{ "suggestion": { "id": "8c2e…", "status": "dismissed", "reviewedAt": "2026-10-06T15:21:00.000Z" } }
```

**Errors:** `404 Suggestion not found`; `409 You already accepted this suggestion`.

---

# Jobs

A job search downloads real postings from the job boards of the companies listed in
`server/src/config/employers.ts` (Greenhouse, Lever, and Ashby boards), keeps the ones that
suit the student, and saves the best few. Each saved job can then be compared with the
resume by the AI.

**The job object** (as listed):

| Field | Type | Notes |
|-------|------|-------|
| `id` | UUID | |
| `position` | number | Its rank in the search, from 1 |
| `source` | string | `greenhouse`, `lever`, `ashby`, or `demo` (the seeded sample jobs) |
| `title`, `company` | string | |
| `location` | string or null | As the board lists it |
| `workplace` | string | `remote`, `hybrid`, `onsite`, or `unknown` |
| `roleLevel` | string | `internship`, `entry_level`, `other` (senior), or `unknown` |
| `sourceUrl` | string | The original posting, to apply or confirm it's still open |
| `publishedAt` | ISO date or null | `null` when the board doesn't say |
| `searchedAt` | ISO date | When the search ran |

## POST `/api/jobs/search`

Runs a new job search and saves the best jobs (up to five) as the student's latest search.
It takes a few seconds.

- **Location:** keeps jobs in the location. With `openToRemote`, it also keeps remote jobs
  that are open anywhere or in a region that includes the location. `"US"` matches any place
  in the US.
- **Ranking:** by how much of the profile's `targetRole` the title names, plus the role level.
  `roleLevel` is a preference, not a filter. Senior roles and roles for high school, master's,
  or PhD students come last.
- **Variety:** each company's best fitting job is picked first, so one company can't fill the
  list.
- **Unreachable boards:** a board that can't be reached is skipped.
- **History:** earlier searches' jobs stay saved, because comparisons refer to them.

**Auth:** Required

**Rate limit:** 20 an hour per student (every search counts)

**Request Body** (all optional; missing filters come from the profile, and `location` defaults
to `"US"`):
```json
{ "roleLevel": "internship", "location": "US", "openToRemote": true }
```

| Field | Values |
|-------|--------|
| `roleLevel` | `internship`, `entry_level`, or `both` |
| `location` | 1–100 characters, matched as a phrase: `"Baltimore"` finds more than `"Baltimore, MD"` |
| `openToRemote` | boolean |

**Response (201):** the new search, in the same shape as `GET /api/jobs`. `jobs` is empty
when nothing matched.

**Errors:**

| Status | `message` | Cause |
|--------|-----------|-------|
| 400 | `Validation failed` | An invalid filter or unknown field |
| 404 | `Set up your profile first` | Before setup |
| 429 | `Too many requests. Please try again later.` | Over the hourly limit |
| 502 | `The job boards couldn't be reached. Please try again.` | Every board failed; the previous search stays |

## GET `/api/jobs`

The jobs from the student's latest search, in order, each with the fit label of its latest
comparison.

**Auth:** Required

**Response (200):**
```json
{
  "lastJobSearch": {
    "searchedAt": "2026-10-06T03:54:37.036Z",
    "filters": { "roleLevel": "internship", "location": "US", "openToRemote": true }
  },
  "jobs": [
    {
      "id": "8fb0e426-334c-44a7-bfba-b25fdd386f8f",
      "position": 1,
      "source": "greenhouse",
      "title": "Data Analyst, Intern",
      "company": "Stripe",
      "location": "New York, Seattle, South San Francisco HQ",
      "workplace": "unknown",
      "roleLevel": "internship",
      "sourceUrl": "https://stripe.com/jobs/search?gh_jid=8194291",
      "publishedAt": "2026-10-01T15:05:29.000Z",
      "searchedAt": "2026-10-06T03:54:37.036Z",
      "latestComparison": { "fitLabel": "good", "outOfDate": false }
    }
  ]
}
```

- `lastJobSearch` is `null` (and `jobs` empty) before the first search.
- `latestComparison` is `null` for a job that hasn't been compared. `outOfDate` is `true`
  when the resume has changed since that comparison.

**Errors:** `404` before setup.

## GET `/api/jobs/:id`

One job with its full posting text and its latest comparison.

**Auth:** Required

**Response (200):**
```json
{
  "job": { "id": "8fb0e426-…", "title": "Data Analyst, Intern", "…": "…", "descriptionText": "Who we are\nAbout Stripe\n\n…" },
  "comparison": {
    "id": "5d1c…",
    "result": { },
    "resumeVersion": 2,
    "resumeSavedAt": "2026-10-01T18:14:00.000Z",
    "resumeSnapshot": { },
    "createdAt": "2026-10-06T04:30:00.000Z",
    "outOfDate": false
  }
}
```

- `job` has the job fields above plus `descriptionText`, the posting as plain text from the
  job board.
- `comparison` is `null` until the job is compared. `resumeSnapshot` is the resume document
  that was compared, so the evidence can be labeled even after the resume changes. See
  [The comparison result](#the-comparison-result) for `result`.

**Errors:** `404 Job not found` (including another student's job); `404` before setup.

## POST `/api/jobs/:id/comparison`

**Calls OpenAI.** Compares the current resume with the job's posting and saves the result.
The server keeps only what checks out:

- each requirement must quote the posting;
- each piece of evidence must quote the resume;
- a "demonstrated" requirement left without evidence becomes "unverified";
- the fit label is lowered when too little is demonstrated.

If the latest comparison already uses the current resume version, it's returned without
calling OpenAI.

**Auth:** Required

**Rate limit:** 20 an hour per student (repeats that return the saved result don't count)

**Request Body:** none

**Response:** `201` when compared now, `200` when the latest comparison was already current.
Same shape as `GET /api/jobs/:id`.

**Errors:**

| Status | `message` | Cause |
|--------|-----------|-------|
| 404 | `Job not found` | Not the student's job, or deleted during the call |
| 429 | `Too many requests. Please try again later.` | Over the hourly limit |
| 502 | `The AI couldn't answer right now. Please try again.` | OpenAI failed, timed out, refused, or returned something unusable |
| 502 | `The AI's comparison didn't check out against the posting. Please try again.` | Nothing in the AI's answer passed the checks; nothing was saved |
| 503 | `AI is not configured` | The server has no `OPENAI_API_KEY` |

## The comparison result

```json
{
  "fitLabel": "good",
  "summary": "You show most of the core skills; automated testing is the main gap.",
  "requirements": [
    {
      "requirement": "React",
      "postingExcerpt": "Experience with React",
      "assessment": "demonstrated",
      "explanation": "You list React in the Campus Inventory Tracker.",
      "resumeEvidence": [
        { "section": "projects", "itemId": "…", "field": "technologies", "quote": "React" }
      ]
    },
    {
      "requirement": "Automated testing",
      "postingExcerpt": "Experience with automated testing.",
      "assessment": "missing",
      "explanation": "Your resume doesn't mention automated testing.",
      "resumeEvidence": []
    }
  ]
}
```

| Field | Notes |
|-------|-------|
| `fitLabel` | `strong`, `good`, `partial`, or `insufficient_evidence` |
| `summary` | One or two sentences; may be empty |
| `requirements` | Up to 10, each quoting the posting in `postingExcerpt` |
| `assessment` | `demonstrated` (the resume shows it), `missing` (it doesn't), or `unverified` (can't tell from the resume) |
| `resumeEvidence` | Up to 3 per demonstrated requirement: the resume `section`, the `itemId`, a `bulletId` or `field`, and the exact `quote` |
