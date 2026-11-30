# ResumeIQ

ResumeIQ keeps your resume current as your experience grows. Write a short note about something
new, like a project, a job, or a course, and the AI suggests how to add it to your resume. You
review every suggestion, and nothing changes until you approve it. ResumeIQ also finds openings
that fit what you're looking for and shows which of a job's requirements your resume covers.

## What it does

- **One resume, always saved.** Edit your contact details, education, coursework, skills,
  projects, and experience in the app; changes save as you type.
- **Notes become suggestions.** Describe what you did, and the AI proposes a new bullet, a
  rewrite, or a skill, each quoting your note. It can't invent numbers or names you didn't
  write. When a note is vague, it asks a follow-up question instead.
- **You decide.** Accept a suggestion, reword it first, or dismiss it.
- **Job openings.** Search real employers' job boards (Greenhouse, Lever, and Ashby), ranked by
  the role and level you're looking for.
- **Resume analyzer.** Compare your resume with a posting: each requirement is marked
  demonstrated, missing, or unverified, with quotes from the posting and your resume.
- **One-page PDF.** Preview your resume in a Classic or Modern template and save it as a
  one-page PDF that screening software can read.

---

## Running it on your computer

You only do this once. It takes about 30 minutes, most of it creating the free accounts in
step 5. No programming experience needed: follow the steps in order.

### 1. Install three programs

All are free. Download each one, run the installer, and accept the default options.

| Program | What it's for | Download |
| --- | --- | --- |
| **Node.js** (choose the **LTS** version) | Runs the app | https://nodejs.org |
| **GitHub Desktop** | Downloads the code, and later gets the newest changes | https://desktop.github.com |
| **Visual Studio Code** ("VS Code") | Opens the project and lets you type commands | https://code.visualstudio.com |

If VS Code was already open while you installed Node.js, close it completely and open it again.

### 2. Download the code

1. Open **GitHub Desktop**. Signing in to GitHub is optional for downloading.
2. Choose **File → Clone repository…**, then the **URL** tab.
3. Enter `https://github.com/Packetouille/group3` and click **Clone**. The "Local path" box
   shows where the folder will be saved on your computer.
4. When it finishes, choose **Repository → Open in Visual Studio Code**.
   (If that menu names a different editor, open VS Code yourself, choose **File → Open
   Folder…**, and pick the `group3` folder.)
5. If VS Code asks **"Do you trust the authors of the files in this folder?"**, click **Yes, I
   trust the authors**.

### 3. Open the terminal in VS Code

In VS Code, choose **Terminal → New Terminal**. A panel opens at the bottom of the window. This
is where you type the commands below: paste or type each one, press **Enter**, and wait for it
to finish before the next.

Check that Node.js is installed:

```
node -v
```

