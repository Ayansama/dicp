// Opt in with npm run test:turso against a local server using the same Turso database.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@libsql/client/http";
import { newCookie, visitors } from "./visitors.mjs";

const url = process.env.TURSO_DATABASE_URL?.trim();
const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
assert.ok(url && authToken, "Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN first.");
const db = createClient({ url, authToken });

after(async () => {
  try {
    if (!visitors.size) return;
    const placeholders = Array.from(visitors, () => "?").join(",");
    const result = await db.execute(
      `DELETE FROM projects WHERE visitor IN (${placeholders})`, [...visitors],
    );
    assert.equal(result.rowsAffected, visitors.size, "Check that the app uses the same Turso database.");
  } finally {
    db.close();
  }
});

test("Turso stores one winning edit when two writes race with the same revision", async () => {
  const endpoint = "http://127.0.0.1:3131/api/project";
  const initial = await fetch(endpoint);
  const cookie = newCookie(initial);
  const board = await initial.json();
  const task = board.tasks.find(item => item.id === "checkout");
  const save = title => fetch(endpoint, {
    method: "POST", headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ action: "save", revision: board.revision, task: { ...task, title } }),
  });
  const responses = await Promise.all([save("First edit"), save("Second edit")]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
  const winner = await responses.find(r => r.ok).json();
  const conflict = await responses.find(r => !r.ok).json();
  assert.deepEqual(conflict.project, winner);
  const { rows } = await db.execute("SELECT revision, snapshot FROM projects WHERE visitor = ?", [cookie.split("=")[1]]);
  assert.equal(rows.length, 1, "The server must be connected to the configured Turso database.");
  assert.equal(rows[0].revision, board.revision + 1);
  assert.deepEqual(JSON.parse(rows[0].snapshot), winner);
});

// Run the existing HTTP workflows against the same server and clean up their visitors too.
await import("./review.test.mjs");
await import("./playground.test.mjs");
