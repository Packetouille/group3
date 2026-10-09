# Group 3

AIT 670 group project: a web app that helps college students keep their resume current and find jobs that match it. (Product name still to be decided.)

---

## Setting up the project on your computer

You only do this once. It takes about 20 minutes. Andres will walk you through it on a call and give you the private settings you need in step 6: the database setting and the publishable key.

### 1. Get access to the code

The code is in a private GitHub repository.

1. If you don't have a GitHub account, create one (free) at https://github.com/signup.
2. Send Andres your GitHub username. He will invite you to the project.
3. Accept the invitation from the email GitHub sends you, or at https://github.com/Packetouille/group3/invitations.

### 2. Install three programs

All are free. Download each one, run the installer, and accept the default options.

| Program | What it's for | Download |
| --- | --- | --- |
| **Node.js** (choose the **LTS** version) | Runs the app | https://nodejs.org |
| **GitHub Desktop** | Downloads the code, and later gets the newest changes | https://desktop.github.com |
| **Visual Studio Code** ("VS Code") | Opens the project and lets you type commands | https://code.visualstudio.com |

If VS Code was already open while you installed Node.js, close it completely and open it again.

### 3. Download the code

1. Open **GitHub Desktop** and sign in with your GitHub account when it asks (it opens your browser to finish signing in).
2. Choose **File → Clone repository…**
3. Click the **GitHub.com** tab, select **Packetouille/group3**, and click **Clone**. The "Local path" box shows where the folder will be saved on your computer.
4. When it finishes, choose **Repository → Open in Visual Studio Code**.
   (If that menu names a different editor, open VS Code yourself, choose **File → Open Folder…**, and pick the `group3` folder.)
5. If VS Code asks **"Do you trust the authors of the files in this folder?"**, click **Yes, I trust the authors**.

### 4. Open the terminal in VS Code

In VS Code, choose **Terminal → New Terminal**. A panel opens at the bottom of the window. This is where you type the commands below: paste or type each one, press **Enter**, and wait for it to finish before the next.

Check that Node.js is installed:

```
node -v
```