It should print a version like `v22.13.0` or higher (for example `v24.5.0`). If it says the
command is not found or not recognized, see [Troubleshooting](#troubleshooting).

### 4. Install the project's packages

```
npm install
```

The first time this takes a minute or two and prints a lot of text. That's normal. If it ends
with a note about vulnerabilities, that's expected and safe to ignore.

### 5. Create your database and sign-in service

ResumeIQ stores resumes in a Supabase database and uses Supabase for accounts and logins. The
free plan is enough.

> **On the project team?** Skip this step. The maintainer gives you the shared settings for
> step 6, and the shared database already has its tables, so skip step 7 too.

1. Create a free account at https://supabase.com and click **New project**. Choose a database
   password and keep it somewhere safe: you'll need it in a minute.
2. When the project is ready, collect three values:
   - **The database connection:** click **Connect** at the top of the dashboard and copy the
     **Session pooler** connection string. Replace `[YOUR-PASSWORD]` in it with the database
     password from step 1. Don't use "Direct connection": on the free plan it doesn't work on
     most home networks.
   - **The project URL:** **Project Settings → API**, under "Project URL". It looks like
     `https://abcdefghijklmnopqrst.supabase.co`.
   - **The publishable key:** **Project Settings → API Keys**. It starts with
     `sb_publishable_`.
3. **Optional, but easier:** Supabase asks new accounts to confirm their email, and its
   built-in email service only sends a few messages an hour. To create accounts and log in
   right away, open **Authentication**, find the **Email** sign-in settings, and turn off
   **Confirm email**.
4. **For the AI features:** create an OpenAI API key at https://platform.openai.com (API keys).
   Without one, everything else works: writing notes, editing your resume, searching jobs, and
   exporting. Only suggestions and job comparisons need it.

### 6. Add the settings files

The app needs two settings files named `.env`: one for the server and one for the client. They
stay on your computer and are never uploaded to GitHub.

**The server's settings:**

1. Create the file by copying the example:

   ```
   cp server/.env.example server/.env
   ```

2. In VS Code's file list on the left, open the `server` folder, then click the `.env` file.
3. Replace the whole `DATABASE_URL=` line with `DATABASE_URL=` followed by your connection
   string.
4. Replace the `SUPABASE_URL=` line the same way, with your project URL.
5. For the AI features, find the line `# OPENAI_API_KEY=sk-...`, delete the `# ` at its start,
   and replace `sk-...` with your OpenAI key.
6. Save the file: **Cmd + S** on Mac, **Ctrl + S** on Windows. A dot on the file's tab means
   it isn't saved yet.

Keep the `DATABASE_URL` and `OPENAI_API_KEY` lines private. Don't paste them into chats,
emails, documents, or screenshots.

**The client's settings:**

1. Create the file:

   ```
   cp client/.env.example client/.env
   ```

2. Open `client/.env`. After `VITE_SUPABASE_URL=`, paste your project URL (the same value as
   `SUPABASE_URL` in `server/.env`). After `VITE_SUPABASE_PUBLISHABLE_KEY=`, paste the
   publishable key. Each value goes on the same line, right after the `=`.
3. Save the file.

### 7. Create the database tables

Only for your own Supabase project (team members skip this):

```
npm run db:migrate -w server
```

It prints each migration as it runs. Running it again later only applies new ones.

### 8. Start the app

```
npm run dev
```

Wait until the terminal shows both of these lines (they may be mixed in with other text):

- `Server listening on http://localhost:4000`
- `Local:   http://localhost:5173/`

Then open **http://localhost:5173** in your web browser. You'll see the ResumeIQ home page,
where you can create an account and log in.

A few `ECONNREFUSED` lines just before "Server listening" are normal: the page loads faster
than the server starts. Reload the page once the server is listening.

To check that the server reaches the database, open **http://localhost:4000/api/health**. It
should show `"database":"up"`.

Leave the terminal open while you use the app. Closing it stops the app.

### Stopping the app

Click inside the terminal and press **Ctrl + C** (on Mac too: the Control key, not Command).
On Windows, if it asks `Terminate batch job (Y/N)?`, type `Y` and press Enter.

---

## Running the app again later

1. In **GitHub Desktop**, click **Fetch origin**. If the button changes to **Pull origin**,
   click it to download the newest changes.
2. In **VS Code**, open the terminal (**Terminal → New Terminal**) and run:

   ```
   npm install
   npm run dev
   ```

3. Open **http://localhost:5173** in your browser.

If you use your own Supabase project, also run `npm run db:migrate -w server` after getting
changes, in case they include new tables.

---

## Troubleshooting

| What you see | What to do |
| --- | --- |
| `node` or `npm` is "not found" or "not recognized" | Install Node.js (step 1), then close VS Code completely and open it again. |
| `npm install` warns `Unsupported engine` or `EBADENGINE` | Your Node.js is older than the project needs. Install the current **LTS** from https://nodejs.org (it replaces the old one), close VS Code completely, open it again, and rerun `npm install`. |
| Windows: `npm.ps1 cannot be loaded because running scripts is disabled on this system` | Run this once, then try your command again: `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned -Force` |
| `Invalid environment variables` | The `server/.env` file is missing, unsaved, or its `DATABASE_URL` or `SUPABASE_URL` line is missing or wrong. Redo step 6. |
| http://localhost:4000/api/health shows `"database":"down"` | Check the `DATABASE_URL` line: it should be the **Session pooler** string, with your database password in place of `[YOUR-PASSWORD]`. If the password has special characters, write `@` as `%40`, `#` as `%23`, and `/` as `%2F`. Then stop and restart the app. |
| The page says **The client's settings are missing** and names **both** settings | The app can't find `client/.env` at all. Check that it's saved (no dot on its tab), named exactly `.env`, and sits in the `client` folder next to `.env.example`. Then stop and restart the app. |
| The page says **The client's settings are missing** and names **one** setting | That line in `client/.env` is empty, or `VITE_SUPABASE_URL` doesn't start with `https://`. Fix it, save, and restart the app. |
| `ECONNREFUSED` in the terminal | Normal right after starting: wait for `Server listening on http://localhost:4000` and reload the page. If it keeps appearing after that line, the server stopped; the lines above it say why. |
| Creating an account says to check your email, but no email arrives | Supabase's built-in email sends only a few messages an hour. Turn off **Confirm email** (step 5.3), then create the account again. |
| Suggestions or comparisons say **AI is not configured** | `OPENAI_API_KEY` in `server/.env` is missing or its line still starts with `#`. Fix it (step 6.5) and restart the app. |
| `EADDRINUSE` or "port already in use" | The app is already running in another terminal. Stop it there with Ctrl + C, or close VS Code and open it again. |
| The terminal shows a different address, like `http://localhost:5174/` | Something else was using the usual address. Open the address the terminal shows. |
| The page won't load | Make sure `npm run dev` is still running in the terminal and hasn't stopped with an error. |

---

## For developers

Built with React 19, TypeScript, Vite, Tailwind CSS, and Redux Toolkit on the client, and
Express 5, Sequelize, and Supabase Postgres on the server. Supabase Auth issues logins, and
OpenAI powers suggestions and comparisons.

| Command (run from the project folder) | What it does |
| --- | --- |
| `npm run dev` | Starts the server (port 4000) and client (port 5173); both reload on save |
| `npm test` | Runs the server tests that don't need a database, then the client tests |
| `npm test -w client` | Runs the client tests (Vitest; the API is mocked, so no server is needed) |
| `npm run typecheck -w client` | Type-checks the client and its tests |
| `npm run typecheck -w server` | Type-checks the server and its tests |
| `npm run lint` | Lints the client |
| `npm run build` | Builds the client and server |
| `npm run test:db -w server` | Runs the database tests against a separate test project (needs `TEST_DATABASE_URL`; applies pending migrations there first) |
| `npm run db:migrate -w server` | Applies pending migrations to the database in `DATABASE_URL` |
| `npm run db:migrate:undo -w server` | Undoes the last migration on that database |
| `npm run db:migrate:test -w server` | Applies pending migrations to the test database |
| `npm run db:migrate:undo:test -w server` | Undoes the last migration on the test database |
| `npm run db:migration:generate -w server -- <name>` | Creates a new migration file |
| `npm run db:seed -w server` | Loads two demo accounts' data (John Doe and Jane Doe). Create both accounts first: sign up in the app as `john.doe@example.com` and `jane.doe@example.com`, or add them in Supabase under **Authentication → Users**. Run once |

```
client/   React + TypeScript (Vite), Tailwind CSS, Redux Toolkit
server/   Express + TypeScript, Sequelize (Supabase Postgres)
  src/    routes → controllers → services, plus middleware, config, schemas, types, utils, database
  tests/  unit/ and integration/ (Jest), database/ and api/ (real test database)
docs/api/       API reference: every endpoint and how to use it
docs/erd/       Plans for each part of the app, with their decisions and tickets
docs/postman/   Postman collection and environment for trying the API
```

### Trying the API with Postman

1. In Postman, **Import** `docs/postman/group3.postman_collection.json` and
   `docs/postman/local.postman_environment.json`, and select the "Group 3 (local)" environment.
2. In that environment, fill in `supabaseUrl` (the same value as `SUPABASE_URL` in
   `server/.env`), `publishableKey` (Supabase dashboard → Project Settings → API Keys), and
   John's and Jane's passwords. These stay in your Postman, never in the repo.
3. Start the app (`npm run dev`), then send **Auth → Log in as John**. The token it saves is
   sent with every request and lasts an hour; log in again when you get a 401.

Requests change real data in your database. To put the demo data back, delete John's and Jane's
rows in the `student_profiles` table in Supabase (everything else is removed with them) and run
`npm run db:seed -w server`.

---

ResumeIQ began as a group project for AIT 670 at Towson University.
