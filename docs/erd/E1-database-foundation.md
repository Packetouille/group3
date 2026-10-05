# ERD — E1: Database and models

**Status:** done; DB.1–DB.5 are complete and the shared database is seeded.\
**Product:** name not chosen yet; "Group 3" is the placeholder.\
**Repo:** `group3`; one branch per ticket.\
**Scope:** the database schema, migrations, Sequelize models, JSON shape schemas,
a test database, and demo seed data.\
**Not in scope:** services, routes, controllers, AI calls, job-feed fetching, and UI.
Later epics build those on top of these models.\
**Tickets:** DB.1–DB.5 below; planning IDs, not existing GitHub issues.

## Goal

Create every table the approved designs need, with models the feature epics can use
directly. When this epic is done, a fresh database can be migrated and seeded with the
demo students, and later work only adds services, routes, and UI.

This is sized for one developer and a class project: six tables, ordinary foreign
keys, and no scale or performance requirements.

## Background

Before this epic, the connection and migration paths existed but held no tables:
[`server/src/database/index.ts`](../../server/src/database/index.ts) creates the
Sequelize connection with `underscored: true`, and
[`server/.sequelizerc`](../../server/.sequelizerc) points the CLI at
`src/database/{config,models,migrations,seeders}`, which were empty.
[`config.js`](../../server/src/database/config/config.js) had only `development` and
`production` entries, and no test touched a database. This epic adds a `test`
environment, the migrations and models below, and real-database tests in
`server/tests/database/`.

The [approved screenshots](../approved_designs/README.md) show the data this schema
must hold. Their names, employers, dates, and results are sample data.

## Decisions

