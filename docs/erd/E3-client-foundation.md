# E3: Client foundation

**Status:** done: UI.1 to UI.5.\
**Product:** ResumeIQ, the name in the approved designs, with the logo mark in
`docs/approved_designs/assets/resumeiq-mark.svg`.\
**Repo:** `group3`, the `client/` workspace; one branch per ticket.\
**Scope:** what every screen is built on:
- the Node version and test tooling;
- routing;
- the Redux store and an RTK Query hook for every API endpoint;
- Supabase create-account, log-in, and log-out, with first-login setup;
- the design tokens, shared components, and the signed-in app shell.\
**Not in scope:** the workspace screens themselves (resume editor, notes and review, jobs
and comparison, export), which are later epics built on this one. No server changes.\
**Tickets:** UI.1–UI.5 below; planning IDs, not existing GitHub issues.

## Goal

A person can create an account or log in on the landing page and arrive in a signed-in app
shell that loads their profile, creating it on their first login. Every API endpoint is
available as a typed RTK Query hook with the same loading, error, and expired-session
behavior everywhere. After E3, the workspace panels can be built one at a time without
revisiting sign-in, data fetching, or shared components.

## Where we start

`client/` already has:
- Vite 8, React 19, TypeScript 6, and Tailwind 4;
- Redux Toolkit 2, with an RTK Query `api` that calls `GET /api/health` through Vite's
  `/api` proxy;
- oxlint.

`npm run dev` at the root starts both apps. The API is complete (E2) and documented in
[`docs/api/api_reference.md`](../api/api_reference.md).

## Pattern (from gftd-frontend)

The store follows gftd-frontend's RTK Query setup: the target of its migration, as merged on
its `main` in October 2026.

```
store/index.ts        configureStore: the API reducer and middleware, plus the slices
store/hooks.ts        useAppDispatch / useAppSelector (useDispatch.withTypes, useSelector.withTypes)
store/api/baseApi.ts  createApi({ reducerPath: "api", tagTypes: [], endpoints: () => ({}) }),
                      plus the shared helpers: the base query, Envelope<T>, unwrap, apiErrorMessage
store/api/<feature>Api.ts
                      baseApi.enhanceEndpoints({ addTagTypes: [...] }).injectEndpoints({ ... });
                      the feature's request and response types; exports its hooks
store/slices/<name>Slice.ts
                      createSlice with an interface <Name>State, a reset reducer,
                      export const { ...actions }, export default reducer
store/thunks/authThunks.ts
                      what a session change does: reset the API cache, then update the auth slice
```

| Kind | File | Convention |
| --- | --- | --- |
| API feature | `src/store/api/<feature>Api.ts` | One per area: `profileApi`, `resumeApi`, `notesApi`, `suggestionsApi`, `jobsApi`. Each adds its own tag types; its request and response types live in the same file. Endpoints are named `getX`, `createX`, `updateX`, `saveX`, or an action verb (`acceptSuggestion`), so hooks read `useGetXQuery` and `useCreateXMutation` |
| Response | each endpoint | `transformResponse: unwrap<T>` strips the `{ success, data }` envelope. The helpers live in `baseApi`, never copied into feature files |
| Error | `apiErrorMessage(error)` in `baseApi` | Uses `isFetchBaseQueryError` and the server's error shape to return `{ message, details?, requestId? }`. A feature adds its own mapper only when it needs more |
| Slice | `src/store/slices/<name>Slice.ts` | Client-only state, typed with `<Name>State`; a `reset<Name>` reducer; no copies of server data; state stays serializable (ISO strings, not `Date`s) |
| Page | `src/pages/<Name>Page.tsx` | One per route |
| Component | `src/components/{ui,layout,auth,features/<Area>}/PascalCase.tsx` | `ui/` is shared building blocks; `features/<Area>/` belongs to one area; props as an interface above the component |
| Hook | `src/hooks/useX.ts` | The logic behind a component (state, effects, requests, timers, focus, browser APIs), so components stay mostly markup: `useAuthForm`, `useProfileSetup`, `usePopoverUnder`, `useAutoDismiss`. Components call RTK Query's generated hooks directly |
| Validation | `src/utils/<area>Validation.ts` | Plain functions returning error messages; no form library |
| Settings and clients | `src/lib/` | `env.ts` checks `client/.env`; `supabase.ts` (UI.2) creates the Supabase client |
| Test | `client/tests/unit/` and `client/tests/integration/` | Unit tests for helpers, slices, and the base query; integration tests render pages with the store, router, and a mocked API |

