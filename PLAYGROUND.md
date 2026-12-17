# Playground

Run `npm ci`, then `npm run dev -- --port 3131`. For a production preview use `npm run build` and `npm run start -- --port 3131` instead. The project includes Node 24 for SQLite.

- [Playground](http://127.0.0.1:3131/playground) has its own board, proposals and receipts for each browser profile.
- [Guided demo](http://127.0.0.1:3131/demo) uses scripted meetings. Both the demo and the four labelled playground samples work without a key.
- Loading a sample replaces the playground state. Open another tab in the same profile to try concurrent changes. Reset clears only the current mode.

## Gemini setup

1. Create a key in [Google AI Studio](https://aistudio.google.com/apikey). Keep it private. If `.env.local` already exists, edit it in place. Otherwise copy `.env.example` to `.env.local` at the project root.
2. Set `GEMINI_API_KEY` in that local file and restart the server. Never add a public prefix or commit the key. For hosting, use a server secret and add request limits and access controls before exposing the endpoint.
3. Click **Use example**, then **Extract changes**. Expect Daniel and November 26 on Checkout Page. Check the evidence and forecast before confirming. A failed request keeps the text available for retry. The **Checkout handoff** sample uses a separate scripted input.

The API uses [Gemini 3.1 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite) with [structured output](https://ai.google.dev/gemini-api/docs/structured-output) through [generateContent](https://ai.google.dev/api/generate-content). Only custom submissions contact Google. Use synthetic, non-sensitive text. The server sends the submitted text, member names and IDs, task IDs, titles, owners, priorities, dates and prerequisite IDs. It stores successful transcripts, proposals and receipts in the local SQLite database under `.data`. Reset the playground to clear its stored project.

## Supported inputs

Submit one clear decision about one task, up to 4,000 characters. Use exact task and member names, an explicit calendar date, a Low, Medium or High priority, or one named blocker. Dates without a year use the fictional 2026 project calendar. Tentative or ambiguous excerpts can require rewording. Use the task drawer to remove dependencies or edit working days. QA and Deployment use a fixed date when disconnected. Reconnecting them restores duration scheduling. Check the duration before saving.

## Checks

With the preview on port 3131, run `npm run typecheck` and `npm test`. Tests use temporary browser identities and simulated Gemini responses. They never use the real key. Use the example above to check a live request separately.
