# Decision Impact & Conflict Preview

Independent concept for Sumnote. A fictional bike shop is preparing for Black Friday. Two meetings propose a change to checkout. Alex edits the same deadline before approval. Compare both outcomes, then choose which fields to save.

## Run the showcase

Use Node.js 24 and npm. Run the commands from the project root. In PowerShell, use `npm.cmd` if script execution is restricted.

```sh
npm ci
npm run build
npm run start -- --port 3131
```

For local development use `npm run dev -- --port 3131` instead of building and starting the production server. Stop the running server before rebuilding in the same folder.

## Storage

The app selects storage from server environment variables when it opens a project. Restart after editing `.env.local`. Keep credentials out of Git and client code.

| Configuration | Storage |
| --- | --- |
| Both Turso values set | Turso Cloud, including during local development |
| Both blank outside Vercel | Local SQLite in `.data/demo.sqlite` |
| Only one value set, or missing credentials on Vercel | Database access fails to prevent saving to the wrong store |

Use an empty Turso Cloud libSQL database and a database token with read and write access. The app creates the `projects` table on first use. Each visitor gets a seeded board, with separate records for guided and playground sessions. Switching backends leaves existing data in place. There is no upload of local visitor history or automatic synchronization.

Every update checks the saved revision in the same SQL statement that writes the board and receipt. This protects against conflicting approvals across server instances.

| Page | Behavior |
| --- | --- |
| [Entrance](http://localhost:3131/) | Start, resume, or reopen the saved decision for this browser. |
| [Guided board](http://localhost:3131/demo) | Inspect the seven tasks and play both meetings. Open **Step … of 6** for navigation, replay, and **Copy review link**. |
| [Direct review](http://localhost:3131/demo/review) | A fresh board starts after Alex’s edit. Visitors with existing changes keep their board, latest proposal, or receipt. The link contains no session data. |
| [Playground](http://localhost:3131/playground) | A separate project with four scripted examples and optional Gemini extraction. See [Playground setup](PLAYGROUND.md). |

Use the same hostname throughout a demo. Cookies are scoped to the host, so switching between localhost and 127.0.0.1 changes the session. A localhost link only works on the machine running the app. For a remote viewer, copy the review link from the hosted site.

## Founder walkthrough · about one minute

| Time | Show | Say |
| --- | --- | --- |
| 0–15 s | Start the guided demo. Point to Checkout Page. Play the first meeting, use **Show all**, and repeat for the second meeting. | “Giacomo hands checkout to Sofi. The second meeting moves it to November 23, raises priority and adds Stripe. Both meetings feed one proposal.” |
| 15–25 s | Choose **Simulate teammate update**, then **Review changes**. | “Alex just moved the saved date to November 25 for mobile fixes. Which date can we afford?” |
| 25–45 s | Select November 23, then November 25. Point to the fixed November 27 marker. | “QA takes two working days in parallel. Deployment takes one more. The first plan ships Thursday with a day spare. The second crosses the weekend and ships Monday, a working day late.” |
| 45–60 s | Keep November 25, leave Sofi, High and Stripe checked, then confirm. Open **View saved task**. | “We kept Alex’s estimate and accepted the other changes. The receipt preserves the forecast we approved. Now try a different scenario in the playground.” |

**Replay demo** asks before clearing the guided board, its edits and receipt. Replaying individual meetings retains the decision. Use a separate browser profile for a clean presentation if you want to keep previous work. The guided story and samples run without a model key.

## Verify

With the production preview listening at 127.0.0.1 on port 3131, run the type check and choose the tests for the active database.

```sh
npm run typecheck
```

- `npm test` runs the full suite, including schedule and mocked extraction tests. Its API tests leave synthetic visitor rows in the server's active database. Use a local development database.
- `npm run test:turso` runs the API workflows and a competing-write test. Start the preview with the same Turso credentials as the test runner, which reads `.env.local`. The suite checks the saved snapshot through an independent Turso connection and removes the rows for its own newly issued visitor IDs. Neither suite calls Gemini.

To reproduce stale approval, choose November 23 in review, then open the board in a second tab on the same host. Set Mobile QA to three working days and save. Confirm in the first tab. Review should pause and show November 27 on target. Confirm again only if you accept the new forecast.

## Vercel deployment

1. Import the repository as a Next.js project. Use Node.js 24.x and the existing build script. Select a function region near the Turso primary.
2. Add `TURSO_DATABASE_URL` (the `libsql://` connection URL), `TURSO_AUTH_TOKEN` and `GEMINI_API_KEY` as server environment variables in Vercel. Set them for Production and any Preview deployments you use. A separate preview database keeps testing isolated. Never use a `NEXT_PUBLIC_` prefix for credentials.
3. Deploy after adding or changing variables. Verify `/demo/review` in a private window, confirm a choice, refresh the receipt, and check that `/playground` opens its own board. Recheck the saved receipt on the same hostname after a redeployment.
4. Share the production domain with `/demo/review` appended. A new visitor receives their own conflict. A returning visitor keeps their progress.

Gemini has no application-level quota. Public custom submissions use the configured Google project's quota and can incur charges if billing is enabled. The guided story and scripted samples work with the key omitted. The visitor cookies last 30 days. Expired cookies leave stored rows behind.

For self-hosting with local SQLite, keep a single Node.js instance and a persistent writable `.data` directory. Keep SQLite's WAL sidecar files with the database.