**Using the hooks** (from gftd-frontend's reviews):
- **Skipping a query:** pass `skipToken` as the argument, not `{ skip }`. Don't call
  `refetch()` on a skipped query; it throws.
- **When the argument changes:** read `currentData`, so a new job never shows the previous
  job's data.
- **Dialogs:** call the mutation's `reset()` when a dialog closes, so it reopens clean.
- **Errors:** always render `isError` as its own state. An empty list must never hide a
  failure.
- **Empty bodies:** `fetchBaseQuery` returns `null` for an empty body, so type such results
  as nullable.
- **Dead code:** don't port it or copy fallbacks.

**Differences from gftd-frontend, on purpose:**
- **Tokens:** Supabase owns them. The base query gets the token from `supabase-js` instead
  of the auth slice, and supabase-js keeps the session, so no hand-written persistence is
  needed.
- **Expired sessions:** refreshed and retried once, then signed out. gftd plans this
  single-flight refresh (#173); supabase-js already runs only one refresh at a time.
- **Server data:** none in slices from the start. gftd is still moving it out.
- **Tests from the first ticket.**

## Decisions

**No Node change.** The project needs Node 22.13 or newer (Vite needs 22.12, and MSW's
command-line helper 22.13), so neither this machine (22.14) nor the teammates have to update
or switch Node versions. The newest jsdom and React Router need Node 22.22, so E3 uses the
latest versions that run on 22.13: React Router 7, Vitest 4, jsdom 28, and MSW 2.

**Routing: React Router 7, declared in `App.tsx` like gftd-frontend**
(`<BrowserRouter><Routes>`).

| Path | Page | Who |
| --- | --- | --- |
| `/` | `LandingPage`: the create-account and log-in card | Signed out; a signed-in user is sent to `/workspace` |
| `/workspace` | `WorkspacePage` in the app shell | Wrapped in `ProtectedRoute`; others are sent to `/?redirect=/workspace` |
| `*` | `NotFoundPage` | Anyone |

- **After logging in:** the user goes to `redirect` if it's an internal path (starts with a
  single `/`), otherwise to `/workspace`.
- **Crashes:** a small `ErrorBoundary` around the routes shows "Something went wrong" with a
  reload button.
- **Dialogs:** whether the review, comparison, and export dialogs get their own routes is
  decided in their epics.

**Auth: supabase-js in the browser** (new dependency `@supabase/supabase-js` 2.x). This is
the browser half of E2's auth decision. Supabase issues and refreshes tokens; our server
only verifies them.
- **Client and keys:** `src/lib/supabase.ts` creates the client from `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_PUBLISHABLE_KEY` in `client/.env`, and the repo gets a
  `client/.env.example`. The publishable key is meant for browsers, and E1 already revoked
  table access for browser roles. `main.tsx` loads the app only when both settings exist,
  because the client can't be created without them.
- **Sessions:** supabase-js keeps the session in `localStorage` and refreshes the access
  token before it expires. Tokens never go into Redux.
- **Auth state:** `authSlice` holds `{ status: "loading" | "signedOut" | "signedIn", userId,
  email, fullName }`, set by `signedIn` and `signedOut` (which is also its reset). `fullName`
  is the sign-up's name, for first-login setup.
- **Session changes:** one `onAuthStateChange` listener in `main.tsx` dispatches the
  `sessionChanged` thunk. When the user ID changes (a login, a logout, or another account),
  the thunk first calls `baseApi.util.resetApiState()` so no data crosses accounts
  (gftd-frontend #187), then updates the slice. The listener's callback only dispatches: it
  never awaits a `supabase.auth` call, which supabase-js warns can deadlock (every request's
  `getSession()` waits on the same lock).
- **Before the session is known:** while the status is `loading`, `ProtectedRoute` shows a
  spinner instead of rendering, so no query fires early. That was gftd's `preloadedState`
  pitfall.
- **Create account:**
  - The card calls `signUp({ email, password, options: { data: { full_name } } })`.
  - Email confirmation is turned off in the shared dev project, so sign-up signs in at once.
  - Passwords need at least 8 characters, as the design's hint says. The same minimum is set
    in the project's Supabase settings.
- **Log in:** `signInWithPassword`. Supabase's errors are shown on the card in plain words
  ("That email and password don't match.").
- **Log out:** `signOut()`, after which the listener runs `sessionChanged`.
- **First-login setup:** `ProtectedRoute` (through the `useProfileSetup` hook) calls
  `GET /api/me`. When `profile` is `null`, it calls `POST /api/me` with the sign-up's full
  name (or the part of the email before `@`), with loading and Retry states. Repeating that
  is safe. The "Looking for" preferences are part of the workspace epic.
- **Out of scope:** password reset, email change, and social logins.

**API layer: RTK Query for all server data.**
- **The base query** (in `baseApi`):
  1. `fetchBaseQuery({ baseUrl: "/api" })`, with `prepareHeaders` awaiting
     `supabase.auth.getSession()` and setting `Authorization: Bearer <token>`.
  2. On a 401, one `supabase.auth.refreshSession()`. It retries the request if that returns
     a session; otherwise, or on a second 401, it calls `signOut({ scope: "local" })`, which
     clears only this browser's session.
  3. A 503 never signs anyone out; it means Supabase's keys or OpenAI are unavailable (E2).
- **Errors:** `apiErrorMessage` gives the server's `message` (always safe to show), its
  `details` for field errors, and `requestId`. Network failures and timeouts get plain
  messages ("Can't reach the server.", "That took too long. Please try again.").
- **Timeouts:** 15 seconds by default, and 90 seconds for the two AI endpoints and job search
  (the server gives OpenAI 60).
- **Types:** hand-written in each feature file from the API reference.
  - The server's types depend on Sequelize and server-only modules that don't compile in
    the client.
  - A change to the API updates the reference and the feature file in the same PR.
- **Cache tags:** by tag only, like gftd-frontend; no manual cache updates. Refreshes start
  right away (`invalidationBehavior: "immediately"`), so a slow AI call doesn't hold them back.

  | Feature | Tags | Provides | Invalidates |
  | --- | --- | --- | --- |
  | `profileApi` | `Profile` | `getMe` | `setUpProfile` (also `Resume`, `Review`, `Jobs`, which return 404 before setup), `updateProfile` |
  | `resumeApi` | `Resume` | `getResume` | `saveResume` (`Resume`, `Jobs`, `Job`: comparisons may be out of date) |
  | `notesApi` | `Review` | `getReview` | `createNote`, `generateSuggestions`, `answerQuestion`, `skipQuestion` |
  | `suggestionsApi` | | | `acceptSuggestion` (`Review`, `Resume`, `Jobs`, `Job`), `dismissSuggestion` (`Review`) |
  | `jobsApi` | `Jobs`, `Job` (by ID) | `getJobs`, `getJob` | `searchJobs` (`Jobs`), `compareJob` (`Job` with that ID, `Jobs`) |

  `getHealth` stays in `baseApi`. Whether the resume editor keeps an unsaved draft while
  its saves refetch the resume is decided in the resume epic (E4).
- **Showing errors:**
  - Queries show an inline error with a Retry button.
  - Mutations show a toast with the server's message.
  - A 400 with `details` shows the message next to each field.
  - The specific 409s (an out-of-date resume, an accept that no longer fits) are handled by
    the screens that cause them.

**Slices hold client-only state:** `auth` and `toasts` now, and later anything the screens
need that isn't on the server. Server data lives only in the RTK Query cache.

**UI: Tailwind and native HTML elements, no component library.**
- **Design tokens:** set with `@theme` in `src/index.css`: the designs' violet, slate
  neutrals, green, amber, and red for demonstrated, unverified, and missing (`good`, `warn`,
  `bad`), sampled from the screenshots, plus the font. Corners use Tailwind's own radius
  scale.
- **Font and icons:** Inter from `@fontsource-variable/inter`, so the font is served
  locally with no request to Google. Icons from `lucide-react`, which matches the designs'
  line icons. The ResumeIQ mark is an inline SVG that uses `currentColor`.
- **Components** in `components/ui/`, only what the designs use, each built by the first
  ticket that uses it:
  - in UI.3, for UI.3 to UI.5:
    - buttons: Button and IconButton;
    - TextField, with a label, and a hint or an error linked to the input;
    - SegmentedControl, native radio buttons (the create-account and log-in tabs);
    - Badge and Panel, and the Logo;
    - Toast, from the toast slice plus an `aria-live` region;
    - status pieces: Spinner, Skeleton, EmptyState, and ErrorState;
  - in the later epics:
    - TextArea (E4 and E5) and Select (E6), like TextField;
    - Dialog (E5's review, E6's comparison), using the native `<dialog>` with
      `showModal()`, so focus stays inside, Esc closes it, and the page behind is blocked.
      jsdom has no `showModal()`, so Esc and focus are checked in a real browser.
- **The user menu** is a native popover (`popover` and `popovertarget`), so Esc and a click
  outside close it without code. jsdom can't open one, so tests check the wiring.
- **Accessibility basics:** every field has a label, focus rings are visible, actions are
  `<button>`s, and dialogs have titles.
- **Mobile:** the shell stacks on small screens, following `07-workspace-mobile`.

**Testing: Vitest, Testing Library, and MSW.**
- **Why Vitest, not Jest like the server:** it runs the same `describe`/`it`/`expect` tests
  and reads Vite's config directly. Jest would need workarounds for `import.meta.env`, ES
  modules, and CSS imports.
- **Commands:** `npm test -w client` runs the client tests, and the root `npm test` runs the
  server's unit tests and the client's tests.
- **No real services:** MSW answers `/api/*` with the shapes in the API reference, and the
  Supabase client is mocked as a module. Tests never reach Supabase or the server.
- **Folders:** `client/tests/unit/` (helpers, slices, the base query) and
  `client/tests/integration/` (pages rendered with the store, router, and MSW).

**Lint and format:** keep oxlint and add `no-console`, as gftd-frontend does. Add a root
`.prettierrc` that matches the code as it is (print width 120, trailing commas `es5`, double
quotes).

## Tickets

In build order:

| Ticket | Deliverable |
| --- | --- |
| **UI.1** | Node version, tooling, folders, routes, and test setup |
| **UI.2** | The store and an RTK Query hook for every endpoint |
| **UI.3** | Design tokens, shared components, and the app shell |
| **UI.4** | Create account, log in, log out, `ProtectedRoute`, and first-login setup |
| **UI.5** | The workspace skeleton, checked from end to end |

### UI.1 Tooling and structure

- [x] No Node change: versions that run on Node 22.13+, and both server suites still pass on
      this machine's 22.14.
- [x] Add `react-router` 7, `@supabase/supabase-js` 2, `lucide-react`, and
      `@fontsource-variable/inter`. Dev dependencies: `vitest` 4, `jsdom` 28,
      `@testing-library/react` and `/dom`, `@testing-library/user-event`,
      `@testing-library/jest-dom`, and `msw` 2.
- [x] The folders above, oxlint's `no-console`, and `.prettierrc`. A folder is created with
      its first file; git doesn't keep empty ones.
- [x] `client/.env.example` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, a
      startup check that names any missing variable, and a README setup step.
- [x] `App.tsx` with the routes, the `ErrorBoundary`, and empty pages. The setup-check
      screen is removed (`GET /api/health` stays).
- [x] The test setup, the MSW server, and a render helper with the store and router;
      `npm test -w client`, with the root `npm test` running both apps.

### UI.2 The store and RTK Query

- [x] `store/index.ts`, `store/hooks.ts`, and `baseApi` with the shared helpers.
- [x] The base query: the auth header, a 401 refreshed and retried once then signed out, no
      sign-out on 503, and the timeouts. It needs the Supabase client, so that comes with
      this ticket.
- [x] Unit tests for `apiErrorMessage` and each base query rule. `unwrap` runs in every
      endpoint test.
- [x] The five feature files: their types, endpoints, and hooks for all 17 endpoints, and
      the tags above.
- [x] Integration tests that each mutation refreshes the right queries and no others (for
      example, accepting a suggestion refreshes the review, the resume, and the jobs).

### UI.3 Design tokens, components, and app shell

- [x] The `@theme` tokens, Inter, base styles with visible focus rings, and the favicon.
- [x] The UI.3 components listed under "UI". Tests for field errors linked to their inputs
      and for toasts.
- [x] The app shell, with tests:
  - a header with the ResumeIQ mark and wordmark, Workspace, the Review count from
    `GET /api/review` (shown as text until E5 opens the review dialog from it), and a user
    menu with the name and Log out (this browser only);
  - on small screens, the logo and the user menu only, as in `07-workspace-mobile`.
- [x] The `NotFoundPage` and the error boundary's page.

### UI.4 Accounts and sessions

- [x] `authSlice`, the `sessionChanged` thunk, and the listener. A new user also clears the
      toasts.
- [x] `LandingPage` from `01-landing-desktop` and `06-landing-mobile`, with a working
      create-account and log-in card:
  - checks in `src/utils/authValidation.ts`: name required (100 characters at most, the
    profile's limit), a valid email, a password of 8 characters to 72 bytes (Supabase's
    limits); the first problem gets focus;
  - Supabase's errors shown on the card in plain words, with focus moved to them;
  - a busy state while sending, and a show-password button;
  - the header's "Log in" switches the card to logging in, and a visitor sent from a
    signed-in page starts on it;
  - if the project ever required email confirmation, sign-up says to check the email
    instead of waiting silently;
  - wording: "Free for students" became "Free. No credit card needed.", and the Terms and
    Privacy links are left out until those pages exist.
- [x] The routes' guards:
  - `ProtectedRoute` shows a spinner while the session loads and sends signed-out users to
    `/?redirect=…`, keeping the query string and `#` part;
  - the landing page sends signed-in users to their redirect or `/workspace`. The redirect
    is read the way the browser will (`new URL`), so it must stay on this site and not
    become `//…` (`//site`, `/\site`, a tab or newline, and `/.//site` all go to
    `/workspace`), and `/` itself goes to `/workspace`.
- [x] First-login setup (`useProfileSetup`), with a Retry state, run afresh for each account.
      The shell renders only once the profile exists, and a later failed refresh keeps the
      page instead of replacing it with an error.
- [x] Log out goes through the listener, which clears the account's data. The button itself
      is in UI.3's user menu.
- [x] The Supabase settings from E2's API.8 are in place (email confirmation off, passwords
      of 8+ characters).
- [x] Tests:
  - both forms' checks and error messages;
  - the redirects, including that an outside `redirect` is ignored;
  - first-login setup;
  - switching accounts clears the previous account's data.

### UI.5 Workspace skeleton

- [x] `WorkspacePage` with the design's four panels as placeholders, in
      `components/features/<Area>/`. Each loads its data through the hooks, with loading,
      empty, and error (Retry) states, and keeps its data when a later refresh fails:
  - the resume: the name and when it was saved;
  - "What's new with you?": the review count, with the suggestions, questions, and notes
    waiting;
  - "Openings to explore": the latest search's jobs, with their fit labels, an "out of
    date" flag, the employer's site, and when the search ran;
  - "Resume analyzer": empty until a job is picked.
  - The page's greeting and the read-only "Looking for" come from the profile. Two
    columns on wide screens; phones stack resume, updates, openings, analyzer, as in
    `07-workspace-mobile` (its section tabs are E7's mobile layout).
- [x] Checked by hand:
  - a new account: sign-up creates the profile and shows the empty states;
  - John: logging in shows his data. His openings are his latest search, which came from
    testing job search in Postman, so the seeded demo jobs need a re-seed before the demo;
  - logging out returns to the landing page, on the Log in tab;
  - an expired session refreshes without a visible error: a token the server rejects is
    refreshed and the request retried (one 401, then success), and a token past its expiry
    is renewed by supabase-js before any request.

## Later epics

| Epic | Delivers | November 3 demo step |
| --- | --- | --- |
| **E4 Resume** | The resume editor (sections, items, bullets) with autosave and the reload flow for an out-of-date save; the "Looking for" preferences; TextArea | 1–2: open a saved resume, edit, save, refresh |
| **E5 Updates and review** | The note composer, generating suggestions, the review dialog (accept, edit, dismiss), follow-up questions; Dialog | 3–4: add a note, review, accept or edit |
| **E6 Jobs** | The openings panel with filters and search, and the comparison dialog; Select | 5: compare with a prepared job (the seeded jobs are fine) |
| **E7 Export and polish** | Classic and Modern print templates and the demo rehearsal | December 1 |

The November 3 demo needs E3, E4, E5, and E6's comparison dialog.

## Decisions log

- **Store and API:** follows gftd-frontend's RTK Query conventions: one empty `baseApi` with
  shared helpers, one file per feature with its own tags and types, cache refreshes by tag,
  and slices for client state only.
- **Accounts:** supabase-js, with tokens never in Redux, and the cache reset whenever the
  user changes.
- **Routing:** React Router 7, declared in `App.tsx` with `ProtectedRoute`.
- **UI:** Tailwind and native elements, no component library, no form library; Inter and
  Lucide icons.
- **Tests:** Vitest, Testing Library, and MSW, kept in `client/tests/`.
- **Node:** no change; the project needs Node 22.13 or newer.
- **Desktop first:** a class project. It stays mobile-friendly where that's cheap (layouts stack,
  nothing scrolls sideways), but phone-only features, like the design's mobile section tabs,
  and screen-reader extras aren't goals unless asked.
