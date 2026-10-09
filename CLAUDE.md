# ResumeIQ

AIT 670 group project (repo `group3`). A student's resume grows from short notes about their work, with AI suggestions they review, and gets compared with real job postings. npm workspaces monorepo, TypeScript everywhere (strict):

- `server/`: Express 5 API on Supabase Postgres through Sequelize. Supabase Auth issues tokens; the server only verifies them (jose, JWKS). OpenAI for suggestions and comparisons; Greenhouse, Lever, and Ashby boards for job search.
- `client/`: React 19, Vite 8, Tailwind 4, Redux Toolkit with RTK Query, React Router 7, supabase-js.

Runs locally only (class demo, then the final); no hosting or deploy work. `npm run dev` starts both apps. Node 22.13 or newer: never change the Node version or add a dependency that needs a newer one. The maintainer's teammates aren't developers, so setup steps stay in the README in plain words.

## Before you say "done"

```bash
npm test                     # server unit tests (Jest), then client tests (Vitest)
npm run test:db -w server    # server database and API tests, on the separate test project
npm run typecheck -w server && npm run typecheck -w client
npm run lint -w client
npm run build -w client
```

Run what the change touches and keep it all green. For non-trivial logic, break it on purpose and confirm a test fails, with a harmless change as a control. macOS has no `timeout` command; don't wrap checks in it. The maintainer checks behavior by hand (Postman or the UI) before review.

## Plans and tickets

Plans live in `docs/erd/E<n>-*.md`, with tickets like `API.7` or `UI.4` and an index in `docs/erd/README.md`. Discuss and get the plan approved before creating files; then build to the plan, and update its checkboxes and decisions in the same change. The API contract is `docs/api/api_reference.md`, with a Postman collection in `docs/postman/`. Designs are the PNGs in `docs/approved_designs/`.

## Where code goes

Server (`server/src/`):

- `routes/` thin: `authenticate`, `validate({ params, body })`, any rate limiter, then `createHandler(extractor, controller)`. No logic.
- `controllers/` shape one request from the extracted context; return `{ data, statusCode? }`, and `createHandler` sends `{ success: true, data }`.
- `services/` domain logic and all database access; no `req`/`res`. `services/ai/` holds prompts and the checks on AI output.
- `schemas/` Zod schemas (`z.strictObject`); infer types from them.
- `database/models/` Sequelize models (`underscored: true`, snake_case columns); `database/migrations/` one per schema change.
- `config/`, `middleware/`, `utils/` (`HttpException`, `logger`, response helpers).

Client (`client/src/`):

- `store/api/baseApi.ts` the base query and shared helpers (`unwrap`, `apiErrorMessage`); `store/api/<feature>Api.ts` adds its tags and endpoints with `enhanceEndpoints().injectEndpoints()`, with its request and response types beside them.
- `store/slices/` client-only state; `store/thunks/` session changes.
- `components/ui/` shared pieces, `components/layout/`, `components/auth/`, `components/features/<Area>/`; `pages/` one per route; `hooks/useX.ts` the logic behind components; `utils/` plain functions; `lib/` settings and the Supabase client.

## Non-negotiables

**Errors: throw, don't hand-roll.** Server code throws `HttpException`; the error handler writes `{ success: false, error, message, details?, requestId }`. `message` is always safe to show, so the client shows it through `apiErrorMessage`, `ErrorState`, or a toast.

**Validate at the trust boundary.** Request bodies, params, and AI output go through Zod `safeParse` where they enter. Unknown fields are rejected. Tests assert with `safeParse`, not `parse`.

**Ownership comes from the token.** The user is always the one in the verified token, never an ID from the body or URL. Another user's data is a 404. The server has no sign-up or login endpoints; first-login setup is `POST /api/me`.

**Database.** Sequelize, not raw SQL. Every migration's `up` and `down` runs in a transaction. Multi-row writes run in a transaction too, and repeats are safe (idempotent). Never run anything against the shared "Group 3" database (migrations, seeds, scripts) without the maintainer's explicit OK each time. `test:db` uses the separate test project.

**AI output is checked, not trusted.** Suggestions must quote the note and can't add numbers or names it doesn't mention; comparisons must quote the posting and the resume. Tests never call OpenAI or the job boards.

**Client data.** Server data lives only in the RTK Query cache; slices hold client-only state. Refresh by cache tags only, never by hand. Tokens stay in supabase-js, never in Redux. One session listener in `main.tsx` dispatches `sessionChanged`, which clears the cache when the user changes; it never awaits a `supabase.auth` call. Client types are hand-written from the API reference: an API change updates the reference, the Postman collection, and the feature file together.

**Logic in hooks; components stay mostly markup.** State, effects, requests, timers, focus handling, and browser APIs (listeners, popovers) go in a custom hook in `client/src/hooks/`, named for what it does (`useAuthForm`, `useProfileSetup`, `usePopoverUnder`). Components call RTK Query's generated hooks directly and keep only small UI state, like a toggle. Use `useEffectEvent` for a callback an effect calls but shouldn't restart for. Function components only; the ErrorBoundary is the one class React requires. Test a hook through the component that uses it, or on its own when jsdom can't reach the behavior.

**UI.** Tailwind with the tokens in `client/src/index.css`, and native elements before custom widgets (native radios, the popover API, `<dialog>`). No component library, form library, or `clsx`. Keep what plain HTML gives for free: every field has a label, actions are buttons, focus is visible (tests find elements by label and role). Screen-reader extras (hidden text, live-region tuning, announcements) aren't a goal for this class project: don't add new ones unless asked, and keep the ones already there, since tests find elements by them. Desktop is the target. Keep it mobile-friendly where that's cheap: on a phone, layouts stack and nothing scrolls sideways (check at about 375px). Don't spend much time on phone polish or phone-only features unless asked. jsdom can't open popovers or dialogs, so test the wiring and check the behavior in a real browser.

**Wording.** The product is ResumeIQ. User-facing text and AI prompts stay neutral: never "student".

**Secrets.** Never commit a `.env`, and never print `server/.env`, connection strings, keys, or tokens.

**Reuse before you write.** Look in `utils/`, `services/`, `schemas/`, `store/api/`, and `components/ui/` first. Don't refactor working code to remove duplication unless asked.

**Non-trivial logic gets a test.** Server tests live in `server/tests/unit/` and `server/tests/integration/` (plus `tests/database/` and `tests/api/` for `test:db`). Client tests live in `client/tests/unit/` and `client/tests/integration/`. MSW answers the API, and a request no test answered fails the test; `client/tests/supabase.ts` stands in for Supabase.

## Comments

Light: one short line, only where the code can't say why. Longer explanations go in the PR or the plan. Never write `ponytail:` or any other plugin or persona marker in code, docs, commits, or chat.

When you spawn a subagent that writes or edits code, it doesn't inherit this file. Pass it the relevant rules from here in its prompt.

## Scope and git

Do only what's asked, in the smallest correct change. No speculative abstractions or "for later" scaffolding. If a change looks bigger than the ask, do the lazy version and say what's missing.

One branch per ticket. Commit, push, and open a PR only when asked. Split work into commits that each build and pass on their own. No `Co-Authored-By` or other attribution lines in commits, and no Claude footer in PR descriptions. After a merge, fast-forward `main` in the maintainer's main checkout.
