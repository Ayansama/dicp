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

With the production preview listening at 127.0.0.1 on port 3131, run these commands in another terminal.

```sh
npm run typecheck
npm test
```

Tests exercise the live local project API with disposable visitor identities and mock Gemini responses. They create SQLite test rows. Use a local development database. To reproduce stale approval, choose November 23 in review, then open the board in a second tab on the same host. Set Mobile QA to three working days and save. Confirm in the first tab. Review should pause and show November 27 on target. Confirm again only if you accept the new forecast.

## Deployment checklist

- Use one long-running Node.js 24 instance. Install with `npm ci` including development dependencies for the build. Run `npm run build` in a clean checkout on the target platform.
- Keep a writable persistent disk mounted at `<project root>/.data` across redeploys. SQLite stores each visitor’s snapshot in `demo.sqlite` with WAL journaling. Keep the database and sidecar files together. Back up using SQLite’s backup tooling. The repository excludes local data, private environment files and design references.
- Start with `npm run start` for a reverse proxy on the same machine. Inside a private container network use `npm run start:host` to listen on all interfaces. Set the host's `PORT` variable as needed. Expose only the HTTPS proxy, forward the original host and protocol, and bypass shared caches for the entrance and project API. Use `GET /` without cookies for a smoke check.
- Leave Gemini unset for a scripted showcase. To enable custom text, inject `GEMINI_API_KEY` as a runtime server secret. Apply access controls, request size and rate limits at the proxy, especially for extraction. Keep API bodies, cookies and keys out of logs. Use synthetic data.
- The two visitor cookies last 30 days. Expired cookies leave stored rows behind. Plan retention and cleanup before a public release. For multiple instances or ephemeral hosting, move persistence and revision checks to a shared transactional database first.
- After each deployment check the entrance and review URL in a fresh profile, then refresh a completed receipt. Verify persistence across a restart, playground isolation, and both forecast choices before sharing.