**Identity: Supabase Auth (decided).** `student_profiles.id` references
`auth.users(id)`. Supabase Auth stores login email and password; our tables never
do. See
[Managing user data](https://supabase.com/docs/guides/auth/managing-user-data).

**Test database: a second Supabase project.** The free plan allows two projects.
Because it is also a Supabase project, it has the same `auth.users` table, so the
identity foreign key behaves the same in tests as in development. Database tests
read `TEST_DATABASE_URL` and never touch the shared development data. A free
project pauses after a week without activity; restore it from the dashboard.

**One current resume, stored as JSON.** `resumes.document` holds the whole resume,
and `version` increases on every content change. There is no revision table, and
resume sections do not get their own tables.

**Job postings are stored per student.** `job_matches` rows copy the posting fields
from the Greenhouse, Lever, or Ashby feeds. There is no shared job catalog.

**Ownership follows parent rows.** Only `resumes` points to the student. Notes and
job matches point to the resume; suggestions to a note; analyses to a job match.
No table repeats a student ID column.

**The browser cannot read tables directly.** Each migration that creates a table
enables row-level security and revokes privileges from Supabase's `anon` and
`authenticated` roles. Express is the only way in. The Data API is already
disabled; this is a second layer. See [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).

**Validation in two places.** Database `CHECK` constraints cover status values,
positive numbers, and fields that are required in certain states. Zod schemas cover
the contents of JSON columns, and the models run them before every save, so no
caller can store a malformed resume, suggestion, or analysis.

## Design-to-data mapping

| Screen area | Stored in |
| --- | --- |
| Sign up / log in | Supabase Auth, plus `student_profiles` |
| "Looking for…" and job filters | `student_profiles` target fields; `resumes.last_job_search` |
| Resume editor, "Saved at 2:14 PM" | `resumes.document`, `version`, `saved_at` |
| "What's new with you?" composer | `notes` |
| Suggestion review and "Review 2" count | `suggestions` and `notes.follow_up_question` |
| Openings to explore | `job_matches`, plus each job's latest `resume_analyses` fit label |
| Resume analyzer and job comparison | `resume_analyses` |
| Export | `resumes.document`; no table |

## Entity relationship diagram

Six application tables plus Supabase's `auth.users`.

```mermaid
erDiagram
    AUTH_USERS ||--o| STUDENT_PROFILES : identifies
    STUDENT_PROFILES ||--o| RESUMES : owns
    RESUMES ||--o{ NOTES : collects
    NOTES o|--o| NOTES : answers
    NOTES ||--o{ SUGGESTIONS : grounds
    RESUMES ||--o{ JOB_MATCHES : finds
    JOB_MATCHES ||--o{ RESUME_ANALYSES : compares

    STUDENT_PROFILES {
        uuid id PK, FK
        text display_name
        text target_role
        text target_level
        boolean open_to_remote
        timestamptz onboarding_completed_at
    }
    RESUMES {
        uuid id PK
        uuid student_id FK, UK
        jsonb document
        integer version
        timestamptz saved_at
        jsonb last_job_search
    }
    NOTES {
        uuid id PK
        uuid resume_id FK
        uuid parent_note_id FK, UK
        text category
        text body
        text follow_up_question
        timestamptz follow_up_skipped_at
        timestamptz generated_at
        text model
        text prompt_version
    }
    SUGGESTIONS {
        uuid id PK
        uuid note_id FK
        text title
        text operation
        jsonb target
        jsonb before_value
        jsonb proposed_value
        text rationale
        jsonb evidence
        text status
        jsonb approved_value
        integer base_resume_version
        integer applied_resume_version
        timestamptz reviewed_at
    }
    JOB_MATCHES {
        uuid id PK
        uuid resume_id FK
        uuid batch_id
        integer position
        text source
        text title
        text company
        text location
        text workplace
        text role_level
        text source_url
        text description_text
        timestamptz published_at
        timestamptz searched_at
    }
    RESUME_ANALYSES {
        uuid id PK
        uuid job_match_id FK
        integer resume_version
        timestamptz resume_saved_at
        jsonb resume_snapshot
        jsonb result
        text model
        text prompt_version
    }
```

## Schema

Conventions for every table:

- UUID primary keys with a database default (`gen_random_uuid()`), except
  `student_profiles.id`, which is the Supabase Auth user ID.
- snake_case columns (Sequelize maps them to camelCase through `underscored: true`).
- `timestamptz` for times; `created_at` on every table, and `updated_at` on tables
  whose rows change (profiles, resumes, notes, suggestions).
- Status-like values are `text` with a `CHECK` list, not Postgres enum types, so a
  later migration can add a value with one statement.
- Foreign keys use `ON DELETE CASCADE`, so deleting a profile removes all of that
  student's rows. Every foreign-key column gets an index.

### 1. `student_profiles`

| Column | Type | Rules |
| --- | --- | --- |
| `id` | uuid | Primary key; references `auth.users(id)` |
| `display_name` | text | Required |
| `target_role` | text | Optional, e.g. "Software engineering" |
| `target_level` | text | `internship`, `entry_level`, or `both`; default `both` |
| `open_to_remote` | boolean | Default `false` |
| `onboarding_completed_at` | timestamptz | Optional; null until setup is finished |

The name is historical: anyone with an account gets a profile, not only students.

### 2. `resumes`

| Column | Type | Rules |
| --- | --- | --- |
| `student_id` | uuid | Required, unique: one resume per student |
| `document` | jsonb | Required; resume document schema below |
| `version` | integer | Required, positive, starts at 1 |
| `saved_at` | timestamptz | Required; last content save |
| `last_job_search` | jsonb | Optional: `{ batchId, searchedAt, resumeVersion, filters, resultCount }` |

`last_job_search` records the latest successful search, including one with zero
results. Updating it does not change `version` or `saved_at`.

Resume document, version 1:

| Section | Fields |
| --- | --- |
| `contact` | Full name, email, phone, location, optional links (label, URL) |
| `education[]` | ID, school, degree, major, start/end month, in-progress flag |
| `coursework[]` | ID, course name |
| `skills[]` | ID, skill name |
| `projects[]` | ID, name, context, start/end month, ongoing flag, technologies, optional URL, bullets |
| `experience[]` | ID, title, organization, location, start/end month, current flag, bullets |

Every entry and bullet has its own UUID, so reordering does not change which item a
suggestion points to. Empty values are valid while a student is still filling the
resume in. Months use `YYYY-MM`. The schema sets sensible length and count limits.
Export an `emptyResumeDocument()` helper for new accounts and seed data.

### 3. `notes`

| Column | Type | Rules |
| --- | --- | --- |
| `resume_id` | uuid | Required |
| `parent_note_id` | uuid | Optional; set when this note answers another note's follow-up question. Unique, so a question has at most one answer |
| `category` | text | `course`, `project`, `work`, or `other` |
| `body` | text | Required, 1–10,000 characters; never edited after saving |
| `follow_up_question` | text | Optional; the AI's one question about this note |
| `follow_up_skipped_at` | timestamptz | Optional; set when the student skips the question. Requires a question |
| `generated_at` | timestamptz | Optional; set when suggestions were generated for this note |
| `model`, `prompt_version` | text | Optional; which AI model and prompt produced them. Set together with `generated_at` |

A question is answered when a note points to it through `parent_note_id`, and skipped
when `follow_up_skipped_at` is set; either removes it from the review count.

### 4. `suggestions`

| Column | Type | Rules |
| --- | --- | --- |
| `note_id` | uuid | Required; the note this suggestion is grounded in |
| `title` | text | Required; short label in the review list, e.g. "Clarify your contribution" |
| `operation` | text | `set_field`, `add_item`, `append_bullet`, or `replace_bullet` |
| `target` | jsonb | Required: section, item/bullet ID where needed, and an allowlisted field |
| `before_value` | jsonb | The value when generated; null for additions |
| `proposed_value` | jsonb | Required; the AI's proposal, never overwritten |
| `rationale` | text | Required; the "Why this helps" text |
| `evidence` | jsonb | Required: `[{ noteId, excerpt }]` |
| `status` | text | `pending`, `accepted`, `edited`, or `dismissed`; default `pending` |
| `approved_value` | jsonb | The value the student saved; may differ from the proposal |
| `base_resume_version` | integer | Required, positive; resume version used for generation |
| `applied_resume_version` | integer | Resume version created by approving it |
| `reviewed_at` | timestamptz | When the student decided |

`CHECK` constraints tie the review fields to the status:

- `pending`: `approved_value`, `applied_resume_version`, and `reviewed_at` are null.
- `accepted` / `edited`: all three are set.
- `dismissed`: only `reviewed_at` is set.

When a suggestion is created, the model checks its operation, target, and values
together with `suggestionChangeSchema`: the target must be an allowed field or item
for that operation, and the values must fit it. A suggestion can't clear a field
(set it to null), since the database stores null as "no value". `approved_value` is checked when it is
applied, because the updated resume must pass the resume document schema in the same
transaction.

### 5. `job_matches`

| Column | Type | Rules |
| --- | --- | --- |
| `resume_id` | uuid | Required |
| `batch_id` | uuid | Required; groups the rows saved by one search |
| `position` | integer | Required, positive; order within the batch |
| `source` | text | `greenhouse`, `lever`, `ashby`, or `demo` (fictional seeded jobs) |
| `title`, `company` | text | Required |
| `location` | text | Optional |
| `workplace` | text | `remote`, `hybrid`, `onsite`, or `unknown`; default `unknown` |
| `role_level` | text | `internship`, `entry_level`, `other`, or `unknown`; default `unknown` |
| `source_url` | text | Required; the original posting link, `http(s)://` only |
| `description_text` | text | Required; the posting as plain text |
| `published_at` | timestamptz | Optional; never invented when the feed omits it |
| `searched_at` | timestamptz | Required |

Unique `(resume_id, batch_id, position)`. Rows are never edited after insert; a new
search adds a new batch, and old rows stay because analyses refer to them.

### 6. `resume_analyses`

| Column | Type | Rules |
| --- | --- | --- |
| `job_match_id` | uuid | Required |
| `resume_version` | integer | Required, positive; version that was compared |
| `resume_saved_at` | timestamptz | Required; shown as "Based on resume saved at 2:14 PM" |
| `resume_snapshot` | jsonb | Required; copy of the resume document that was compared |
| `result` | jsonb | Required; analysis result schema below |
| `model`, `prompt_version` | text | Required |

Analysis result: a fit label (`strong`, `good`, `partial`, or
`insufficient_evidence`), a summary, and a list of requirements. Each requirement has
its text, a quote from the posting, an assessment (`demonstrated`, `missing`, or
`unverified`), an explanation, and resume evidence (where in the resume, plus a
quote). `demonstrated` requires at least one piece of evidence, and evidence outside
`contact` must name its item (a bullet also needs its item). Every requirement needs
an explanation, and any fit label except `insufficient_evidence` needs at least one
requirement. Rows are never edited; comparing again adds a new row. An analysis is out of date when its
`resume_version` differs from the resume's current `version`.

## Models and migrations

- **Migrations:** sequelize-cli files in `src/database/migrations`, one per table,
  each with `up` and `down`, and both wrapped in a transaction so a failure leaves
  nothing half-applied. The `up` also enables RLS and revokes `anon` /
  `authenticated` access. One extra migration applies the same lockdown to
  sequelize-cli's `SequelizeMeta` table. Never use `sequelize.sync()`.
- **Models:** one file per table in `src/database/models`, defined on the existing
  `sequelize` instance. `src/database/models/index.ts` imports every model and sets
  up the associations once; the rest of the app imports models from there.
- **Associations:** profile has one resume; resume has many notes and job matches;
  note has many suggestions and has one answer note (through `parent_note_id`);
  job match has many analyses.
- **JSON schemas:** Zod schemas in `src/schemas/` for the resume document,
  `last_job_search`, suggestion target/values/evidence, and the analysis result.
  TypeScript types for those columns are inferred from the schemas, and each model
  validates its JSON columns with `safeParse` before saving, including `bulkCreate`.
  Raw SQL and `queryInterface.bulkInsert` skip this check.

## Test database and seed data

- `config.js` gains a `test` entry that reads `TEST_DATABASE_URL`, with the same SSL
  settings. Migrations run against it with `--env test`, which works the same on Mac
  and Windows.
- Database tests live in `tests/database/` and run with their own command
  (`npm run test:db -w server`). The ordinary `npm test` keeps running without a
  database. The test commands refuse to run if `TEST_DATABASE_URL` is missing or
  points to the same Supabase project as `DATABASE_URL`. `npm run test:db` first
  applies any pending migrations to the test project.
- Two accounts, `john.doe@example.com` (the demo student) and `jane.doe@example.com`
  (a second student), exist in both projects' Authentication dashboards. The seed
  script and tests look them up in `auth.users` by email; nothing writes to `auth.users`
  directly.

## Tickets

Target: finished by **October 12**, so feature epics start with the complete schema.

| Ticket | Deliverable |
| --- | --- |
| **DB.1** | Test database and migration setup |
| **DB.2** | Profiles and resumes |
| **DB.3** | Notes and suggestions |
| **DB.4** | Job matches and analyses |
| **DB.5** | Seed data and rollout to the development database |

### DB.1 Setup — A safe place to run migrations and tests

**Lives in:** `server/src/database/config/config.js`, `server/package.json`,
`server/jest.config.js`, `server/jest.db.config.js`, `server/tests/database/`,
`server/.env.example`.\
**Blocked by:** creating the second Supabase project.

- [x] Create the test Supabase project and add `TEST_DATABASE_URL` to `.env` and
      `.env.example` (placeholder only).
- [x] Add the `test` entry to `config.js` and npm scripts to migrate and undo the test
      database. (DB.5 replaced the original seed script with `db:seed`.)
- [x] Add the separate database test command with the safety check above.
- [x] Create John Doe and Jane Doe in both projects' Authentication dashboards.

**Done when:** an npm script can migrate and undo the test database, and `npm test`
still passes without a database.

### DB.2 Profiles and resumes

**Lives in:** two table migrations plus the `SequelizeMeta` lockdown, `StudentProfile` and `Resume` models, the model
registration module, `src/schemas/resume.ts`.\
**Blocked by:** DB.1.

- [x] Migrations for `student_profiles` and `resumes` with their constraints,
      indexes, RLS, and revoked access.
- [x] Resume document and `last_job_search` Zod schemas, plus `emptyResumeDocument()`.
- [x] Models, the profile-resume association, and JSON validation before save.
- [x] Unit tests for the document schema; database tests for one resume per
      student, the `target_level` check, and the cascade from profile to resume.

**Done when:** a profile and its empty resume can be created through the models in
the test database, and a malformed document is rejected.

### DB.3 Notes and suggestions

**Lives in:** two migrations, `Note` and `Suggestion` models, `src/schemas/suggestion.ts`.\
**Blocked by:** DB.2.

- [x] Migrations with the category and status checks, the status-dependent review
      fields, and unique `parent_note_id`.
- [x] Zod schemas for operation, target, values, and evidence.
- [x] Models and associations, including the note-to-answer-note link.
- [x] Database tests: invalid status or review-field combinations are rejected, a
      question cannot get two answers, and deleting a resume removes its notes and
      suggestions.

**Done when:** the review states shown in the suggestion-review design can be stored,
and invalid combinations cannot.

### DB.4 Job matches and analyses

**Lives in:** two migrations, `JobMatch` and `ResumeAnalysis` models,
`src/schemas/analysis.ts`.\
**Blocked by:** DB.2; independent of DB.3.

- [x] Migrations with source/workplace/role-level checks and unique batch positions.
- [x] Zod schema for the analysis result, including the evidence rule for
      `demonstrated`.
- [x] Models and associations.
- [x] Database tests: duplicate positions in a batch are rejected; deleting a resume
      removes its job matches and analyses.

**Done when:** the job cards and the job comparison design can be filled entirely
from stored rows.

### DB.5 Seed data and rollout

**Lives in:** `server/src/database/demoSeed.ts` (the demo data), `server/src/database/seed.ts`
(runs it), `server/package.json`, `server/tests/database/`, `README.md`.\
**Blocked by:** DB.3 and DB.4.

**Approach:** a TypeScript script run once with `tsx`, not sequelize-cli seeders. It
inserts through the models, so every JSON column passes the same Zod checks as the app,
and it runs in one transaction, so a failure (or an accidental second run) changes
nothing. The database test runs the same seed against the test project. sequelize-cli
seeders were dropped because they need their own tracking table, insert JSON incorrectly
without column types, and can't load the TypeScript schemas.

- [x] John Doe, matching the designs:
  - Profile: "Software engineering", internship, open to remote, onboarding complete.
  - Resume: Towson University B.S. Computer Science (expected May 2027), coursework,
    skills (Java, Python, SQL, React, Git), the Campus Inventory Tracker project, and the
    IT Help Desk Assistant job.
  - The project note from the designs, with one pending suggestion ("Clarify your
    contribution") and one open follow-up question, so the review count reads 2.
  - An older course note with an accepted and a dismissed suggestion, and a follow-up
    question answered by another note.
  - The three fictional jobs (Acme Health, Northwind, Brightline) as one search batch
    with `source = demo`, and `last_job_search` (Internship, US + Remote, Oct 1 2:30 PM).
  - A comparison for each job (Good, Partial, and Good fit).
- [x] Jane Doe with a profile and a short resume, for isolation tests in later epics.
- [x] Consistent data: the resume version counts the accepted suggestion, each comparison
      uses the current version, saved time, and a copy of the resume, and every piece of
      evidence points to an item that exists.
- [x] A `db:seed` script for the shared database, replacing DB.1's unused
      sequelize-cli `db:seed:test`.
- [x] A database test that seeds the test project, checks what the designs show
      (review count 2, three jobs each with a fit label) and that the data is
      consistent, then removes it.
- [x] Seed the shared database once (its migrations are already applied) and confirm
      RLS on every table there.
- [x] Add the seed command to the README's "For developers" table.

**Done when:** the shared database holds John's workspace as designed, loaded by one
command that the database test also exercises.

## What later epics own

These rules came out of planning and belong to the services and routes, not this
epic. They are listed so the schema above supports them.

- **Accounts:** Supabase Auth sign-up and login, verifying the user on every request,
  creating the profile and empty resume together on first login (safe to retry),
  and turning off "Confirm email" for the class project.
- **Ownership:** every request uses the verified user, and checks ownership through
  the parent rows. A student ID in request data is never trusted.
- **Resume saves:** the editor sends the version it loaded; the save only applies if
  that version is still current, otherwise it returns a conflict. Assign a new
  `document` object; Sequelize doesn't detect changes made inside the existing one.
- **Suggestions:** save the note before calling the AI. Evidence quotes must appear
  word for word in the note. Accepting is one transaction: confirm the suggestion is
  pending and its target still equals `before_value`, update the resume and its
  version, and record the decision. Dismissing changes only the suggestion.
- **Jobs:** fetch the employer list's Greenhouse/Lever/Ashby boards, save three to
  five matches per search as one batch, and update `last_job_search` in the same
  transaction. Posting quotes in an analysis must appear in `description_text`, and
  resume evidence must point to items and text that exist in `resume_snapshot`. The demo
  seed stores `last_job_search.filters` as `{ roleLevel, location, openToRemote }`; keep
  that shape or update the seeded row, and treat the role level as a preference (the
  design's Brightline result is entry-level).
- **Export:** the browser's print dialog with Classic and Modern print styles;
  pending suggestions are never included.
- **Saved history:** note text, suggestion proposals, job matches, and analyses are
  never edited after saving. The database doesn't enforce this, so services create
  new rows instead of changing old ones.

## Open decisions

None.

## Definition of done

DB.1–DB.5 are checked off; a fresh database can be migrated and seeded, and its
migrations rolled back and applied again; every table has RLS enabled with browser
roles revoked; and the development database holds the demo data.
