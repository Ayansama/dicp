# Decision Impact & Conflict Preview

**An independent concept for Sumnote.** Review a meeting decision against the latest project board and see how it changes the launch date before approving it.

[Clone and run](#clone-and-run) · [One-minute demo](#one-minute-demo) · [Architecture](#architecture) · [Storage](#storage) · [Tests](#verify) · [Deployment](#vercel-deployment)

## The problem

Meeting decisions can go stale before someone applies them. A teammate might update a deadline while the meeting proposal is still waiting for approval. Applying the whole proposal could overwrite that edit. Rejecting it could discard a useful handoff, priority change, or dependency.

In the demo, **Halden Bikes** plans to launch on Friday, November 27, 2026. Over two meetings, the team hands checkout to Sofi, raises its priority, adds Stripe verification as a prerequisite, and proposes November 23. Alex then moves the board deadline to November 25 to allow time for mobile fixes.

**Can the team keep Alex’s date and still launch on time?** Mobile and desktop QA each take two working days in parallel. Deployment takes one more working day after both finish.

| Checkout deadline | Both QA teams | Deployment | Against the Nov 27 target |
| --- | --- | --- | --- |
| Nov 23 from the meeting | Nov 24–25 | Thu, Nov 26 | 1 working day early |
| Nov 25 from the board | Nov 26–27 | Mon, Nov 30 | 1 working day late |

The reviewer can compare the evidence, switch dates without changing the board, and accept the other fields independently. A receipt records the decision and its forecast, even if the board changes later.

The project uses fictional tasks, teammates, and meetings. It runs independently of Sumnote and requires no access to a real workspace.

## Clone and run

Install [Git](https://git-scm.com/downloads) and [Node.js 24.x](https://nodejs.org/en/download) with npm. Check that `node --version` starts with `v24.`. In PowerShell, use `npm.cmd` if script execution is restricted.

```sh
git clone https://github.com/Ayansama/dicp.git
cd dicp
npm ci
npm run dev -- --port 3131
```

Open [the homepage](http://localhost:3131/) and select **Start guided demo**. You should see seven tasks on the Halden Bikes board. The app creates a local SQLite database automatically. **No environment file, API key, or cloud account is needed** for the guided demo or the four playground samples.

| Page | Behavior |
| --- | --- |
| [Entrance](http://localhost:3131/) | Start, resume, or reopen the saved decision for this browser. |
| [Guided board](http://localhost:3131/demo) | Inspect the seven tasks and play both meetings. Open **Step … of 6** for navigation, replay, and **Copy review link**. |
| [Direct review](http://localhost:3131/demo/review) | A fresh board starts after Alex’s edit. Visitors with existing changes keep their board, latest proposal, or receipt. The link contains no session data. |
| [Playground](http://localhost:3131/playground) | A separate project with four scripted examples and optional Gemini extraction. See [Playground setup](PLAYGROUND.md). |

Use the same hostname throughout a demo. Cookies are scoped to the host, so switching between localhost and 127.0.0.1 changes the session. A localhost link only works on the machine running the app. For a remote viewer, copy the review link from the hosted site.

## One-minute demo

| Time | Show | Say |
| --- | --- | --- |
| 0–15 s | Start the guided demo. Point to Checkout Page. Play the first meeting, use **Show all**, and repeat for the second meeting. | “Giacomo hands checkout to Sofi. The second meeting moves it to November 23, raises priority and adds Stripe. Both meetings feed one proposal.” |
| 15–25 s | Choose **Simulate teammate update**, then **Review changes**. | “Alex just moved the saved date to November 25 for mobile fixes. Which date can we afford?” |
| 25–45 s | Select November 23, then November 25. Point to the fixed November 27 marker. | “QA takes two working days in parallel. Deployment takes one more. The first plan ships Thursday with a day spare. The second crosses the weekend and ships Monday, a working day late.” |
| 45–60 s | Keep November 25, leave Sofi, High and Stripe checked, then confirm. Open **View saved task**. | “We kept Alex’s estimate and accepted the other changes. The receipt preserves the forecast we approved. Now try a different scenario in the playground.” |

**Replay demo** asks before clearing the guided board, its edits and receipt. Replaying individual meetings retains the decision. Use a separate browser profile for a clean presentation if you want to keep previous work. The guided story and samples run without a model key.

## Architecture

The app uses the **Next.js App Router, React and TypeScript**. The guided demo and playground share the same workspace, review rules, and scheduling code. The browser calculates previews immediately. The server checks each decision again before saving it.

```mermaid
flowchart TD
    Guided["Guided demo or direct review"] --> UI["React workspace"]
    Playground["Playground"] --> UI
    UI -->|Draft choices| Rules["Shared comparison and scheduling rules"]
    UI <-->|Commands and snapshots| API["Next.js /api/project"]
    API -->|Validate and recompute| Rules
    API -->|Scripted meetings| Fixtures["Meeting decisions and evidence"]
    API -->|Custom transcript only| Extraction["Gemini extraction and Zod validation"]
    API <-->|Read or save snapshot| Store["Database adapter"]
    Store -->|Local default| Local["SQLite"]
    Store -->|Cloud configuration| Cloud["Turso"]
```

### How a decision reaches the board

1. **Create a proposal.** The first meeting captures the original task. The second revises the date while keeping Sofi’s handoff and the source for each field. In the playground, Gemini can propose changes from one custom transcript. The server validates the task, values, and supporting quotes.
2. **Compare three versions.** For each field the app compares the original task, the current board, and the proposal. It skips changes already applied, preserves unrelated edits, and asks the reviewer to resolve conflicts.
3. **Preview the schedule.** The browser applies the selected fields to a draft. The scheduler checks dependencies, skips weekends, and calculates the deployment date and working days early or late.
4. **Save the decision.** The server recomputes the forecast and saves the project and receipt together only if the stored revision matches. A stale review returns the latest board for another look. Retrying a resolved proposal returns its saved receipt. Rejection records the outcome and leaves task fields intact.

### Where to find the code

| Area | Files and responsibilities |
| --- | --- |
| Entry points | [Home](app/page.tsx) chooses start, resume, or saved decision. [Demo](app/demo/page.tsx), [direct review](app/demo/review/page.tsx), and [playground](app/playground/page.tsx) open the shared workspace. |
| Board and navigation | [Workspace](app/demo/workspace.tsx) manages tabs, drafts, and API requests. [Task drawer](app/demo/task-drawer.tsx) edits tasks and dependencies. [Guide](app/demo/guide.tsx) handles steps and sharing. |
| Data and meetings | [Project types](lib/project.ts) define tasks and commands. [Seed](lib/seed.ts) builds the initial board. [Meetings](lib/meetings.ts) and the [transcript player](app/demo/transcripts.tsx) provide the scripted story. |
| Review and impact | [Review rules](lib/review.ts) compare and resolve changes. [Scheduler](lib/schedule.ts) calculates forecasts. [Review panel](app/demo/review.tsx), [field choices and receipts](app/demo/decisions.tsx), and [timeline](app/demo/timeline.tsx) display the results. |
| Playground | [Playground UI](app/demo/playground.tsx) offers [scripted scenarios](lib/scenarios.ts) and [server-side extraction](lib/extraction.ts) for custom text. |
| Server and storage | [Project API](app/api/project/route.ts) validates requests and handles visitor sessions. [Database adapter](lib/database.ts) reads snapshots and checks revisions on writes. |
| Tests | [Test suites](tests/) cover scheduling, extraction, review, workspace isolation, and concurrent writes. |

## Storage

Each visitor has separate guided and playground records. Each record holds a project snapshot and a revision number. The app creates the `projects` table on first use.

| Server configuration | Storage |
| --- | --- |
| Both Turso variables unset or blank outside Vercel | Local SQLite in `.data/demo.sqlite` |
| Both Turso variables configured | Turso Cloud, including during local development |
| Only one Turso variable set, or missing credentials on Vercel | Database access fails to prevent saving to the wrong store |

For optional services, copy [`.env.example`](.env.example) to `.env.local` in the project root, or edit your existing file. Restart the server after changes. Keep credentials out of Git and client code.

- **Turso** requires `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` for a writable Turso Cloud libSQL database. Switching backends leaves existing records in place. The app does not copy or synchronize them.
- **Gemini** uses `GEMINI_API_KEY` only for custom transcripts. See the [playground guide](PLAYGROUND.md) for setup, supported inputs, and what data is sent to Google.

## Verify

Stop the development server with **Ctrl+C**, then start a production preview from the project root.

```sh
npm run build
npm run start -- --port 3131
```

Keep the server running. The API tests expect `127.0.0.1:3131`. In a second terminal, open the same directory and run the following commands against a local development database.

```sh
npm run typecheck
npm test
```

- `npm test` runs the scheduling, mocked extraction, and API tests. The API tests leave synthetic visitor rows in the server's active database.
- `npm run test:turso` runs the API workflows and a competing-write test. Start the preview with the same Turso credentials as the test runner, which reads `.env.local`. The suite checks the saved snapshot through an independent Turso connection and removes the rows for its own newly issued visitor IDs. Neither suite calls Gemini.

To reproduce stale approval, choose November 23 in review, then open the board in a second tab on the same host. Set Mobile QA to three working days and save. Confirm in the first tab. Review should pause and show November 27 on target. Confirm again only if you accept the new forecast.

## Vercel deployment

1. Import the repository as a Next.js project. Use Node.js 24.x and the existing build script. Select a function region near the Turso primary.
2. Add `TURSO_DATABASE_URL` (the `libsql://` connection URL) and `TURSO_AUTH_TOKEN` as server environment variables in Vercel. Add `GEMINI_API_KEY` only if you want live extraction. Set the variables for Production and any Preview deployments you use. A separate preview database keeps testing isolated. Never use a `NEXT_PUBLIC_` prefix for credentials.
3. Deploy after adding or changing variables. Verify `/demo/review` in a private window, confirm a choice, refresh the receipt, and check that `/playground` opens its own board. Recheck the saved receipt on the same hostname after a redeployment.
4. Share the production domain with `/demo/review` appended. A new visitor receives their own conflict. A returning visitor keeps their progress.

Gemini has no application-level quota. Public custom submissions use the configured Google project's quota and can incur charges if billing is enabled. The guided story and scripted samples work with the key omitted. The visitor cookies last 30 days. Expired cookies leave stored rows behind.

For self-hosting with local SQLite, keep a single Node.js instance and a persistent writable `.data` directory. Keep SQLite's WAL sidecar files with the database.