It should print a version like `v22.13.0` or higher (for example `v24.5.0`). If it says the command is not found or not recognized, see [Troubleshooting](#troubleshooting).

### 5. Install the project's packages

```
npm install
```

The first time this takes a minute or two and prints a lot of text. That's normal. If it ends with a note about vulnerabilities, that's expected and safe to ignore.

### 6. Add the private settings files

The app needs two settings files named `.env`: one for the server, which contains the database password, and one for the client. They stay on your computer and are never uploaded to GitHub.

**The server's settings:**

1. Create it by copying the example file:

   ```
   cp server/.env.example server/.env
   ```

2. In VS Code's file list on the left, open the `server` folder, then click the `.env` file.
3. Find the line that starts with `DATABASE_URL=` and replace the whole line with the one Andres gives you.
4. Do the same for the line that starts with `SUPABASE_URL=`.
5. Save the file: **Cmd + S** on Mac, **Ctrl + S** on Windows.

Keep the `DATABASE_URL` line private. Don't paste it into group chats, emails, documents, or screenshots.

**The client's settings:**

1. Create the file:

   ```
   cp client/.env.example client/.env
   ```

2. Open `client/.env`. Set `VITE_SUPABASE_URL=` to the same value as `SUPABASE_URL` in `server/.env`, and set `VITE_SUPABASE_PUBLISHABLE_KEY=` to the key Andres gives you.
3. Save the file.

### 7. Start the app

```
npm run dev
```

Wait until the terminal shows both of these lines (they may be mixed in with other text):

- `Server listening on http://localhost:4000`
- `Local:   http://localhost:5173/`

Then open **http://localhost:5173** in your web browser. You should see the ResumeIQ home page, where you can create an account or log in.

To check that the server reaches the database, open **http://localhost:4000/api/health**. It should show `"database":"up"`.

Leave the terminal open while you use the app. Closing it stops the app.

### Stopping the app

Click inside the terminal and press **Ctrl + C** (on Mac too: the Control key, not Command). On Windows, if it asks `Terminate batch job (Y/N)?`, type `Y` and press Enter.

---

## Running the app again later

1. In **GitHub Desktop**, click **Fetch origin**. If the button changes to **Pull origin**, click it to download the newest changes.
2. In **VS Code**, open the terminal (**Terminal → New Terminal**) and run:

   ```
   npm install
   npm run dev
   ```

3. Open **http://localhost:5173** in your browser.

---

## Troubleshooting

| What you see | What to do |
| --- | --- |
| `node` or `npm` is "not found" or "not recognized" | Install Node.js (step 2), then close VS Code completely and open it again. |
| `npm install` warns `Unsupported engine` or `EBADENGINE` | Your Node.js is older than the project needs. Install the current **LTS** from https://nodejs.org (it replaces the old one), close VS Code completely, open it again, and rerun `npm install`. |
| Windows: `npm.ps1 cannot be loaded because running scripts is disabled on this system` | Run this once, then try your command again: `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned -Force` |
| `Invalid environment variables` | The `server/.env` file is missing, or its `DATABASE_URL` or `SUPABASE_URL` line is missing or wrong. Redo step 6. |
| http://localhost:4000/api/health shows `"database":"down"` | Check that the `DATABASE_URL` line matches exactly what Andres sent, then stop and restart the app. If it still says down, tell Andres. Some networks need a different connection line. |
| The page says **The client's settings are missing** | The `client/.env` file is missing a value, or `VITE_SUPABASE_URL` doesn't start with `https://`. Redo the client part of step 6, then stop and restart the app. |
| `EADDRINUSE` or "port already in use" | The app is already running in another terminal. Stop it there with Ctrl + C, or close VS Code and open it again. |
| The terminal shows a different address, like `http://localhost:5174/` | Something else was using the usual address. Open the address the terminal shows. |
| The page won't load | Make sure `npm run dev` is still running in the terminal and hasn't stopped with an error. |

---

## For developers

| Command (run from the project folder) | What it does |
| --- | --- |
| `npm run dev` | Starts the server (port 4000) and client (port 5173); both reload on save |
| `npm test` | Runs the server tests that don't need a database, then the client tests |
| `npm test -w client` | Runs the client tests (Vitest; the API is mocked, so no server is needed) |
| `npm run typecheck -w client` | Type-checks the client and its tests |
| `npm run typecheck -w server` | Type-checks the server and its tests |
| `npm run lint` | Lints the client |
| `npm run build` | Builds the client and server |
| `npm run test:db -w server` | Runs the database tests against the test Supabase project (needs `TEST_DATABASE_URL`; applies pending migrations there first) |
| `npm run db:migrate -w server` | Applies pending migrations to the shared database (after a migration PR merges) |
| `npm run db:migrate:undo -w server` | Undoes the last migration on the shared database |
| `npm run db:migrate:test -w server` | Applies pending migrations to the test database |
| `npm run db:migrate:undo:test -w server` | Undoes the last migration on the test database |
| `npm run db:migration:generate -w server -- <name>` | Creates a new migration file |
| `npm run db:seed -w server` | Loads the demo students (John Doe, Jane Doe) into the shared database. Run once |

```
client/   React + TypeScript (Vite), Tailwind CSS, Redux Toolkit
server/   Express + TypeScript, Sequelize (Supabase Postgres)
  src/    routes → controllers → services, plus middleware, config, schemas, types, utils, database
  tests/  unit/ and integration/ (Jest), database/ and api/ (real test database)
docs/api/       API reference: every endpoint and how to use it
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

The app uses the shared database, so try requests that change data as Jane. To put John's
demo data back, delete John's and Jane's rows in the `student_profiles` table in Supabase
(everything else is removed with them) and run `npm run db:seed -w server`.
